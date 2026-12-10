import { parseAnswer, courseTask } from './model';

export type SpeechResult = ArrayLike<{ transcript: string }> & { isFinal?: boolean };

// Preserve rank; never select a hypothesis based on the answer to the exercise.
export function speechCandidates(task: ReturnType<typeof courseTask>, results: ArrayLike<SpeechResult>): string[] {
  let candidates = [''];
  for (const result of Array.from(results)) {
    const next = new Set<string>();
    for (const prefix of candidates) {
      for (const { transcript } of Array.from(result)) {
        next.add([prefix, transcript.trim()].filter(Boolean).join(' '));
        if (next.size >= 12) break;
      }
      if (next.size >= 12) break;
    }
    candidates = [...next];
  }
  const seen = new Set<number | string>();
  return candidates.filter(text => {
    const value = parseAnswer(task, text);
    if (value === null || seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}
