import type { Food, ParsedItem } from '../shared/types.ts'

export const item = (over: Partial<ParsedItem> = {}): ParsedItem => ({
  spoken: 'a banana',
  food: 'banana, raw',
  brand: null,
  quantity: 1,
  unit: 'piece',
  size: null,
  assumed: [],
  saidKcal: null,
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

// Portions as returned by USDA, checked live on 24 Dec 2026.
export const oliveOil: Food = {
  id: 'usda:2710186',
  source: 'usda',
  name: 'Olive oil',
  brand: null,
  per100g: { kcal: 900, protein: 0, carbs: 0, fat: 100 },
  servings: [
    { label: '1 cup', grams: 224 },
    { label: '1 tablespoon', grams: 14 },
    { label: 'Quantity not specified', grams: 14 },
  ],
}

export const lettuce: Food = {
  id: 'usda:2709789',
  source: 'usda',
  name: 'Lettuce, raw',
  brand: null,
  per100g: { kcal: 20, protein: 1.2, carbs: 3.3, fat: 0.2 },
  servings: [
    { label: '1 leaf', grams: 8 },
    { label: '1 head', grams: 539 },
    { label: '1 cup', grams: 35 },
    { label: 'Guideline amount in salad', grams: 70 },
    { label: 'Quantity not specified', grams: 18 },
  ],
}

export const pasta: Food = {
  id: 'usda:2708357',
  source: 'usda',
  name: 'Pasta, cooked',
  brand: null,
  per100g: { kcal: 157, protein: 5.8, carbs: 30.7, fat: 0.9 },
  servings: [
    { label: '1 cup, cooked', grams: 140 },
    { label: '1 oz, dry, yields', grams: 80 },
    { label: 'Quantity not specified', grams: 140 },
  ],
}
