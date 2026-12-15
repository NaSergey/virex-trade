import { dealRound, rankPlayers, settle, type Deal, type HandId } from './model';
import { chooseFocus, comparisonKind, type ComparisonKind, type RoundRecord, type TrainingFocus } from './stats';

const RANKS = [...'23456789TJQKA'];
const SUITS = [...'shdc'];
const DECK = RANKS.flatMap(rank => SUITS.map(suit => rank + suit));

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function fiveCards(hand: HandId, random: () => number): string[] {
  const pick = (n: number) => Math.floor(random() * n);
  const ranks = shuffle(RANKS, random);
  if (hand === 'straight' || hand === 'straightFlush' || hand === 'royal') {
    const high = hand === 'royal' ? 14 : 5 + pick(hand === 'straightFlush' ? 9 : 10);
    const sequence = high === 5 ? [...'A2345'] : RANKS.slice(high - 6, high - 1);
    const suit = pick(4);
    return sequence.map((rank, i) => rank + SUITS[hand === 'straight'
      ? i === 0 ? suit : i === 1 ? (suit + 1 + pick(3)) % 4 : pick(4)
      : suit]);
  }
  if (hand === 'flush') {
    const suit = SUITS[pick(4)];
    return ranks.slice(0, 5).map(rank => rank + suit);
  }
  const shape = {
    high: [1, 1, 1, 1, 1], pair: [2, 1, 1, 1], twoPair: [2, 2, 1],
    trips: [3, 1, 1], fullHouse: [3, 2], quads: [4, 1],
  }[hand];
  return shape.flatMap((count, i) => shuffle(SUITS, random).slice(0, count).map(suit => ranks[i] + suit));
}

function targetedHand(hand: HandId, random: () => number): Deal | null {
  for (let attempt = 0; attempt < 100; attempt++) {
    const base = dealRound(false, random);
    const target = Math.floor(random() * base.players.length);
    const five = shuffle(fiveCards(hand, random), random);
    const remaining = shuffle(DECK.filter(card => !five.includes(card)), random);
    const share = 3 + Math.floor(random() * 2); // three or four of the target's best cards on the board
    const board = shuffle([...five.slice(0, share), ...remaining.splice(0, 5 - share)], random);
    const players = base.players.map((p, i) => ({
      ...p,
      cards: i === target ? shuffle([...five.slice(share), ...remaining.splice(0, share - 3)], random) : remaining.splice(0, 2),
    }));
    const deal = { ...base, board, players };
    if (rankPlayers(deal)[target].hand === hand) return deal;
  }
  return null;
}

/** Distribution of the strongest hand in a training showdown, not per player. */
export const TRAINING_HAND_WEIGHTS = [
  { hand: 'royal', weight: 3 },
  { hand: 'straightFlush', weight: 5 },
  { hand: 'quads', weight: 7 },
  { hand: 'fullHouse', weight: 15 },
  { hand: 'flush', weight: 15 },
  { hand: 'straight', weight: 15 },
  { hand: 'trips', weight: 10 },
  { hand: 'twoPair', weight: 15 },
  { hand: 'pair', weight: 10 },
  { hand: 'high', weight: 5 },
] as const satisfies readonly { hand: HandId; weight: number }[];

const strengthOrder: HandId[] = [...TRAINING_HAND_WEIGHTS].reverse().map(item => item.hand);
const handStrength = (board: string[], cards: string[]) =>
  strengthOrder.indexOf(rankPlayers({ board, players: [{ id: 1, cards, bet: 5 }], button: 1 })[0].hand);

export function sampleTrainingHand(random = Math.random): HandId {
  let roll = random() * 100;
  for (const item of TRAINING_HAND_WEIGHTS) {
    roll -= item.weight;
    if (roll < 0) return item.hand;
  }
  return 'high';
}

/** Choose other hole cards without allowing the strongest category to change.
 * Try random pairs first, then a bounded exhaustive search of the remaining deck. */
function takeHoleCards(board: string[], rest: string[], maxStrength: number, random: () => number): string[] | null {
  const take = (i: number, j: number) => {
    const cards = [rest[i], rest[j]];
    if (handStrength(board, cards) > maxStrength) return null;
    rest.splice(Math.max(i, j), 1); rest.splice(Math.min(i, j), 1);
    return cards;
  };
  for (let attempt = 0; attempt < 18; attempt++) {
    const i = Math.floor(random() * rest.length);
    let j = Math.floor(random() * (rest.length - 1));
    if (j >= i) j++;
    const cards = take(i, j);
    if (cards) return cards;
  }
  for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) {
    const cards = take(i, j);
    if (cards) return cards;
  }
  return null;
}

function buildStrongestDeal(base: Deal, hand: HandId, random: () => number): Deal | null {
  const maxStrength = strengthOrder.indexOf(hand);
  for (let attempt = 0; attempt < 60; attempt++) {
    const target = Math.floor(random() * base.players.length);
    const five = shuffle(fiveCards(hand, random), random);
    const rest = shuffle(DECK.filter(card => !five.includes(card)), random);
    const share = random() < 0.1 ? 5 : 3 + Math.floor(random() * 2);
    const board = shuffle([...five.slice(0, share), ...rest.splice(0, 5 - share)], random);
    const targetCards = shuffle([...five.slice(share), ...rest.splice(0, share - 3)], random);
    if (handStrength(board, targetCards) !== maxStrength) continue;
    const players = [];
    for (let i = 0; i < base.players.length; i++) {
      const cards = i === target ? targetCards : takeHoleCards(board, rest, maxStrength, random);
      if (!cards) break;
      players.push({ ...base.players[i], cards });
    }
    if (players.length === base.players.length) return { ...base, board, players };
  }
  return null;
}

// Verified seven-seat layouts for the rare case a bounded construction
// cannot find a valid deal. The first hand always has the target category.
// Any subset containing that hand is valid, and suits/seats are randomized.
const GUARANTEED_LAYOUTS: Record<HandId, readonly [string, ...string[]]> = {
  royal: ['Kd Td Jd Qd Ad', '7h 4s', '6s 8d', '4c Kh', 'Qs Kc', '8c 9s', 'Th 3d', 'Qh Ts'],
  straightFlush: ['Js 7d 9d 8c Td', 'Jd 8d', '4s Ks', 'Kh 6h', '2c 9c', 'Ac Jc', '3c Jh', '5h Tc'],
  quads: ['Ac Kc 9s Kh 9h', 'Kd Ks', '6h Ah', '7h 4c', '6d 2d', '8d Qd', '8c 3d', 'Jc 4h'],
  fullHouse: ['Ac Kc 9c Kh 9h', '9s Ks', '6h Ah', '7h 4c', '6d 2d', '8d Qc', '8c 3d', 'Qs 4h'],
  flush: ['Jd Kd 9d Qd 2d', '7d 4h', '6h 8c', '5s Kc', 'Qh As', '9s 9h', 'Tc 3c', 'Qs Qc'],
  straight: ['Ac 8d Qc Th 9h', 'Jc 9c', '6h Ah', 'Qd 4h', '9s 3d', '8c Kd', '7h 4c', '6d 2d'],
  trips: ['9d 3h 3s 7s 3c', 'Ah Qd', 'Ac Jh', 'Kc 6d', 'Jd Qs', '8d Qh', '2s 8h', '4c 8s'],
  twoPair: ['9d 7s 3s 7d 3c', '6c 6d', 'Th Ah', 'Ks Qd', 'Kc 6h', 'Jd Qs', '8d Qh', '2s 5d'],
  pair: ['8c As 8h 2c 5h', '9h Kc', '3c Kd', 'Qc 3h', 'Jh 7c', 'Tc 6d', '4d 9d', '3s 6c'],
  high: ['Td Qh 2d 8s Jh', '3s Ad', 'Ac 7s', 'Kc 6s', 'Kd 7d', '7c 5d', '3d 6h', '5s 4s'],
};

function fallbackStrongestDeal(base: Deal, hand: HandId, random: () => number): Deal {
  const [board, best, ...others] = GUARANTEED_LAYOUTS[hand];
  const suits = shuffle(SUITS, random);
  const transform = (text: string) => text.split(' ').map(card => card[0] + suits[SUITS.indexOf(card[1])]);
  const hands = shuffle([best, ...shuffle(others, random).slice(0, base.players.length - 1)], random);
  return { ...base, board: shuffle(transform(board), random), players: base.players.map((p, i) => ({
    ...p, cards: shuffle(transform(hands[i]), random),
  })) };
}

export function trainingDeal(sidePots = false, random = Math.random): Deal {
  const hand = sampleTrainingHand(random);
  const base = dealRound(sidePots, random);
  const deal = buildStrongestDeal(base, hand, random);
  if (deal) return deal;
  return fallbackStrongestDeal(base, hand, random);
}

/** At least two equal winners; rare fallback is a royal flush on the board. */
function tiedDeal(random: () => number): Deal {
  for (let attempt = 0; attempt < 80; attempt++) {
    const deal = dealRound(false, random);
    if (settle(deal)[0].winners.length > 1) return deal;
  }
  const base = dealRound(false, random);
  const board = shuffle(fiveCards('royal', random), random);
  const rest = shuffle(DECK.filter(card => !board.includes(card)), random);
  return { ...base, board, players: base.players.map(p => ({ ...p, cards: rest.splice(0, 2) })) };
}

/** Focus on similar strongest hands with a real rank/kicker difference, not just a random showdown. */
function comparisonDeal(random: () => number): Deal | null {
  for (let attempt = 0; attempt < 80; attempt++) {
    const deal = dealRound(false, random);
    const ranked = rankPlayers(deal).sort((a, b) => b.score - a.score);
    if (ranked[0].hand === ranked[1].hand && ranked[0].score > ranked[1].score) return deal;
  }
  return null;
}


const COMPARISON_TEMPLATES: Record<Exclude<ComparisonKind, 'category' | 'straightHigh' | 'straightFlushHigh'>, [string, string, string]> = {
  highCard: ['2s 5d 8h Tc Qs', 'As 7d', 'Ks 6d'],
  kicker: ['Ac 7d 6s 4c 2d', 'Ah Kd', 'As Qd'],
  pairRank: ['2s 5d 8h Tc Qs', 'As Ad', 'Ks Kd'],
  topPair: ['2s 5d 8h Tc Qs', 'Qh Th', '8s Ts'],
  lowPair: ['2s 5d 8h Tc Qs', 'Qh Th', 'Qd 8s'],
  tripsRank: ['2s 5d 8h Tc Qs', 'Qh Qd', 'Th Td'],
  flushRank: ['As 9s 4s 2d Kh', 'Qs Js', 'Ts 8s'],
  fullHouseTrips: ['8s 8d 5h 5c 2s', '8h Ad', '5s Kd'],
  fullHousePair: ['As Ad Ah 4c 2s', 'Ks Kd', 'Qs Qd'],
  quadRank: ['Ks Kd 2h 2c 7s', 'Kh Kc', '2s 2d'],
};

function closestComparison(deal: Deal): ComparisonKind | null {
  const ranked = rankPlayers(deal).sort((a, b) => b.score - a.score);
  return ranked[0].score > ranked[1].score ? comparisonKind(ranked[0], ranked[1]) : null;
}

function comparisonTemplate(kind: ComparisonKind, random: () => number): Deal {
  const base = dealRound(false, random);
  let board: string[], first: string[], second: string[];
  if (kind === 'straightHigh' || kind === 'straightFlushHigh') {
    const suits = shuffle(SUITS, random);
    const start = 1 + Math.floor(random() * 8);
    const sequence = RANKS.slice(start, start + 4);
    board = sequence.map((rank, i) => rank + suits[kind === 'straightFlushHigh' ? 0 : i]);
    first = [RANKS[start + 4] + suits[0]];
    second = [RANKS[start - 1] + suits[kind === 'straightFlushHigh' ? 0 : 1]];
    const used = new Set([...board, ...first, ...second]);
    const rest = shuffle(DECK.filter(card => !used.has(card)), random);
    board.push(rest.shift()!); first.push(rest.shift()!); second.push(rest.shift()!);
  } else if (kind === 'category') return base;
  else {
    const [b, f, s] = COMPARISON_TEMPLATES[kind];
    const ranks = shuffle(RANKS, random), suits = shuffle(SUITS, random);
    const transform = (cards: string) => cards.split(' ').map(card => ranks[RANKS.indexOf(card[0])] + suits[SUITS.indexOf(card[1])]);
    board = transform(b); first = transform(f); second = transform(s);
  }
  const used = new Set([...board, ...first, ...second]);
  const rest = shuffle(DECK.filter(c => !used.has(c)), random);
  const targets = shuffle(base.players.map(p => p.id), random).slice(0, 2);
  return { ...base, board: shuffle(board, random), players: base.players.map(p => ({
    ...p, cards: p.id === targets[0] ? first : p.id === targets[1] ? second : rest.splice(0, 2),
  })) };
}

function directedComparison(kind: ComparisonKind, random: () => number): Deal | null {
  // First seek an ordinary random showdown, then construct a randomized board
  // and two rival hands; only return a deal whose evaluator confirms the case.
  for (let attempt = 0; attempt < 25; attempt++) {
    const deal = dealRound(false, random);
    if (closestComparison(deal) === kind) return deal;
  }
  for (let attempt = 0; attempt < 140; attempt++) {
    const deal = comparisonTemplate(kind, random);
    if (closestComparison(deal) === kind) return deal;
  }
  return null;
}

export function focusedDeal(focus: TrainingFocus, random = Math.random): { deal: Deal; focus: TrainingFocus } {
  if (focus.kind === 'hand') {
    const deal = targetedHand(focus.hand, random);
    if (deal) return { deal, focus };
  } else if (focus.kind === 'comparison') {
    const deal = directedComparison(focus.comparison, random);
    if (deal) return { deal, focus };
  } else if (focus.kind === 'side') {
    return { deal: dealRound(true, random), focus };
  } else if (focus.kind === 'split') {
    return { deal: tiedDeal(random), focus };
  } else if (focus.kind === 'winner') {
    const deal = comparisonDeal(random);
    if (deal) return { deal, focus };
  } else if (focus.kind === 'bank') {
    // Practice both equal contributions and sums with several different all-ins.
    const side = random() < 0.5;
    for (let attempt = 0; attempt < 30; attempt++) {
      const deal = dealRound(side, random);
      if (deal.players.length >= 5) return { deal, focus };
    }
  }
  return { deal: dealRound(random() < 0.3, random), focus: { kind: 'mixed' } };
}

export type PracticeMode = 'normal' | 'adaptive' | 'boosted';

/** Always use the original shuffled deck for ordinary practice. Weighted
 * distributions are opt-in and never interfere with adaptive targets. */
export function createPracticeDeal(mode: PracticeMode, sidePots: boolean, history: RoundRecord[], random = Math.random): {
  deal: Deal; focus?: TrainingFocus;
} {
  if (mode === 'adaptive') return focusedDeal(chooseFocus(history, random), random);
  if (mode === 'boosted') return { deal: trainingDeal(sidePots, random), focus: { kind: 'boosted' } };
  return { deal: dealRound(sidePots, random) };
}
