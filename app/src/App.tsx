import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { aliasKey, answer, buildDraft, limitQuestions, type Draft } from '../shared/draft.ts'
import type { ParsedItem } from '../shared/types.ts'
import { getStatus, parseText, searchFoods, transcribe } from './api.ts'
import { BukeShell, Food, GoalsPage, LogCard, Today, type AmountOption, type FoodEntry, type Goals, type LogStep } from './buke-ui/index.ts'
import { Camera } from './Camera.tsx'
import { addEntries, addFood, dayKey, db, removeEntry, setGrams, shiftDay } from './db.ts'
import { FoodCard } from './FoodCard.tsx'
import { goals as startingGoals } from './goals.ts'
import {
  dayChoices, dayLabel, entryToFood, nextQuestion, optionsOf, prepare, questionText, recentPicks, resultPick, severalAtOnce, summary,
  unsureFoods, unsureText, weekOf, weightText, type Pick,
} from './log.ts'
import { listenLive, type Heard, type Live } from './live.ts'
import { MicrosCard } from './MicrosCard.tsx'
import { startRecording, type Recording } from './recorder.ts'
import { SentenceCard } from './SentenceCard.tsx'
import { dailyCalories } from './scores.ts'

const DEFAULT_GOALS: Goals = { calories: startingGoals.kcal, protein: startingGoals.protein, fat: startingGoals.fat, carbs: startingGoals.carbs }
const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.')

/** What a tap on one of the card's buttons means, besides the LogStep the design shows. */
type Flow =
  | { kind: 'none' }
  | { kind: 'asking'; drafts: Draft[]; index: number; transcript: string }
  /** Foods that may be misheard. The search already runs while the person answers. */
  | { kind: 'unsure'; doubtful: ParsedItem[]; found: Promise<Draft[]>; transcript: string; signal: AbortSignal }
  | { kind: 'days' }
  /** Voice is not set up yet, so the sentence is typed. */
  | { kind: 'sentence' }
  /** Message cards: each button id is one of these. */
  | { kind: 'message' }

type Action = 'ok' | 'say' | 'type' | 'food'
const button: Record<Action, AmountOption> = {
  ok: { id: 'ok', label: 'OK' },
  say: { id: 'say', label: 'Say' },
  type: { id: 'type', label: 'Type' },
  food: { id: 'food', label: 'Food tab' },
}

export function App() {
  const [today, setToday] = useState(dayKey)
  /** Null means "follow today". */
  const [picked, setPicked] = useState<string | null>(null)
  const date = picked ?? today
  const [page, setPage] = useState(0)
  const [step, setStep] = useState<LogStep>({ kind: 'closed' })
  const [flow, setFlow] = useState<Flow>({ kind: 'none' })
  const [microsOpen, setMicrosOpen] = useState(false)
  /** The food whose pop-up is open: one in the log, or a search result not added yet. */
  const [opened, setOpened] = useState<{ from: 'food' | 'search'; entryId?: string; pick?: Pick } | null>(null)

  const entries = useLiveQuery(() => db.entries.where('date').equals(date).sortBy('createdAt'), [date]) ?? []
  const week = useLiveQuery(() => db.entries.where('date').between(shiftDay(date, -6), date, true, true).toArray(), [date]) ?? []
  const saved = useLiveQuery(() => db.goals.get('daily'), [])
  const weights = useLiveQuery(() => db.weights.toArray(), []) ?? []
  const goals: Goals = saved && saved.key === 'daily' ? saved : DEFAULT_GOALS
  const foods = useMemo(() => entries.map(entryToFood), [entries])
  const eaten = foods.reduce((sum, food) => sum + food.calories, 0)

  // Move to the new day if the app is left open past midnight.
  useEffect(() => {
    const check = () => setToday(dayKey())
    const timer = setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  // Ask the browser not to clear the saved food log when space runs low.
  useEffect(() => {
    void navigator.storage?.persist?.()
  }, [])

  // ---- Whatever is in progress: recording, reading, searching ----
  const recording = useRef<Recording | null>(null)
  const job = useRef(new AbortController())
  const restart = useCallback(() => {
    job.current.abort()
    recording.current?.cancel()
    recording.current = null
    job.current = new AbortController()
    return job.current.signal
  }, [])

  const close = () => {
    restart()
    clearTimeout(typing.current)
    setOpened(null)
    setStep({ kind: 'closed' })
    setFlow({ kind: 'none' })
  }

  /** A message in the design's question card. The buttons say what can be done next. */
  const tell = (question: string, actions: Action[] = ['ok'], heard = '') => {
    setFlow({ kind: 'message' })
    setStep({ kind: 'question', heard, question, options: actions.map((a) => button[a]) })
  }

  /** The card while something is being worked out. */
  const wait = (text: string, heard = '') => {
    setFlow({ kind: 'message' })
    setStep({ kind: 'loading', heard, message: text })
  }

  // ---- Say ----
  const ask = (drafts: Draft[], from: number, transcript: string) => {
    const index = nextQuestion(drafts, from)
    if (index === -1) return void finish(drafts, transcript)
    setFlow({ kind: 'asking', drafts, index, transcript })
    setStep({ kind: 'question', heard: `“${transcript}”`, question: questionText(drafts[index]), options: optionsOf(drafts[index]) })
  }

  const finish = async (drafts: Draft[], transcript: string) => {
    const said = `“${transcript}”`
    const { ready, missed } = summary(drafts)
    // A failed search says why (such as the database limit); searching again with Type would not help then.
    const failed = drafts.find((d) => !d.food && d.error)?.error
    const next = failed ?? `Search for ${missed.length > 1 ? 'them' : 'it'} with Type.`
    const notAdded = missed.length ? `Could not add ${missed.join(', ')}. ${next}` : ''
    try {
      if (ready.length) await addEntries(ready, date, transcript)
    } catch {
      return tell('Could not save. Please try again.', ['say', 'ok'], said)
    }
    if (!ready.length) return tell(notAdded || 'Nothing was added.', ['type', 'ok'], said)
    if (missed.length) return tell(`${notAdded} The rest is in the Food tab.`, ['food', 'type', 'ok'], said)
    tell('You can check added items in the Food tab.', ['food', 'ok'], said)
  }

  const findFoods = (items: ParsedItem[], signal: AbortSignal) =>
    severalAtOnce(items, async (item) => {
      const alias = await db.aliases.get(aliasKey(item))
      // A food this person chose before needs no search.
      if (alias || signal.aborted) return buildDraft(crypto.randomUUID(), item, [], alias)
      try {
        const { foods: results } = await searchFoods(item.food, item.brand, signal, true)
        return buildDraft(crypto.randomUUID(), item, results)
      } catch (reason) {
        return buildDraft(crypto.randomUUID(), item, [], undefined, message(reason))
      }
    })

  const askAmounts = async (found: Promise<Draft[]>, transcript: string, signal: AbortSignal) => {
    wait('Finding your food…', `“${transcript}”`)
    const drafts = await found
    if (!signal.aborted) ask(prepare(limitQuestions(drafts)), 0, transcript)
  }

  const understand = async ({ text: transcript, unsure }: Heard, signal: AbortSignal) => {
    wait('Finding your food…', `“${transcript}”`)
    const { items } = await parseText(transcript, signal)
    if (signal.aborted) return
    if (!items.length) return tell('No food was found in that. Try again.', ['say', 'type'], `“${transcript}”`)
    const found = findFoods(items, signal)
    // Foods chosen before are not doubted again.
    const known = await Promise.all(items.map((item) => db.aliases.get(aliasKey(item))))
    const doubtful = unsureFoods(items.filter((_, i) => !known[i]), unsure)
    if (signal.aborted) return
    if (!doubtful.length) return askAmounts(found, transcript, signal)
    setFlow({ kind: 'unsure', doubtful, found, transcript, signal })
    setStep({
      kind: 'question', heard: `“${transcript}”`, question: unsureText(doubtful),
      options: [{ id: 'yes', label: 'Yes' }, { id: 'drop', label: 'Leave out' }, { id: 'say', label: 'Say again' }],
    })
  }

  const say = async () => {
    const signal = restart()
    const fail = (reason: unknown) => {
      if (!signal.aborted) tell(message(reason), ['say', 'type'])
    }
    try {
      const status = await getStatus()
      if (signal.aborted) return
      if (!status.parse) return tell('Food reading is not set up yet. Add ANTHROPIC_API_KEY to backend/.env and restart.')
      if (!status.transcribe) {
        // Until voice works, the sentence can be typed and goes the same way as a spoken one.
        setStep({ kind: 'closed' })
        return setFlow({ kind: 'sentence' })
      }
      setStep({ kind: 'listening', transcript: '', level: 0 })
      // Opened with the first sound, not while the browser is still asking to use the microphone.
      let live: Live | undefined
      let shown = ''
      const show = (transcript: string) => {
        if (transcript !== shown) recording.current?.heard()
        shown = transcript
        setStep((now) => (now.kind === 'listening' ? { ...now, transcript } : now))
      }
      const started = await startRecording({
        onSound: (piece) => (live ??= listenLive(show, signal)).send(piece),
        onLevel: (level) => setStep((now) => (now.kind === 'listening' ? { ...now, level } : now)),
        onSilent: () => {
          restart() // also closes the live connection
          tell('I did not hear anything. Try again, or type it.', ['say', 'type'])
        },
        onDone: async (audio) => {
          if (signal.aborted) return
          try {
            const heard = await (live?.finish() ?? Promise.reject()).catch(async () => {
              // The live connection failed, so send the whole recording instead.
              if (signal.aborted) return { text: '', unsure: [] }
              wait('Writing down what you said…')
              return transcribe(audio, signal)
            })
            if (signal.aborted) return
            if (!heard.text) return tell('I did not catch any words. Try again, or type it.', ['say', 'type'])
            await understand(heard, signal)
          } catch (reason) {
            fail(reason)
          }
        },
      })
      // The card may have been closed while the browser asked for the microphone.
      if (signal.aborted) return started.cancel()
      recording.current = started
    } catch (reason) {
      fail(reason)
    }
  }

  // ---- Type ----
  const picks = useRef(new Map<string, Pick>())
  /** Search id of each food added since the pop-up opened, and the entry it became. */
  const added = useRef(new Map<string, string>())
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined)

  const showPicks = (list: Pick[], loading = false) => {
    for (const pick of list) picks.current.set(pick.entry.id, pick)
    setStep({ kind: 'search', foods: list.map((p) => p.entry), addedIds: [...added.current.keys()], loading })
  }

  const recent = async () => recentPicks(await db.entries.toArray())

  const openSearch = async () => {
    restart()
    setFlow({ kind: 'none' })
    picks.current.clear()
    added.current.clear()
    showPicks(await recent())
  }

  const search = (query: string) => {
    clearTimeout(typing.current)
    const signal = restart()
    if (!query) return void recent().then((list) => !signal.aborted && showPicks(list))
    setStep((now) => (now.kind === 'search' ? { ...now, loading: true } : now))
    // Wait for a pause in typing, so each letter is not its own search.
    typing.current = setTimeout(async () => {
      try {
        const { foods: results } = await searchFoods(query, null, signal)
        if (!signal.aborted) showPicks(results.map(resultPick))
      } catch (reason) {
        if (!signal.aborted) tell(message(reason), ['type', 'ok'])
      }
    }, 250)
  }

  const showAdded = () => setStep((now) => (now.kind === 'search' ? { ...now, addedIds: [...added.current.keys()] } : now))

  const toggle = async (food: { id: string }) => {
    const entryId = added.current.get(food.id)
    if (entryId) {
      added.current.delete(food.id)
      await removeEntry(entryId)
    } else {
      const pick = picks.current.get(food.id)
      if (!pick) return
      added.current.set(food.id, await addFood(pick.food, pick.grams, date))
    }
    showAdded()
  }

  // ---- One food's pop-up ----
  const openResult = (food: { id: string }) => {
    const entryId = added.current.get(food.id)
    setOpened(entryId ? { from: 'search', entryId } : { from: 'search', pick: picks.current.get(food.id) })
  }

  const foodCard = (from: 'food' | 'search') => {
    if (opened?.from !== from) return null
    const { pick } = opened
    const entry = entries.find((e) => e.id === opened.entryId)
    const food = entry ?? pick?.food
    if (!food) return null
    return (
      <FoodCard
        key={entry?.id ?? food.foodId}
        name={food.name}
        per100g={food.per100g}
        grams={entry?.grams ?? pick!.grams}
        serving={entry ? undefined : pick!.entry.amount}
        logged={!!entry}
        onClose={() => setOpened(null)}
        onRemove={async () => {
          setOpened(null)
          if (!entry) return
          await removeEntry(entry.id)
          for (const [id, entryId] of added.current) if (entryId === entry.id) added.current.delete(id)
          showAdded()
        }}
        onSave={async (grams) => {
          setOpened(null)
          if (entry) return void (grams !== entry.grams && (await setGrams(entry, grams)))
          added.current.set(pick!.entry.id, await addFood(pick!.food, grams, date))
          showAdded()
        }}
      />
    )
  }

  // ---- Answers to the card's buttons ----
  const onAnswer = (id: string) => {
    if (flow.kind === 'asking') {
      const draft = flow.drafts[flow.index]
      const option = draft.question?.options[Number(id)]
      if (!option) return
      const drafts = flow.drafts.map((d, i) => (i === flow.index ? answer(d, option) : d))
      return ask(drafts, flow.index + 1, flow.transcript)
    }
    if (flow.kind === 'unsure') {
      if (id === 'say') return void say()
      const { doubtful, found, transcript, signal } = flow
      const kept = id === 'yes' ? found : found.then((drafts) => drafts.filter((d) => !doubtful.includes(d.item)))
      return void askAmounts(kept, transcript, signal)
    }
    if (flow.kind === 'days') {
      setPicked(id >= today ? null : id)
      return close()
    }
    const action = id as Action
    if (action === 'say') return void say()
    if (action === 'type') return void openSearch()
    close()
    if (action === 'food') setPage(1)
  }

  /** An added search result shows the amount that was logged, which can differ from the usual serving. */
  const asLogged = (food: FoodEntry) => {
    const entry = entries.find((e) => e.id === added.current.get(food.id))
    return entry && entry.grams !== picks.current.get(food.id)?.grams ? { ...entryToFood(entry), id: food.id } : food
  }

  const chooseDay = () => {
    restart()
    setPage(0)
    setFlow({ kind: 'days' })
    setStep({ kind: 'question', heard: '', question: 'Which day?', options: dayChoices(today) })
  }

  return (
    <BukeShell
      date={dayLabel(date)}
      page={page}
      onPageChange={setPage}
      onDateClick={chooseDay}
      today={
        <Today
          foods={foods}
          goals={goals}
          onSay={() => void say()}
          onType={() => void openSearch()}
          onSnap={() => {
            restart()
            setFlow({ kind: 'none' })
            setStep({ kind: 'photo' })
          }}
          onOpenFood={() => setPage(1)}
          card={
            <>
              {flow.kind === 'sentence' ? (
                <SentenceCard
                  onCancel={close}
                  onDone={(sentence) => {
                    const signal = restart()
                    understand({ text: sentence, unsure: [] }, signal).catch((reason) => {
                      if (!signal.aborted) tell(message(reason), ['say', 'type'])
                    })
                  }}
                />
              ) : (
                <LogCard
                  key={step.kind}
                  step={step.kind === 'search' ? { ...step, foods: step.foods.map(asLogged) } : step}
                  caloriesLeft={Math.max(0, goals.calories - eaten)}
                  viewfinder={<Camera />}
                  onCancel={close}
                  onDoneTalking={() => recording.current?.stop()}
                  onSearch={search}
                  onOpenFood={openResult}
                  onToggleFood={(food) => void toggle(food)}
                  onTakePhoto={() => tell('Reading photos is not on the server yet. Say or type your food instead.', ['type', 'ok'])}
                  onAnswer={onAnswer}
                />
              )}
              {foodCard('search')}
            </>
          }
        />
      }
      food={
        <>
          <Food
            foods={foods}
            onOpen={(food) => setOpened({ from: 'food', entryId: food.id })}
            action={
              <button type="button" className="bk-button bk-button-lilac" onClick={() => setMicrosOpen(true)}>
                See micronutrients
              </button>
            }
          />
          {microsOpen && <MicrosCard entries={entries} onClose={() => setMicrosOpen(false)} />}
          {foodCard('food')}
        </>
      }
      goals={
        <GoalsPage
          goals={goals}
          onGoalsChange={(next) => void db.goals.put({ key: 'daily', ...next })}
          days={weekOf(dailyCalories(week), date)}
          weight={weightText(weights)}
        />
      }
    />
  )
}
