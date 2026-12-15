import { BadRequestException } from '@nestjs/common';
import { POKER_BATCH_LIMIT } from './dto/poker-rounds.dto';

const HANDS = ['high', 'pair', 'twoPair', 'trips', 'straight', 'flush', 'fullHouse', 'quads', 'straightFlush', 'royal'] as const;
const COMPARISONS = ['category', 'highCard', 'kicker', 'pairRank', 'topPair', 'lowPair', 'tripsRank', 'straightHigh', 'flushRank', 'fullHouseTrips', 'fullHousePair', 'quadRank', 'straightFlushHigh'] as const;
const FOCUS = ['bank', 'winner', 'split', 'side', 'mixed', 'boosted'] as const;
type Row = Record<string, unknown>;
const isObject = (value: unknown): value is Row => !!value && typeof value === 'object' && !Array.isArray(value);
const inSet = <T extends string>(value: unknown, choices: readonly T[]): value is T =>
  typeof value === 'string' && (choices as readonly string[]).includes(value);
const numeric = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max;
const invalid = (): never => { throw new BadRequestException('Invalid poker round statistics'); };

function validateFocus(value: unknown) {
  if (!isObject(value)) return invalid();
  if (value.kind === 'hand' && inSet(value.hand, HANDS)) return { kind: 'hand', hand: value.hand };
  if (value.kind === 'comparison' && inSet(value.comparison, COMPARISONS)) return { kind: 'comparison', comparison: value.comparison };
  if (inSet(value.kind, FOCUS)) return { kind: value.kind };
  return invalid();
}

/** Reconstruct the allowed record, rather than persisting arbitrary client JSON. */
export function validatePokerRound(value: unknown) {
  if (!isObject(value) || typeof value.id !== 'string' || !/^[a-zA-Z0-9_-]{1,120}$/.test(value.id)
    || !numeric(value.date, 8_640_000_000_000_000) || !numeric(value.durationMs, Number.MAX_SAFE_INTEGER)
    || typeof value.bankCorrect !== 'boolean' || !Array.isArray(value.hands)
    || value.hands.length < 3 || value.hands.length > 7 || !Array.isArray(value.pots)
    || value.pots.length < 1 || value.pots.length > 6) return invalid();

  const hands = value.hands.map((hand: unknown) => {
    if (!isObject(hand) || !inSet(hand.actual, HANDS) || !inSet(hand.selected, HANDS)) return invalid();
    return { actual: hand.actual, selected: hand.selected };
  });
  const pots = value.pots.map((pot: unknown) => {
    if (!isObject(pot) || typeof pot.correct !== 'boolean' || typeof pot.split !== 'boolean'
      || !numeric(pot.missed, 7) || !numeric(pot.extra, 7)
      || pot.correct !== (pot.missed === 0 && pot.extra === 0)) return invalid();
    let comparisons: { kind: typeof COMPARISONS[number]; correct: boolean }[] | undefined;
    if (pot.comparisons !== undefined) {
      if (!Array.isArray(pot.comparisons) || pot.comparisons.length > 7) return invalid();
      comparisons = pot.comparisons.map((answer: unknown) => {
        if (!isObject(answer) || !inSet(answer.kind, COMPARISONS) || typeof answer.correct !== 'boolean') return invalid();
        return { kind: answer.kind, correct: answer.correct };
      });
    }
    return { correct: pot.correct, split: pot.split, missed: pot.missed, extra: pot.extra,
      ...(comparisons === undefined ? {} : { comparisons }) };
  });
  return { id: value.id, date: value.date, durationMs: value.durationMs, bankCorrect: value.bankCorrect,
    hands, pots, ...(value.focus === undefined ? {} : { focus: validateFocus(value.focus) }) };
}

export function validatePokerBatch(value: unknown) {
  if (!Array.isArray(value) || !value.length || value.length > POKER_BATCH_LIMIT) return invalid();
  return value.map(validatePokerRound);
}
