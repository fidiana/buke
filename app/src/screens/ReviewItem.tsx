import { useState } from 'react'
import { amountLabel, questionFor } from '../../shared/asking.ts'
import { answer, gramsOf, portionFor, tooMuch, typedAmount, type Draft } from '../../shared/draft.ts'
import { scale } from '../../shared/nutrition.ts'
import { units, type Unit } from '../../shared/types.ts'
import { searchFoods } from '../api.ts'
import { Icon } from '../components/Icon.tsx'
import { foodIcon } from '../foodIcon.ts'

type Props = { draft: Draft; open: boolean; onToggle: () => void; onChange: (draft: Draft) => void; onRemove: () => void }

const field = 'min-h-11 w-full min-w-0 rounded-md border-2 border-ink bg-white/60 px-2'
/** Units for a typed amount. Grams have their own field. */
const typedUnits = units.filter((u) => u !== 'g' && u !== 'unspecified')
const isTypedUnit = (text: string | undefined): text is Unit => typedUnits.some((u) => u === text)

/** Starts on the unit the question offered or the person said, so "3" is often all there is to type. */
function startingUnit(draft: Draft): Unit {
  const offered = draft.question?.options[0]?.portion
  if (isTypedUnit(offered)) return offered
  return isTypedUnit(draft.item.unit) ? draft.item.unit : 'serving'
}

export function ReviewItem({ draft, open, onToggle, onChange, onRemove }: Props) {
  const [query, setQuery] = useState([draft.item.brand, draft.item.food].filter(Boolean).join(' '))
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [unit, setUnit] = useState<Unit>(() => startingUnit(draft))
  const overLimit = tooMuch(draft)
  // While a question is open no amount or calories are shown, so they do not steer the answer.
  const grams = draft.question || overLimit ? null : gramsOf(draft)
  const kcal = draft.food && grams ? Math.round(scale(draft.food.per100g, grams).kcal) : null
  const problem = !draft.food
    ? (draft.error ?? 'Not found. Tap to search.')
    : overLimit
      ? overLimit
      : draft.question
      ? 'How much did you have?'
      : !grams
        ? 'How much? Tap to enter grams.'
        : null

  const choose = (id: string, foods = draft.foods) => {
    const food = foods.find((f) => f.id === id) ?? null
    // Recalculate the weight, because each food has its own portion sizes.
    const portion = food && portionFor(draft.item, food)
    const question = food && questionFor(draft.item, food)
    onChange({ ...draft, foods, food, grams: portion?.grams ? String(portion.grams) : draft.grams, notes: portion?.note ? [portion.note] : [], question, changed: true, error: null })
  }

  const applyAmount = () => {
    const next = typedAmount(draft, Number(amount.replace(',', '.')), unit)
    setMessage(next ? null : `Cannot weigh ${unit} of this food. Enter grams instead.`)
    if (next) onChange(next)
  }

  const search = async () => {
    setSearching(true)
    setMessage(null)
    try {
      const { foods } = await searchFoods(query.trim(), null, AbortSignal.timeout(20_000))
      if (foods.length) choose(foods[0].id, foods)
      else setMessage('Nothing found. Try other words.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Search failed.')
    } finally {
      setSearching(false)
    }
  }

  return (
    <li className="border-b-2 border-pink-100 py-1 last:border-0">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-12 w-full cursor-pointer items-center gap-3 text-left">
        <Icon name={foodIcon(draft.food?.name ?? draft.item.food)} size={30} />
        <span className="min-w-0 flex-1 leading-none">
          <span className="block">{draft.food?.name ?? draft.item.spoken}{grams ? ` (${grams} g)` : ''}</span>
          {draft.food?.brand && <span className="block text-lg opacity-70">{draft.food.brand}</span>}
          {problem ? <span className="block text-lg text-[#a3123f]">{problem}</span> : draft.notes.map((n) => <span key={n} className="block text-lg opacity-70">{n}</span>)}
        </span>
        <span className="shrink-0"><span className="text-2xl">{kcal ?? '?'}</span> kcal</span>
      </button>
      {draft.question && (
        <div role="group" aria-label={`How much: ${draft.item.spoken}`} className="flex flex-wrap gap-2 pb-2">
          {draft.question.options.map((option, i) => (
            <button key={i} type="button" onClick={() => onChange(answer(draft, option))} className="min-h-11 cursor-pointer rounded-md border-2 border-ink bg-mint-100 px-3">
              {amountLabel(option)}
            </button>
          ))}
          {/* Other opens the fields below: grams, or a number and a unit. Either answers the question. */}
          <button type="button" aria-expanded={open} onClick={() => { if (!open) onToggle() }} className="min-h-11 cursor-pointer rounded-md border-2 border-ink bg-pink-100 px-3">
            Other
          </button>
        </div>
      )}
      {open && (
        <div className="flex flex-col gap-2 pb-2">
          <div className="text-lg">You said: "{draft.item.spoken}"</div>
          {draft.food && (
            <>
              <label className="flex items-center gap-2">
                <span className="w-16">Grams</span>
                <input inputMode="decimal" value={draft.grams} onChange={(e) => onChange({ ...draft, grams: e.target.value, notes: [], question: null, changed: true })} className={field} />
              </label>
              <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (amount.trim()) applyAmount() }}>
                <span className="w-16 shrink-0">Or</span>
                <input aria-label="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="3" className={`${field} w-20 flex-none`} />
                <select aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value as Unit)} className={field}>
                  {typedUnits.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
                <button type="submit" className="min-h-11 shrink-0 cursor-pointer rounded-md border-2 border-ink bg-mint-100 px-3">Use</button>
              </form>
              <label className="flex items-center gap-2">
                <span className="w-16">Food</span>
                <select aria-label="Food" value={draft.food.id} onChange={(e) => choose(e.target.value)} className={field}>
                  {draft.foods.map((f) => (
                    <option key={f.id} value={f.id}>{[f.brand, f.name].filter(Boolean).join(' - ')} ({Math.round(f.per100g.kcal)} kcal/100 g)</option>
                  ))}
                </select>
              </label>
              <div className="text-lg opacity-70">Data from {draft.food.source === 'usda' ? 'USDA FoodData Central' : 'Open Food Facts'}</div>
            </>
          )}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (query.trim()) void search() }}>
            <input aria-label="Search for a different food" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={120} className={field} />
            <button type="submit" disabled={searching} className="min-h-11 cursor-pointer rounded-md border-2 border-ink bg-pink-100 px-3">{searching ? '...' : 'Search'}</button>
          </form>
          {message && <div role="alert">{message}</div>}
          <button type="button" onClick={onRemove} className="min-h-11 cursor-pointer rounded-md border-2 border-ink bg-pink-100">Remove</button>
        </div>
      )}
    </li>
  )
}
