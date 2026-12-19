import { total } from '../shared/nutrition.ts'
import type { Nutrients } from '../shared/types.ts'
import { dayKey } from './db.ts'

/** Calories for each day that has food logged. */
export function dailyCalories(entries: (Nutrients & { date: string })[]) {
  const days = new Map<string, Nutrients[]>()
  for (const entry of entries) days.set(entry.date, [...(days.get(entry.date) ?? []), entry])
  return new Map([...days].map(([date, items]) => [date, total(items).kcal]))
}

export const heartHeight = 9

/** How many of the heart's rows are filled. Anything eaten shows, and only a met goal fills it. */
export function heartRows(kcal: number, goal: number) {
  if (kcal <= 0) return 0
  if (kcal >= goal) return heartHeight
  return Math.max(2, Math.min(heartHeight - 1, Math.floor((kcal / goal) * heartHeight)))
}

/** The seven days, Monday first, of the week that holds this day ("2026-11-29"). */
export function weekDays(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  const sinceMonday = (new Date(y, m - 1, d).getDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => dayKey(new Date(y, m - 1, d - sinceMonday + i)))
}
