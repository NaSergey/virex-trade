import { OTIUM_ANTES } from './otium';
import { bestHand, categoryOf, evaluate5, rankOf, scoreRanks } from '../dealer/rank';

export const HANDS = [
  { id: 'noGame', en: 'No game', ru: 'Нет игры', multiplier: 0, example: 'As Qd 9c 6h 2s' },
  { id: 'aceKing', en: 'Ace-King', ru: 'Туз-король', multiplier: 1, example: 'As Kd 9c 6h 2s' },
  { id: 'pair', en: 'One pair', ru: 'Пара', multiplier: 1, example: 'As Ad 9c 6h 2s' },
  { id: 'twoPair', en: 'Two pair', ru: 'Две пары', multiplier: 2, example: 'As Ad 9c 9h 2s' },
  { id: 'trips', en: 'Three of a kind', ru: 'Тройка', multiplier: 3, example: 'As Ad Ac 6h 2s' },
  { id: 'straight', en: 'Straight', ru: 'Стрит', multiplier: 4, example: '5s 6d 7c 8h 9s' },
  { id: 'flush', en: 'Flush', ru: 'Флеш', multiplier: 5, example: 'As Js 9s 6s 2s' },
  { id: 'fullHouse', en: 'Full house', ru: 'Фулл-хаус', multiplier: 7, example: 'As Ad Ac 6h 6s' },
  { id: 'quads', en: 'Four of a kind', ru: 'Каре', multiplier: 20, example: 'As Ad Ac Ah 2s' },
  { id: 'straightFlush', en: 'Straight flush', ru: 'Стрит-флеш', multiplier: 50, example: '5s 6s 7s 8s 9s' },
  { id: 'royal', en: 'Royal flush', ru: 'Роял-флеш', multiplier: 100, example: 'Ts Js Qs Ks As' },
] as const;
export type HandId = typeof HANDS[number]['id'];
export const handName = (id: HandId) => HANDS.find(h => h.id === id)!;
export const OUTCOMES = [
  { id: 'noGame', en: 'Dealer no game', ru: 'У дилера нет игры' },
  { id: 'win', en: 'Player wins', ru: 'Игрок выиграл' },
  { id: 'lose', en: 'Dealer wins', ru: 'Игрок проиграл' },
  { id: 'tie', en: 'Standoff', ru: 'Ничья' },
  { id: 'fold', en: 'Fold', ru: 'Пас' },
] as const;
export type Outcome = typeof OUTCOMES[number]['id'];
export type Mode = 'basic' | 'advanced' | 'weak';
export type Weakness = 'dealer' | 'hand' | 'outcome' | 'payout' | 'double';
export type Box = { id: number; cards: string[]; ante: number; bet: number; action: 'bet' | 'fold'; purchase: 'none' | 'sixth' | 'exchange'; insurance: number };
export type Deal = { dealer: string[]; boxes: Box[]; mode: Mode; focus?: Weakness };
type Combination = { hand: HandId; score: number; cards: string[]; significant: string[] };
export type Ranked = { hand: HandId; score: number; best: string[]; second: Combination | null };
export type Settlement = { hand: Ranked; outcome: Outcome; payout: number; returned: number; collected: number; reason: string };

function kind(score: number): HandId {
  const category = categoryOf(score);
  if (category === 'high') { const ranks = scoreRanks(score); return ranks[0] === 14 && ranks[1] === 13 ? 'aceKing' : 'noGame'; }
  return category === 'straightFlush' && scoreRanks(score)[0] === 14 ? 'royal' : category;
}
function significant(cards: string[], hand: HandId): string[] {
  if (hand === 'aceKing') return cards.filter(c => rankOf(c) >= 13);
  if (hand === 'pair' || hand === 'twoPair' || hand === 'trips' || hand === 'quads') {
    return cards.filter(c => cards.filter(other => rankOf(other) === rankOf(c)).length > 1);
  }
  return cards;
}
function chooseFive(cards: string[]): string[][] {
  if (cards.length === 5) return [cards];
  return cards.map((_, i) => cards.filter((_, j) => i !== j));
}
export function rankHand(cards: string[]): Ranked {
  const main = bestHand(cards);
  const hand = kind(main.score);
  if (hand === 'noGame' || hand === 'aceKing') return { hand, score: main.score, best: main.best, second: null };
  const candidates: Combination[] = [];
  for (const subset of chooseFive(cards)) {
    const score = evaluate5(subset), id = kind(score);
    if (id !== 'noGame' && id !== 'aceKing') candidates.push({ hand: id, score, cards: subset, significant: significant(subset, id) });
  }
  for (const ace of cards.filter(c => rankOf(c) === 14)) for (const king of cards.filter(c => rankOf(c) === 13))
    candidates.push({ hand: 'aceKing', score: 0, cards: [ace, king], significant: [ace, king] });
  // Five-card hands may only add a distinct Ace-King; six-card hands may
  // add a second combination using genuinely different significant cards.
  const primary = candidates.filter(c => c.score === main.score);
  // Replacing one straight card with another card of the same rank does not
  // make a second straight. The extra card may instead form a payable pair.
  const secondary = candidates.filter(c => !(hand === 'straight' && c.hand === 'straight' && c.score === main.score) && (cards.length === 6 || c.hand === 'aceKing') && primary.some(p =>
    c.significant.some(card => !p.significant.includes(card)) && p.significant.some(card => !c.significant.includes(card))
  )).sort((a, b) => handName(b.hand).multiplier - handName(a.hand).multiplier || b.score - a.score);
  // Otium instructor: when the extra off-suit card completes Ace-King
  // alongside a flush, that is the payable second hand, not a straight.
  const aceKing = hand === 'flush' && secondary[0]?.hand === 'straight'
    ? secondary.find(c => c.hand === 'aceKing') : undefined;
  return { hand, score: main.score, best: main.best, second: aceKing ?? secondary[0] ?? null };
}
export const qualifies = (dealer: Ranked) => dealer.hand !== 'noGame';
export function betMultiplier(first: HandId, second?: HandId): number {
  // Two overlapping two-pair hands in six cards pay once per distinct pair.
  if (first === 'twoPair' && second === 'twoPair') return 3;
  return handName(first).multiplier + (second ? handName(second).multiplier : 0);
}
export const multiplier = (hand: Ranked) => betMultiplier(hand.hand, hand.second?.hand);
export function settleBox(dealer: Ranked, box: Box): Settlement {
  const hand = rankHand(box.cards);
  const bankedFee = box.purchase === 'none' ? 0 : box.ante;
  const stake = box.ante + box.bet;
  let outcome: Outcome, payout = 0, returned = 0;
  if (box.action === 'fold') outcome = 'fold';
  else if (!qualifies(dealer)) { outcome = 'noGame'; payout = box.ante + box.insurance; returned = stake + box.insurance; }
  else if (hand.score > dealer.score) { outcome = 'win'; payout = box.bet * multiplier(hand); returned = stake; }
  else if (hand.score === dealer.score) { outcome = 'tie'; returned = stake; }
  else outcome = 'lose';
  const collected = stake + box.insurance - returned + bankedFee;
  const rankText = (r: number) => ['J','Q','K','A'][r - 11] ?? String(r);
  const a = scoreRanks(hand.score), b = scoreRanks(dealer.score), diff = a.findIndex((r, i) => r !== b[i]);
  const comparison = hand.hand !== dealer.hand ? handName(hand.hand).en + ' против ' + handName(dealer.hand).en + '. '
    : diff >= 0 ? 'Одинаковая категория; решающий ранг: ' + rankText(a[diff]) + ' против ' + rankText(b[diff]) + '. ' : '';
  const reason = outcome === 'fold' ? 'Пас: Ante забирается; BET не поставлен.'
    : outcome === 'noGame' ? 'У дилера нет квалификации: выигрыш Ante 1:1' + (box.insurance ? ' и страховка 1:1' : '') + ', BET возвращается.'
    : outcome === 'tie' ? 'Лучшие пять карт равны по силе, масть и шестая карта не решают ничью. Ante и BET возвращаются.'
    : outcome === 'win' ? comparison + 'Рука игрока старше: BET × ' + multiplier(hand) + (hand.second ? ' (две комбинации)' : '') + '. Ante и BET возвращаются.'
    : comparison + 'Рука дилера старше: Ante и BET забираются.';
  return { hand, outcome, payout, returned, collected, reason };
}

const RANKS = [...'23456789TJQKA'], SUITS = [...'shdc'];
const DECK = RANKS.flatMap(r => SUITS.map(s => r + s));
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const pick = (n: number, random: () => number) => Math.floor(random() * n);
const cards = (text: string) => text.split(' ');
const CASES = [
  ['7s 7d 9c 4h 2s', 'As Ks Qs Js Ts 9s'], // Royal + straight flush
  ['7s 7d 9c 4h 2s', '5c 5d 5h Ac Ad Ks'], // full house + AK
  ['As Kd 9c 6h 2s', 'Qh Qd 8c 8h 3c 3d'], // two pairs twice
  ['As Kd 9c 6d 2s', 'Jh 9h 7h 6h 5h 8s'], // flush + straight
  ['As Qd 9c 6h 2s', '5c 5d 5h Ac Ks'], // no game, insurance
  ['9s 8d 7h 6c 5s', '9c 8h 7s 6d 5c 4d'], // tie
  ['As Ad 9c 6h 2s', 'Ah Kc 9d 6c 2h'], // dealer pair vs AK
  ['As Kd 9c 6h 2s', 'Ah Ks 9d 6c 2h'], // AK tie
  ['As Kd 9c 6h 2s', 'Qh Qd 8c 8h 3c'], // double pair
  ['As Kd 9c 6h 2s', 'Ah Kh 8c 8d 3s'], // pair + AK
  ['As Qd 9c 6h 2s', '5c 5d 5h 8c 8d 8s'], // no game, double full house
  ['7s 7d 4c 3h 2s', 'Ah Ac Kh Th 6h'], // Otium: Two pairs (pair + AK)
  ['7s 7d 4c 3h 2s', 'Ah Ac Kh 9c 9h'], // Otium: Three pairs (two pair + AK)
  ['7s 7d 4c 3h 2s', 'Tc Ts Th Ac Kh'], // trips + AK
] as const;

export function makeDeal(mode: Mode, focus?: Weakness, random = Math.random): Deal {
  const count = 1 + pick(4, random);
  const advanced = mode !== 'basic';
  let dealer: string[] = [], special: string[] = [];
  if (advanced && (focus === 'double' || focus === 'payout' || focus === 'outcome' || focus === 'dealer' || focus === 'hand' || random() < 0.65)) {
    const options = focus === 'double' ? [0,1,2,3,9,10,11,12,13] : focus === 'dealer' ? [4,6,7,10]
      : focus === 'outcome' ? [4,5,6,7] : focus === 'payout' ? [0,1,2,3,4,9,10,11,12,13] : CASES.map((_, i) => i);
    const [d, p] = CASES[options[pick(options.length, random)]];
    const suits = shuffle(SUITS, random);
    const transform = (text: string) => shuffle(cards(text).map(c => c[0] + suits[SUITS.indexOf(c[1])]), random);
    dealer = transform(d); special = transform(p);
  }
  const used = new Set([...dealer, ...special]);
  const deck = shuffle(DECK.filter(c => !used.has(c)), random);
  if (!dealer.length) dealer = deck.splice(0, 5);
  const specialSeat = pick(count, random);
  const boxes = Array.from({ length: count }, (_, i): Box => {
    const targeted = special.length && i === specialSeat;
    const chosen = targeted ? special : deck.splice(0, advanced && random() < 0.35 ? 6 : 5);
    const ante = OTIUM_ANTES[pick(OTIUM_ANTES.length, random)];
    const action = !targeted && random() < 0.12 ? 'fold' : 'bet';
    const purchase = chosen.length === 6 ? 'sixth' : advanced && !targeted && random() < 0.15 ? 'exchange' : 'none';
    const bet = action === 'bet' ? ante * 2 : 0;
    const ranked = rankHand(chosen);
    const insurance = advanced && action === 'bet' && handName(ranked.hand).multiplier >= 3 && random() < 0.5
      ? ante * (1 + pick(multiplier(ranked), random)) : 0;
    return { id: i + 1, cards: chosen, ante, bet, action, purchase, insurance };
  });
  return { dealer, boxes, mode, focus };
}
