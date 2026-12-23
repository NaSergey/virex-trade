import rules from '../dealer/practice/rules.js';
import { dealRound, rankPlayers, type HandId } from '../poker-dealer/model';

export const outcomes = { win: 'Игрок', tie: 'Ничья', lose: 'Дилер' };
export const rateKey = (hand: HandId) => hand === 'fullHouse' ? 'full' : hand;

export type Difficulty = 'easy' | 'medium' | 'hard';

export const STAKE_RANGES: Record<Difficulty, { ante: [number, number]; trips: [number, number] }> = {
  easy: { ante: [15, 100], trips: [10, 50] },
  medium: { ante: [25, 250], trips: [10, 100] },
  hard: { ante: [50, 500], trips: [10, 250] },
};

function randomStake([min, max]: [number, number], rng: () => number) {
  return min + Math.floor(rng() * ((max - min) / 5 + 1)) * 5;
}

export function deal(difficulty: Difficulty = 'easy', rng = Math.random) {
  const { board, players } = dealRound(false, rng);
  const range = STAKE_RANGES[difficulty];
  const ante = randomStake(range.ante, rng);
  return {
    board, player: players[0].cards, dealer: players[1].cards,
    ante, play: ante * (1 + Math.floor(rng() * 4)),
    side: rng() < 0.2 ? 0 : randomStake(range.trips, rng),
  };
}

export function solution(round: ReturnType<typeof deal>, rows?: {id:string; rates:number[]}[]) {
  const { board, ante, play, side } = round;
  const [player, dealer] = rankPlayers({
    board, button: 1,
    players: [round.player, round.dealer].map((cards, id) => ({ cards, id, bet: ante })),
  });
  const result = player.score === dealer.score ? 'tie' : player.score > dealer.score ? 'win' : 'lose';
  const qualifies = dealer.hand !== 'high';
  const lines = rules.settle('texas', {
    ante, play, side, qualifies, hand: rateKey(player.hand), result, bet: 0, odds: '',
  });
  if (!rows) {
    for (const line of lines) {
      line.profit = Math.max(0,line.rate)*line.stake;
      line.total = line.returned + line.profit;
    }
  }
  if (rows) {
    const rates = rows.find(row => row.id === player.hand)?.rates ?? [0,0];
    for (const line of lines) {
      if (line.name === 'Blind' && result === 'win') line.rate = rates[0];
      if (line.name === 'Trips') line.rate = rates[1] || -1;
      line.profit = Math.round(Math.max(0,line.rate)*line.stake*100)/100;
      line.returned = line.rate >= 0 ? line.stake : 0;
      line.total = Math.round((line.returned + line.profit)*100)/100;
    }
  }
  return { player, dealer, qualifies, result, lines };
}
