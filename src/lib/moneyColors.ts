import type { TransactionDirection } from '../types/finance';

/** What each colour means in Paisa. White text stays readable on all of them, in light and dark mode. */
export const FILL = {
  in: 'linear-gradient(120deg, #0f766e, #15803d)',
  out: 'linear-gradient(120deg, #dc2626, #db2777)',
  balance: 'linear-gradient(120deg, #1d4ed8, #0e7490)',
  later: 'linear-gradient(120deg, #c2410c, #b45309)',
  cards: 'linear-gradient(120deg, #4338ca, #7e22ce)',
  people: 'linear-gradient(120deg, #0f766e, #0369a1)',
};

export const directionFill = (direction: TransactionDirection) => (direction === 'received' ? FILL.in : FILL.out);
