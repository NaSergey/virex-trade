import { HANDS, sameWinners, type HandId, type Pot, type Ranked } from './model';
import { scoreRanks } from '../dealer/rank';

export const HISTORY_KEY = 'virex.english.poker-dealer.history.v1';
export const HISTORY_LIMIT = 2000;

export const COMPARISONS = [
  { id: 'category', label: 'Сравнение разных комбинаций' },
  { id: 'highCard', label: 'Сравнение старших карт' },
  { id: 'kicker', label: 'Решающий кикер' },
  { id: 'pairRank', label: 'Старшинство пары' },
  { id: 'topPair', label: 'Старшая из двух пар' },
  { id: 'lowPair', label: 'Младшая из двух пар' },
  { id: 'tripsRank', label: 'Старшинство тройки' },
  { id: 'straightHigh', label: 'Сравнение стритов: старшая карта' },
  { id: 'flushRank', label: 'Сравнение флешей' },
  { id: 'fullHouseTrips', label: 'Фулл-хаус: старшинство тройки' },
  { id: 'fullHousePair', label: 'Фулл-хаус: старшинство пары' },
  { id: 'quadRank', label: 'Старшинство каре' },
  { id: 'straightFlushHigh', label: 'Старшая карта стрит-флеша' },
] as const;
export type ComparisonKind = typeof COMPARISONS[number]['id'];
export type TrainingFocus = { kind: 'hand'; hand: HandId } | { kind: 'comparison'; comparison: ComparisonKind }
  | { kind: 'bank' | 'winner' | 'split' | 'side' | 'mixed' | 'boosted' };
export type ComparisonAnswer = { kind: ComparisonKind; correct: boolean };

export function comparisonKind(winner: Ranked, loser: Ranked): ComparisonKind {
  if (winner.hand !== loser.hand) return 'category';
  const a = scoreRanks(winner.score), b = scoreRanks(loser.score);
  const i = a.findIndex((rank, index) => rank !== b[index]);
  switch (winner.hand) {
    case 'high': return 'highCard';
    case 'pair': return i === 0 ? 'pairRank' : 'kicker';
    case 'twoPair': return i === 0 ? 'topPair' : i === 1 ? 'lowPair' : 'kicker';
    case 'trips': return i === 0 ? 'tripsRank' : 'kicker';
    case 'straight': return 'straightHigh';
    case 'flush': return 'flushRank';
    case 'fullHouse': return i === 0 ? 'fullHouseTrips' : 'fullHousePair';
    case 'quads': return i === 0 ? 'quadRank' : 'kicker';
    case 'straightFlush': return 'straightFlushHigh';
    case 'royal': return 'straightFlushHigh';
  }
}

/** Wrong picks are classified against the actual best eligible player. On a
 * correct choice, compare the winner against the closest eligible loser. Count
 * a deciding factor once per pot, even if several wrong picks share it. */
export function potComparisons(pot: Pot, ranked: Ranked[], selected: number[]): ComparisonAnswer[] {
  const eligible = ranked.filter(p => pot.eligible.includes(p.id));
  const winner = eligible.find(p => pot.winners.includes(p.id));
  if (!winner) return [];
  const losers = eligible.filter(p => !pot.winners.includes(p.id));
  const wrong = losers.filter(p => selected.includes(p.id));
  if (wrong.length) return [...new Set(wrong.map(p => comparisonKind(winner, p)))].map(kind => ({ kind, correct: false }));
  if (!selected.some(id => pot.winners.includes(id)) || !losers.length) return [];
  const closest = losers.reduce((a, b) => a.score > b.score ? a : b);
  return [{ kind: comparisonKind(winner, closest), correct: true }];
}


export type RoundRecord = {
  id: string;
  date: number;
  durationMs: number;
  hands: { actual: HandId; selected: HandId }[];
  pots: { correct: boolean; split: boolean; missed: number; extra: number; comparisons?: ComparisonAnswer[] }[];
  bankCorrect: boolean;
  focus?: TrainingFocus; // present for adaptive or deliberately boosted practice
};

export function recordRound(
  id: string, date: number, durationMs: number, ranked: Ranked[], pots: Pot[],
  hands: Record<number, HandId | undefined>, winners: Record<number, number[]>, bankCorrect: boolean, focus?: TrainingFocus,
): RoundRecord {
  return {
    id, date, durationMs: Math.max(0, durationMs), bankCorrect, focus,
    hands: ranked.map(player => ({ actual: player.hand, selected: hands[player.id]! })),
    pots: pots.map((pot, i) => {
      const selected = winners[i] ?? [];
      return {
        correct: sameWinners(selected, pot.winners), split: pot.winners.length > 1,
        comparisons: potComparisons(pot, ranked, selected),
        missed: pot.winners.filter(id => !selected.includes(id)).length,
        extra: selected.filter(id => !pot.winners.includes(id)).length,
      };
    }),
  };
}

const handIds = new Set<string>(HANDS.map(hand => hand.id));
const comparisonIds = new Set<string>(COMPARISONS.map(c => c.id));
const nonnegative = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const integer = (n: unknown): n is number => nonnegative(n) && Number.isInteger(n);

function isFocus(value: unknown): value is TrainingFocus {
  if (!value || typeof value !== 'object') return false;
  const focus = value as Partial<TrainingFocus>;
  if (focus.kind === 'hand') return 'hand' in focus && typeof focus.hand === 'string' && handIds.has(focus.hand);
  if (focus.kind === 'comparison') return 'comparison' in focus && typeof focus.comparison === 'string' && comparisonIds.has(focus.comparison);
  return ['bank', 'winner', 'split', 'side', 'mixed', 'boosted'].includes(focus.kind ?? '');
}

export function isRoundRecord(value: unknown): value is RoundRecord {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<RoundRecord>;
  return typeof row.id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(row.id) && integer(row.date) && row.date <= 8_640_000_000_000_000 && integer(row.durationMs) && Number.isSafeInteger(row.durationMs)
    && typeof row.bankCorrect === 'boolean' && (row.focus === undefined || isFocus(row.focus))
    && Array.isArray(row.hands) && row.hands.length >= 3 && row.hands.length <= 7
    && row.hands.every(h => !!h && handIds.has(h.actual) && handIds.has(h.selected))
    && Array.isArray(row.pots) && row.pots.length >= 1 && row.pots.length <= 6
    && row.pots.every(p => !!p && typeof p.correct === 'boolean' && typeof p.split === 'boolean'
      && integer(p.missed) && integer(p.extra) && p.missed <= 7 && p.extra <= 7
      && p.correct === (p.missed === 0 && p.extra === 0)
      && (p.comparisons === undefined || (Array.isArray(p.comparisons) && p.comparisons.length <= 7
        && p.comparisons.every(c => !!c && comparisonIds.has(c.kind) && typeof c.correct === 'boolean'))));
}

export function mergeHistory(...lists: RoundRecord[][]): RoundRecord[] {
  const unique = new Map<string, RoundRecord>();
  for (const list of lists) for (const row of list) unique.set(row.id, row);
  return [...unique.values()].sort((a, b) => b.date - a.date).slice(0, HISTORY_LIMIT);
}

export function parseHistory(raw: string | null): RoundRecord[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(value) ? mergeHistory(value.filter(isRoundRecord)) : [];
  } catch { return []; }
}

export function isPerfect(round: RoundRecord): boolean {
  return round.bankCorrect && round.hands.every(h => h.actual === h.selected) && round.pots.every(p => p.correct);
}

export type Accuracy = { correct: number; total: number };
export function percent(metric: Accuracy): number | null {
  return metric.total ? Math.round(100 * metric.correct / metric.total) : null;
}
const metric = (): Accuracy => ({ correct: 0, total: 0 });
function add(m: Accuracy, correct: boolean) { m.total++; if (correct) m.correct++; }

export function summarizeHistory(history: RoundRecord[]) {
  const rounds = metric(), hands = metric(), pots = metric(), bank = metric();
  const main = metric(), side = metric(), split = metric(), normalRounds = metric(), sideRounds = metric();
  const categories = HANDS.map(h => ({ id: h.id, correct: 0, total: 0 }));
  const comparisons = COMPARISONS.map(c => ({ id: c.id, correct: 0, total: 0 }));
  const confusions = new Map<string, { actual: HandId; selected: HandId; count: number }>();
  let missed = 0, extra = 0, streak = 0, bestStreak = 0, running = 0;
  for (const row of history) {
    const perfect = isPerfect(row);
    add(rounds, perfect); add(bank, row.bankCorrect);
    add(row.pots.length > 1 ? sideRounds : normalRounds, perfect);
    running = perfect ? running + 1 : 0;
    bestStreak = Math.max(bestStreak, running);
    for (const h of row.hands) {
      const correct = h.actual === h.selected;
      add(hands, correct);
      add(categories.find(c => c.id === h.actual)!, correct);
      if (!correct) {
        const key = h.actual + ':' + h.selected;
        const item = confusions.get(key) ?? { actual: h.actual, selected: h.selected, count: 0 };
        item.count++; confusions.set(key, item);
      }
    }
    row.pots.forEach((p, index) => {
      add(pots, p.correct); add(index === 0 ? main : side, p.correct);
      if (p.split) add(split, p.correct);
      missed += p.missed; extra += p.extra;
      for (const answer of p.comparisons ?? []) add(comparisons.find(c => c.id === answer.kind)!, answer.correct);
    });
  }
  for (const row of history) { if (!isPerfect(row)) break; streak++; }
  const times = history.map(row => row.durationMs).sort((a, b) => a - b);
  const middle = Math.floor(times.length / 2);
  const medianMs = times.length ? (times.length % 2 === 0 ? (times[middle - 1] + times[middle]) / 2 : times[middle]) : null;
  const perfectRate = (rows: RoundRecord[]) => percent({ total: rows.length, correct: rows.filter(isPerfect).length });
  const recent = history.slice(0, 10), previous = history.slice(10, 20);
  const progress = recent.length === 10 && previous.length === 10 ? perfectRate(recent)! - perfectRate(previous)! : null;
  return {
    rounds, hands, pots, bank, main, side, split, normalRounds, sideRounds,
    categories, comparisons, confusions: [...confusions.values()].sort((a, b) => b.count - a.count),
    missed, extra, streak, bestStreak, medianMs, progress,
  };
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return '—';
  const seconds = Math.round(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return minutes ? minutes + ' мин ' + seconds % 60 + ' сек' : seconds + ' сек';
}

export function focusLabel(focus: TrainingFocus): string {
  if (focus.kind === 'hand') return HANDS.find(h => h.id === focus.hand)!.en;
  if (focus.kind === 'comparison') return COMPARISONS.find(c => c.id === focus.comparison)!.label;
  return { bank: 'Подсчёт общего банка', winner: 'Сравнение равных комбинаций и кикеров', split: 'Деление банка', side: 'Побочные банки', mixed: 'Смешанная практика', boosted: 'Повышенные шансы' }[focus.kind];
}

export type WeakPoint = Accuracy & { focus: TrainingFocus; errors: number; weight: number };
/** Prefer repeated errors, but keep the observed error rate in the weighting. */
export function weakPoints(history: RoundRecord[]): WeakPoint[] {
  const summary = summarizeHistory(history);
  const ordinaryWinnerPots = history.flatMap(r => r.pots.filter((p, i) => i === 0 && !p.split && !p.comparisons?.length));
  const mainNonSplit = { correct: ordinaryWinnerPots.filter(p => p.correct).length, total: ordinaryWinnerPots.length };
  const candidates: { focus: TrainingFocus; metric: Accuracy }[] = [
    ...summary.categories.map(c => ({ focus: { kind: 'hand' as const, hand: c.id }, metric: c })),
    ...summary.comparisons.map(c => ({ focus: { kind: 'comparison' as const, comparison: c.id }, metric: c })),
    { focus: { kind: 'bank' }, metric: summary.bank },
    { focus: { kind: 'winner' }, metric: mainNonSplit },
    { focus: { kind: 'split' }, metric: summary.split },
    { focus: { kind: 'side' }, metric: summary.side },
  ];
  return candidates.filter(c => c.metric.total > c.metric.correct).map(({ focus, metric: m }) => ({
    focus, correct: m.correct, total: m.total, errors: m.total - m.correct, weight: (m.total - m.correct) / Math.sqrt(m.total),
  })).sort((a, b) => b.weight - a.weight || b.errors - a.errors);
}

export function chooseFocus(history: RoundRecord[], random = Math.random): TrainingFocus {
  const points = weakPoints(history.slice(0, 50));
  if (!points.length) return { kind: 'mixed' };
  let sample = random() * points.reduce((sum, p) => sum + p.weight, 0);
  for (const point of points) { sample -= point.weight; if (sample < 0) return point.focus; }
  return points[points.length - 1].focus;
}
