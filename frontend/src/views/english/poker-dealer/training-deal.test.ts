import { describe, expect, it } from 'vitest';
import { dealRound, rankPlayers, settle, type Deal, type HandId } from './model';
import { createPracticeDeal, focusedDeal, sampleTrainingHand, trainingDeal, TRAINING_HAND_WEIGHTS } from './adaptive';

const strongest = (deal: Deal) => rankPlayers(deal).reduce((a, b) => a.score > b.score ? a : b).hand;
function checkDeal(deal: Deal, side: boolean) {
  const all = [...deal.board, ...deal.players.flatMap(p => p.cards)];
  expect(all.length).toBe(5 + deal.players.length * 2);
  expect(new Set(all).size).toBe(all.length);
  expect(deal.players.length).toBeGreaterThanOrEqual(3);
  expect(deal.players.length).toBeLessThanOrEqual(7);
  const pots = settle(deal);
  expect(pots.every(p => p.eligible.length >= 2)).toBe(true);
  expect(pots.reduce((sum, p) => sum + p.amount, 0)).toBe(deal.players.reduce((sum, p) => sum + p.bet, 0));
  expect(pots.length > 1).toBe(side);
}
const seeded = (initial: number) => {
  let seed = initial;
  return () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32);
};
describe('weighted winning categories for dealer practice', () => {
  it('implements the requested percentages exactly across 100 equal probability slots', () => {
    const counts = new Map<HandId, number>();
    expect(TRAINING_HAND_WEIGHTS.reduce((sum, item) => sum + item.weight, 0)).toBe(100);
    expect(TRAINING_HAND_WEIGHTS.map(item => item.weight)).toEqual([3, 5, 7, 15, 15, 15, 10, 15, 10, 5]);
    const random = seeded(20261215);
    for (let i = 0; i < 100; i++) {
      let first = true;
      const roll = (i + 0.5) / 100;
      const deal = trainingDeal(i % 2 === 0, () => {
        if (first) { first = false; return roll; }
        return random();
      });
      const actual = strongest(deal);
      expect(actual).toBe(sampleTrainingHand(() => roll));
      counts.set(actual, (counts.get(actual) ?? 0) + 1);
      checkDeal(deal, i % 2 === 0);
    }
    for (const item of TRAINING_HAND_WEIGHTS) expect(counts.get(item.hand)).toBe(item.weight);
  });
  it('never lets another player upgrade the sampled category; tests all table sizes and side pots', () => {
    const random = seeded(42);
    const sizes = new Set<number>();
    const counts = new Map<HandId, number>();
    for (let i = 0; i < 1000; i++) {
      const roll = random();
      let first = true;
      const side = i % 2 === 0;
      const deal = trainingDeal(side, () => {
        if (first) { first = false; return roll; }
        return random();
      });
      sizes.add(deal.players.length);
      const actual = strongest(deal);
      expect(actual).toBe(sampleTrainingHand(() => roll));
      counts.set(actual, (counts.get(actual) ?? 0) + 1);
      checkDeal(deal, side);
    }
    expect([...sizes].sort()).toEqual([3, 4, 5, 6, 7]);
    for (const item of TRAINING_HAND_WEIGHTS) expect(Math.abs((counts.get(item.hand) ?? 0) / 10 - item.weight)).toBeLessThan(4);
  });
  it('keeps the selected category even if the generator receives a constant random source', () => {
    let offset = 0;
    for (const item of TRAINING_HAND_WEIGHTS) {
      const random = () => (offset + item.weight / 2) / 100;
      const deal = trainingDeal(false, random);
      expect(strongest(deal)).toBe(item.hand);
      checkDeal(deal, false);
      offset += item.weight;
    }
  });
});

describe('separate practice modes', () => {
  it('restores ordinary game to the original deck shuffle, even with history and side pots', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const side = seed % 2 === 0;
      const result = createPracticeDeal('normal', side, [], seeded(seed));
      expect(result).toEqual({ deal: dealRound(side, seeded(seed)) });
    }
  });
  it('uses increased probabilities only when explicitly selected', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const side = seed % 2 === 0;
      expect(createPracticeDeal('boosted', side, [], seeded(seed))).toEqual({
        deal: trainingDeal(side, seeded(seed)), focus: { kind: 'boosted' },
      });
      const mixed = seeded(seed);
      const mixedSide = mixed() < 0.3;
      expect(focusedDeal({ kind: 'mixed' }, seeded(seed))).toEqual({
        deal: dealRound(mixedSide, mixed), focus: { kind: 'mixed' },
      });
      expect(focusedDeal({ kind: 'side' }, seeded(seed))).toEqual({
        deal: dealRound(true, seeded(seed)), focus: { kind: 'side' },
      });
    }
  });
});
