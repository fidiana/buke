import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { db } from '../db.ts'
import { fromKg, readWeight, type Goal, type Unit } from '../quest.ts'
import { PixelButton } from './PixelButton.tsx'
import { PixelPanel } from './PixelPanel.tsx'
import { WorldMap } from './WorldMap.tsx'

const field = 'min-h-11 w-full min-w-0 rounded-md border-2 border-ink bg-white/60 px-2 text-2xl'

function GoalForm({ goal, onDone }: { goal: Goal | null; onDone: () => void }) {
  const [unit, setUnit] = useState<Unit>(goal?.unit ?? 'kg')
  const [start, setStart] = useState(goal ? String(fromKg(goal.startKg, goal.unit)) : '')
  const [target, setTarget] = useState(goal ? String(fromKg(goal.goalKg, goal.unit)) : '')
  const [error, setError] = useState<string | null>(null)
  const startKg = readWeight(start, unit)
  const goalKg = readWeight(target, unit)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!startKg || !goalKg) return
    if (fromKg(startKg, unit) === fromKg(goalKg, unit)) return setError('The goal needs to differ from the starting weight.')
    try {
      await db.goals.put({ key: 'weight', unit, startKg, goalKg })
      onDone()
    } catch {
      setError('Could not save. Please try again.')
    }
  }

  const changeUnit = (next: Unit) => {
    // Keep the same weights, written in the other unit.
    const convert = (text: string) => { const kg = readWeight(text, unit); return kg ? String(fromKg(kg, next)) : text }
    setStart(convert(start))
    setTarget(convert(target))
    setUnit(next)
  }

  return (
    <form className="flex flex-col gap-2 rounded-md bg-cream p-2" onSubmit={(e) => void save(e)}>
      <div className="flex gap-2" role="group" aria-label="Weight unit">
        {(['kg', 'lb'] as const).map((u) => (
          <button key={u} type="button" aria-pressed={u === unit} onClick={() => changeUnit(u)}
            className={`min-h-11 flex-1 cursor-pointer rounded-md border-2 border-ink ${u === unit ? 'bg-pink-300' : ''}`}>{u}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col">Starting weight
          <input inputMode="decimal" value={start} onChange={(e) => { setError(null); setStart(e.target.value) }} className={field} />
        </label>
        <label className="flex flex-col">Goal weight
          <input inputMode="decimal" value={target} onChange={(e) => { setError(null); setTarget(e.target.value) }} className={field} />
        </label>
      </div>
      {error && <div role="alert">{error}</div>}
      <div className="flex gap-2">
        {goal && <PixelButton className="flex-1" tone="bg-lilac-100" onClick={onDone}>CANCEL</PixelButton>}
        <PixelButton className="flex-1" tone="bg-mint-100" type="submit" disabled={!startKg || !goalKg}>{goal ? 'SAVE GOAL' : 'START QUEST'}</PixelButton>
      </div>
    </form>
  )
}

/** The weight goal as a world map, with a place to log today's weight. */
export function WeightQuest({ today }: { today: string }) {
  // Null once loaded without a goal; undefined while loading.
  const goal = useLiveQuery(async () => (await db.goals.get('weight')) ?? null, [])
  const latest = useLiveQuery(async () => (await db.weights.orderBy('date').last()) ?? null, [])
  const [editing, setEditing] = useState(false)
  const [weight, setWeight] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (goal === undefined || latest === undefined) return null
  const nowKg = latest?.kg ?? goal?.startKg ?? 0
  const unit = goal?.unit ?? 'kg'
  const typed = readWeight(weight, unit)

  const log = async (event: FormEvent) => {
    event.preventDefault()
    if (!typed) return
    try {
      // One weight a day; saving again replaces it.
      await db.weights.put({ date: today, kg: typed })
      setWeight('')
      setError(null)
    } catch {
      setError('Could not save. Please try again.')
    }
  }

  const left = goal ? Math.round(Math.abs(fromKg(goal.goalKg, unit) - fromKg(nowKg, unit)) * 10) / 10 : 0
  const reached = !!goal && (goal.goalKg < goal.startKg ? fromKg(nowKg, unit) <= fromKg(goal.goalKg, unit) : fromKg(nowKg, unit) >= fromKg(goal.goalKg, unit))

  return (
    <PixelPanel className="flex flex-col gap-2 bg-mint-100 p-2">
      <div className="flex items-center justify-between px-1 leading-none">
        <h2 className="m-0 text-3xl font-normal">WEIGHT QUEST</h2>
        {goal && !editing && <button type="button" className="min-h-9 cursor-pointer underline" onClick={() => setEditing(true)}>Edit goal</button>}
      </div>
      {!goal && <p className="m-0 px-1 leading-tight">Set a goal weight to open your world map.</p>}
      {(!goal || editing) && <GoalForm goal={goal} onDone={() => setEditing(false)} />}
      {goal && !editing && (
        <>
          <WorldMap goal={goal} nowKg={nowKg} />
          <div role="status" className="text-center text-2xl leading-tight">
            {reached ? '★ LEVEL CLEAR! Goal reached ★' : `NOW ${fromKg(nowKg, unit)} ${unit} · ${left} ${unit} TO GO`}
            {latest && latest.date !== today && <div className="text-lg opacity-70">Weight from {latest.date}</div>}
          </div>
          <form className="flex items-center gap-2" onSubmit={(e) => void log(e)}>
            <label className="flex min-w-0 flex-1 items-center gap-2">
              <input aria-label={`Today's weight in ${unit}`} inputMode="decimal" placeholder="Today's weight" value={weight} onChange={(e) => setWeight(e.target.value)} className={field} />
              {unit}
            </label>
            <PixelButton className="shrink-0" tone="bg-cream" type="submit" disabled={!typed}>SAVE</PixelButton>
          </form>
          {error && <div role="alert">{error}</div>}
        </>
      )}
    </PixelPanel>
  )
}
