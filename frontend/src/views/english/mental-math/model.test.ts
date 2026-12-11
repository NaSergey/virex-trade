import { describe, expect, it } from 'vitest';
import { checkAnswer, englishNumber, LEVELS, makeRound, makeTask, MODES, summarize, type Difficulty, type Mode } from './model';

describe('English numbers', () => {
  it.each([[0, 'zero'], [13, 'thirteen'], [30, 'thirty'], [40, 'forty'], [95, 'ninety five'],
    [100, 'one hundred'], [205, 'two hundred five'], [1001, 'one thousand one'],
    [9999, 'nine thousand nine hundred ninety nine']])('renders %s', (number, words) => {
    expect(englishNumber(number as number)).toBe(words);
  });

  it('accepts spelling and pronunciation transcripts, but not numeric input in the English spelling mode', () => {
    const task = { mode: 'say' as const, answer: 125, expression: '125', spoken: 'one hundred twenty five', prompt: '125' };
    expect(checkAnswer(task, 'One hundred and twenty-five.')).toBe(true);
    expect(checkAnswer(task, 'one hundred twenty five')).toBe(true);
    expect(checkAnswer(task, '125')).toBe(false);
    expect(checkAnswer(task, '125', true)).toBe(true);
    expect(checkAnswer(task, 'one hundred thirty five')).toBe(false);
    expect(checkAnswer(task, 'one and hundred twenty five')).toBe(false);
    expect(checkAnswer(task, '125 dollars', true)).toBe(false);
    expect(checkAnswer({ ...task, mode: 'read' }, '125')).toBe(true);
    expect(checkAnswer({ ...task, mode: 'read' }, 'one hundred twenty five')).toBe(false);
    expect(checkAnswer({ ...task, mode: 'add', englishAnswer: true }, '125')).toBe(false);
  });

  it('distinguishes teens and tens and accepts valid thousands formatting', () => {
    const task = { mode: 'read' as const, answer: 13, expression: '13', prompt: 'thirteen', spoken: 'thirteen' };
    expect(checkAnswer(task, 'thirty')).toBe(false);
    expect(checkAnswer(task, '13xyz')).toBe(false);
    expect(checkAnswer({ ...task, answer: 1235 }, '1,235')).toBe(true);
    expect(checkAnswer({ ...task, answer: 1235 }, '12,35')).toBe(false);
  });
});

describe('task generation', () => {
  it('generates bounded and correct arithmetic for every operation and level', () => {
    for (const difficulty of Object.keys(LEVELS) as Difficulty[]) {
      for (const mode of Object.keys(MODES) as Mode[]) {
        for (let i = 0; i < 500; i++) {
          const task = makeTask(mode, difficulty);
          expect(Number.isInteger(task.answer)).toBe(true);
          expect(task.answer).toBeGreaterThanOrEqual(0);
          expect(task.answer).toBeLessThanOrEqual(LEVELS[difficulty].numberMax);
          const [left, op, right] = task.expression.split(' ');
          const a = Number(left), b = Number(right);
          if (op === '+') expect(task.answer).toBe(a + b);
          if (op === '−') expect(task.answer).toBe(a - b);
          if (op === '×') expect(task.answer).toBe(a * b);
          if (op === '÷') expect(task.answer).toBe(a / b);
          expect(checkAnswer(task, englishNumber(task.answer), true)).toBe(true);
          if (task.mode === 'listen') expect(task.prompt).toBe('');
          if (mode !== 'mixed') expect(task.mode).toBe(mode);
        }
      }
    }
  });

  it('makes the requested round length even when random draws repeat', () => {
    expect(makeRound('multiply', 'easy', 30, () => 0)).toHaveLength(30);
    expect(makeRound('mixed', 'hard', 10)).toHaveLength(10);
  });
});

describe('round summary', () => {
  it('counts skipped and wrong answers, computes average time and best streak', () => {
    const task = makeTask('add', 'easy');
    const results = [true, true, false, true, false].map((correct, i) => ({ task, input: correct ? 'correct' : '', correct, seconds: i + 1 }));
    expect(summarize(results)).toEqual({ count: 5, correct: 3, accuracy: 60, average: 3, bestStreak: 2 });
    expect(summarize([])).toEqual({ count: 0, correct: 0, accuracy: 0, average: 0, bestStreak: 0 });
  });
});
