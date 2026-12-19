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
  changed: boolean
  error: string | null
}

export const aliasKey = (item: ParsedItem) => `${item.brand ?? ''}|${item.food}`.trim().toLowerCase()

export function portionFor(item: ParsedItem, food: Food, alias?: Alias) {
  const usual = alias?.food.id === food.id ? alias.gramsPerUnit[item.unit] : undefined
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
  return { id, item, foods, food, grams: portion?.grams ? String(portion.grams) : '', notes, changed: false, error }
}

export function gramsOf(draft: Draft): number | null {
  const grams = Number(draft.grams.replace(',', '.'))
  return draft.food && grams > 0 && grams <= 5000 ? grams : null
}
