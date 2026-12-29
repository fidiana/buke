import { MOST_GRAMS, MOST_KCAL } from '../shared/draft.ts'

/** Small amounts change by a gram, big ones by more, so any amount is a few taps away. */
const stepFor = (grams: number) => (grams < 20 ? 1 : grams < 100 ? 5 : grams < 300 ? 10 : 25)

/** The amount after a tap on + or -, on round numbers: 126 g goes to 130 or 120. Stays the same at the limits. */
export function nextGrams(grams: number, direction: 1 | -1, kcalPer100g: number): number {
  // Just under the amount when going down, so 20 g goes to 19 and not to 15.
  const step = stepFor(direction === 1 ? grams : grams - 0.01)
  const next = direction === 1 ? (Math.floor(grams / step + 1e-9) + 1) * step : (Math.ceil(grams / step - 1e-9) - 1) * step
  if (next < 1) return grams
  if (direction === 1 && (next > MOST_GRAMS || (next * kcalPer100g) / 100 > MOST_KCAL)) return grams
  return next
}
