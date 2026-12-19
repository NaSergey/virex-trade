import { drawStake } from '../poker-hub/stakes';
import { bestHand, rankOf, scoreRanks } from '../dealer/rank';

export const HANDS = [
  { id: 'high', en: 'High card', ru: 'Старшая карта', example: 'As Jd 9c 6h 2s', rule: 'Нет комбинации' },
  { id: 'pair', en: 'One pair', ru: 'Пара', example: 'As Ad 9c 6h 2s', rule: 'Две карты одного ранга' },
  { id: 'twoPair', en: 'Two pair', ru: 'Две пары', example: 'As Ad 9c 9h 2s', rule: 'Две разные пары' },
  { id: 'trips', en: 'Three of a kind', ru: 'Тройка', example: 'As Ad Ac 6h 2s', rule: 'Три карты одного ранга' },
  { id: 'straight', en: 'Straight', ru: 'Стрит', example: '5s 6d 7c 8h 9s', rule: 'Пять карт подряд; A также бывает единицей' },
  { id: 'flush', en: 'Flush', ru: 'Флеш', example: 'As Js 9s 6s 2s', rule: 'Пять карт одной масти' },
  { id: 'fullHouse', en: 'Full house', ru: 'Фулл-хаус', example: 'As Ad Ac 6h 6s', rule: 'Тройка и пара' },
  { id: 'quads', en: 'Four of a kind', ru: 'Каре', example: 'As Ad Ac Ah 2s', rule: 'Четыре карты одного ранга' },
  { id: 'straightFlush', en: 'Straight flush', ru: 'Стрит-флеш', example: '5s 6s 7s 8s 9s', rule: 'Пять подряд одной масти' },
  { id: 'royal', en: 'Royal flush', ru: 'Роял-флеш', example: 'Ts Js Qs Ks As', rule: 'Стрит-флеш от десятки до туза' },
] as const;
export type HandId = typeof HANDS[number]['id'];
export const handName = (id: HandId) => HANDS.find(hand => hand.id === id)!;
export type Player = { id: number; cards: string[]; bet: number };
export type Deal = { board: string[]; players: Player[]; button: number };
export type Ranked = Player & { hand: HandId; score: number; best: string[] };
export type Pot = { amount: number; eligible: number[]; winners: number[]; payouts: Record<number, number> };

const CHIP_STEP = 5;
const MAX_STAKE_UNITS = 200; // 5–1000 in steps of 5
const contributions=Array.from({length:MAX_STAKE_UNITS},(_,i)=>(i+1)*CHIP_STEP);
export function dealRound(sidePots = false, random = Math.random): Deal {
  const pick = (n: number) => Math.floor(random() * n);
  const count = 3 + pick(5);
  const deck = [...'23456789TJQKA'].flatMap(rank => [...'shdc'].map(suit => rank + suit));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const stake = drawStake(sidePots?contributions.slice(1):contributions,'holdem',[],random);
  const cap = stake / CHIP_STEP;
  const bets = Array.from({ length: count }, (_, i) => {
    if (!sidePots) return stake;
    // Two matched contributions and one guaranteed shorter all-in.
    const units = i < 2 ? cap : 1 + pick(i === 2 ? cap - 1 : cap);
    return units * CHIP_STEP;
  });
  // At least two players match the largest contribution (no uncalled bet).
  for (let i = bets.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [bets[i], bets[j]] = [bets[j], bets[i]];
  }
  return {
    board: deck.slice(0, 5),
    players: bets.map((bet, i) => ({ id: i + 1, cards: deck.slice(5 + i * 2, 7 + i * 2), bet })),
    button: 1 + pick(count),
  };
}

export function rankPlayers(deal: Deal): Ranked[] {
  return deal.players.map(player => {
    const value = bestHand([...player.cards, ...deal.board]);
    const royal = value.category === 'straightFlush' && Math.min(...value.best.map(rankOf)) === 10;
    return { ...player, score: value.score, best: value.best, hand: royal ? 'royal' : value.category };
  });
}

/** Each contribution layer is a pot. Odd chips go clockwise from the button. */
export function settle(deal: Deal, ranked = rankPlayers(deal)): Pot[] {
  const levels = [...new Set(ranked.map(p => p.bet))].sort((a, b) => a - b);
  let prev = 0;
  return levels.map(level => {
    const eligible = ranked.filter(p => p.bet >= level);
    const amount = (level - prev) * eligible.length;
    prev = level;
    const best = Math.max(...eligible.map(p => p.score));
    const count = deal.players.length;
    const clockwise = (id: number) => (id - deal.button + count - 1) % count;
    const winners = eligible.filter(p => p.score === best).map(p => p.id).sort((a, b) => clockwise(a) - clockwise(b));
    const share = Math.floor(amount / winners.length);
    const remainder = amount % winners.length;
    return { amount, eligible: eligible.map(p => p.id), winners, payouts: Object.fromEntries(winners.map((id, i) => [id, share + Number(i < remainder)])) };
  });
}

const rankLabel = (rank: number) => ['J', 'Q', 'K', 'A'][rank - 11] ?? String(rank);
const rankList = (ranks: number[]) => ranks.map(rankLabel).join(', ');

/** Explain the actual best five cards, not just the category name. */
export function explainHand(player: Ranked): string {
  const ranks = scoreRanks(player.score);
  const [first, second, third] = ranks.map(rankLabel);
  switch (player.hand) {
    case 'high': return 'Нет пары или другой комбинации. Старшие карты: ' + rankList(ranks) + '.';
    case 'pair': return 'Пара ' + first + ', кикеры: ' + rankList(ranks.slice(1)) + '.';
    case 'twoPair': return 'Две пары: ' + first + ' и ' + second + ', кикер ' + third + '.';
    case 'trips': return 'Три карты ранга ' + first + ', кикеры: ' + rankList(ranks.slice(1)) + '.';
    case 'straight': return 'Пять карт подряд, старшая — ' + first + '.';
    case 'flush': return 'Пять карт одной масти: ' + rankList(ranks) + '.';
    case 'fullHouse': return 'Тройка ' + first + ' и пара ' + second + '.';
    case 'quads': return 'Четыре карты ранга ' + first + ', кикер ' + second + '.';
    case 'straightFlush': return 'Пять карт подряд одной масти, старшая — ' + first + '.';
    case 'royal': return '10, J, Q, K, A одной масти.';
  }
}

/** The first differing rank decides when the hand categories match. */
function explainComparison(winner: Ranked, loser: Ranked): string {
  if (winner.hand !== loser.hand) {
    return handName(winner.hand).en + ' сильнее ' + handName(loser.hand).en + '.';
  }
  const a = scoreRanks(winner.score);
  const b = scoreRanks(loser.score);
  const i = a.findIndex((rank, index) => rank !== b[index]);
  if (i < 0) return 'Лучшие пять карт равны по силе; масти не учитываются.';
  const values = rankLabel(a[i]) + ' против ' + rankLabel(b[i]) + '.';
  const kicker = 'Решает кикер: ' + values;
  let reason: string;
  switch (winner.hand) {
    case 'high':
    case 'flush':
      reason = 'Решает ' + (i + 1) + '-я по старшинству карта: ' + values; break;
    case 'pair':
      reason = i === 0 ? 'Пара старше: ' + values : 'Пары равны. ' + kicker; break;
    case 'twoPair':
      reason = i === 0 ? 'Старшая пара выше: ' + values : i === 1 ? 'Старшие пары равны, решает младшая пара: ' + values : 'Обе пары равны. ' + kicker; break;
    case 'trips':
      reason = i === 0 ? 'Тройка старше: ' + values : 'Тройки равны. ' + kicker; break;
    case 'straight':
    case 'straightFlush':
      reason = 'Старшая карта последовательности выше: ' + values; break;
    case 'fullHouse':
      reason = i === 0 ? 'Тройка старше: ' + values : 'Тройки равны, решает пара: ' + values; break;
    case 'quads':
      reason = i === 0 ? 'Каре старше: ' + values : 'Каре равны. ' + kicker; break;
    case 'royal':
      reason = 'Лучшие пять карт равны по силе.'; break;
  }
  return 'У обоих ' + handName(winner.hand).en + '. ' + reason;
}

export function explainPotMistake(player: Ranked, pot: Pot, ranked: Ranked[]): string {
  const eligible = ranked.filter(p => pot.eligible.includes(p.id));
  const winners = eligible.filter(p => pot.winners.includes(p.id));
  if (!pot.winners.includes(player.id)) {
    const winner = winners[0];
    return 'Игрок ' + winner.id + ' сильнее игрока ' + player.id + ': ' + explainComparison(winner, player);
  }
  if (winners.length > 1) {
    return 'Игроки ' + winners.map(p => p.id).join(', ') + ' имеют одинаковую по силе лучшую пятёрку. Банк делится между ними.';
  }
  const runnerUp = eligible.filter(p => p.id !== player.id).sort((a, b) => b.score - a.score)[0];
  return runnerUp
    ? 'Игрок ' + player.id + ' сильнее ближайшего соперника (игрок ' + runnerUp.id + '): ' + explainComparison(player, runnerUp)
    : 'Игрок ' + player.id + ' — единственный претендент на этот банк.';
}

export function sameWinners(a: number[], b: number[]) {
  return a.length === b.length && a.every(id => b.includes(id));
}

export function spokenHand(text: string): HandId | undefined {
  const normalized = text.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
  const aliases: Record<string, HandId> = { pair: 'pair', 'two pairs': 'twoPair', trips: 'trips', quads: 'quads' };
  for (const hand of [...HANDS].reverse()) {
    if (normalized === hand.en.toLowerCase() || normalized.endsWith(' ' + hand.en.toLowerCase())) return hand.id;
  }
  return aliases[normalized] ?? Object.entries(aliases).find(([alias]) => normalized.endsWith(' ' + alias))?.[1];
}

export function spokenWinners(text: string, eligible: number[]): number[] {
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
  const tokens = text.toLowerCase().match(/\b(?:[1-7]|one|two|three|four|five|six|seven)\b/g) ?? [];
  const ids = [...new Set(tokens.map(t => Number(t) || words.indexOf(t)))];
  return ids.length && ids.every(id => eligible.includes(id)) ? ids : [];
}
