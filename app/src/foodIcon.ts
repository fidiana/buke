import type { IconName } from './components/Icon.tsx'

// First match wins, so more specific words come first.
const rules: [RegExp, IconName][] = [
  [/ketchup|catsup|sauce/i, 'ketchup'],
  [/blueberr|berr/i, 'berry'],
  [/banana/i, 'banana'],
  [/mango|peach|orange/i, 'mango'],
  [/apple/i, 'apple'],
  [/chocolate|candy/i, 'chocolate'],
  [/granola|cereal|oat/i, 'granola'],
  [/milk|yogurt|yoghurt|kefir/i, 'milk'],
  [/almond|\bnuts?\b/i, 'almond'],
  [/rice|pasta|noodle/i, 'rice'],
  [/chicken|beef|pork|meat|turkey|sausage|fish|\beggs?\b/i, 'meat'],
  [/avocado|oil|butter/i, 'avocado'],
  [/salad|vegetable|lettuce|spinach/i, 'salad'],
  [/sandwich|burger|wrap/i, 'sandwich'],
  [/pancake|waffle|cake|cookie/i, 'pancake'],
  [/bread|toast|\bbun\b|\broll\b|byrek|pie/i, 'bread'],
]

export const foodIcon = (name: string): IconName => rules.find(([re]) => re.test(name))?.[1] ?? 'soup'
