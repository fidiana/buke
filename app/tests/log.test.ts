import { describe, expect, it } from 'vitest'
import { answer, buildDraft, limitQuestions } from '../shared/draft.ts'
import type { Entry } from '../src/db.ts'
import {
  dayChoices, dayLabel, entryToFood, nextQuestion, optionsOf, prepare, questionText, recentPicks, resultPick, summary, usualServing,
  weekOf, weightText,
} from '../src/log.ts'
import { banana, item, ketchup, lettuce, oliveOil, pasta } from './fixtures.ts'

const entry = (over: Partial<Entry> = {}): Entry => ({
  id: 'e1', date: '2026-12-26', createdAt: 1, name: 'Banana, raw', foodId: banana.id, source: 'usda', grams: 126,
  per100g: banana.per100g, transcript: '', kcal: 122.2, protein: 0.9, carbs: 28.6, fat: 0.4, ...over,
})

describe('what the pages show', () => {
  it('lists a logged food with its grams', () => {
    expect(entryToFood(entry())).toEqual({ id: 'e1', name: 'Banana, raw', amount: '126 g', calories: 122.2, protein: 0.9, fat: 0.4, carbs: 28.6 })
  })

  it('writes the day the way the header shows it', () => {
    expect(dayLabel('2026-12-26')).toBe('Sat 26 Dec')
  })

  it('offers today and the eight days before it', () => {
    const days = dayChoices('2026-12-26')
    expect(days).toHaveLength(9)
    expect(days[0]).toEqual({ id: '2026-12-26', label: 'Today' })
    expect(days[1]).toEqual({ id: '2026-12-25', label: 'Fri 25' })
    expect(days[8].id).toBe('2026-12-18')
  })

  it('gives the star chart seven days, the chosen day last, with empty days at 0', () => {
    const week = weekOf(new Map([['2026-12-26', 1800], ['2026-12-21', 2100]]), '2026-12-26')
    expect(week.map((d) => d.label)).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
    expect(week.map((d) => d.calories)).toEqual([0, 2100, 0, 0, 0, 0, 1800])
  })

  it('shows the newest weight and the one before it', () => {
    const weights = [{ date: '2026-12-20', kg: 71.4 }, { date: '2026-11-07', kg: 73 }]
    expect(weightText(weights)).toEqual({ now: '71.4 kg', before: '73.0 kg on 7 Nov' })
    expect(weightText([])).toEqual({ now: '–', before: 'No weight yet' })
  })
})

describe('search results', () => {
  it('adds the database usual serving, named when a portion matches it', () => {
    expect(usualServing(oliveOil)).toEqual({ grams: 14, label: '1 tablespoon' })
    expect(usualServing(pasta)).toEqual({ grams: 140, label: '1 cup, cooked' })
    expect(usualServing(banana)).toEqual({ grams: 126, label: '1 banana' })
  })

  it('puts the brand in front when the name lacks it', () => {
    const pick = resultPick(ketchup)
    expect(pick.entry.name).toBe('heinz Tomato Ketchup')
    expect(pick.entry.id).toBe(ketchup.id)
    expect(pick.grams).toBe(17)
  })

  it('lists recent foods newest first, each once, with the amount last eaten', () => {
    const picks = recentPicks([
      entry({ id: 'a', createdAt: 1, grams: 100 }),
      entry({ id: 'b', createdAt: 3, grams: 200 }),
      entry({ id: 'c', createdAt: 2, foodId: lettuce.id, name: 'Lettuce, raw' }),
    ])
    expect(picks.map((p) => [p.entry.name, p.grams])).toEqual([['Banana, raw', 200], ['Lettuce, raw', 126]])
  })
})

describe('one question at a time', () => {
  const some = (food: string) => item({ spoken: `some ${food}`, food, quantity: null, unit: 'unspecified' })
  const drafts = () =>
    prepare(limitQuestions([
      buildDraft('oil', some('olive oil'), [oliveOil]),
      buildDraft('lettuce', some('lettuce, raw'), [lettuce]),
      buildDraft('bananas', item({ spoken: 'a few bananas', quantity: null }), [banana]),
    ]))

  it('asks about the oil first, then the bananas, and not the lettuce', () => {
    const list = drafts()
    const first = nextQuestion(list)
    expect(questionText(list[first])).toBe('How much olive oil?')
    expect(optionsOf(list[first]).map((o) => o.label)).toEqual(['1 tsp', '1 tbsp', '2 tbsp'])

    const answered = list.map((d, i) => (i === first ? answer(d, d.question!.options[1]) : d))
    const second = nextQuestion(answered, first + 1)
    expect(questionText(answered[second])).toBe('How many bananas?')

    const done = answered.map((d, i) => (i === second ? answer(d, d.question!.options[1]) : d))
    expect(nextQuestion(done, second + 1)).toBe(-1)
    expect(summary(done).ready.map((d) => d.id)).toEqual(['oil', 'lettuce', 'bananas'])
  })

  it('asks again about an amount too big for one meal', () => {
    const [fifty] = prepare([buildDraft('b', item({ spoken: '50 bananas', quantity: 50 }), [banana])])
    expect(questionText(fifty)).toBe('“50 bananas” is more than one meal. How many bananas?')
    expect(optionsOf(fifty).map((o) => o.label)).toEqual(['½ banana', '1 banana', '2 bananas'])
    expect(summary([fifty]).ready).toHaveLength(0)
  })

  it('does not remember the weight of 50 bananas after a smaller answer', () => {
    const [fifty] = prepare([buildDraft('b', item({ spoken: '50 bananas', quantity: 50 }), [banana])])
    const two = answer(fifty, fifty.question!.options[2])
    expect(two.grams).toBe('252')
    expect(two.item).toMatchObject({ quantity: null, unit: 'unspecified' })
  })

  it('leaves out foods that were not found, so the summary can name them', () => {
    const missing = buildDraft('x', item({ spoken: 'some zzz' }), [])
    expect(nextQuestion([missing])).toBe(-1)
    expect(summary([missing])).toEqual({ ready: [], missed: ['some zzz'] })
  })
})
