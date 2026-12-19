/** The weight goal. Weights are stored in kilograms and shown in the chosen unit. */
export type Unit = 'kg' | 'lb'
export type Goal = { key: 'weight'; unit: Unit; startKg: number; goalKg: number }

const perKg = { kg: 1, lb: 2.2046226218 }
export const fromKg = (kg: number, unit: Unit) => Math.round(kg * perKg[unit] * 10) / 10
export const toKg = (value: number, unit: Unit) => value / perKg[unit]

/** Reads a typed weight. Null when it is not a believable body weight. */
export function readWeight(text: string, unit: Unit): number | null {
  const kg = toKg(Number(text.trim().replace(',', '.')), unit)
  return kg >= 20 && kg <= 400 ? kg : null
}

/** How far along the way from start to goal, from 0 to 1. Works for losing and for gaining. */
export function questProgress(startKg: number, goalKg: number, nowKg: number) {
  if (startKg === goalKg) return 1
  return Math.max(0, Math.min(1, (nowKg - startKg) / (goalKg - startKg)))
}

/** The point a share of the way along a path whose stops are equally important. */
export function alongPath(stops: [number, number][], share: number): [number, number] {
  const at = share * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(at))
  const [ax, ay] = stops[i]
  const [bx, by] = stops[i + 1]
  return [ax + (bx - ax) * (at - i), ay + (by - ay) * (at - i)]
}
