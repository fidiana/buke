export type Macro = 'protein' | 'fat' | 'carbs';

export interface FoodEntry {
  id: string;
  name: string;
  /** As shown next to the name, for example "1 bowl". */
  amount: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
}

export interface Goals {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
}

export interface DayTotal {
  /** Short day name, for example "Sun". */
  label: string;
  calories: number;
}

export interface AmountOption {
  id: string;
  label: string;
}

/** What the card at the bottom of Today is showing. */
export type LogStep =
  | { kind: 'closed' }
  /**
   * transcript is what has been heard so far. Update it as the words arrive.
   * level is how loud the voice is, 0 to 1. Without it the mic moves by itself.
   */
  | { kind: 'listening'; transcript: string; level?: number }
  | { kind: 'search'; foods: FoodEntry[]; addedIds: string[]; loading?: boolean }
  | { kind: 'photo' }
  /** Waiting for an answer. message says what is being done. */
  | { kind: 'loading'; heard: string; message: string }
  | { kind: 'question'; heard: string; question: string; options: AmountOption[] };
