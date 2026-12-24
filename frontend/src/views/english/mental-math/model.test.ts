import { describe, expect, it } from 'vitest';
import {
  difficultPairs, DIFFICULTIES, focusWeight, isCorrectAnswer, loadProgress, makeQuestion, MODES, parseAnswer,
  PAYOUT_RATES, summarize, type Attempt, type Difficulty, type Mode,
} from './model';

describe('mental arithmetic questions', () => {
  it('offers three game modes and three stake levels', () => {
    expect(Object.keys(MODES)).toEqual(['russian', 'ultimate', 'mixed']);
    expect(DIFFICULTIES).toMatchObject({
      easy: { minBet: 10, maxBet: 100 },
      medium: { minBet: 50, maxBet: 200 },
      hard: { minBet: 100, maxBet: 300 },
    });
  });

  it('uses only multipliers above one from the separate game payout tables', () => {
    expect(PAYOUT_RATES.russian.every(row => row.rate > 1)).toBe(true);
    expect(PAYOUT_RATES.ultimate.every(row => row.rate > 1)).toBe(true);
    expect(PAYOUT_RATES.russian.some(row => row.rate === 1000)).toBe(true);
    expect(PAYOUT_RATES.ultimate.some(row => row.rate === 1)).toBe(false);
    expect(PAYOUT_RATES.ultimate.some(row => row.rate === 1.5)).toBe(true);
  });

  it.each(Object.keys(MODES) as Mode[])('generates amounts in each selected level for %s', mode => {
    for (const difficulty of Object.keys(DIFFICULTIES) as Difficulty[]) {
      const { minBet, maxBet } = DIFFICULTIES[difficulty];
      for (let index = 0; index < 100; index++) {
        const question = makeQuestion(mode, difficulty);
        expect(question.stake).toBeGreaterThanOrEqual(minBet);
        expect(question.stake).toBeLessThanOrEqual(maxBet);
        expect(question.stake % 5).toBe(0);
        expect(question.rate).toBeGreaterThan(1);
        expect(question.answer).toBe(Math.round(question.stake * question.rate * 100) / 100);
        if (mode === 'russian') expect(PAYOUT_RATES.russian.some(row => row.rate === question.rate)).toBe(true);
        if (mode === 'ultimate') expect(PAYOUT_RATES.ultimate.some(row => row.rate === question.rate)).toBe(true);
        if (mode === 'mixed') {
          expect([...PAYOUT_RATES.russian, ...PAYOUT_RATES.ultimate].some(row => row.rate === question.rate)).toBe(true);
        }
      }
    }
  });

  it('raises the weight of errors and slower answers, then lowers it after progress', () => {
    const makeAttempt = (stake: number, rate: number, seconds: number, mistakes = 0): Attempt => ({
      date: 1, mode: 'mixed', difficulty: 'easy', stake, rate, seconds, mistakes,
    });
    const targetStake = 50;
    const targetRate = 10;

    expect(focusWeight(targetStake, targetRate, [])).toBe(1);
    expect(focusWeight(targetStake, targetRate, [makeAttempt(targetStake, targetRate, 2, 1)])).toBe(3);

    const slowHistory = [
      makeAttempt(10, 2, 2),
      makeAttempt(15, 3, 2),
      makeAttempt(targetStake, targetRate, 5),
    ];
    expect(focusWeight(targetStake, targetRate, slowHistory)).toBe(3);

    const improvingHistory = [
      makeAttempt(10, 2, 10),
      makeAttempt(15, 3, 10),
      makeAttempt(20, 4, 10),
      makeAttempt(targetStake, targetRate, 2),
      makeAttempt(targetStake, targetRate, 2),
      makeAttempt(targetStake, targetRate, 2),
    ];
    expect(focusWeight(targetStake, targetRate, improvingHistory)).toBe(0.2);
  });

  it('does not repeat a recent stake and multiplier pair immediately', () => {
    const first = makeQuestion('russian', 'easy', [], () => 0);
    const history = Array.from({ length: 3 }, (_, index): Attempt => ({
      date: index, mode: 'russian', difficulty: 'easy',
      stake: first.stake, rate: first.rate, seconds: 2, mistakes: 0,
    }));
    const next = makeQuestion('russian', 'easy', history, () => 0);
    expect(`${next.stake}:${next.rate}`).not.toBe(`${first.stake}:${first.rate}`);
  });

  it('reintroduces a weak pair after spacing it out', () => {
    const target = makeQuestion('russian', 'easy', [], () => 0);
    const history: Attempt[] = [
      { date: 1, mode: 'russian', difficulty: 'easy', ...target, seconds: 5, mistakes: 1 },
      { date: 2, mode: 'russian', difficulty: 'easy', stake: target.stake + 5, rate: target.rate, seconds: 2, mistakes: 0 },
      { date: 3, mode: 'russian', difficulty: 'easy', stake: target.stake + 10, rate: target.rate, seconds: 2, mistakes: 0 },
      { date: 4, mode: 'russian', difficulty: 'easy', stake: target.stake + 15, rate: target.rate, seconds: 2, mistakes: 0 },
    ];
    let seed = 123456;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let seen = 0;
    for (let index = 0; index < 300; index++) {
      const question = makeQuestion('russian', 'easy', history, rng);
      if (question.stake === target.stake && question.rate === target.rate) seen++;
      history.push({
        date: index + 5, mode: 'russian', difficulty: 'easy',
        stake: question.stake, rate: question.rate, seconds: 2,
        mistakes: question.stake === target.stake && question.rate === target.rate ? 1 : 0,
      });
    }
    expect(seen).toBeGreaterThan(10);
  });
});

describe('answers and analytics', () => {
  it('parses decimal answers with comma or dot', () => {
    expect(parseAnswer('  37,5 ')).toBe(37.5);
    expect(parseAnswer('1 250')).toBe(1250);
    expect(parseAnswer('37.500')).toBeNull();
    expect(parseAnswer('-5')).toBeNull();
    expect(isCorrectAnswer('37,5', 37.5)).toBe(true);
    expect(isCorrectAnswer('38', 37.5)).toBe(false);
  });

  it('summarizes correct solutions, accuracy, errors and time', () => {
    const attempts: Attempt[] = [
      { date: 1, mode: 'russian', difficulty: 'easy', stake: 20, rate: 3, seconds: 3, mistakes: 0 },
      { date: 2, mode: 'russian', difficulty: 'easy', stake: 30, rate: 4, seconds: 5, mistakes: 2 },
    ];
    expect(summarize(attempts)).toEqual({
      total: 2, mistakes: 2, accuracy: 50, average: 4, fastest: 3,
    });
    expect(difficultPairs(attempts)).toEqual([
      { stake: 30, rate: 4, total: 1, mistakes: 2, average: 5 },
    ]);
  });

  it('loads the new format and keeps older attempts compatible', () => {
    expect(loadProgress(JSON.stringify({
      attempts: [
        { date: 10, mode: 'mixed', difficulty: 'hard', stake: 125, rate: 10, seconds: 4, mistakes: 2 },
        { date: 11, mode: 'exam', seconds: 3, correct: false },
        { date: 12, mode: 'russian', seconds: 'fast', mistakes: 0 },
      ],
    }))).toEqual({
      attempts: [
        { date: 10, mode: 'mixed', difficulty: 'hard', stake: 125, rate: 10, seconds: 4, mistakes: 2 },
        { date: 11, mode: 'mixed', difficulty: 'easy', stake: 0, rate: 0, seconds: 3, mistakes: 1 },
      ],
    });
    expect(loadProgress('{')).toEqual({ attempts: [] });
  });
});
