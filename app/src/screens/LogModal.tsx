import { useCallback, useEffect, useRef, useState } from 'react'
import { aliasKey, buildDraft, gramsOf, isReady, limitQuestions, type Draft } from '../../shared/draft.ts'
import { scale, total } from '../../shared/nutrition.ts'
import { getStatus, parseText, searchFoods, transcribe } from '../api.ts'
import { PixelButton } from '../components/PixelButton.tsx'
import { PixelMic } from '../components/PixelMic.tsx'
import { PixelPanel } from '../components/PixelPanel.tsx'
import { PixelReader } from '../components/PixelReader.tsx'
import { addEntries, db } from '../db.ts'
import { startRecording, type Recording } from '../recorder.ts'
import { ReviewItem } from './ReviewItem.tsx'

type Step = 'starting' | 'listening' | 'working' | 'typing' | 'review'

const quiet = Array<number>(17).fill(1)
const finding = 'Finding your food...'
const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.')

export function LogModal({ date, onClose }: { date: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const recording = useRef<Recording | null>(null)
  /** Cancels whatever is in progress when the user moves on or closes. */
  const job = useRef(new AbortController())
  const [step, setStep] = useState<Step>('starting')
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [levels, setLevels] = useState(quiet)
  const [saving, setSaving] = useState(false)

  const restart = useCallback(() => {
    job.current.abort()
    recording.current?.cancel()
    recording.current = null
    job.current = new AbortController()
    return job.current.signal
  }, [])

  const fail = useCallback((reason: string) => {
    setError(reason)
    setStep('typing')
  }, [])

  const understand = useCallback(async (sentence: string, signal: AbortSignal) => {
    setStep('working')
    setStatus(finding)
    setError(null)
    setText(sentence)
    const { items } = await parseText(sentence, signal)
    if (!items.length) return fail('No food was found in that. Try again.')
    const found: Draft[] = []
    // One at a time, to stay within the food databases' limits.
    for (const item of items) {
      const alias = await db.aliases.get(aliasKey(item))
      try {
        const { foods } = await searchFoods(item.food, item.brand, signal)
        found.push(buildDraft(crypto.randomUUID(), item, foods, alias))
      } catch (reason) {
        if (signal.aborted) return
        found.push(buildDraft(crypto.randomUUID(), item, [], alias, message(reason)))
      }
    }
    if (signal.aborted) return
    setDrafts(limitQuestions(found))
    setOpen(null)
    setStep('review')
  }, [fail])

  const listen = useCallback(async () => {
    const signal = restart()
    const guard = (reason: unknown) => { if (!signal.aborted) fail(message(reason)) }
    setStep('starting')
    setError(null)
    setLevels(quiet)
    try {
      const { transcribe: ready, parse } = await getStatus()
      if (signal.aborted) return
      if (!parse) return fail('Food reading is not set up yet. Add ANTHROPIC_API_KEY to backend/.env and restart.')
      if (!ready) return fail('Voice is not set up yet. Add STT_URL to .env and restart, or type below.')
      const started = await startRecording({
        onLevel: (level) => setLevels((old) => [...old.slice(1), 1 + Math.round(level * 5)]),
        onSilent: () => guard(new Error('I did not hear anything. Try again, or type it.')),
        onDone: async (audio) => {
          if (signal.aborted) return
          setStep('working')
          setStatus('Writing down what you said...')
          try {
            const { text: heard } = await transcribe(audio, signal)
            if (!heard) return fail('I did not catch any words. Try again, or type it.')
            await understand(heard, signal)
          } catch (reason) {
            guard(reason)
          }
        },
      })
      // The user may have closed the window while the browser asked for permission.
      if (signal.aborted) return started.cancel()
      recording.current = started
      setStep('listening')
    } catch (reason) {
      guard(reason)
    }
  }, [restart, fail, understand])

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    void listen()
    return () => {
      restart()
      element?.close()
    }
  }, [listen, restart])

  const submitText = () => {
    const signal = restart()
    understand(text.trim(), signal).catch((reason) => { if (!signal.aborted) fail(message(reason)) })
  }

  const save = async () => {
    setSaving(true)
    try {
      await addEntries(drafts, date, text)
      onClose()
    } catch {
      setSaving(false)
      setError('Could not save. Please try again.')
    }
  }

  // ADD TO DAILY waits until every food has an amount and every question is answered.
  const complete = drafts.length > 0 && drafts.every(isReady)
  const sum = total(drafts.flatMap((d) => { const g = isReady(d) && gramsOf(d); return d.food && g ? [scale(d.food.per100g, g)] : [] }))

  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); onClose() }} aria-label="Log food"
      className="m-auto max-h-[96dvh] w-[min(94vw,26rem)] overflow-y-auto bg-transparent p-0 text-ink backdrop:bg-ink/35">
      <PixelPanel className="flex flex-col gap-3 bg-cream p-3">
        <div className="flex items-center gap-2">
          <span className="w-12" />
          <h2 className="m-0 flex-1 text-center text-4xl font-normal">LOG FOOD</h2>
          <PixelButton aria-label="Close" className="w-12" tone="bg-pink-100" onClick={onClose}>X</PixelButton>
        </div>

        {(step === 'starting' || step === 'listening') && (
          <div className="flex flex-col items-center gap-3 pb-3">
            <div className="text-3xl">SAY WHAT YOU ATE</div>
            <button type="button" aria-label="Stop recording" disabled={step !== 'listening'} onClick={() => recording.current?.stop()} className="cursor-pointer">
              <PixelMic width={288} />
            </button>
            <div className="pixel-notch w-full bg-lilac-500 p-[3px]" aria-hidden="true">
              <div className="pixel-notch flex h-16 items-center justify-center gap-1.5 bg-lilac-100">
                {levels.map((n, i) => <span key={i} className="wave w-1.5" style={{ height: n * 8 }} />)}
              </div>
            </div>
            <div role="status">{step === 'listening' ? 'Listening...' : 'Getting the microphone ready...'}</div>
            <PixelButton className="w-full" disabled={step !== 'listening'} onClick={() => recording.current?.stop()}>STOP</PixelButton>
            <button type="button" className="min-h-11 cursor-pointer underline" onClick={() => { restart(); setStep('typing') }}>Type instead</button>
          </div>
        )}

        {step === 'working' && (
          <div className="flex flex-col items-center gap-3 py-6">
            {status === finding ? <PixelReader width={256} /> : <PixelMic width={192} />}
            <div role="status" className="text-3xl">{status}</div>
          </div>
        )}

        {step === 'typing' && (
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) submitText() }}>
            {error && <div role="alert" className="rounded-md border-2 border-ink bg-butter-100 p-2">{error}</div>}
            <label className="flex flex-col gap-1">
              What did you eat?
              <textarea rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="I ate 2 tablespoons of Heinz ketchup"
                className="w-full rounded-md border-2 border-ink bg-white/60 p-2" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <PixelButton tone="bg-lilac-100" onClick={() => void listen()}>USE MIC</PixelButton>
              <PixelButton tone="bg-mint-100" type="submit" disabled={!text.trim()}>CHECK FOOD</PixelButton>
            </div>
          </form>
        )}

        {step === 'review' && (
          <>
            <PixelPanel edge="bg-mint-500" className="bg-cream p-2 leading-tight">
              <div className="mb-1 flex justify-between">
                <span>TRANSCRIPTION</span>
                <button type="button" className="cursor-pointer underline" onClick={() => { restart(); setError(null); setStep('typing') }}>Edit</button>
              </div>
              {text}
            </PixelPanel>
            <PixelPanel className="bg-cream px-2 py-1">
              <ul className="m-0 list-none p-0">
                {drafts.map((draft) => (
                  <ReviewItem key={draft.id} draft={draft} open={open === draft.id}
                    onToggle={() => setOpen(open === draft.id ? null : draft.id)}
                    onChange={(next) => setDrafts((all) => all.map((d) => (d.id === next.id ? next : d)))}
                    onRemove={() => setDrafts((all) => all.filter((d) => d.id !== draft.id))} />
                ))}
              </ul>
              {!drafts.length && <p className="text-center opacity-70">No foods left.</p>}
            </PixelPanel>
            <PixelPanel className="flex items-baseline justify-between bg-pink-100 px-3 py-1">
              <span className="text-2xl">TOTAL</span>
              <span><span data-testid="total" className="text-4xl">{sum.kcal}</span> kcal</span>
            </PixelPanel>
            {error && <div role="alert">{error}</div>}
            <div className="grid grid-cols-2 gap-2">
              <PixelButton tone="bg-lilac-100" onClick={() => void listen()}>RECORD AGAIN</PixelButton>
              <PixelButton tone="bg-mint-100" disabled={!complete || saving} onClick={() => void save()}>ADD TO DAILY</PixelButton>
            </div>
          </>
        )}
      </PixelPanel>
    </dialog>
  )
}
