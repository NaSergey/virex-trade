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

function expectedRussianHandId(cards: string[]) {
  const ranked = rankHand(cards);
  return MULTIPLIER_ITEMS.find(item =>
    item.first === ranked.hand && item.second === ranked.second?.hand,
  )?.id ?? (ranked.second ? `${ranked.hand}+${ranked.second.hand}` : ranked.hand);
}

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

  it('automatically applies Russian Poker actions on deal and deals Ultimate cards normally', () => {
    const russian = dealRound(newRound(() => 0.5), 'russian', () => 0.5);
    expect(russian.players.map(player => player.cards)).toHaveLength(3);
    expect(russian.players.every(player => player.cards.length === 5)).toBe(true);
    expect(russian.players.every(player => player.action === 'exchange')).toBe(true);
    expect(russian.community).toEqual([]);

    const ultimate = dealRound(newRound(() => 0.5), 'ultimate');
    expect(ultimate.players.every(player => player.cards.length === 2)).toBe(true);
    expect(ultimate.community).toHaveLength(5);

    for (const round of [russian, ultimate]) {
      const cards = [...round.players.flatMap(player => player.cards), ...round.community, ...round.deck];
      expect(new Set(cards).size).toBe(cards.length);
      if (round === ultimate) expect(cards).toHaveLength(52);
    }
  });

  it('generates a random Russian Poker combination that matches each player cards', () => {
    const random = seeded(8123);
    for (let attempt = 0; attempt < 40; attempt++) {
      const round = dealRound(newRound(random), 'russian', random);
      expect(round.players.every(player => {
        return player.expectedHand === expectedRussianHandId(player.cards);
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

  it('automatically and randomly adds or exchanges cards for every Russian Poker player', () => {
    const random = seeded(9331);
    const actions = new Set<string>();
    for (let attempt = 0; attempt < 20; attempt++) {
      const dealt = dealRound(newRound(random), 'russian', random);
      for (const player of dealt.players) {
        actions.add(player.action ?? '');
        expect(player.actionCount).toBeGreaterThanOrEqual(1);
        expect(player.actionCount).toBeLessThanOrEqual(player.action === 'add' ? 1 : 5);
        expect(player.cards).toHaveLength(player.action === 'add' ? 6 : 5);
        expect(player.expectedHand).toBe(expectedRussianHandId(player.cards));
        expect(addRandomCard(dealt, player.id, 'russian')).toBe(dealt);
        expect(exchangeRandomCards(dealt, player.id)).toBe(dealt);
      }

      const cards = [...dealt.players.flatMap(player => player.cards), ...dealt.deck];
      expect(new Set(cards).size).toBe(cards.length);
    }
    expect(actions).toEqual(new Set(['add', 'exchange']));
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
