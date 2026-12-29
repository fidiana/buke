import { useState } from 'react'
import { scale } from '../shared/nutrition.ts'
import type { Nutrients } from '../shared/types.ts'
import { nextGrams } from './amount.ts'

const whole = (n: number) => Math.round(n).toLocaleString('en-US')
const oneDecimal = (n: number) => String(Math.round(n * 10) / 10)

type Props = {
  name: string
  per100g: Nutrients
  /** The amount logged, or the usual serving of a food not added yet. */
  grams: number
  /** What the usual serving is called, such as "1 banana". Left out for a logged food. */
  serving?: string
  /** Already in the log: it can be changed or removed. Otherwise it can be added. */
  logged: boolean
  onSave: (grams: number) => void
  onRemove: () => void
  onClose: () => void
}

/** One food, opened from the notebook or the search: its amount, and what is in that amount. */
export function FoodCard({ name, per100g, grams: start, serving, logged, onSave, onRemove, onClose }: Props) {
  const [grams, setGrams] = useState(start)
  const has = scale(per100g, grams)
  const less = nextGrams(grams, -1, per100g.kcal)
  const more = nextGrams(grams, 1, per100g.kcal)
  const weight = `${oneDecimal(grams)} g`

  return (
    <div className="bk-card bk-food-card" role="dialog" aria-label={name}>
      <button type="button" className="bk-close" aria-label="Close" onClick={onClose}>
        <svg viewBox="0 0 9 9" width="18" height="18" aria-hidden="true" shapeRendering="crispEdges">
          <path d="M1 1h2v1h1v1h1V2h1V1h2v2H7v1H6v1h1v1h1v2H6V7H5V6H4v1H3v1H1V6h1V5h1V4H2V3H1z" />
        </svg>
      </button>
      <p className="bk-card-title">{name}</p>
      {serving && !/^[\d.]+ g$/.test(serving) && <p className="bk-heard">Usual serving: {serving}</p>}

      <div className="bk-goal">
        <span>Amount</span>
        <button type="button" className="bk-step" aria-label="Less" disabled={less === grams} onClick={() => setGrams(less)}>
          <span className="bk-step-box bk-minus" />
        </button>
        <span className="bk-goal-value" aria-live="polite">{weight}</span>
        <button type="button" className="bk-step" aria-label="More" disabled={more === grams} onClick={() => setGrams(more)}>
          <span className="bk-step-box bk-plus" />
        </button>
      </div>
      <div className="bk-stat">
        <span>Calories</span>
        <span className="bk-goal-value">{whole(has.kcal)}</span>
      </div>
      <div className="bk-food-macros">
        {(['protein', 'fat', 'carbs'] as const).map((key) => (
          <div key={key}>
            <span className="bk-goal-value">{oneDecimal(has[key])} g</span>
            <span className="bk-soft">{key[0].toUpperCase() + key.slice(1)}</span>
          </div>
        ))}
      </div>

      <div className="bk-food-actions">
        {logged && (
          <button type="button" className="bk-button bk-button-pink" onClick={onRemove}>
            Remove
          </button>
        )}
        <button type="button" className="bk-button bk-button-lilac" onClick={() => onSave(grams)}>
          {!logged ? 'Add' : grams === start ? 'Done' : 'Save'}
        </button>
      </div>
    </div>
  )
}
