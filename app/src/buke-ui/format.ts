import type { FoodEntry } from './types';

export const num = (n: number) => Math.round(n).toLocaleString('en-US');

export const total = (foods: FoodEntry[], key: 'calories' | 'protein' | 'fat' | 'carbs') =>
  foods.reduce((sum, food) => sum + food[key], 0);
