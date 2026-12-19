import type { Food, ParsedItem } from '../shared/types.ts'

export const item = (over: Partial<ParsedItem> = {}): ParsedItem => ({
  spoken: 'a banana',
  food: 'banana, raw',
  brand: null,
  quantity: 1,
  unit: 'piece',
  size: null,
  assumed: [],
  ...over,
})

// Portions as returned by USDA for "Banana, raw", plus one small size.
export const banana: Food = {
  id: 'usda:2709224',
  source: 'usda',
  name: 'Banana, raw',
  brand: null,
  per100g: { kcal: 97, protein: 0.74, carbs: 22.71, fat: 0.28 },
  servings: [
    { label: '1 banana', grams: 126 },
    { label: '1 slice', grams: 6 },
    { label: '1 cup', grams: 150 },
    { label: '1 cup, mashed', grams: 225 },
    { label: '1 small banana', grams: 101 },
  ],
}

export const ketchup: Food = {
  id: 'off:01718577',
  source: 'off',
  name: 'Tomato Ketchup',
  brand: 'heinz',
  per100g: { kcal: 102, protein: 1.2, carbs: 23, fat: 0.1 },
  servings: [{ label: '1 serving (17 g)', grams: 17 }],
}
