import { describe, expect, it } from 'vitest'
import { ASK_KCAL, mostImportant, questionFor } from '../shared/asking.ts'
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
