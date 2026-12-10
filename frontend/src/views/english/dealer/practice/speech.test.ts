import { describe, expect, it } from 'vitest';
import { courseTask, parseAnswer } from './model';
import { speechCandidates } from './speech';

const task = courseTask(0, 4);
const result = (...transcripts: string[]) => transcripts.map(transcript => ({ transcript }));

describe('spoken number recognition', () => {
  it.each([
    ['one hundred and twenty-five', 125],
    ['a hundred twenty five', 125],
    ['1 hundred 25', 125],
    ['one thousand 250', 1250],
    ['1,250.', 1250],
    ['oh', 0],
    ['thirty', 30],
    ['thirteen', 13],
  ])('parses %s', (text, value) => {
    expect(parseAnswer(task, text)).toBe(value);
  });
  it('combines segments without losing digits', () => {
    expect(speechCandidates(task, [result('two hundred'), result('thirty three')])).toEqual(['two hundred thirty three']);
  });
  it('keeps distinct alternatives in recognition order without bias toward the question', () => {
    expect(speechCandidates(task, [result('thirty', '30', 'thirteen')])).toEqual(['thirty', 'thirteen']);
  });
  it('skips invalid transcripts and does not guess from them', () => {
    expect(speechCandidates(task, [result('some tea', 'seventy')])).toEqual(['seventy']);
    expect(speechCandidates(task, [result('one two')])).toEqual([]);
  });
});
