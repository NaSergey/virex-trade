import { describe, expect, it } from 'vitest';
import { isCorrectAnswer, loadProgress, makeQuestion, MODES, parseAnswer, PAYOUT_RATES, summarize, type Attempt, type Mode } from './model';

describe('mental arithmetic questions', () => {
  it('offers exactly the three requested modes', () => {
    expect(Object.keys(MODES)).toEqual(['russian', 'ultimate', 'mixed']);
  });

  it('uses only multipliers above one from the separate game payout tables', () => {
    expect(PAYOUT_RATES.russian.every(row => row.rate > 1)).toBe(true);
    expect(PAYOUT_RATES.ultimate.every(row => row.rate > 1)).toBe(true);
    expect(PAYOUT_RATES.russian.some(row => row.rate === 1000)).toBe(true);
    expect(PAYOUT_RATES.ultimate.some(row => row.rate === 1)).toBe(false);
    expect(PAYOUT_RATES.ultimate.some(row => row.rate === 1.5)).toBe(true);
  });

  it.each(Object.keys(MODES) as Mode[])('generates only numeric valid questions for %s', mode => {
    for (let index = 0; index < 100; index++) {
      const question = makeQuestion(mode);
      expect(question.rate).toBeGreaterThan(1);
      expect(question.answer).toBe(Math.round(question.stake * question.rate * 100) / 100);
      expect(question.stake).toBeGreaterThan(0);
      if (mode === 'russian') expect(PAYOUT_RATES.russian.some(row => row.rate === question.rate)).toBe(true);
      if (mode === 'ultimate') expect(PAYOUT_RATES.ultimate.some(row => row.rate === question.rate)).toBe(true);
      if (mode === 'mixed') {
        expect([...PAYOUT_RATES.russian, ...PAYOUT_RATES.ultimate].some(row => row.rate === question.rate)).toBe(true);
      }
    }
  });
});

describe('answers and saved statistics', () => {
  it('parses decimal answers with comma or dot', () => {
    expect(parseAnswer('  37,5 ')).toBe(37.5);
    expect(parseAnswer('1 250')).toBe(1250);
    expect(parseAnswer('37.500')).toBeNull();
    expect(parseAnswer('-5')).toBeNull();
    expect(isCorrectAnswer('37,5', 37.5)).toBe(true);
    expect(isCorrectAnswer('38', 37.5)).toBe(false);
  });

  it('summarizes solved examples, mistakes and elapsed time', () => {
    const attempts: Attempt[] = [
      { date: 1, mode: 'russian', seconds: 3, mistakes: 0 },
      { date: 2, mode: 'russian', seconds: 5, mistakes: 2 },
    ];
    expect(summarize(attempts)).toEqual({ total: 2, mistakes: 2, average: 4, fastest: 3 });
  });

  it('loads the simplified format and retains compatible older attempts', () => {
    expect(loadProgress(JSON.stringify({
      attempts: [
        { date: 10, mode: 'mixed', seconds: 4, mistakes: 2 },
        { date: 11, mode: 'exam', seconds: 3, correct: false },
        { date: 12, mode: 'russian', seconds: 'fast', mistakes: 0 },
      ],
    }))).toEqual({
      attempts: [
        { date: 10, mode: 'mixed', seconds: 4, mistakes: 2 },
        { date: 11, mode: 'mixed', seconds: 3, mistakes: 1 },
      ],
    });
    expect(loadProgress('{')).toEqual({ attempts: [] });
  });
});
