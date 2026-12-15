import { describe, expect, it } from 'vitest';
import { dealRound, rankPlayers, settle, HANDS, type Deal, type HandId } from './model';
import { focusedDeal } from './adaptive';
import { chooseFocus, COMPARISONS, comparisonKind, formatDuration, HISTORY_LIMIT, isPerfect, mergeHistory, parseHistory, percent, recordRound, summarizeHistory, weakPoints, type RoundRecord } from './stats';

const round = (id: number, perfect = true, side = false): RoundRecord => ({
  id: String(id), date: id * 1000, durationMs: id * 1000,
  hands: [{ actual: 'pair', selected: perfect ? 'pair' : 'high' }, { actual: 'twoPair', selected: 'twoPair' }, { actual: 'high', selected: 'high' }],
  pots: side ? [{ correct: true, split: true, missed: 0, extra: 0 }, { correct: perfect, split: false, missed: perfect ? 0 : 1, extra: perfect ? 0 : 1 }]
    : [{ correct: perfect, split: false, missed: perfect ? 0 : 1, extra: perfect ? 0 : 1 }],
  bankCorrect: perfect,
});

describe('poker dealer history', () => {
  it('counts completed deals and accuracy using the correct denominators', () => {
    const stats = summarizeHistory([round(3), round(2, false, true), round(1)]);
    expect(stats.rounds).toEqual({ correct: 2, total: 3 });
    expect(stats.hands).toEqual({ correct: 8, total: 9 });
    expect(stats.pots).toEqual({ correct: 3, total: 4 });
    expect(stats.main).toEqual({ correct: 3, total: 3 });
    expect(stats.side).toEqual({ correct: 0, total: 1 });
    expect(stats.split).toEqual({ correct: 1, total: 1 });
    expect(stats.bank).toEqual({ correct: 2, total: 3 });
    expect(stats.confusions).toEqual([{ actual: 'pair', selected: 'high', count: 1 }]);
    expect(stats.categories.find(c => c.id === 'pair')).toEqual({ id: 'pair', correct: 2, total: 3 });
    expect(stats.missed).toBe(1); expect(stats.extra).toBe(1);
    expect(stats.streak).toBe(1); expect(stats.bestStreak).toBe(1);
    expect(stats.medianMs).toBe(2000);
  });

  it('captures actual answers, missing and extra winners, and split pots from the evaluator', () => {
    const deal = dealRound(true);
    const ranked = rankPlayers(deal), pots = settle(deal, ranked);
    const hands = Object.fromEntries(ranked.map(p => [p.id, p.hand])) as Record<number, HandId>;
    const winners = Object.fromEntries(pots.map((p, i) => [i, p.winners]));
    const perfect = recordRound('a', 100, 3000, ranked, pots, hands, winners, true);
    expect(isPerfect(perfect)).toBe(true);
    expect(perfect.pots.length).toBe(pots.length);
    const bad = recordRound('b', 200, 4000, ranked, pots, hands, { ...winners, 0: [] }, false);
    expect(isPerfect(bad)).toBe(false);
    expect(bad.pots[0].missed).toBe(pots[0].winners.length);
    expect(bad.pots[0].correct).toBe(false);
  });

  it('parses persisted history, rejects invalid records, deduplicates and sorts newest first', () => {
    const one = round(1), two = round(2, false);
    expect(parseHistory(JSON.stringify([one, two, one, null, { id: 'bad' }]))).toEqual([two, one]);
    expect(parseHistory('{not json')).toEqual([]);
    expect(mergeHistory([one], [two, one])).toEqual([two, one]);
    expect(mergeHistory(Array.from({ length: HISTORY_LIMIT + 5 }, (_, i) => round(i))).length).toBe(HISTORY_LIMIT);
    expect(parseHistory(JSON.stringify([{ ...one, pots: [{ correct: true, split: false, missed: 1, extra: 0 }] }]))).toEqual([]);
  });

  it('reports improving performance and streaks without inventing unavailable metrics', () => {
    const recent = Array.from({ length: 10 }, (_, i) => round(20 - i));
    const prior = Array.from({ length: 10 }, (_, i) => round(10 - i, i < 5));
    const stats = summarizeHistory([...recent, ...prior]);
    expect(stats.progress).toBe(50);
    expect(stats.streak).toBe(15);
    expect(stats.bestStreak).toBe(15);
    expect(summarizeHistory([]).progress).toBeNull();
    expect(percent(summarizeHistory([]).rounds)).toBeNull();
    expect(percent(stats.side)).toBeNull();
    expect(formatDuration(65000)).toBe('1 мин 5 сек');
  });
});

describe('adaptive practice', () => {
  const rngFor = (initial: number) => {
    let seed = initial;
    return () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32);
  };
  function assertValid(deal: Deal) {
    const all = [...deal.board, ...deal.players.flatMap(p => p.cards)];
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(5 + deal.players.length * 2);
    expect(deal.players.length).toBeGreaterThanOrEqual(3);
    expect(deal.players.length).toBeLessThanOrEqual(7);
    expect(settle(deal).every(p => p.eligible.length >= 2)).toBe(true);
  }
  it('generates real targeted hands including rare straights, quads and royal flushes', () => {
    for (const hand of HANDS) for (let seed = 1; seed <= 5; seed++) {
      const result = focusedDeal({ kind: 'hand', hand: hand.id }, rngFor(seed));
      assertValid(result.deal);
      expect(result.focus).toEqual({ kind: 'hand', hand: hand.id });
      expect(rankPlayers(result.deal).some(p => p.hand === hand.id)).toBe(true);
    }
  });

  it('classifies the reported error: Q-high straight vs ten-high, and straight mistaken for pair', () => {
    const deal: Deal = { board: ['Qs', 'Ts', '9h', '7d', '8h'], button: 1, players: [
      { id: 1, cards: ['6h', '2c'], bet: 50 },
      { id: 2, cards: ['5d', 'As'], bet: 50 },
      { id: 3, cards: ['Jc', 'Td'], bet: 50 },
    ] };
    const ranked = rankPlayers(deal), pots = settle(deal, ranked);
    expect(pots[0].winners).toEqual([3]);
    expect(comparisonKind(ranked[2], ranked[0])).toBe('straightHigh');
    const mistake = recordRound('straight-miss', 1000, 29000, ranked, pots,
      { 1: 'straight', 2: 'high', 3: 'pair' }, { 0: [1] }, true);
    expect(mistake.pots[0].comparisons).toEqual([{ kind: 'straightHigh', correct: false }]);
    const stats = summarizeHistory([mistake]);
    expect(stats.comparisons.find(c => c.id === 'straightHigh')).toEqual({ id: 'straightHigh', correct: 0, total: 1 });
    expect(stats.confusions[0]).toEqual({ actual: 'straight', selected: 'pair', count: 1 });
    const weak = weakPoints([mistake]);
    expect(weak.some(w => w.focus.kind === 'comparison' && w.focus.comparison === 'straightHigh')).toBe(true);
    expect(weak.some(w => w.focus.kind === 'hand' && w.focus.hand === 'straight')).toBe(true);
    expect(chooseFocus([mistake], () => 0)).toEqual({ kind: 'comparison', comparison: 'straightHigh' });
    const correct = recordRound('straight-ok', 2000, 23000, ranked, pots,
      { 1: 'straight', 2: 'high', 3: 'straight' }, { 0: [3] }, true);
    expect(correct.pots[0].comparisons).toEqual([{ kind: 'straightHigh', correct: true }]);
  });

  it('produces the precise deciding factor for every comparison focus', () => {
    for (const comparison of COMPARISONS) for (let seed = 1; seed <= 5; seed++) {
      const result = focusedDeal({ kind: 'comparison', comparison: comparison.id }, rngFor(seed));
      assertValid(result.deal);
      expect(result.focus).toEqual({ kind: 'comparison', comparison: comparison.id });
      const ranked = rankPlayers(result.deal).sort((a, b) => b.score - a.score);
      expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
      expect(comparisonKind(ranked[0], ranked[1])).toBe(comparison.id);
    }
  });

  it('generates concrete side, split, winner and bank practice', () => {
    const side = focusedDeal({ kind: 'side' }, rngFor(1)); assertValid(side.deal);
    expect(settle(side.deal).length).toBeGreaterThan(1);
    const split = focusedDeal({ kind: 'split' }, rngFor(2)); assertValid(split.deal);
    expect(settle(split.deal)[0].winners.length).toBeGreaterThan(1);
    const bank = focusedDeal({ kind: 'bank' }, rngFor(3)); assertValid(bank.deal);
    expect(bank.deal.players.length).toBeGreaterThanOrEqual(5);
    const winner = focusedDeal({ kind: 'winner' }, rngFor(4)); assertValid(winner.deal);
    const ranked = rankPlayers(winner.deal).sort((a, b) => b.score - a.score);
    expect(ranked[0].hand).toBe(ranked[1].hand);
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
    expect(chooseFocus([])).toEqual({ kind: 'mixed' });
  });
});
