import { isFew, mostImportant, questionFor, type Option, type Question } from './asking.ts'
import { resolvePortion } from './portions.ts'
import type { Food, ParsedItem, Unit } from './types.ts'

/** A past correction: which food this phrase means, and how much one unit weighs. */
export type Alias = { key: string; food: Food; gramsPerUnit: Partial<Record<Unit, number>> }

export type Draft = {
  id: string
  item: ParsedItem
  foods: Food[]
  food: Food | null
  /** Text so the field can be empty while the user types. */
  grams: string
  notes: string[]
  /** How much was eaten, still to be answered. Null when the amount is known or a usual one is fine. */
  question: Question | null
  changed: boolean
  error: string | null
}

export const aliasKey = (item: ParsedItem) => `${item.brand ?? ''}|${item.food}`.trim().toLowerCase()

const usualOf = (item: ParsedItem, food: Food, alias?: Alias) => (alias?.food.id === food.id ? alias.gramsPerUnit[item.unit] : undefined)

export function portionFor(item: ParsedItem, food: Food, alias?: Alias) {
  const usual = usualOf(item, food, alias)
  if (usual) return { grams: Math.round(usual * (item.quantity ?? 1) * 10) / 10, note: 'Used your usual amount' }
  return resolvePortion(item, food)
}

export function buildDraft(id: string, item: ParsedItem, results: Food[], alias?: Alias, error: string | null = null): Draft {
  const foods = alias ? [alias.food, ...results.filter((f) => f.id !== alias.food.id)] : results
  const food = foods[0] ?? null
  const portion = food ? portionFor(item, food, alias) : null
  const notes = [...item.assumed]
  if (portion?.note) notes.push(portion.note)
  // "Coca Cola" and "coca-cola" are the same brand.
  const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  if (food && item.brand && !alias && !plain(`${food.brand} ${food.name}`).includes(plain(item.brand))) {
    notes.push(`No ${item.brand} match found, check this food`)
  }
  // Someone who already answered for this food is not asked again: their usual amount is used.
  // "A few" is still asked, because what is remembered is the weight of one, not how many.
  const question = food && (isFew(item) || !usualOf(item, food, alias)) ? questionFor(item, food) : null
  return { id, item, foods, food, grams: portion?.grams ? String(portion.grams) : '', notes, question, changed: false, error }
}

/** More than this for one food is not one meal: "50 bananas" is 6.3 kg. */
export const MOST_GRAMS = 5000
/** A whole large pizza is about 2,300 kcal; a litre of olive oil is about 8,000. */
export const MOST_KCAL = 3000

const typedGrams = (draft: Draft) => Number(draft.grams.replace(',', '.'))

export function gramsOf(draft: Draft): number | null {
  const grams = typedGrams(draft)
  return draft.food && grams > 0 && grams <= MOST_GRAMS ? grams : null
}

const weight = (grams: number) => (grams >= 1000 ? `${Math.round(grams / 100) / 10} kg` : `${Math.round(grams)} g`)

/** Why this amount cannot be right for one meal, or null when it can. */
export function tooMuch(draft: Draft): string | null {
  const grams = typedGrams(draft)
  if (!draft.food || !(grams > 0)) return null
  const kcal = Math.round((grams * draft.food.per100g.kcal) / 100)
  if (grams <= MOST_GRAMS && kcal <= MOST_KCAL) return null
  // The spoken words only describe the amount until someone changes it.
  const what = draft.changed ? 'That' : `"${draft.item.spoken}"`
  if (grams > 100_000) return `${what} is far more than one meal. Check the amount.`
  return `${what} is ${weight(grams)} and ${kcal} kcal, more than one meal. Check the amount.`
}

/** A tapped answer: its grams become the amount, and saving remembers it as the usual one. */
export function answer(draft: Draft, option: Option): Draft {
  // When the answer is a count, keep the one that was picked, so the remembered weight of one stays right.
  const item = isFew(draft.item) || draft.question?.counted ? { ...draft.item, quantity: option.quantity } : draft.item
  return { ...draft, item, grams: String(option.grams), notes: [], question: null, changed: true }
}

/** Asks only about the foods that matter most; the others keep their usual amount. */
export function limitQuestions(drafts: Draft[]): Draft[] {
  const kept = mostImportant(drafts)
  return drafts.map((d) => (d.question && !kept.includes(d) ? { ...d, question: null } : d))
}

/** Ready to save: a food, an amount that could be one meal, and no question left. */
export const isReady = (draft: Draft) => gramsOf(draft) !== null && draft.question === null && tooMuch(draft) === null

/** "3 tbsp" typed under Other. Null when that unit cannot be weighed for this food, such as slices of oil. */
export function typedAmount(draft: Draft, quantity: number, unit: Unit): Draft | null {
  if (!draft.food || !(quantity > 0)) return null
  const grams = resolvePortion({ ...draft.item, quantity, unit }, draft.food).grams
  // Too much is still returned, so the row can say why instead of "cannot weigh".
  if (!grams) return null
  return { ...draft, grams: String(grams), notes: [`You entered ${quantity} ${unit}`], question: null, changed: true }
}
