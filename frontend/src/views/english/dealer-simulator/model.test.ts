import { describe, expect, it } from 'vitest';
import {
  addRandomCard,
  dealFrom,
  dealRound,
  deckOf,
  exchangeRandomCards,
  newRound,
  shuffledDeck,
} from './model';

describe('dealer simulator round', () => {
  it('starts with three different wagers and no dealt cards', () => {
    const round = newRound(() => 0.5);
    expect(round.dealt).toBe(false);
    expect(round.players).toHaveLength(3);
    expect(new Set(round.players.map(player => player.ante)).size).toBe(3);
    expect(new Set(round.players.map(player => player.sideBet)).size).toBe(3);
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

  it('randomly exchanges cards or adds one, and allows only one action per player', () => {
    const dealt = dealRound(newRound(() => 0.5), 'russian');
    const exchanged = exchangeRandomCards(dealt, 1, () => 0.5);
    expect(exchanged.players[0].action).toBe('exchange');
    expect(exchanged.players[0].actionCount).toBe(3);
    expect(exchanged.players[0].cards).toHaveLength(5);
    expect(addRandomCard(exchanged, 1, 'russian')).toBe(exchanged);

    const added = addRandomCard(exchanged, 2, 'russian');
    expect(added.players[1].action).toBe('add');
    expect(added.players[1].cards).toHaveLength(6);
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
});
