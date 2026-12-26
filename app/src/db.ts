import Dexie, { type EntityTable } from 'dexie'
import { aliasKey, gramsOf, type Alias, type Draft } from '../shared/draft.ts'
import type { Micros } from '../shared/nutrients.ts'
import { scale } from '../shared/nutrition.ts'
import type { Nutrients } from '../shared/types.ts'
import type { Goal } from './quest.ts'

/** Each entry keeps its own copy of the nutrition, so past days never change. */
export type Entry = Nutrients & {
  id: string
  date: string
  createdAt: number
  name: string
  foodId: string
  source: 'usda' | 'off'
  grams: number
  per100g: Nutrients
  /** Per 100 g. Missing until they have been looked up. */
  micros?: Micros
  transcript: string
}

/** Daily targets, changed on the Goals page. Kept in the goals table next to the weight goal. */
export type DailyGoals = { key: 'daily'; calories: number; protein: number; fat: number; carbs: number }

export const db = new Dexie('buke') as Dexie & {
  entries: EntityTable<Entry, 'id'>
  aliases: EntityTable<Alias, 'key'>
  weights: EntityTable<{ date: string; kg: number }, 'date'>
  goals: EntityTable<Goal | DailyGoals, 'key'>
}
db.version(1).stores({ entries: 'id, date', aliases: 'key' })
// Adds the weight goal; the food log is carried over untouched.
db.version(2).stores({ weights: 'date', goals: 'key' })

/** The calendar day on this device, e.g. "2026-11-27". */
export function dayKey(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function shiftDay(day: string, by: number) {
  const [y, m, d] = day.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + by))
}

/** Saves every reviewed food, or none of them. */
export async function addEntries(drafts: Draft[], date: string, transcript: string) {
  const now = Date.now()
  await db.transaction('rw', db.entries, db.aliases, async () => {
    for (const [i, draft] of drafts.entries()) {
      const grams = gramsOf(draft)
      const food = draft.food
      if (!food || !grams) throw new Error('Every food needs a match and an amount')
      const hasBrand = !food.brand || food.name.toLowerCase().includes(food.brand.toLowerCase())
      await db.entries.add({
        id: crypto.randomUUID(),
        date,
        createdAt: now + i,
        name: hasBrand ? food.name : `${food.brand} ${food.name}`,
        foodId: food.id,
        source: food.source,
        grams,
        per100g: food.per100g,
        micros: food.micros,
        transcript,
        ...scale(food.per100g, grams),
      })
      if (draft.changed) {
        const key = aliasKey(draft.item)
        const old = await db.aliases.get(key)
        // Weights such as grams are exact already; only remember vaguer units.
        const exact = ['g', 'kg', 'oz', 'lb', 'ml', 'l'].includes(draft.item.unit)
        const learned = exact ? {} : { [draft.item.unit]: grams / (draft.item.quantity || 1) }
        await db.aliases.put({ key, food, gramsPerUnit: { ...(old?.food.id === food.id ? old.gramsPerUnit : {}), ...learned } })
      }
    }
  })
}

/** Fills in micronutrients for entries saved without them. Their other numbers stay as they were. */
export async function setMicros(found: Record<string, Micros>) {
  await db.entries
    .filter((entry) => !entry.micros && !!found[entry.foodId])
    .modify((entry) => { entry.micros = found[entry.foodId] })
}

export async function setGrams(entry: Entry, grams: number) {
  await db.entries.update(entry.id, { grams, ...scale(entry.per100g, grams) })
}

/** The parts of a food an entry keeps, so a recent food can be added again without a search. */
export type Logged = Pick<Entry, 'name' | 'foodId' | 'source' | 'per100g' | 'micros'>

/** Adds one food from the search. Returns its id, so a second tap can take it out again. */
export async function addFood(food: Logged, grams: number, date: string) {
  const id = crypto.randomUUID()
  await db.entries.add({ ...food, id, date, createdAt: Date.now(), grams, transcript: '', ...scale(food.per100g, grams) })
  return id
}

export const removeEntry = (id: string) => db.entries.delete(id)
