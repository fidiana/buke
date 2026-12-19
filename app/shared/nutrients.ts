/**
 * The nutrients beyond calories, protein, carbs and fat.
 * `usda` lists FoodData Central nutrient ids, best first. `off` lists Open Food Facts names.
 * `daily` is the FDA Daily Value for adults; `limit` marks amounts to stay under.
 */
export type Info = {
  name: string
  unit: 'g' | 'mg' | 'µg'
  group: 'carbs' | 'fat' | 'mineral' | 'vitamin' | 'other'
  usda: number[]
  off: string[]
  daily?: number
  limit?: true
}

const list = {
  fiber: { name: 'Fiber', unit: 'g', group: 'carbs', usda: [1079], off: ['fiber'], daily: 28 },
  sugars: { name: 'Sugars', unit: 'g', group: 'carbs', usda: [2000, 1063], off: ['sugars'] },
  addedSugars: { name: 'Added sugars', unit: 'g', group: 'carbs', usda: [1235], off: ['added-sugars'], daily: 50, limit: true },

  saturatedFat: { name: 'Saturated fat', unit: 'g', group: 'fat', usda: [1258], off: ['saturated-fat'], daily: 20, limit: true },
  monoFat: { name: 'Monounsaturated fat', unit: 'g', group: 'fat', usda: [1292], off: ['monounsaturated-fat'] },
  polyFat: { name: 'Polyunsaturated fat', unit: 'g', group: 'fat', usda: [1293], off: ['polyunsaturated-fat'] },
  transFat: { name: 'Trans fat', unit: 'g', group: 'fat', usda: [1257], off: ['trans-fat'] },
  cholesterol: { name: 'Cholesterol', unit: 'mg', group: 'fat', usda: [1253], off: ['cholesterol'], daily: 300, limit: true },

  sodium: { name: 'Sodium', unit: 'mg', group: 'mineral', usda: [1093], off: ['sodium'], daily: 2300, limit: true },
  potassium: { name: 'Potassium', unit: 'mg', group: 'mineral', usda: [1092], off: ['potassium'], daily: 4700 },
  calcium: { name: 'Calcium', unit: 'mg', group: 'mineral', usda: [1087], off: ['calcium'], daily: 1300 },
  iron: { name: 'Iron', unit: 'mg', group: 'mineral', usda: [1089], off: ['iron'], daily: 18 },
  magnesium: { name: 'Magnesium', unit: 'mg', group: 'mineral', usda: [1090], off: ['magnesium'], daily: 420 },
  phosphorus: { name: 'Phosphorus', unit: 'mg', group: 'mineral', usda: [1091], off: ['phosphorus'], daily: 1250 },
  zinc: { name: 'Zinc', unit: 'mg', group: 'mineral', usda: [1095], off: ['zinc'], daily: 11 },
  copper: { name: 'Copper', unit: 'mg', group: 'mineral', usda: [1098], off: ['copper'], daily: 0.9 },
  manganese: { name: 'Manganese', unit: 'mg', group: 'mineral', usda: [1101], off: ['manganese'], daily: 2.3 },
  selenium: { name: 'Selenium', unit: 'µg', group: 'mineral', usda: [1103], off: ['selenium'], daily: 55 },

  vitaminA: { name: 'Vitamin A', unit: 'µg', group: 'vitamin', usda: [1106], off: ['vitamin-a'], daily: 900 },
  vitaminC: { name: 'Vitamin C', unit: 'mg', group: 'vitamin', usda: [1162], off: ['vitamin-c'], daily: 90 },
  vitaminD: { name: 'Vitamin D', unit: 'µg', group: 'vitamin', usda: [1114], off: ['vitamin-d'], daily: 20 },
  vitaminE: { name: 'Vitamin E', unit: 'mg', group: 'vitamin', usda: [1109], off: ['vitamin-e'], daily: 15 },
  vitaminK: { name: 'Vitamin K', unit: 'µg', group: 'vitamin', usda: [1185], off: ['vitamin-k'], daily: 120 },
  thiamin: { name: 'Thiamin (B1)', unit: 'mg', group: 'vitamin', usda: [1165], off: ['vitamin-b1'], daily: 1.2 },
  riboflavin: { name: 'Riboflavin (B2)', unit: 'mg', group: 'vitamin', usda: [1166], off: ['vitamin-b2'], daily: 1.3 },
  niacin: { name: 'Niacin (B3)', unit: 'mg', group: 'vitamin', usda: [1167], off: ['vitamin-pp'], daily: 16 },
  pantothenicAcid: { name: 'Pantothenic acid (B5)', unit: 'mg', group: 'vitamin', usda: [1170], off: ['pantothenic-acid'], daily: 5 },
  vitaminB6: { name: 'Vitamin B6', unit: 'mg', group: 'vitamin', usda: [1175], off: ['vitamin-b6'], daily: 1.7 },
  folate: { name: 'Folate (B9)', unit: 'µg', group: 'vitamin', usda: [1190, 1177], off: ['vitamin-b9', 'folates'], daily: 400 },
  vitaminB12: { name: 'Vitamin B12', unit: 'µg', group: 'vitamin', usda: [1178], off: ['vitamin-b12'], daily: 2.4 },
  choline: { name: 'Choline', unit: 'mg', group: 'vitamin', usda: [1180], off: ['choline'], daily: 550 },

  water: { name: 'Water', unit: 'g', group: 'other', usda: [1051], off: [] },
  caffeine: { name: 'Caffeine', unit: 'mg', group: 'other', usda: [1057], off: ['caffeine'] },
} satisfies Record<string, Info>

export type MicroKey = keyof typeof list
export const nutrientInfo: Record<MicroKey, Info> = list
export const microKeys = Object.keys(list) as MicroKey[]

/** Amounts per 100 g. A missing key means the database does not say, which is not zero. */
export type Micros = Partial<Record<MicroKey, number>>

const valid = (v: number | undefined): v is number => v !== undefined && Number.isFinite(v) && v >= 0

export function microsFromUsda(value: (id: number) => number | undefined): Micros {
  const micros: Micros = {}
  for (const key of microKeys) {
    const found = nutrientInfo[key].usda.map(value).find(valid)
    if (found !== undefined) micros[key] = found
  }
  return micros
}

/** Open Food Facts gives every `_100g` amount in grams. */
const perGram = { g: 1, mg: 1000, 'µg': 1_000_000 }

export function microsFromOff(nutriments: Record<string, number | string | undefined>): Micros {
  const micros: Micros = {}
  for (const key of microKeys) {
    const { off, unit } = nutrientInfo[key]
    for (const name of off) {
      const raw = nutriments[`${name}_100g`]
      const grams = raw === undefined || raw === '' ? undefined : Number(raw)
      // Nothing can weigh more than the 100 g it is part of.
      if (valid(grams) && grams <= 100) {
        micros[key] = grams * perGram[unit]
        break
      }
    }
  }
  return micros
}

/** Adds up one nutrient over the day, and counts how many foods list it. */
export function microTotal(entries: { grams: number; micros?: Micros }[], key: MicroKey) {
  let amount = 0
  let known = 0
  for (const entry of entries) {
    const per100g = entry.micros?.[key]
    if (per100g === undefined) continue
    amount += (per100g * entry.grams) / 100
    known++
  }
  return { amount, known }
}
