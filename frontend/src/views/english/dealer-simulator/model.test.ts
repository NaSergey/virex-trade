import { describe, expect, it } from 'vitest';
import { dealFrom, deckOf, russianPayout, shuffledDeck, ultimatePayout } from './model';

describe('dealer simulator payouts', () => {
  it('calculates Russian Poker win and six-card bonus from the selected hand', () => {
    const payout = russianPayout({
      ante: 10,
      bonus: 5,
      hand: 'royal',
      dealerHand: 'pair',
      outcome: 'win',
      request: 'stand',
      folded: false,
    });

    expect(payout.lines.map(line => [line.name, line.total])).toEqual([
      ['Ante', 20],
      ['Bet', 2020],
      ['Bonus', 5005],
    ]);
    expect(payout).toMatchObject({ totalStake: 35, totalReturn: 7045, net: 7010 });

    const sixth = russianPayout({
      ante: 10,
      bonus: 5,
      hand: 'royal',
      dealerHand: 'pair',
      outcome: 'win',
      request: 'sixth',
      folded: false,
    });
    expect(sixth.lines.find(line => line.name === 'Bonus')?.profit).toBe(1500);
  });

  it('settles Ultimate Ante, Blind, Play and Trips and forces folded main bets to lose', () => {
    const won = ultimatePayout({
      ante: 25,
      trips: 5,
      playMultiplier: 4,
      hand: 'straight',
      dealerHand: 'pair',
      outcome: 'win',
      folded: false,
    });
    expect(won.lines.map(line => [line.name, line.total])).toEqual([
      ['Ante', 50],
      ['Blind', 50],
      ['Play', 200],
      ['Trips', 30],
    ]);
    expect(won).toMatchObject({ totalStake: 155, totalReturn: 330, net: 175 });

    const folded = ultimatePayout({
      ante: 25,
      trips: 0,
      playMultiplier: 0,
      hand: 'high',
      dealerHand: 'high',
      outcome: 'win',
      folded: true,
    });
    expect(folded.lines.slice(0, 3).map(line => line.total)).toEqual([0, 0, 0]);
  });

  it('shuffles and deals a single standard deck without duplicate cards', () => {
    const deck = shuffledDeck(() => 0.5);
    expect(deck).toHaveLength(52);
    expect(new Set(deck)).toEqual(new Set(deckOf()));
    const dealt = dealFrom(deck, 8);
    expect(dealt.cards).toHaveLength(8);
    expect(dealt.deck).toHaveLength(44);
    expect(new Set([...dealt.cards, ...dealt.deck]).size).toBe(52);
  });
});
