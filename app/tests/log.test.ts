import { describe, expect, it } from 'vitest'
import { answer, buildDraft, gramsOf, limitQuestions } from '../shared/draft.ts'
import { nextGrams } from '../src/amount.ts'
import type { Entry } from '../src/db.ts'
import {
  dayChoices, dayLabel, entryToFood, nextQuestion, optionsOf, prepare, questionText, recentPicks, resultPick, severalAtOnce, summary,
  unsureFoods, unsureText, usualServing, weekOf, weightText,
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

  it('asks about "a few", which Claude counts as 3', () => {
    const few = item({ spoken: 'a few bananas', quantity: 3 })
    const draft = buildDraft('b', few, [banana])
    expect(questionText(draft)).toBe('How many bananas?')
    expect(optionsOf(draft).map((o) => o.label)).toEqual(['2 bananas', '3 bananas', '4 bananas'])
    // A remembered banana weight does not answer how many.
    const alias = { key: '|banana, raw', food: banana, gramsPerUnit: { piece: 126 } }
    expect(buildDraft('b', few, [banana], alias).question).not.toBeNull()
    expect(buildDraft('b', item({ spoken: '3 bananas', quantity: 3 }), [banana]).question).toBeNull()
  })

  it('never remembers a wrong weight for one banana', () => {
    // Saving remembers grams / quantity for the unit that was said.
    const few = buildDraft('b', item({ spoken: 'a few bananas', quantity: 3 }), [banana])
    const four = answer(few, few.question!.options[2])
    expect(gramsOf(four)! / four.item.quantity!).toBe(126)
  })

  it('does not remember the weight of 50 bananas after a smaller answer', () => {
    const [fifty] = prepare([buildDraft('b', item({ spoken: '50 bananas', quantity: 50 }), [banana])])
    const two = answer(fifty, fifty.question!.options[2])
    expect(two.grams).toBe('252')
    expect(two.item).toMatchObject({ quantity: null, unit: 'unspecified' })
  })

  it('asks in the words that were said, not the database name', () => {
    const usda = { ...oliveOil, name: 'Oil, olive, salad or cooking' }
    expect(questionText(buildDraft('o', some('olive oil'), [usda]))).toBe('How much olive oil?')
    const bowl = item({ spoken: 'a bowl of pasta', food: 'pasta, cooked', unit: 'bowl' })
    expect(questionText(buildDraft('p', bowl, [pasta]))).toBe('How much pasta?')
  })

  it('asks how many slices of bread', () => {
    const bread = { ...banana, name: 'Bread, white', per100g: { ...banana.per100g, kcal: 270 }, servings: [{ label: '1 medium or regular slice', grams: 28 }] }
    const draft = buildDraft('b', some('bread'), [bread])
    expect(questionText(draft)).toBe('How many slices of bread?')
    expect(optionsOf(draft).map((o) => o.label)).toEqual(['½ slice', '1 slice', '2 slices'])
  })

  it('leaves out foods that were not found, so the summary can name them', () => {
    const missing = buildDraft('x', item({ spoken: 'some zzz' }), [])
    expect(nextQuestion([missing])).toBe(-1)
    expect(summary([missing])).toEqual({ ready: [], missed: ['some zzz'] })
  })
})

describe('calories the person said', () => {
  const read = (over: Parameters<typeof item>[0], food = banana, alias?: Parameters<typeof buildDraft>[3]) =>
    prepare([buildDraft('x', item(over), [food], alias)])[0]

  it('asks how much when a banana is said to be 10 calories', () => {
    const draft = read({ spoken: 'a banana which is 10 calories', saidKcal: 10 })
    expect(questionText(draft)).toBe('That is about 122 calories, not 10. How many bananas?')
    expect(optionsOf(draft).map((o) => o.label)).toEqual(['½ banana', '1 banana', '2 bananas'])
    expect(summary([draft]).ready).toHaveLength(0)
  })

  it('logs the amount that was picked, and remembers the right weight for one', () => {
    const draft = read({ saidKcal: 10 })
    const half = answer(draft, draft.question!.options[0])
    expect(gramsOf(half)).toBe(63)
    expect(gramsOf(half)! / half.item.quantity!).toBe(126)
    expect(summary([half]).ready).toHaveLength(1)
  })

  it('offers the count that was said among the answers', () => {
    const draft = read({ spoken: '3 bananas', quantity: 3, saidKcal: 50 })
    expect(optionsOf(draft).map((o) => o.label)).toEqual(['2 bananas', '3 bananas', '6 bananas'])
  })

  it('does not ask when the number is close, or right for each one', () => {
    expect(read({ saidKcal: 105 }).question).toBeNull()
    expect(read({ saidKcal: 170 }).question).toBeNull()
    expect(read({ quantity: 3, saidKcal: 120 }).question).toBeNull()
    expect(read({}).question).toBeNull()
  })

  it('does not ask about an amount that was weighed', () => {
    expect(read({ spoken: '200 g of banana', quantity: 200, unit: 'g', saidKcal: 10 }).question).toBeNull()
  })

  it('asks with no amount said too, without the calories in the name', () => {
    const some = { spoken: 'some rice, about 900 calories', food: 'rice', quantity: null, unit: 'unspecified' as const, saidKcal: 900 }
    expect(questionText(read(some, pasta))).toBe('That is about 220 calories, not 900. How much rice?')
    expect(questionText(read({ ...some, spoken: '900 calories of rice' }, pasta))).toMatch(/How much rice\?$/)
  })

  it('keeps the usual weight of someone who corrected it before', () => {
    const alias = { key: '|banana, raw', food: banana, gramsPerUnit: { piece: 110 } }
    const draft = read({ saidKcal: 10 }, banana, alias)
    expect(draft.question!.options.map((o) => o.grams)).toEqual([55, 110, 220])
    expect(optionsOf(draft)[1].label).toBe('1 banana')
  })
})

describe('changing an amount', () => {
  it('moves to round numbers, in bigger steps for bigger amounts', () => {
    expect([nextGrams(126, 1, 97), nextGrams(126, -1, 97)]).toEqual([130, 120])
    expect([nextGrams(14, 1, 900), nextGrams(20, -1, 900), nextGrams(4.7, -1, 900)]).toEqual([15, 19, 4])
    expect(nextGrams(300, 1, 97)).toBe(325)
  })

  it('stops at one gram and at more than one meal', () => {
    expect(nextGrams(1, -1, 97)).toBe(1)
    expect(nextGrams(325, 1, 900)).toBe(325)
    expect(nextGrams(5000, 1, 20)).toBe(5000)
  })
})

describe('words that may be misheard', () => {
  const skyr = item({ spoken: 'a cup of skier', food: 'skyr, plain' })
  const fage = item({ spoken: 'some fahi yogurt', food: 'yogurt, greek, plain', brand: 'Fage' })
  const eggs = item({ spoken: '3 eggs', food: 'egg, whole, boiled' })

  it('asks only about foods named with an unsure word', () => {
    expect(unsureFoods([skyr, eggs], ['skier'])).toEqual([skyr])
    expect(unsureFoods([skyr, eggs], ['breakfast'])).toEqual([])
  })

  it('does not ask because of small words and numbers', () => {
    expect(unsureFoods([skyr, eggs], ['a', 'of', 'cup', '3'])).toEqual([])
  })

  it('names the foods as they were understood', () => {
    expect(unsureText([skyr])).toBe('Did you mean skyr?')
    expect(unsureText([fage, skyr])).toBe('Did you mean Fage yogurt and skyr?')
    expect(unsureText([eggs, fage, skyr])).toBe('Did you mean egg, Fage yogurt and skyr?')
  })
})

describe('severalAtOnce', () => {
  it('keeps the order and never runs more than allowed', async () => {
    let running = 0
    let highest = 0
    const results = await severalAtOnce([30, 5, 20, 1, 10], async (ms) => {
      highest = Math.max(highest, ++running)
      await new Promise((done) => setTimeout(done, ms))
      running--
      return ms * 2
    }, 2)
    expect(results).toEqual([60, 10, 40, 2, 20])
    expect(highest).toBe(2)
  })
})
