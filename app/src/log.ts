/**
 * Turns Bukë's own data into what the design's components show, and decides which question comes next.
 * Kept apart from App.tsx so it can be tested without a browser.
 */
import { amountLabel, questionFor, saidCaloriesQuestion, type Option } from '../shared/asking.ts'
import { gramsOf, isReady, tooMuch, type Draft } from '../shared/draft.ts'
import { scale } from '../shared/nutrition.ts'
import { resolvePortion } from '../shared/portions.ts'
import type { Food, ParsedItem } from '../shared/types.ts'
import type { AmountOption, DayTotal, FoodEntry } from './buke-ui/types.ts'
import { shiftDay, type Entry, type Logged } from './db.ts'

const grams = (n: number) => `${Math.round(n * 10) / 10} g`

/** A logged food, as the Today and Food pages list it. */
export function entryToFood(entry: Entry): FoodEntry {
  return { id: entry.id, name: entry.name, amount: grams(entry.grams), calories: entry.kcal, protein: entry.protein, fat: entry.fat, carbs: entry.carbs }
}

/** One row in the search: what it shows, and what is saved when it is tapped. */
export type Pick = { entry: FoodEntry; food: Logged; grams: number }

const nameOf = (food: Food) => {
  const hasBrand = !food.brand || food.name.toLowerCase().includes(food.brand.toLowerCase())
  return hasBrand ? food.name : `${food.brand} ${food.name}`
}

/** The amount a search result is added with: the database's usual serving, named when a portion matches it. */
export function usualServing(food: Food): { grams: number; label: string } {
  const usual = resolvePortion({ spoken: '', food: food.name, brand: null, quantity: null, unit: 'unspecified', size: null, assumed: [], saidKcal: null }, food).grams ?? 100
  const named = food.servings.find((s) => Math.abs(s.grams - usual) < 0.5 && /^\d/.test(s.label))
  return { grams: usual, label: named?.label ?? grams(usual) }
}

export function resultPick(food: Food): Pick {
  const serving = usualServing(food)
  const n = scale(food.per100g, serving.grams)
  const logged: Logged = { name: nameOf(food), foodId: food.id, source: food.source, per100g: food.per100g, micros: food.micros }
  return {
    entry: { id: food.id, name: logged.name, amount: serving.label, calories: n.kcal, protein: n.protein, fat: n.fat, carbs: n.carbs },
    food: logged,
    grams: serving.grams,
  }
}

/** Foods eaten lately, newest first, each once, with the amount last logged. */
export function recentPicks(entries: Entry[], limit = 9): Pick[] {
  const seen = new Set<string>()
  const picks: Pick[] = []
  for (const entry of [...entries].sort((a, b) => b.createdAt - a.createdAt)) {
    if (seen.has(entry.foodId)) continue
    seen.add(entry.foodId)
    const { name, foodId, source, per100g, micros } = entry
    picks.push({ entry: { ...entryToFood(entry), id: foodId }, food: { name, foodId, source, per100g, micros }, grams: entry.grams })
    if (picks.length === limit) break
  }
  return picks
}

const asDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "Sat 26 Dec", as the header shows the day. */
export const dayLabel = (day: string) =>
  asDate(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')

/** The days offered when the date is tapped: today and the eight before it. */
export function dayChoices(today: string): AmountOption[] {
  return Array.from({ length: 9 }, (_, i) => {
    const day = shiftDay(today, -i)
    const label = i === 0 ? 'Today' : asDate(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }).replace(',', '')
    return { id: day, label }
  })
}

/** Seven days for the star chart, the chosen day last. */
export function weekOf(calories: Map<string, number>, day: string): DayTotal[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = shiftDay(day, i - 6)
    return { label: asDate(date).toLocaleDateString('en-GB', { weekday: 'short' }), calories: calories.get(date) ?? 0 }
  })
}

/** The newest weight, and the one before it with its day. */
export function weightText(weights: { date: string; kg: number }[]): { now: string; before: string } {
  const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date))
  const now = sorted.at(-1)
  const before = sorted.at(-2)
  const kg = (n: number) => `${n.toFixed(1)} kg`
  if (!now) return { now: '–', before: 'No weight yet' }
  const day = asDate(before?.date ?? now.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return { now: kg(now.kg), before: before ? `${kg(before.kg)} on ${day}` : `Since ${day}` }
}

/**
 * Gets the foods read from a sentence ready for the questions.
 * An amount too big for one meal is asked again like a food with no amount, so it is answered with buttons too.
 * Calories said that are far from the database's are asked about as an amount. The number said is never logged.
 */
export function prepare(drafts: Draft[]): Draft[] {
  return drafts.map((draft) => {
    if (!draft.food) return draft
    if (!tooMuch(draft)) {
      const question = saidCaloriesQuestion(draft.item, draft.food, gramsOf(draft) ?? 0)
      return question ? { ...draft, question, notes: ['other calories'] } : draft
    }
    // The amount said is dropped, or the answer would be remembered as the weight of 50 bananas.
    const item = { ...draft.item, quantity: null, unit: 'unspecified' as const }
    const question = questionFor(item, draft.food) ?? { options: [], stake: 0, canAssume: false }
    return { ...draft, item, grams: '', question: { ...question, canAssume: false }, notes: ['too much'] }
  })
}

/** The next food that has a question with buttons, or -1 when none is left. */
export const nextQuestion = (drafts: Draft[], from = 0) =>
  drafts.findIndex((d, i) => i >= from && d.question !== null && d.question.options.length > 0)

const countable = (options: Option[]) =>
  options.every((o) => o.portion === options[0].portion) && !/^(tsp|tbsp|cup|oz|g|ml|l|fl|serving)\b/.test(options[0].portion)

/** The food in the person's own words: "some olive oil" and "a bowl of pasta" are "olive oil" and "pasta". */
function saidName(draft: Draft): string {
  const name = draft.item.spoken
    .replace(/^.*?\bof\s+/i, '')
    // "rice, about 200 calories" is just "rice".
    .replace(/\s*(,|\(|\b(which|that|with|at|for|about|is)\b|(?=\d)).*?\d+\s*(k?cals?|calories)\b.*$/i, '')
    .replace(/^((some|a|an|the|my|few|several|little|bit|more|\d+)\s+)+/i, '')
    .trim()
  return (name || draft.item.food.split(',')[0]).toLowerCase()
}

/** "How much olive oil?", or "How many bananas?" when the answers are counted. */
export function questionText(draft: Draft): string {
  const options = draft.question?.options ?? []
  const name = saidName(draft)
  const counted = options.length && countable(options) ? amountLabel({ ...options[0], quantity: 2 }).replace(/^2 /, '') : null
  // "How many slices of bread?", but not "How many bananas of banana?".
  const ofWhat = counted && /^(slice|piece|leaf|leaves)/.test(counted) ? ` of ${name}` : ''
  const ask = counted ? `How many ${counted}${ofWhat}?` : `How much ${name}?`
  if (draft.notes.includes('other calories') && draft.food) {
    const real = Math.round((Number(draft.grams) * draft.food.per100g.kcal) / 100)
    return `That is about ${real} calories, not ${draft.item.saidKcal}. ${ask}`
  }
  return draft.notes.includes('too much') ? `“${draft.item.spoken}” is more than one meal. ${ask}` : ask
}

export const optionsOf = (draft: Draft): AmountOption[] =>
  (draft.question?.options ?? []).map((option, i) => ({ id: String(i), label: amountLabel(option) }))

/** Words around a food that do not change which food it is. */
const FILLER = /^(a|an|the|of|with|and|some|like|about|my|i|had|ate|cups?|glass|bowl|slices?|pieces?|spoons?|tablespoons?|teaspoons?|\d+)$/

const wordsIn = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

/** The foods named with a word the speech recognition was not sure of. */
export function unsureFoods(items: ParsedItem[], unsure: string[]): ParsedItem[] {
  const doubtful = new Set(unsure.flatMap(wordsIn).filter((word) => !FILLER.test(word)))
  return items.filter((item) => wordsIn(item.spoken).some((word) => doubtful.has(word)))
}

/** "Did you mean Fage yogurt and ayran?": the foods as they were understood, without the database's details. */
export function unsureText(items: ParsedItem[]): string {
  const names = items.map((item) => [item.brand, item.food.split(',')[0]].filter(Boolean).join(' '))
  const last = names.pop()
  return `Did you mean ${names.length ? `${names.join(', ')} and ${last}` : last}?`
}

/** Runs a job for each item, a few at the same time, and keeps the order. */
export async function severalAtOnce<T, R>(items: T[], job: (item: T) => Promise<R>, most = 4): Promise<R[]> {
  const results: R[] = []
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await job(items[index])
    }
  }
  await Promise.all(Array.from({ length: most }, worker))
  return results
}

/** What is left once every question is answered: what can be saved, and what could not be added. */
export function summary(drafts: Draft[]) {
  const ready = drafts.filter(isReady)
  const missed = drafts.filter((d) => !isReady(d)).map((d) => d.item.spoken)
  return { ready, missed }
}
