import { describe, expect, it } from 'vitest';
import {
  advanceStage, isCorrectAnswer, loadProgress, makeQuestion, MODES, parseAnswer, PAYOUTS,
  methodSummary, solutionMethods, STAGES, summarize, weakestRates, type Attempt, type Mode,
} from './model';

describe('casino payout table coverage', () => {
  it('uses the game trainers tables, keeps their payouts distinct and includes rare Otium rates', () => {
    const russian = PAYOUTS.filter(row => row.game === 'russian');
    const ultimate = PAYOUTS.filter(row => row.game === 'ultimate');

    expect(russian.filter(row => row.table === 'BET').map(row => row.rate).sort((a, b) => a - b))
      .toEqual([1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 6, 7, 8, 8, 9, 20, 50, 100, 150]);
    expect(russian.filter(row => row.table === 'Бонус · 100%').map(row => row.rate))
      .toEqual([25, 50, 100, 300, 500, 1000]);
    expect(russian.filter(row => row.table === 'Бонус · 30%').map(row => row.rate))
      .toEqual([8, 15, 30, 90, 150, 300]);
    expect(russian.some(row => row.table === 'Бонус · 100%' && row.rate === 1000)).toBe(true);
    expect(ultimate.filter(row => row.table === 'Blind').map(row => row.rate).sort((a, b) => a - b))
      .toEqual([1, 1.5, 3, 10, 50, 500]);
    expect(ultimate.filter(row => row.table === 'Trips').map(row => row.rate).sort((a, b) => a - b))
      .toEqual([3, 5, 6, 7, 20, 40, 50]);
    expect(ultimate.some(row => row.rate === 1000)).toBe(false);
    expect(russian.find(row => row.table === 'BET' && row.rate === 150)?.hand).toBe('Роял-флеш + Стрит-флеш');
    expect(russian.find(row => row.table === 'Бонус · 100%' && row.rate === 1000)?.weight)
      .toBeLessThan(russian.find(row => row.table === 'BET' && row.rate === 1)?.weight ?? Number.POSITIVE_INFINITY);
  });

  it.each(Object.keys(MODES) as Mode[])('generates only valid payouts, chips and arithmetic for %s', mode => {
    for (let i = 0; i < 100; i++) {
      const task = makeQuestion(mode, 0);
      expect(PAYOUTS.some(row => row.id === task.id)).toBe(true);
      expect(task.answer).toBe(Math.round(task.stake * task.rate * 100) / 100);
      expect(STAGES[0].stakes).toContain(task.stake);
      if (mode === 'russian') expect(task.game).toBe('russian');
      if (mode === 'ultimate') expect(task.game).toBe('ultimate');
      if (mode === 'hard') expect(task.rate >= 7 || !Number.isInteger(task.rate)).toBe(true);
      expect(task.methods.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('adapts toward rates and stakes previously missed', () => {
    const sample: Attempt = {
      date: 1, mode: 'mixed', game: 'ultimate', table: 'Trips', hand: 'Роял-флеш',
      rate: 1000, stake: 50, correct: false, seconds: 10, method: 'direct',
    };
    const target = PAYOUTS.find(row => row.rate === 1000)!;
    let ordinaryHits = 0;
    let focusedHits = 0;
    for (let i = 0; i < 5000; i++) {
      const value = i / 5000;
      let calls = 0;
      const rng = () => calls++ === 0 ? value : 0;
      if (makeQuestion('mixed', 0, [], rng).id === target.id) ordinaryHits++;
      calls = 0;
      if (makeQuestion('mixed', 0, Array.from({ length: 10 }, (_, index) => ({ ...sample, date: index })), rng).id === target.id) focusedHits++;
    }
    expect(focusedHits).toBeGreaterThan(ordinaryHits);
  });
});

describe('answer and calculation helpers', () => {
  it('accepts exact decimal answers with comma or dot and rejects malformed values', () => {
    expect(parseAnswer('  37,5 ')).toBe(37.5);
    expect(parseAnswer('1 250')).toBe(1250);
    expect(parseAnswer('37.500')).toBeNull();
    expect(parseAnswer('-5')).toBeNull();
    expect(isCorrectAnswer('37,5', 37.5)).toBe(true);
    expect(isCorrectAnswer('38', 37.5)).toBe(false);
  });

  it('shows several sorted methods for 75 × 50', () => {
    const methods = solutionMethods(75, 50, 3750);
    expect(methods.length).toBeGreaterThanOrEqual(3);
    expect(methods[0].steps).toEqual(['75 × 100 = 7500', '7500 ÷ 2 = 3750']);
    expect(methods.map(method => method.rank)).toEqual([...methods.map(method => method.rank)].sort((a, b) => a - b));
    expect(methods.some(method => method.id === 'stake' && method.steps.join(' ').includes('3750'))).toBe(true);
  });
});

describe('adaptive stage and session statistics', () => {
  it('raises the level after five fast correct answers and eases off after repeated misses', () => {
    let stage: 0 | 1 | 2 = 0;
    let streak = 0;
    for (let i = 0; i < 5; i++) {
      ({ stage, streak } = advanceStage(stage, streak, { correct: true, seconds: 2 }));
    }
    expect(stage).toBe(1);
    expect(STAGES[stage].seconds).toBe(7);
    expect(advanceStage(stage, -1, { correct: false, seconds: 7 }).stage).toBe(0);
    expect(advanceStage(stage, -1, { correct: true, seconds: 2 }).streak).toBe(1);
  });

  it('summarizes accuracy, error count and fastest correct answer', () => {
    const rows: Attempt[] = [
      { date: 1, mode: 'russian', game: 'russian', table: 'BET', hand: 'Пара', rate: 1, stake: 20, correct: true, seconds: 3, method: 'direct' },
      { date: 2, mode: 'russian', game: 'russian', table: 'BET', hand: 'Стрит', rate: 4, stake: 30, correct: false, seconds: 8, method: 'coefficient' },
    ];
    expect(summarize(rows)).toEqual({ total: 2, correct: 1, errors: 1, accuracy: 50, average: 5.5, fastest: 3 });
    expect(weakestRates([...rows, { ...rows[1], date: 3 }])).toEqual([{ rate: 4, errors: 2, total: 2 }]);
    expect(weakestRates(rows)).toEqual([]);
    expect(methodSummary(rows)).toEqual([
      { id: 'direct', label: 'Напрямую', correct: 1, total: 1 },
      { id: 'coefficient', label: 'Разложение коэффициента', correct: 0, total: 1 },
    ]);
  });

  it('loads progress safely and drops malformed saved attempts', () => {
    const row: Attempt = {
      date: 10, mode: 'exam', game: 'russian', table: 'BET', hand: 'Каре',
      rate: 20, stake: 25, correct: true, seconds: 3, method: 'round',
    };
    expect(loadProgress(JSON.stringify({ attempts: [row, { ...row, rate: '20' }], stages: { exam: 2, russian: 7 } })))
      .toEqual({ attempts: [row], stages: { exam: 2 } });
    expect(loadProgress('{')).toEqual({ attempts: [], stages: {} });
  });
});
