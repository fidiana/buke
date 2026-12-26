import { z } from 'zod'
import type { Micros } from './nutrients.ts'

export const units = ['g', 'kg', 'oz', 'lb', 'ml', 'l', 'tbsp', 'tsp', 'cup', 'piece', 'slice', 'serving', 'bowl', 'handful', 'unspecified'] as const
export type Unit = (typeof units)[number]

/** What the model extracts from a sentence. It never contains nutrition numbers. */
export const parsedItemSchema = z.object({
  spoken: z.string().describe('The exact words that refer to this food'),
  food: z.string().describe('Plain English database search term without brand or amount, e.g. "tomato ketchup", "banana, raw"'),
  brand: z.string().nullable(),
  quantity: z.number().nullable().describe('Null when no amount was said'),
  unit: z.enum(units),
  size: z.enum(['small', 'medium', 'large']).nullable(),
  assumed: z.array(z.string()).describe('Short notes on anything guessed'),
  /** Calories the person said, copied by the model. Only used to notice a mistake, never logged. */
  saidKcal: z.number().nullable(),
})
export const parseResultSchema = z.object({ items: z.array(parsedItemSchema) })
export type ParsedItem = z.infer<typeof parsedItemSchema>

export type Nutrients = { kcal: number; protein: number; carbs: number; fat: number }

export type Food = {
  id: string
  source: 'usda' | 'off'
  name: string
  brand: string | null
  per100g: Nutrients
  /** Missing on foods saved before micronutrients were collected. */
  micros?: Micros
  /** Household portions from the database, e.g. { label: "1 banana", grams: 126 } */
  servings: { label: string; grams: number }[]
}

export type Status = { parse: boolean; transcribe: boolean; demoFoodKey: boolean }
