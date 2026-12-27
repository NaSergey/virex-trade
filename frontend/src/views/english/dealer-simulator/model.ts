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
const SIDE_BETS = [5, 10, 15, 20, 25, 50];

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

export function newRound(random = Math.random): Round {
  const antes = shuffle([...ANTES], random).slice(0, 3);
  const sideBets = shuffle([...SIDE_BETS], random).slice(0, 3);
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
      multiplier: '',
      winnings: '',
      bonusWin: '',
    })),
  };
}

export function dealRound(round: Round, game: Game): Round {
  if (round.dealt) return round;

  let deck = round.deck;
  const cardsPerPlayer = game === 'russian' ? 5 : 2;
  const players = round.players.map(player => {
    const draw = dealFrom(deck, cardsPerPlayer);
    deck = draw.deck;
    return { ...player, cards: draw.cards };
  });
  let community: string[] = [];

  if (game === 'ultimate') {
    const draw = dealFrom(deck, 5);
    community = draw.cards;
    deck = draw.deck;
  }

  return { ...round, deck, players, community, dealt: true };
}

export function addRandomCard(round: Round, playerId: number, game: Game): Round {
  const player = round.players.find(item => item.id === playerId);
  if (!round.dealt || game !== 'russian' || !player || player.action) return round;

  const draw = dealFrom(round.deck, 1);
  return {
    ...round,
    deck: draw.deck,
    players: round.players.map(item => item.id === playerId
      ? { ...item, cards: [...item.cards, ...draw.cards], action: 'add', actionCount: 1 }
      : item),
  };
}

export function exchangeRandomCards(round: Round, playerId: number, random = Math.random): Round {
  const player = round.players.find(item => item.id === playerId);
  if (!round.dealt || !player || player.action || !player.cards.length) return round;

  const count = 1 + Math.floor(random() * player.cards.length);
  const indexes = shuffle(player.cards.map((_, index) => index), random).slice(0, count);
  const draw = dealFrom(round.deck, count);
  let nextCard = 0;
  const cards = player.cards.map((card, index) =>
    indexes.includes(index) ? draw.cards[nextCard++] : card,
  );

  return {
    ...round,
    deck: draw.deck,
    players: round.players.map(item => item.id === playerId
      ? { ...item, cards, action: 'exchange', actionCount: count }
      : item),
  };
}

export function chipAmount(value: string): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
}
