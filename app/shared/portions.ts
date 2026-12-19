import type { Food, ParsedItem, Unit } from './types.ts'

export type Portion = { grams: number | null; note: string | null }

const mass: Partial<Record<Unit, number>> = { g: 1, kg: 1000, oz: 28.35, lb: 453.6 }
/** Volume units in teaspoons. */
const spoons: Partial<Record<Unit, number>> = { tsp: 1, tbsp: 3, cup: 48 }
const mlPerTsp = 4.93

const volumeWords: [Unit, RegExp][] = [
  ['tbsp', /\b(tbsp|tbs|tablespoons?)\b/i],
  ['tsp', /\b(tsp|teaspoons?)\b/i],
  ['cup', /\bcups?\b/i],
]

/** Fallback grams per tablespoon, used only when the database has no volume portion. */
const tbspGrams: [RegExp, number][] = [
  [/peanut butter|almond butter|tahini/i, 16],
  [/butter|margarine/i, 14.2],
  [/oil/i, 13.6],
  [/ketchup|catsup/i, 17],
  [/mayo/i, 14],
  [/honey|syrup/i, 21],
  [/sugar/i, 12.5],
  [/flour|cocoa/i, 8],
  [/oat/i, 5],
  [/milk|water|juice|vinegar/i, 15],
]

const round = (n: number) => Math.round(n * 10) / 10

/** "2 tbsp (34 g)" has a count of 2; "1/2 cup" has 0.5; no number means 1. */
function leadingCount(label: string): number {
  const match = label.trim().match(/^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?/)
  if (!match) return 1
  return match[2] ? Number(match[1]) / Number(match[2]) : Number(match[1]) || 1
}

function volumeGrams(unit: Unit, food: Food, term: string): { each: number; note: string | null } {
  const wanted = spoons[unit]!
  // The same unit first, preferring the plainest label ("1 cup" over "1 cup, mashed").
  const found = food.servings
    .flatMap((s) => volumeWords.filter(([, re]) => re.test(s.label)).map(([u]) => ({ ...s, unit: u })))
    .sort((a, b) => Number(b.unit === unit) - Number(a.unit === unit) || a.label.length - b.label.length)[0]
  if (found) {
    const perTsp = found.grams / leadingCount(found.label) / spoons[found.unit]!
    return { each: perTsp * wanted, note: null }
  }
  const table = tbspGrams.find(([re]) => re.test(`${term} ${food.name}`))
  return { each: ((table?.[1] ?? 15) / 3) * wanted, note: `Estimated weight per ${unit}` }
}

function countedServing(item: ParsedItem, food: Food): { grams: number; label: string } | null {
  const usable = food.servings.filter((s) => !/quantity not specified/i.test(s.label))
  const find = (re: RegExp) => usable.find((s) => re.test(s.label))
  if (item.unit === 'slice') {
    // An ordinary slice unless a size was said; databases often list "thin" first.
    const sized = item.size && find(new RegExp(`\\b${item.size}\\b.*\\bslices?\\b`, 'i'))
    return sized || find(/\b(medium|regular)\b.*\bslices?\b/i) || find(/^1 slice\b/i) || find(/\bslices?\b/i) || null
  }
  if (item.unit === 'bowl') return find(/\bbowl\b/i) ?? null
  if (item.unit === 'handful') return find(/\bhandful\b/i) ?? null
  if (item.unit === 'serving') return find(/\bserving\b/i) ?? food.servings[0] ?? null

  const whole = usable.filter((s) => !/\b(cups?|slices?|inch|tbsp|tablespoons?|tsp|teaspoons?|oz|ml|cubic)\b/i.test(s.label))
  if (item.size) {
    const sized = whole.find((s) => new RegExp(`\\b${item.size}\\b`, 'i').test(s.label))
    if (sized) return sized
  }
  const words = item.food.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2)
  return (
    whole.find((s) => words.some((w) => s.label.toLowerCase().includes(w.replace(/s$/, '')))) ??
    whole.find((s) => /\b(medium|piece|item|whole|each)\b/i.test(s.label)) ??
    whole[0] ??
    null
  )
}

/** Turns a spoken amount into grams for one food. `grams: null` means the user has to say. */
export function resolvePortion(item: ParsedItem, food: Food): Portion {
  const quantity = item.quantity ?? 1
  const { unit } = item

  if (unit !== 'unspecified' && mass[unit]) {
    return item.quantity === null ? { grams: null, note: null } : { grams: round(quantity * mass[unit]), note: null }
  }
  if (unit === 'ml' || unit === 'l') {
    if (item.quantity === null) return { grams: null, note: null }
    return { grams: round(quantity * (unit === 'l' ? 1000 : 1)), note: 'Counted 1 ml as 1 g' }
  }
  if (spoons[unit]) {
    const { each, note } = volumeGrams(unit, food, item.food)
    return { grams: round(quantity * each), note }
  }
  if (unit === 'unspecified' && item.quantity === null) {
    const usual = food.servings.find((s) => /quantity not specified|serving/i.test(s.label)) ?? food.servings[0]
    return usual ? { grams: round(usual.grams), note: 'No amount said, used one usual serving' } : { grams: null, note: null }
  }
  const serving = countedServing(item, food)
  if (!serving) return { grams: null, note: null }
  return { grams: round((quantity * serving.grams) / leadingCount(serving.label)), note: `Used "${serving.label}" = ${serving.grams} g` }
}

export { mlPerTsp }
