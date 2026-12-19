import type { Nutrients } from './types.ts'

export const zero: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0 }

export function scale(per100g: Nutrients, grams: number): Nutrients {
  const f = grams / 100
  return { kcal: per100g.kcal * f, protein: per100g.protein * f, carbs: per100g.carbs * f, fat: per100g.fat * f }
}

/** Sums the rounded per-item calories, so the total always matches the rows shown. */
export function total(items: Nutrients[]): Nutrients {
  return items.reduce(
    (sum, n) => ({ kcal: sum.kcal + Math.round(n.kcal), protein: sum.protein + n.protein, carbs: sum.carbs + n.carbs, fat: sum.fat + n.fat }),
    zero,
  )
}
