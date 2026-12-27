import DealerRules from '../dealer/practice/rules.js';
import { bonusProfit } from '../russian-poker/otium';
import type { HandId as RussianHand } from '../russian-poker/model';
import type { HandId as UltimateHand } from '../poker-dealer/model';

export type Outcome = 'win' | 'tie' | 'lose';
export type PayoutLine = {
  name: string;
  stake: number;
  profit: number;
  returned: number;
  total: number;
};
export type Payout = {
  lines: PayoutLine[];
  totalStake: number;
  totalReturn: number;
  net: number;
};

const handKey = (hand: string) => hand === 'fullHouse' ? 'full' : hand;

function payout(lines: PayoutLine[], totalStake: number): Payout {
  const totalReturn = lines.reduce((sum, line) => sum + line.total, 0);
  return { lines, totalStake, totalReturn, net: totalReturn - totalStake };
}

export function russianPayout(input: {
  ante: number;
  bonus: number;
  hand: RussianHand;
  dealerHand: RussianHand;
  outcome: Outcome;
  request: 'stand' | 'exchange' | 'sixth';
  folded: boolean;
}): Payout {
  const { ante, bonus, hand, dealerHand, outcome, request, folded } = input;
  const bet = folded ? 0 : ante * 2;
  const lines = DealerRules.settle('russian', {
    ante,
    bet,
    play: 0,
    side: 0,
    hand: handKey(hand),
    result: folded ? 'lose' : outcome,
    qualifies: folded || dealerHand !== 'noGame',
    odds: '',
  }) as PayoutLine[];
  const bonusWin = request === 'exchange' || !bonus
    ? 0
    : bonusProfit(hand, bonus, request === 'sixth' ? '30' : '100');
  if (bonus) {
    lines.push({
      name: 'Bonus',
      stake: bonus,
      profit: bonusWin,
      returned: bonusWin ? bonus : 0,
      total: bonusWin ? bonus + bonusWin : 0,
    });
  }
  if (request === 'exchange') {
    lines.push({ name: 'Обмен карт', stake: ante, profit: 0, returned: 0, total: 0 });
  }
  return payout(lines, ante + bet + bonus + (request === 'exchange' ? ante : 0));
}

export function ultimatePayout(input: {
  ante: number;
  trips: number;
  playMultiplier: 0 | 1 | 2 | 3 | 4;
  hand: UltimateHand;
  dealerHand: UltimateHand;
  outcome: Outcome;
  folded: boolean;
}): Payout {
  const { ante, trips, playMultiplier, hand, dealerHand, outcome, folded } = input;
  const play = ante * playMultiplier;
  const lines = DealerRules.settle('texas', {
    ante,
    bet: 0,
    play,
    side: trips,
    hand: handKey(hand),
    result: folded ? 'lose' : outcome,
    qualifies: folded || dealerHand !== 'high',
    odds: '',
  }) as PayoutLine[];
  return payout(lines, ante * 2 + play + trips);
}

export const deckOf = () => [...'23456789TJQKA'].flatMap(rank => [...'shdc'].map(suit => rank + suit));

export function shuffledDeck(random = Math.random): string[] {
  const deck = deckOf();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function dealFrom(deck: string[], count: number): { cards: string[]; deck: string[] } {
  if (!Number.isInteger(count) || count < 0 || count > deck.length) {
    throw new Error('Недостаточно карт в колоде.');
  }
  return { cards: deck.slice(0, count), deck: deck.slice(count) };
}
