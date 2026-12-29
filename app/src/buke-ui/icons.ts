import type { Macro } from './types';
import protein from './icons/protein.svg';
import proteinEmpty from './icons/protein-empty.svg';
import fat from './icons/fat.svg';
import fatEmpty from './icons/fat-empty.svg';
import carbs from './icons/carbs.svg';
import carbsEmpty from './icons/carbs-empty.svg';

export { default as logo } from './icons/logo.svg';
export { default as mic } from './icons/mic.svg';
export { default as listeningMic } from './icons/listening-mic.svg';
export { default as breadReading } from './icons/bread-reading.svg';
export { default as searchIcon } from './icons/search.svg';
export { default as keyboard } from './icons/keyboard.svg';
export { default as camera } from './icons/camera.svg';
export { default as tabToday } from './icons/tab-today.svg';
export { default as tabFood } from './icons/tab-food.svg';
export { default as tabGoals } from './icons/tab-goals.svg';
export { default as sparkWhite } from './icons/spark-white.svg';
export { default as sparkPeach } from './icons/spark-peach.svg';
export { default as sparkLilac } from './icons/spark-lilac.svg';
export { default as sparkMint } from './icons/spark-mint.svg';

/**
 * full/empty are the two pictures stacked to show progress.
 * low/high are where the drawing starts and ends inside its 96px box,
 * so 0% and 100% line up with the picture and not with the empty space around it.
 */
export const MACROS: { key: Macro; label: string; full: string; empty: string; low: number; high: number }[] = [
  { key: 'protein', label: 'Protein', full: protein, empty: proteinEmpty, low: 6, high: 86 },
  { key: 'fat', label: 'Fat', full: fat, empty: fatEmpty, low: 6, high: 90 },
  { key: 'carbs', label: 'Carbs', full: carbs, empty: carbsEmpty, low: 12, high: 76 },
];
