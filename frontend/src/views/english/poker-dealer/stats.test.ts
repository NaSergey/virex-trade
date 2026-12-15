import { describe, expect, it } from 'vitest';
import { dealRound, rankPlayers, settle, type HandId } from './model';
import { formatDuration, HISTORY_LIMIT, isPerfect, mergeHistory, parseHistory, percent, recordRound, summarizeHistory, type RoundRecord } from './stats';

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
