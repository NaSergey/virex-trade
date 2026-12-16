import { describe, expect, it } from 'vitest';
import { bestHand } from '../dealer/rank';
import { dealRound, explainHand, explainPotMistake, rankPlayers, settle, sameWinners, spokenHand, spokenWinners, type Deal, type Ranked, type Pot } from './model';

const cards = (text: string) => text.split(' ');
describe('multi-player dealer practice', () => {
  it('deals 3–7 players with unique cards and balances all pots', () => {
    let seed = 42;
    const rng = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32);
    const sizes = new Set<number>();
    for (let i = 0; i < 250; i++) {
      const deal = dealRound(i % 2 === 0, rng);
      sizes.add(deal.players.length);
      expect(deal.players.length).toBeGreaterThanOrEqual(3);
      expect(deal.players.length).toBeLessThanOrEqual(7);
      const all = [...deal.board, ...deal.players.flatMap(p => p.cards)];
      expect(new Set(all).size).toBe(all.length);
      const pots = settle(deal);
      const total = deal.players.reduce((sum, p) => sum + p.bet, 0);
      expect(pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(total);
      expect(pots.reduce((sum, pot) => sum + Object.values(pot.payouts).reduce((a, b) => a + b, 0), 0)).toBe(total);
      expect(pots.every(p => p.eligible.length >= 2)).toBe(true);
      if (i % 2 === 0) expect(pots.length).toBeGreaterThan(1);
      else expect(pots.length).toBe(1);
    }
    expect([...sizes].sort()).toEqual([3, 4, 5, 6, 7]);
  });
  it('generates a broad range of chip amounts and distinct all-in patterns', () => {
    let seed = 20261215;
    const rng = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32);
    const stakes = new Set<number>();
    const sideStakes = new Set<number>();
    const sidePatterns = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const normal = dealRound(false, rng).players.map(p => p.bet);
      stakes.add(normal[0]);
      expect(new Set(normal).size).toBe(1);

      const side = dealRound(true, rng).players.map(p => p.bet);
      const max = Math.max(...side);
      expect(side.filter(bet => bet === max).length).toBeGreaterThanOrEqual(2);
      expect(Math.min(...side)).toBeLessThan(max);
      sidePatterns.add([...side].sort((a, b) => a - b).join(','));
      for (const bet of side) sideStakes.add(bet);
      for (const bet of [...normal, ...side]) {
        expect(bet).toBeGreaterThanOrEqual(5);
        expect(bet).toBeLessThanOrEqual(1000);
        expect(bet % 5).toBe(0);
      }
    }
    expect(stakes.size).toBeGreaterThan(180);
    expect(sideStakes.size).toBeGreaterThan(180);
    expect(sidePatterns.size).toBeGreaterThan(900);
  });
  it('awards the reported seven-player showdown only to player two', () => {
    const deal: Deal = { board: cards('6c 9d 4s Ad 5s'), button: 5,
      players: ['Tc Jc', '6s Ac', 'Ah 8h', 'Qc Td', '5h 6d', '4c 3s', '5c Ts'].map((hand, i) => ({
        id: i + 1, cards: cards(hand), bet: 50,
      })) };
    expect(rankPlayers(deal).map(p => p.hand)).toEqual(['high', 'twoPair', 'pair', 'high', 'twoPair', 'pair', 'pair']);
    expect(settle(deal)[0]).toMatchObject({ amount: 350, winners: [2], payouts: { 2: 350 } });
  });
  it('accepts all three selected winners on the reported two-pair board in any order', () => {
    const deal: Deal = { board: cards('6c 6d 3s 3d Ah'), button: 3,
      players: ['Qd Jd', '2d 7h', '5s Tc'].map((hand, i) => ({
        id: i + 1, cards: cards(hand), bet: 585,
      })) };
    const ranked = rankPlayers(deal);
    const [pot] = settle(deal, ranked);
    expect(ranked.map(p => p.hand)).toEqual(['twoPair', 'twoPair', 'twoPair']);
    expect(pot.amount).toBe(1755);
    expect(pot.payouts).toEqual({ 1: 585, 2: 585, 3: 585 });
    for (const selection of [[1, 2, 3], [3, 1, 2], [2, 3, 1]]) {
      expect(sameWinners(selection, pot.winners)).toBe(true);
    }
    expect(sameWinners([2, 3], pot.winners)).toBe(false);
  });
  it('splits a royal flush on the board without suit preference', () => {
    const deal: Deal = { board: cards('Ts Js Qs Ks As'), button: 2,
      players: [{ id: 1, cards: cards('2h 3h'), bet: 25 }, { id: 2, cards: cards('4d 5d'), bet: 25 }, { id: 3, cards: cards('6c 7c'), bet: 25 }] };
    expect(rankPlayers(deal).map(p => p.hand)).toEqual(['royal', 'royal', 'royal']);
    expect(settle(deal)[0].payouts).toEqual({ 1: 25, 2: 25, 3: 25 });
  });
  it('uses kicker and excludes the short all-in from a side pot', () => {
    const deal: Deal = { board: cards('Ac 7d 6s 4c 2d'), button: 1,
      players: [{ id: 1, cards: cards('Ah Kd'), bet: 25 }, { id: 2, cards: cards('As Qd'), bet: 100 }, { id: 3, cards: cards('Ad Jc'), bet: 100 }] };
    const pots = settle(deal);
    expect(pots.map(p => [p.amount, p.winners])).toEqual([[75, [1]], [150, [2]]]);
  });
  it('awards an odd chip to the first tied player clockwise after the button', () => {
    const deal: Deal = { board: cards('Ac 7d 6s 4c 2d'), button: 1,
      players: [{ id: 1, cards: cards('Ah Kd'), bet: 25 }, { id: 2, cards: cards('As Kh'), bet: 25 }, { id: 3, cards: cards('Ad Jc'), bet: 25 }] };
    expect(settle(deal)[0].payouts).toEqual({ 1: 37, 2: 38 });
  });
  it('explains the reported showdown by the deciding kicker', () => {
    const deal: Deal = { board: cards('5d Kd 6d Kh 4h'), button: 2,
      players: ['3d 8s', '2d 5s', '5h Jd', 'Jc Td'].map((hand, i) => ({
        id: i + 1, cards: cards(hand), bet: 355,
      })) };
    const ranked = rankPlayers(deal);
    const pot = settle(deal, ranked)[0];
    expect(pot.winners).toEqual([3]);
    expect(explainHand(ranked[1])).toBe('Две пары: K и 5, кикер 6.');
    expect(explainPotMistake(ranked[1], pot, ranked)).toContain('Обе пары равны. Решает кикер: J против 6.');
    expect(explainPotMistake(ranked[2], pot, ranked)).toContain('Игрок 3 сильнее ближайшего соперника (игрок 2)');
  });

  it.each([
    ['As Ad 9c 6h 2s', 'Ks Kd Jc 8h 3s', 'Пара старше: A против K'],
    ['As Ad Kc Kh 2s', 'As Ad Qc Qh Ks', 'младшая пара: K против Q'],
    ['As Ad Ac Kh 2s', 'As Ad Ac Qh Js', 'Решает кикер: K против Q'],
    ['6s 5d 4c 3h 2s', 'As 5d 4c 3h 2s', 'Старшая карта последовательности выше: 6 против 5'],
    ['As Js 9s 6s 2s', 'As Ts 9s 6s 2s', '2-я по старшинству карта: J против 10'],
    ['Ks Kd Kc 7h 7s', 'Ks Kd Kc 6h 6s', 'решает пара: 7 против 6'],
    ['As Ad Ac Ah Ks', 'As Ad Ac Ah Qs', 'Решает кикер: K против Q'],
    ['6s 5s 4s 3s 2s', 'As 5s 4s 3s 2s', 'Старшая карта последовательности выше: 6 против 5'],
    ['As Jd 9c 6h 2s', 'As Td 9c 6h 2s', '2-я по старшинству карта: J против 10'],
    ['As Ad 9c 9h 2s', 'Ks Kd Jc 8h 3s', 'Two pair сильнее One pair'],
  ])('explains first differing rank or category (%s vs %s)', (winning, losing, reason) => {
    const ranked: Ranked[] = [winning, losing].map((hand, i) => {
      const value = bestHand(cards(hand));
      return { id: i + 1, cards: [], bet: 25, hand: value.category, score: value.score, best: value.best };
    });
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
    const pot: Pot = { amount: 50, eligible: [1, 2], winners: [1], payouts: { 1: 50 } };
    expect(explainPotMistake(ranked[1], pot, ranked)).toContain(reason);
  });

  it('explains a missed tied winner and compares only eligible side-pot players', () => {
    const deal: Deal = { board: cards('Ac 7d 6s 4c 2d'), button: 1,
      players: [{ id: 1, cards: cards('Ah Kd'), bet: 25 }, { id: 2, cards: cards('As Qd'), bet: 100 }, { id: 3, cards: cards('Ad Jc'), bet: 100 }] };
    const ranked = rankPlayers(deal);
    expect(explainPotMistake(ranked[2], settle(deal, ranked)[1], ranked)).toContain('Игрок 2 сильнее игрока 3: У обоих One pair. Пары равны. Решает кикер: Q против J.');
    const tie: Deal = { board: cards('Ts Js Qs Ks As'), button: 1,
      players: [{ id: 1, cards: cards('2h 3h'), bet: 25 }, { id: 2, cards: cards('4d 5d'), bet: 25 }, { id: 3, cards: cards('6c 7c'), bet: 25 }] };
    const tied = rankPlayers(tie);
    expect(explainPotMistake(tied[0], settle(tie, tied)[0], tied)).toContain('Банк делится между ними.');
  });
  it('recognizes spoken answers without consulting the correct answer', () => {
    expect(spokenHand('Player one has a straight flush')).toBe('straightFlush');
    expect(spokenHand('Player two has two pairs')).toBe('twoPair');
    expect(spokenWinners('Players one and three win', [1, 2, 3])).toEqual([1, 3]);
    expect(spokenWinners('Player four wins', [1, 2, 3])).toEqual([]);
    expect(sameWinners([3, 1], [1, 3])).toBe(true);
  });
});
