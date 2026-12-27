import { describe, expect, it } from 'vitest';
import {
  addRandomCard,
  checkPlayerAnswer,
  dealFrom,
  dealRound,
  deckOf,
  exchangeRandomCards,
  newRound,
  shuffledDeck,
} from './model';
import { rankHand } from '../russian-poker/model';
import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { bestHand } from '../dealer/rank';

describe('dealer simulator round', () => {
  function seeded(seed: number) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  it('starts with three different wagers and no dealt cards', () => {
    const round = newRound(() => 0.5);
    expect(round.dealt).toBe(false);
    expect(round.players).toHaveLength(3);
    expect(new Set(round.players.map(player => player.ante)).size).toBe(3);
    expect(round.players.every(player => ['5', '10'].includes(player.sideBet))).toBe(true);
    expect(round.players.every(player => player.cards.length === 0)).toBe(true);
  });

  it('deals five private cards in Russian Poker and two plus a board in Ultimate', () => {
    const russian = dealRound(newRound(() => 0.5), 'russian');
    expect(russian.players.map(player => player.cards)).toHaveLength(3);
    expect(russian.players.every(player => player.cards.length === 5)).toBe(true);
    expect(russian.community).toEqual([]);

    const ultimate = dealRound(newRound(() => 0.5), 'ultimate');
    expect(ultimate.players.every(player => player.cards.length === 2)).toBe(true);
    expect(ultimate.community).toHaveLength(5);

    for (const round of [russian, ultimate]) {
      const cards = [...round.players.flatMap(player => player.cards), ...round.community, ...round.deck];
      expect(new Set(cards).size).toBe(52);
    }
  });

  it('generates a random Russian Poker combination that matches each player cards', () => {
    const random = seeded(8123);
    for (let attempt = 0; attempt < 40; attempt++) {
      const round = dealRound(newRound(random), 'russian', random);
      expect(round.players.every(player => {
        const target = MULTIPLIER_ITEMS.find(item => item.id === player.expectedHand);
        const ranked = rankHand(player.cards);
        if (player.expectedHand === 'noGame') return ranked.hand === 'noGame';
        return target?.first === ranked.hand && target.second === ranked.second?.hand;
      })).toBe(true);
      const allCards = round.players.flatMap(player => player.cards);
      expect(new Set(allCards).size).toBe(allCards.length);
    }
  });

  it('shows each Ultimate combination from the dealt hole cards and shared board', () => {
    const random = seeded(3159);
    for (let attempt = 0; attempt < 40; attempt++) {
      const round = dealRound(newRound(random), 'ultimate', random);
      for (const player of round.players) {
        const best = bestHand([...player.cards, ...round.community]);
        const expected = best.category === 'straightFlush' && Math.min(...best.best.map(card =>
          '23456789TJQKA'.indexOf(card[0]) + 2,
        )) === 10 ? 'royal' : best.category;
        expect(player.expectedHand).toBe(expected);
      }
    }
  });

  it('randomly exchanges cards or adds one, and allows only one action per player', () => {
    const random = seeded(9331);
    const dealt = dealRound(newRound(random), 'russian', random);
    const withAnswers = {
      ...dealt,
      players: dealt.players.map(player => player.id === 1
        ? { ...player, hand: 'pair', multiplier: '1', winnings: '15', bonusWin: '5' }
        : player),
    };
    const exchanged = exchangeRandomCards(withAnswers, 1, random);
    expect(exchanged.players[0].action).toBe('exchange');
    expect(exchanged.players[0].actionCount).toBeGreaterThanOrEqual(1);
    expect(exchanged.players[0].actionCount).toBeLessThanOrEqual(5);
    expect(exchanged.players[0].cards).toHaveLength(5);
    expect(exchanged.players[0].hand).toBe('');
    expect(exchanged.players[0].multiplier).toBe('');
    expect(exchanged.players[0].winnings).toBe('');
    expect(exchanged.players[0].bonusWin).toBe('');
    const exchangedTarget = MULTIPLIER_ITEMS.find(item => item.id === exchanged.players[0].expectedHand);
    const exchangedRank = rankHand(exchanged.players[0].cards);
    if (exchanged.players[0].expectedHand === 'noGame') {
      expect(exchangedRank.hand).toBe('noGame');
    } else {
      expect(exchangedTarget?.first).toBe(exchangedRank.hand);
      expect(exchangedTarget?.second).toBe(exchangedRank.second?.hand);
    }
    expect(addRandomCard(exchanged, 1, 'russian')).toBe(exchanged);

    const added = addRandomCard(exchanged, 2, 'russian', random);
    expect(added.players[1].action).toBe('add');
    expect(added.players[1].cards).toHaveLength(6);
    expect(added.players[1].hand).toBe('');
    const addedTarget = MULTIPLIER_ITEMS.find(item => item.id === added.players[1].expectedHand);
    const addedRank = rankHand(added.players[1].cards);
    if (added.players[1].expectedHand === 'noGame') {
      expect(addedRank.hand).toBe('noGame');
    } else {
      expect(addedTarget?.first).toBe(addedRank.hand);
      expect(addedTarget?.second).toBe(addedRank.second?.hand);
    }
    expect(exchangeRandomCards(added, 2, () => 0.5)).toBe(added);

    const cards = [...added.players.flatMap(player => player.cards), ...added.deck];
    expect(new Set(cards).size).toBe(cards.length);
  });

  it('shuffles and deals a standard deck without duplicates and rejects impossible draws', () => {
    const deck = shuffledDeck(() => 0.5);
    expect(deck).toHaveLength(52);
    expect(new Set(deck)).toEqual(new Set(deckOf()));
    const dealt = dealFrom(deck, 8);
    expect(dealt.cards).toHaveLength(8);
    expect(dealt.deck).toHaveLength(44);
    expect(() => dealFrom(dealt.deck, 45)).toThrow('Недостаточно карт в колоде.');
  });

  it('checks a Russian Poker combination, coefficient, winnings and bonus against the payout tables', () => {
    const player = {
      ...newRound(() => 0.5).players[0],
      ante: '15',
      sideBet: '5',
      cards: ['Ts', 'Js', 'Qs', 'Ks', 'As'],
      expectedHand: 'royal',
      hand: 'royal',
      multiplier: '100',
      winnings: '1500',
      bonusWin: '5000',
    };
    expect(checkPlayerAnswer('russian', player)).toMatchObject({
      correct: true,
      errors: [],
      expected: { hand: 'royal', multiplier: 100, winnings: 1500, bonusWin: 5000 },
    });
    expect(checkPlayerAnswer('russian', { ...player, winnings: '1499' })).toMatchObject({
      correct: false,
      errors: ['Выигрыш'],
    });
  });

  it('checks an Ultimate Poker payout and requires explicit zero answers', () => {
    const player = {
      ...newRound(() => 0.5).players[0],
      ante: '10',
      sideBet: '5',
      cards: ['As', 'Ks'],
      expectedHand: 'royal',
      hand: 'royal',
      multiplier: '500',
      winnings: '5000',
      bonusWin: '250',
    };
    expect(checkPlayerAnswer('ultimate', player)).toMatchObject({
      correct: true,
      errors: [],
      expected: { hand: 'royal', multiplier: 500, winnings: 5000, bonusWin: 250 },
    });
    expect(checkPlayerAnswer('ultimate', { ...player, bonusWin: '' }).errors).toEqual(['Бонус']);

    const fullHouse = {
      ...player,
      cards: ['As', 'Ah', 'Ad', 'Ks', 'Kh', '2c', '3d'],
      expectedHand: 'fullHouse',
      hand: 'fullHouse',
      multiplier: '3',
      winnings: '30',
      bonusWin: '35',
    };
    expect(checkPlayerAnswer('ultimate', fullHouse)).toMatchObject({
      correct: true,
      expected: { hand: 'fullHouse', multiplier: 3, winnings: 30, bonusWin: 35 },
    });
  });
});
