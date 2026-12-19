import { describe, expect, it } from 'vitest'
import { alongPath, questProgress, readWeight, toKg } from '../src/quest.ts'
import { dailyCalories, heartRows, weekDays } from '../src/scores.ts'
import { buildDraft, gramsOf } from '../shared/draft.ts'
import { total } from '../shared/nutrition.ts'
import { resolvePortion } from '../shared/portions.ts'
import { banana, item, ketchup } from './fixtures.ts'

describe('resolvePortion', () => {
  it('uses spoken weights directly', () => {
    expect(resolvePortion(item({ quantity: 60, unit: 'g' }), banana).grams).toBe(60)
    expect(resolvePortion(item({ quantity: 2, unit: 'oz' }), banana).grams).toBe(56.7)
  })
  it('estimates a tablespoon of ketchup when the database only has a plain serving', () => {
    const portion = resolvePortion(item({ food: 'tomato ketchup', quantity: 2, unit: 'tbsp' }), ketchup)
    expect(portion.grams).toBe(34)
    expect(portion.note).toMatch(/Estimated/)
  })
  it('prefers a volume portion from the database', () => {
    expect(resolvePortion(item({ quantity: 0.5, unit: 'cup' }), banana).grams).toBe(75)
    const labelled = { ...ketchup, servings: [{ label: '1 serving (2 tbsp)', grams: 34 }, { label: '2 tbsp', grams: 36 }] }
    expect(resolvePortion(item({ food: 'tomato ketchup', quantity: 1, unit: 'tbsp' }), labelled).grams).toBe(18)
  })
  it('counts pieces and respects size', () => {
    expect(resolvePortion(item({ quantity: 1, unit: 'piece' }), banana).grams).toBe(126)
    expect(resolvePortion(item({ quantity: 2, unit: 'piece', size: 'small' }), banana).grams).toBe(202)
  })
  it('takes an ordinary slice, not the thin one listed first', () => {
    const bread = { ...banana, servings: [{ label: '1 small or thin/very thin slice', grams: 24 }, { label: '1 medium or regular slice', grams: 29 }] }
    expect(resolvePortion(item({ quantity: 2, unit: 'slice' }), bread).grams).toBe(58)
    expect(resolvePortion(item({ quantity: 1, unit: 'slice', size: 'small' }), bread).grams).toBe(24)
  })
  it('asks when it cannot know', () => {
    expect(resolvePortion(item({ quantity: 2, unit: 'slice' }), ketchup).grams).toBeNull()
    expect(resolvePortion(item({ quantity: null, unit: 'g' }), banana).grams).toBeNull()
  })
  it('uses a usual serving when no amount was said', () => {
    expect(resolvePortion(item({ quantity: null, unit: 'unspecified' }), banana).grams).toBe(126)
  })
})

describe('drafts', () => {
  it('applies a remembered amount', () => {
    const spoken = item({ quantity: 2, unit: 'piece' })
    const draft = buildDraft('1', spoken, [ketchup, banana], { key: '', food: banana, gramsPerUnit: { piece: 100 } })
    expect(draft.food?.id).toBe(banana.id)
    expect(draft.grams).toBe('200')
  })
  it('warns when the brand was not found', () => {
    const draft = buildDraft('1', item({ brand: 'Heinz' }), [banana])
    expect(draft.notes.join()).toMatch(/No Heinz match/)
  })
  it('rejects empty, negative and absurd amounts', () => {
    const draft = buildDraft('1', item({ quantity: 1, unit: 'piece' }), [banana])
    for (const grams of ['', '-5', 'abc', '90000']) expect(gramsOf({ ...draft, grams })).toBeNull()
    expect(gramsOf({ ...draft, grams: '12,5' })).toBe(12.5)
  })
})

it('totals the rounded rows', () => {
  const row = { kcal: 10.4, protein: 0, carbs: 0, fat: 0 }
  expect(total([row, row, row]).kcal).toBe(30)
})

describe('heart calendar', () => {
  const food = (date: string, kcal: number) => ({ date, kcal, protein: 0, carbs: 0, fat: 0 })
  it('adds up each day', () => {
    const days = dailyCalories([food('2026-11-28', 100.4), food('2026-11-29', 50), food('2026-11-28', 200.4)])
    expect(Object.fromEntries(days)).toEqual({ '2026-11-28': 300, '2026-11-29': 50 })
  })
  it('fills a heart only when the goal is met', () => {
    expect([0, 10, 1000, 1999, 2000, 3000].map((kcal) => heartRows(kcal, 2000))).toEqual([0, 2, 4, 8, 9, 9])
  })
  it('lists a week from Monday, across months and years', () => {
    // 29 November 2026 is a Sunday.
    expect(weekDays('2026-11-29')).toEqual(['23', '24', '25', '26', '27', '28', '29'].map((d) => `2026-11-${d}`))
    expect(weekDays('2027-01-01')[0]).toBe('2026-12-28')
  })
})

describe('weight quest', () => {
  it('measures the way for losing and for gaining', () => {
    expect(questProgress(80, 70, 75)).toBe(0.5)
    expect(questProgress(60, 70, 62.5)).toBe(0.25)
    expect(questProgress(80, 70, 85)).toBe(0)
    expect(questProgress(80, 70, 68)).toBe(1)
  })
  it('reads typed weights in either unit', () => {
    expect(readWeight('72,5', 'kg')).toBe(72.5)
    expect(readWeight('160', 'lb')).toBeCloseTo(toKg(160, 'lb'))
    expect(['', 'abc', '5', '900'].map((t) => readWeight(t, 'kg'))).toEqual([null, null, null, null])
  })
  it('places the character along the path', () => {
    const stops: [number, number][] = [[0, 0], [10, 0], [10, 10]]
    expect([0, 0.25, 0.5, 1].map((share) => alongPath(stops, share))).toEqual([[0, 0], [5, 0], [10, 0], [10, 10]])
  })
})
