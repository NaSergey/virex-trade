import { bestHand, rankOf } from '../dealer/rank';
import { multiplier as russianMultiplier, rankHand as rankRussianHand } from '../russian-poker/model';
import { MULTIPLIER_ITEMS, cardsForMultiplier } from '../russian-poker/multiplier-model';
import type { HandId as UltimateHand } from '../poker-dealer/model';
import DealerRules from '../dealer/practice/rules.js';
import { bonusProfit } from '../russian-poker/otium';

export type Game = 'russian' | 'ultimate';
export type PlayerAction = 'add' | 'exchange' | null;

export type PlayerRound = {
  id: number;
  ante: string;
  sideBet: string;
  cards: string[];
  action: PlayerAction;
  actionCount: number;
  hand: string;
  expectedHand: string;
  multiplier: string;
  winnings: string;
  bonusWin: string;
};

export type Round = {
  deck: string[];
  players: PlayerRound[];
  community: string[];
  dealt: boolean;
};

const ANTES = [10, 15, 20, 25, 50, 75, 100];
const SIDE_BETS = [5, 10];
const HAND_WEIGHTS = [
  'noGame', 'noGame', 'pair', 'pair', 'pair', 'twoPair', 'twoPair', 'trips',
  'straight', 'flush', 'fullHouse', 'quads', 'straightFlush', 'royal',
] as const;

export const deckOf = () =>
  [...'23456789TJQKA'].flatMap(rank => [...'shdc'].map(suit => rank + suit));

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function shuffledDeck(random = Math.random): string[] {
  return shuffle(deckOf(), random);
}

export function dealFrom(deck: string[], count: number): { cards: string[]; deck: string[] } {
  if (!Number.isInteger(count) || count < 0 || count > deck.length) {
    throw new Error('Недостаточно карт в колоде.');
  }
  return { cards: deck.slice(0, count), deck: deck.slice(count) };
}

function randomNoGame(available: string[], random: () => number): string[] {
  for (let attempt = 0; attempt < 500; attempt++) {
    const cards = shuffle(available, random).slice(0, 5);
    if (rankRussianHand(cards).hand === 'noGame') return cards;
  }
  throw new Error('Не удалось собрать случайную комбинацию без игры.');
}

function randomRussianHand(available: string[], random: () => number): { hand: string; cards: string[] } {
  const candidates = shuffle([...HAND_WEIGHTS], random);
  for (const hand of candidates) {
    if (hand === 'noGame') {
      const cards = randomNoGame(available, random);
      return { hand, cards };
    }
    const item = MULTIPLIER_ITEMS.find(candidate => candidate.first === hand && !candidate.second);
    if (!item) throw new Error(`Не найдена комбинация Русского покера: ${hand}`);
    for (let attempt = 0; attempt < 100; attempt++) {
      const cards = cardsForMultiplier(item, random);
      if (cards.every(card => available.includes(card))) return { hand, cards };
    }
  }
  throw new Error('Не удалось раздать уникальные комбинации Русского покера.');
}

function handOf(cards: string[], game: Game): string {
  if (game === 'russian') {
    const ranked = rankRussianHand(cards);
    const item = MULTIPLIER_ITEMS.find(item =>
      item.first === ranked.hand && item.second === ranked.second?.hand,
    );
    if (item) return item.id;
    return ranked.second ? `${ranked.hand}+${ranked.second.hand}` : ranked.hand;
  }
  const best = bestHand(cards);
  return best.category === 'straightFlush' && Math.min(...best.best.map(rankOf)) === 10
    ? 'royal'
    : best.category satisfies UltimateHand;
}

export function newRound(random = Math.random): Round {
  const antes = shuffle([...ANTES], random).slice(0, 3);
  const sideBets = Array.from({ length: 3 }, () => SIDE_BETS[Math.floor(random() * SIDE_BETS.length)]);
  return {
    deck: shuffledDeck(random),
    dealt: false,
    community: [],
    players: antes.map((ante, index) => ({
      id: index + 1,
      ante: String(ante),
      sideBet: String(sideBets[index]),
      cards: [],
      action: null,
      actionCount: 0,
      hand: '',
      expectedHand: '',
      multiplier: '',
      winnings: '',
      bonusWin: '',
    })),
  };
}

export function dealRound(round: Round, game: Game, random = Math.random): Round {
  if (round.dealt) return round;

  let deck = round.deck;
  const players = game === 'russian'
    ? round.players.map(player => {
      const generatedHand = randomRussianHand(deck, random);
      const used = new Set(generatedHand.cards);
      deck = deck.filter(card => !used.has(card));
      return { ...player, cards: generatedHand.cards, expectedHand: generatedHand.hand };
    })
    : round.players.map(player => {
      const draw = dealFrom(deck, 2);
      deck = draw.deck;
      return { ...player, cards: draw.cards, expectedHand: '' };
    });
  let community: string[] = [];

  if (game === 'ultimate') {
    const draw = dealFrom(deck, 5);
    community = draw.cards;
    deck = draw.deck;
  }

  const dealt = { ...round, deck, players, community, dealt: true };
  if (game === 'ultimate') {
    return {
      ...dealt,
      players: dealt.players.map(player => ({
        ...player,
        expectedHand: handOf([...player.cards, ...community], game),
      })),
    };
  }

  return dealt.players.reduce(
    (current, player) => random() < 0.5
      ? addRandomCard(current, player.id, game, random)
      : exchangeRandomCards(current, player.id, random),
    dealt,
  );
}

export function addRandomCard(round: Round, playerId: number, game: Game, random = Math.random): Round {
  const player = round.players.find(item => item.id === playerId);
  if (!round.dealt || game !== 'russian' || !player || player.action || player.cards.length !== 5) return round;

  const draw = dealFrom(shuffle(round.deck, random), 1);
  const updated: Round = {
    ...round,
    deck: draw.deck,
    players: round.players.map(item => item.id === playerId
      ? { ...item, cards: [...item.cards, ...draw.cards], action: 'add', actionCount: 1 }
      : item),
  };
  return {
    ...updated,
    players: updated.players.map(item => item.id === playerId
      ? {
        ...item,
        hand: '',
        expectedHand: handOf(item.cards, game),
        multiplier: '',
        winnings: '',
        bonusWin: '',
      }
      : item),
  };
}

export function exchangeRandomCards(round: Round, playerId: number, random = Math.random): Round {
  const player = round.players.find(item => item.id === playerId);
  if (!round.dealt || !player || player.action || !player.cards.length) return round;

  const count = 1 + Math.floor(random() * player.cards.length);
  const indexes = shuffle(player.cards.map((_, index) => index), random).slice(0, count);
  const draw = dealFrom(shuffle(round.deck, random), count);
  let nextCard = 0;
  const cards = player.cards.map((card, index) =>
    indexes.includes(index) ? draw.cards[nextCard++] : card,
  );

  const updated: Round = {
    ...round,
    deck: draw.deck,
    players: round.players.map(item => item.id === playerId
      ? { ...item, cards, action: 'exchange', actionCount: count }
      : item),
  };
  return {
    ...updated,
    players: updated.players.map(item => item.id === playerId
      ? {
        ...item,
        hand: '',
        expectedHand: handOf(item.cards, 'russian'),
        multiplier: '',
        winnings: '',
        bonusWin: '',
      }
      : item),
  };
}

export type AnswerCheck = {
  correct: boolean;
  errors: string[];
  expected: { hand: string; multiplier: number; winnings: number; bonusWin: number };
};

export function checkPlayerAnswer(game: Game, player: PlayerRound): AnswerCheck {
  const wager = Number(player.ante);
  const sideBet = Number(player.sideBet);
  const russian = game === 'russian';
  const tableHand = player.expectedHand === 'fullHouse' ? 'full' : player.expectedHand;
  let handMultiplier: number;
  let bonusWin: number;
  if (russian) {
    if (sideBet !== 5 && sideBet !== 10) throw new Error('Некорректная бонусная ставка Русского покера.');
    const ranked = rankRussianHand(player.cards);
    handMultiplier = russianMultiplier(ranked);
    bonusWin = player.action === 'exchange'
      ? 0
      : bonusProfit(ranked.hand, sideBet, player.action === 'add' ? '30' : '100');
  } else {
    handMultiplier = (DealerRules.blind as Record<string, number>)[tableHand] ?? 0;
    const bonusMultiplier = (DealerRules.trips as Record<string, number>)[tableHand] ?? 0;
    bonusWin = Math.round(sideBet * bonusMultiplier);
  }
  const expected = {
    hand: player.expectedHand,
    multiplier: handMultiplier,
    winnings: Math.round(wager * handMultiplier),
    bonusWin,
  };
  const errors: string[] = [];
  if (player.hand !== expected.hand) errors.push('Комбинация');
  if (player.multiplier.trim() === '' || Number(player.multiplier) !== expected.multiplier) errors.push('Коэффициент');
  if (player.winnings.trim() === '' || Number(player.winnings) !== expected.winnings) errors.push('Выигрыш');
  if (player.bonusWin.trim() === '' || Number(player.bonusWin) !== expected.bonusWin) errors.push('Бонус');
  return { correct: errors.length === 0, errors, expected };
}

export function chipAmount(value: string): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
}
