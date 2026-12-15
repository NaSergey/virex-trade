import { HANDS, sameWinners, type HandId, type Pot, type Ranked } from './model';

export const HISTORY_KEY = 'virex.english.poker-dealer.history.v1';
export const HISTORY_LIMIT = 2000;

export type RoundRecord = {
  id: string;
  date: number;
  durationMs: number;
  hands: { actual: HandId; selected: HandId }[];
  pots: { correct: boolean; split: boolean; missed: number; extra: number }[];
  bankCorrect: boolean;
};

export function recordRound(
  id: string, date: number, durationMs: number, ranked: Ranked[], pots: Pot[],
  hands: Record<number, HandId | undefined>, winners: Record<number, number[]>, bankCorrect: boolean,
): RoundRecord {
  return {
    id, date, durationMs: Math.max(0, durationMs), bankCorrect,
    hands: ranked.map(player => ({ actual: player.hand, selected: hands[player.id]! })),
    pots: pots.map((pot, i) => {
      const selected = winners[i] ?? [];
      return {
        correct: sameWinners(selected, pot.winners), split: pot.winners.length > 1,
        missed: pot.winners.filter(id => !selected.includes(id)).length,
        extra: selected.filter(id => !pot.winners.includes(id)).length,
      };
    }),
  };
}

const handIds = new Set<string>(HANDS.map(hand => hand.id));
const nonnegative = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const integer = (n: unknown): n is number => nonnegative(n) && Number.isInteger(n);

function isRecord(value: unknown): value is RoundRecord {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<RoundRecord>;
  return typeof row.id === 'string' && row.id.length > 0 && nonnegative(row.date) && nonnegative(row.durationMs)
    && typeof row.bankCorrect === 'boolean'
    && Array.isArray(row.hands) && row.hands.length >= 3 && row.hands.length <= 7
    && row.hands.every(h => !!h && handIds.has(h.actual) && handIds.has(h.selected))
    && Array.isArray(row.pots) && row.pots.length >= 1 && row.pots.length <= 6
    && row.pots.every(p => !!p && typeof p.correct === 'boolean' && typeof p.split === 'boolean'
      && integer(p.missed) && integer(p.extra) && p.missed <= 7 && p.extra <= 7
      && p.correct === (p.missed === 0 && p.extra === 0));
}

export function mergeHistory(...lists: RoundRecord[][]): RoundRecord[] {
  const unique = new Map<string, RoundRecord>();
  for (const list of lists) for (const row of list) unique.set(row.id, row);
  return [...unique.values()].sort((a, b) => b.date - a.date).slice(0, HISTORY_LIMIT);
}

export function parseHistory(raw: string | null): RoundRecord[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(value) ? mergeHistory(value.filter(isRecord)) : [];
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
    categories, confusions: [...confusions.values()].sort((a, b) => b.count - a.count),
    missed, extra, streak, bestStreak, medianMs, progress,
  };
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return '—';
  const seconds = Math.round(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return minutes ? minutes + ' мин ' + seconds % 60 + ' сек' : seconds + ' сек';
}
