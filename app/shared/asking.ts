import { resolvePortion } from './portions.ts'
import type { Food, ParsedItem } from './types.ts'

/** Ask only when the amounts on offer differ by at least this many kcal. */
export const ASK_KCAL = 50
/** Ask about at most this many foods at once; the rest use a usual amount. */
export const MOST_QUESTIONS = 3

/** One answer button: "2 tbsp", "½ cup, cooked". Grams are what it means for this food. */
export type Option = { quantity: number; portion: string; grams: number }

export type Question = {
  options: Option[]
  /** Calories between the smallest and largest answer: how much asking matters. */
  stake: number
  /** False when no amount can be assumed, so the question has to be answered. */
  canAssume: boolean
  /** True when the answers are a count of what was said, so the answer replaces the quantity. */
  counted?: boolean
}

const kcal = (food: Food, grams: number) => (grams * food.per100g.kcal) / 100
const round = (n: number) => Math.round(n * 10) / 10
const notReal = /quantity not specified|guideline/i
const spoonLabel = /\b(tbsp|tablespoons?|tsp|teaspoons?)\b/i

/** "1 cup, cooked" is 1 of "cup, cooked"; "2 tbsp" is 2 of "tbsp". */
function split(label: string): { count: number; portion: string } | null {
  // "1 medium or regular slice" is an ordinary slice.
  const match = label.trim().replace(/\bmedium or regular /i, '').match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
  return match && Number(match[1]) > 0 ? { count: Number(match[1]), portion: match[2] } : null
}

/** The amount the database calls usual, used when nothing was said. */
function usualGrams(food: Food): number | null {
  return (food.servings.find((s) => /quantity not specified|serving/i.test(s.label)) ?? food.servings[0])?.grams ?? null
}

function spoonOptions(item: ParsedItem, food: Food): Option[] {
  const weigh = (quantity: number, unit: 'tsp' | 'tbsp') => resolvePortion({ ...item, quantity, unit }, food).grams ?? 0
  return [
    { quantity: 1, portion: 'tsp', grams: weigh(1, 'tsp') },
    { quantity: 1, portion: 'tbsp', grams: weigh(1, 'tbsp') },
    { quantity: 2, portion: 'tbsp', grams: weigh(2, 'tbsp') },
  ]
}

/** Half, one and two of the database portion closest to the usual amount. */
function aroundUsual(food: Food, usual: number): Option[] {
  const named = food.servings
    .filter((s) => !notReal.test(s.label))
    .map((s) => ({ ...s, parts: split(s.label) }))
    .filter((s) => s.parts !== null)
    .sort((a, b) => Math.abs(a.grams - usual) - Math.abs(b.grams - usual))[0]
  const portion = named?.parts?.portion ?? 'serving'
  const one = named ? named.grams / named.parts!.count : usual
  return [0.5, 1, 2].map((quantity) => ({ quantity, portion, grams: round(quantity * one) }))
}

/** The database's own portions, for an amount like "a bowl" that cannot be weighed. */
function databasePortions(food: Food): Option[] {
  return food.servings
    .filter((s) => !notReal.test(s.label))
    .flatMap((s) => {
      const parts = split(s.label)
      return parts ? [{ quantity: parts.count, portion: parts.portion, grams: round(s.grams) }] : []
    })
    .slice(0, 4)
}

/** "A few" and "several" come back as a guessed number, such as 3, so they are worth asking about. */
export const isFew = (item: ParsedItem) => item.quantity !== null && /\b(a few|several)\b/i.test(item.spoken)

/** Some counts of what was said, each weighing the same: "2 bananas", "3 slices". */
function countOptions(item: ParsedItem, food: Food, each: number, counts: number[]): Option[] {
  // Named by the database's weight, because the person's usual weight may match no portion.
  const listed = (resolvePortion(item, food).grams ?? 0) / (item.quantity ?? 1)
  const parts = food.servings
    .map((s) => ({ grams: s.grams, parts: split(s.label) }))
    .find((s) => s.parts && Math.abs(s.grams / s.parts.count - listed) < 0.5)?.parts
  const unit = item.unit === 'unspecified' ? 'serving' : item.unit
  return counts.map((quantity) => ({ quantity, portion: parts?.portion ?? unit, grams: round(quantity * each) }))
}

/** Whether to ask how much of this food was eaten, and what to offer. Null means do not ask. */
export function questionFor(item: ParsedItem, food: Food): Question | null {
  const weighed = resolvePortion(item, food).grams
  if (item.quantity !== null && weighed !== null) {
    if (!isFew(item)) return null
    const options = countOptions(item, food, weighed / item.quantity, [2, 3, 4])
    const stake = kcal(food, options[2].grams - options[0].grams)
    return stake < ASK_KCAL ? null : { options, stake, canAssume: true }
  }

  if (weighed === null && item.quantity !== null) {
    const options = databasePortions(food)
    return { options, stake: Math.max(0, ...options.map((o) => kcal(food, o.grams))), canAssume: false }
  }

  const usual = usualGrams(food)
  if (usual === null) return { options: [], stake: 0, canAssume: false }

  const tbsp = resolvePortion({ ...item, quantity: 1, unit: 'tbsp' }, food).grams ?? 0
  const spoonSized = food.servings.some((s) => spoonLabel.test(s.label)) && usual <= 2 * tbsp + 0.5
  const options = spoonSized ? spoonOptions(item, food) : aroundUsual(food, usual)
  const grams = options.map((o) => o.grams)
  const stake = kcal(food, Math.max(...grams) - Math.min(...grams))
  // An amount the person gave in grams or ml without a number ("some ml of milk") has nothing to fall back on.
  const canAssume = weighed !== null
  if (canAssume && stake < ASK_KCAL) return null
  return { options, stake, canAssume }
}

const exactUnits = ['g', 'kg', 'oz', 'lb', 'ml', 'l']

/**
 * What to ask when the person said a number of calories that is far from the database's, such as a banana of 10.
 * Null when the two are close, or when the amount was weighed and only the calories can be wrong.
 */
export function saidCaloriesQuestion(item: ParsedItem, food: Food, grams: number): Question | null {
  const said = item.saidKcal
  if (said === null || !(grams > 0)) return null
  const real = kcal(food, grams)
  const near = (n: number) => Math.abs(n - real) < ASK_KCAL || Math.max(n, real) < 1.5 * Math.min(n, real)
  // "Two eggs, 70 calories each" gives 70, so the calories of one count as right too.
  if (near(said) || near(said * (item.quantity ?? 1))) return null
  if (exactUnits.includes(item.unit) && item.assumed.length === 0) return null

  const n = item.quantity
  const usual = usualGrams(food)
  let options: Option[]
  if (n) options = countOptions(item, food, grams / n, n <= 0.5 ? [n, 1, 2] : n < 2 ? [0.5, n, n * 2] : [Math.round(n / 2), n, n * 2])
  else options = questionFor(item, food)?.options ?? aroundUsual(food, usual ?? grams)
  const stake = kcal(food, options[options.length - 1].grams - options[0].grams)
  return { options, stake, canAssume: false, counted: !!n }
}

/**
 * Keeps the questions with the most calories at stake, at most MOST_QUESTIONS of them.
 * Questions that cannot be assumed are always kept, because their food has no amount yet.
 */
export function mostImportant<T extends { question: Question | null }>(items: T[]): T[] {
  const asked = items.filter((i) => i.question !== null)
  const must = asked.filter((i) => !i.question!.canAssume)
  const may = asked
    .filter((i) => i.question!.canAssume)
    .sort((a, b) => b.question!.stake - a.question!.stake)
    .slice(0, Math.max(0, MOST_QUESTIONS - must.length))
  return asked.filter((i) => must.includes(i) || may.includes(i))
}

const fractions: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' }
/** Units written the same for one or many. */
const sameForMany = /^(tsp|tbsp|oz|g|ml|fl|lb|kg)\b/
const plurals: Record<string, string> = { leaf: 'leaves', slice: 'slices', cup: 'cups', piece: 'pieces', serving: 'servings' }

/** What an answer button says: "½ cup, cooked", "2 tbsp", "2 leaves". Amounts only, never calories. */
export function amountLabel(option: Option): string {
  const count = fractions[option.quantity] ?? String(Math.round(option.quantity * 100) / 100)
  if (option.quantity <= 1 || sameForMany.test(option.portion)) return `${count} ${option.portion}`
  const [first, ...rest] = option.portion.split(/(?=[ ,])/)
  const many = plurals[first] ?? (first.endsWith('s') ? first : `${first}s`)
  return `${count} ${[many, ...rest].join('')}`
}
