import { describe, expect, it } from 'vitest';
import { blackjackTotal, dealFor, matches, MODES } from './model';

describe('dealer trainer', () => {
  it('separates Russian Poker odds, profit, bet return and total return', () => {
    const steps = dealFor('russian', 0).steps;
    expect(matches('3:1', steps[3])).toBe(true);
    expect(matches('three hundred', steps[4])).toBe(true);
    expect(matches('four hundred', steps[4])).toBe(false);
    expect(matches('four hundred dollars', steps[5])).toBe(true);
    expect(matches('the total return is five hundred dollars', steps[6])).toBe(true);
    expect(matches('not four hundred dollars', steps[5])).toBe(false);
    expect(dealFor('russian', 2).steps.at(-1)?.sample).toBe('forty dollars');
    expect(dealFor('russian', 3).steps.at(-1)?.sample).toBe('zero dollars');
    expect(dealFor('russian', 4).steps.at(-1)?.sample).toBe('seventy five dollars');
  });

  it('opens flop, turn and river and splits equal best five-card hands', () => {
    const split = dealFor('holdem', 1).steps;
    expect(split.slice(0, 3).map(({ board }) => board)).toEqual([3, 4, 5]);
    expect(split[6].sample).toBe('split pot');
    expect(matches('25', split[7])).toBe(true);
    expect(dealFor('holdem', 3).steps[6].sample).toBe('player one');
  });

  it('revalues aces, distinguishes natural blackjack and preserves half-dollar payouts', () => {
    expect(blackjackTotal(['As', '6d'])).toEqual({ value: 17, soft: true, natural: false });
    expect(blackjackTotal(['As', '6d', 'Td'])).toEqual({ value: 17, soft: false, natural: false });
    expect(blackjackTotal(['As', '6d', '4h']).natural).toBe(false);
    expect(dealFor('blackjack', 7).steps.some((step) => step.sample === 'stand')).toBe(true);
    const steps = dealFor('blackjack', 1).steps;
    expect(matches('3 to 2', steps.at(-3)!)).toBe(true);
    expect(matches('thirty seven dollars and fifty cents', steps.at(-2)!)).toBe(true);
    expect(matches('$62.50', steps.at(-1)!)).toBe(true);
    expect(dealFor('blackjack', 3).steps.at(-1)?.sample).toBe('zero dollars');
  });

  it('provides unique legal cards and accepted samples throughout the scenario cycle', () => {
    for (const mode of MODES) {
      for (let round = 0; round < 32; round++) {
        const deal = dealFor(mode, round);
        const cards = [...deal.player, ...deal.dealer, ...(deal.board ?? [])];
        expect(new Set(cards).size).toBe(cards.length);
        expect(cards.every((card) => /^[2-9TJQKA][cdhs]$/.test(card))).toBe(true);
        expect(deal.wagers.every(({ value }) => value % 5 === 0)).toBe(true);
        for (const step of deal.steps) {
          expect(matches(step.sample, step)).toBe(true);
          expect(matches(step.phrase, step)).toBe(true);
          expect(matches(step.sample + ' or something else', step)).toBe(false);
        }
      }
    }
  });
});
