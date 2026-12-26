import { describe, expect, it } from 'vitest'
import { amountLabel, ASK_KCAL, mostImportant, questionFor } from '../shared/asking.ts'
import { answer, buildDraft, isReady, limitQuestions, tooMuch, typedAmount } from '../shared/draft.ts'
import { banana, item, lettuce, oliveOil, pasta } from './fixtures.ts'

const some = (food: string) => item({ spoken: `some ${food}`, food, quantity: null, unit: 'unspecified' })

describe('questionFor', () => {
  it('asks about olive oil, with spoons as the answers', () => {
    const question = questionFor(some('olive oil'), oliveOil)!
    expect(question.options).toEqual([
      { quantity: 1, portion: 'tsp', grams: 4.7 },
      { quantity: 1, portion: 'tbsp', grams: 14 },
      { quantity: 2, portion: 'tbsp', grams: 28 },
    ])
    // 42 to 252 kcal: far more than the line.
    expect(question.stake).toBeCloseTo(210, 0)
    expect(question.canAssume).toBe(true)
  })

  it('does not ask about lettuce, because every answer is a few kcal', () => {
    expect(questionFor(some('lettuce, raw'), lettuce)).toBeNull()
  })

  it('leaves out portions nobody eats as one helping, like a whole head of lettuce', () => {
    const question = questionFor(some('lettuce, raw'), { ...lettuce, per100g: { ...lettuce.per100g, kcal: 2000 } })!
    expect(question.options.map((o) => o.portion)).toEqual(['leaf', 'leaf', 'leaf'])
  })

  it('never asks when the amount was said', () => {
    expect(questionFor(item({ food: 'olive oil', quantity: 2, unit: 'tbsp' }), oliveOil)).toBeNull()
    expect(questionFor(item({ food: 'pasta, cooked', quantity: 1, unit: 'cup' }), pasta)).toBeNull()
  })

  it('offers half, one and two of a usual portion for bigger foods', () => {
    const question = questionFor(some('pasta, cooked'), pasta)!
    expect(question.options).toEqual([
      { quantity: 0.5, portion: 'cup, cooked', grams: 70 },
      { quantity: 1, portion: 'cup, cooked', grams: 140 },
      { quantity: 2, portion: 'cup, cooked', grams: 280 },
    ])
    expect(question.stake).toBeGreaterThanOrEqual(ASK_KCAL)
  })

  it('must ask about a bowl the database cannot weigh, using its own portions', () => {
    const question = questionFor(item({ spoken: 'a bowl of pasta', food: 'pasta, cooked', quantity: 1, unit: 'bowl' }), pasta)!
    expect(question.canAssume).toBe(false)
    expect(question.options).toContainEqual({ quantity: 1, portion: 'cup, cooked', grams: 140 })
  })

  it('must ask, with only a typed answer, when the database has no portions at all', () => {
    expect(questionFor(some('olive oil'), { ...oliveOil, servings: [] })).toEqual({ options: [], stake: 0, canAssume: false })
  })

  it('asks "some banana", whose answers are a whole banana apart', () => {
    expect(questionFor(item({ quantity: null }), banana)?.options.map((o) => o.portion)).toEqual(['banana', 'banana', 'banana'])
  })
})

describe('mostImportant', () => {
  const asked = (stake: number, canAssume = true) => ({ question: { options: [], stake, canAssume } })

  it('keeps the three with the most calories at stake', () => {
    const items = [asked(60), asked(300), null, asked(90), asked(210)].map((i) => i ?? { question: null })
    expect(mostImportant(items).map((i) => i.question!.stake)).toEqual([300, 90, 210])
  })

  it('always keeps questions that have to be answered', () => {
    const items = [asked(500), asked(400), asked(300), asked(0, false)]
    expect(mostImportant(items).map((i) => i.question!.stake)).toEqual([500, 400, 0])
  })
})

describe('amountLabel', () => {
  it('writes amounts the way people say them', () => {
    expect(amountLabel({ quantity: 0.5, portion: 'cup, cooked', grams: 70 })).toBe('½ cup, cooked')
    expect(amountLabel({ quantity: 2, portion: 'cup, cooked', grams: 280 })).toBe('2 cups, cooked')
    expect(amountLabel({ quantity: 2, portion: 'tbsp', grams: 28 })).toBe('2 tbsp')
    expect(amountLabel({ quantity: 2, portion: 'leaf', grams: 16 })).toBe('2 leaves')
    expect(amountLabel({ quantity: 1, portion: 'banana', grams: 126 })).toBe('1 banana')
  })
})

describe('answering', () => {
  const oil = () => buildDraft('oil', some('olive oil'), [oliveOil])

  it('is not ready to save until the question is answered', () => {
    const draft = oil()
    expect(draft.question).not.toBeNull()
    expect(isReady(draft)).toBe(false)
    const answered = answer(draft, draft.question!.options[2])
    expect(answered.grams).toBe('28')
    expect(answered.question).toBeNull()
    expect(isReady(answered)).toBe(true)
  })

  it('counts an answer as a change, so saving remembers it as the usual amount', () => {
    const draft = oil()
    expect(answer(draft, draft.question!.options[0]).changed).toBe(true)
  })

  it('does not ask again once there is a usual amount', () => {
    const alias = { key: '|olive oil', food: oliveOil, gramsPerUnit: { unspecified: 14 } }
    const draft = buildDraft('oil', some('olive oil'), [oliveOil], alias)
    expect(draft.question).toBeNull()
    expect(draft.grams).toBe('14')
  })

  it('lets lettuce through without a question', () => {
    expect(isReady(buildDraft('lettuce', some('lettuce, raw'), [lettuce]))).toBe(true)
  })

  it('drops the questions that matter least, keeping their usual amount', () => {
    const foods = ['a', 'b', 'c', 'd'].map((id) => buildDraft(id, some('olive oil'), [oliveOil]))
    foods[3] = buildDraft('d', some('lettuce, raw'), [{ ...lettuce, per100g: { ...lettuce.per100g, kcal: 500 } }])
    const kept = limitQuestions(foods)
    expect(kept.map((d) => d.question !== null)).toEqual([true, true, true, false])
    expect(kept[3].grams).toBe('18')
  })
})

describe('typedAmount', () => {
  const oil = () => buildDraft('oil', some('olive oil'), [oliveOil])

  it('weighs a number and a unit typed under Other', () => {
    const typed = typedAmount(oil(), 3, 'tbsp')!
    expect(typed.grams).toBe('42')
    expect(typed.question).toBeNull()
    expect(typed.changed).toBe(true)
    expect(typed.notes).toEqual(['You entered 3 tbsp'])
  })

  it('refuses a unit the food cannot be weighed in, or no number', () => {
    expect(typedAmount(oil(), 2, 'slice')).toBeNull()
    expect(typedAmount(oil(), 0, 'tbsp')).toBeNull()
    expect(typedAmount(oil(), Number.NaN, 'tbsp')).toBeNull()
  })

  it('lets a typed amount through even when it is too much, so the row can say why', () => {
    const typed = typedAmount(oil(), 30, 'cup')!
    expect(tooMuch(typed)).toMatch(/^That is 6.7 kg and 60480 kcal/)
    expect(isReady(typed)).toBe(false)
  })
})

describe('tooMuch', () => {
  const bananas = (quantity: number) => buildDraft('b', item({ spoken: `${quantity} bananas`, quantity }), [banana])

  it('stops 50 bananas, which is more than one meal', () => {
    const draft = bananas(50)
    expect(tooMuch(draft)).toBe('"50 bananas" is 6.3 kg and 6111 kcal, more than one meal. Check the amount.')
    expect(isReady(draft)).toBe(false)
  })

  it('does not print a silly number for millions', () => {
    expect(tooMuch(bananas(5_000_000))).toBe('"5000000 bananas" is far more than one meal. Check the amount.')
  })

  it('stops too many calories even when the weight is small, like a litre of oil', () => {
    const oil = buildDraft('oil', item({ spoken: 'a litre of olive oil', food: 'olive oil', quantity: 1, unit: 'l' }), [oliveOil])
    expect(tooMuch(oil)).toMatch(/^"a litre of olive oil" is 1 kg and 9000 kcal/)
  })

  it('lets big but real meals through', () => {
    expect(tooMuch(bananas(5))).toBeNull()
    const pizza = { ...banana, per100g: { ...banana.per100g, kcal: 266 } }
    expect(tooMuch({ ...bananas(1), food: pizza, grams: '850' })).toBeNull()
  })

  it('is fixed by changing the amount', () => {
    const fixed = { ...bananas(50), grams: '630', changed: true }
    expect(tooMuch(fixed)).toBeNull()
    expect(isReady(fixed)).toBe(true)
  })
})
