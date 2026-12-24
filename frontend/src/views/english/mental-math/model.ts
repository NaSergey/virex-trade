import rules from '../dealer/practice/rules.js';
import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { BONUS_ROWS } from '../russian-poker/otium';

export const MODES = {
  russian: 'Русский покер',
  ultimate: 'Ultimate Poker',
  mixed: 'Смешанная тренировка',
} as const;

export type Mode = keyof typeof MODES;
type Game = 'russian' | 'ultimate';

type Payout = { game: Game; rate: number; weight: number };
export type Question = { stake: number; rate: number; answer: number };
export type Attempt = { date: number; mode: Mode; seconds: number; mistakes: number };
export type Progress = { attempts: Attempt[] };

const STAKES = [10, 15, 20, 25, 30, 40, 50, 75, 100, 125, 150, 200, 250, 500];
const RARITY: Record<string, number> = {
  aceKing: 0.62, pair: 0.5, twoPair: 0.22, trips: 0.12, straight: 0.055,
  flush: 0.04, fullHouse: 0.025, quads: 0.006, straightFlush: 0.0012, royal: 0.00015,
};

const russianRates = rules.russian as Record<string, number>;
const blindRates = rules.blind as Record<string, number>;
const tripsRates = rules.trips as Record<string, number>;

const payouts: Payout[] = MULTIPLIER_ITEMS
  .filter(item => item.id !== 'noGame')
  .map(item => ({
    game: 'russian',
    rate: item.second
      ? item.coefficient
      : russianRates[item.first === 'fullHouse' ? 'full' : item.first] ?? item.coefficient,
    weight: item.second
      ? Math.min(RARITY[item.first] ?? 0.1, RARITY[item.second] ?? 0.1) * 0.25
      : RARITY[item.first] ?? 0.1,
  }));

for (const bonus of BONUS_ROWS) {
  payouts.push(
    { game: 'russian', rate: bonus.full, weight: (RARITY[bonus.hand] ?? 0.01) * 0.35 },
    { game: 'russian', rate: bonus.reduced, weight: (RARITY[bonus.hand] ?? 0.01) * 0.35 },
  );
}

for (const [table, rates] of [['ultimate', blindRates], ['ultimate', tripsRates]] as const) {
  for (const [hand, rate] of Object.entries(rates)) {
    if (rate > 1) payouts.push({
      game: table,
      rate,
      weight: (RARITY[hand === 'full' ? 'fullHouse' : hand] ?? 0.01) * (rates === tripsRates ? 0.8 : 1),
    });
  }
}

export const PAYOUT_RATES = {
  russian: payouts.filter(row => row.game === 'russian' && row.rate > 1),
  ultimate: payouts.filter(row => row.game === 'ultimate' && row.rate > 1),
} as const;

function weightedPick<T>(items: readonly T[], weights: readonly number[], rng: () => number): T {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = rng() * total;
  for (let index = 0; index < items.length; index++) {
    roll -= weights[index];
    if (roll < 0) return items[index];
  }
  return items[items.length - 1];
}

export function makeQuestion(mode: Mode, rng = Math.random): Question {
  const eligible = mode === 'mixed' ? payouts.filter(row => row.rate > 1) : PAYOUT_RATES[mode];
  const payout = weightedPick(eligible, eligible.map(row => row.weight), rng);
  const stake = STAKES[Math.floor(rng() * STAKES.length)];
  return { stake, rate: payout.rate, answer: Math.round(stake * payout.rate * 100) / 100 };
}

export function parseAnswer(raw: string): number | null {
  const normalized = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}

export function isCorrectAnswer(raw: string, answer: number): boolean {
  const parsed = parseAnswer(raw);
  return parsed !== null && Math.abs(parsed - answer) < 0.005;
}

export function summarize(attempts: readonly Attempt[]) {
  const total = attempts.length;
  return {
    total,
    mistakes: attempts.reduce((sum, attempt) => sum + attempt.mistakes, 0),
    average: total ? attempts.reduce((sum, attempt) => sum + attempt.seconds, 0) / total : 0,
    fastest: total ? Math.min(...attempts.map(attempt => attempt.seconds)) : null,
  };
}

export function loadProgress(raw: string | null): Progress {
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    if (!parsed || typeof parsed !== 'object') return { attempts: [] };
    const attempts = (parsed as { attempts?: unknown }).attempts;
    if (!Array.isArray(attempts)) return { attempts: [] };
    return {
      attempts: attempts.flatMap((row): Attempt[] => {
        if (!row || typeof row !== 'object') return [];
        const value = row as Partial<Attempt> & { correct?: unknown };
        const mode = typeof value.mode === 'string' && Object.hasOwn(MODES, value.mode) ? value.mode as Mode : 'mixed';
        const mistakes = Number.isInteger(value.mistakes)
          ? Math.max(0, value.mistakes as number)
          : value.correct === false ? 1 : 0;
        if (!Number.isFinite(value.date) || !Number.isFinite(value.seconds) || (value.seconds as number) < 0) return [];
        return [{ date: value.date as number, mode, seconds: value.seconds as number, mistakes }];
      }).slice(-5000),
    };
  } catch {
    return { attempts: [] };
  }
}
