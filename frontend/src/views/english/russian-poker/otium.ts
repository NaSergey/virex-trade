import type { HandId, Ranked } from './model';

export const OTIUM = {
  anteMin: 15,
  anteMax: 100,
  bonusMin: 5,
  bonusMax: 10,
  maxPayout: 5000,
} as const;

export const OTIUM_ANTES = Array.from({ length: (OTIUM.anteMax - OTIUM.anteMin) / 5 + 1 }, (_, i) => OTIUM.anteMin + i * 5);
export const BONUS_STAKES = [5, 10] as const;
export type BonusRate = '100' | '30';
export const BONUS_ROWS = [
  { hand: 'straight', full: 25, reduced: 8 },
  { hand: 'flush', full: 50, reduced: 15 },
  { hand: 'fullHouse', full: 100, reduced: 30 },
  { hand: 'quads', full: 300, reduced: 90 },
  { hand: 'straightFlush', full: 500, reduced: 150 },
  { hand: 'royal', full: 1000, reduced: 300 },
] as const;

// The instructor's payout labels are not poker hand ranks.
export function otiumAlias(hand: Ranked): string | null {
  if (hand.hand === 'pair' && hand.second?.hand === 'aceKing') return 'Two pairs (One Pair + Ace-King)';
  if (hand.hand === 'twoPair' && hand.second?.hand === 'aceKing') return 'Three pairs (Two Pair + Ace-King)';
  if (hand.hand === 'twoPair' && hand.second?.hand === 'twoPair') return 'Three pairs (6 cards: Two Pair + Two Pair)';
  return null;
}

// Otium: unchanged hand uses 100%, sixth card uses 30%, exchange cancels bonus.
// Whether bonuses are subject to the table cap must be confirmed by the instructor.
export function bonusProfit(hand: HandId, stake: number, rate: BonusRate): number {
  if (!BONUS_STAKES.some(n => n === stake)) throw new Error('Invalid Otium bonus stake');
  const row = BONUS_ROWS.find(r => r.hand === hand);
  return stake * (row ? rate === '100' ? row.full : row.reduced : 0);
}
