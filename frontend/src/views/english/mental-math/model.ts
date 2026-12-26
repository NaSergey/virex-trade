import rules from '../dealer/practice/rules.js';
import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { BONUS_ROWS } from '../russian-poker/otium';

export const MODES = {
  mixed: 'Смешанная тренировка',
  chips: 'Умножение фишек',
} as const;

export const DIFFICULTIES = {
  easy: { title: 'Лёгкий', minBet: 10, maxBet: 100 },
  medium: { title: 'Средний', minBet: 50, maxBet: 200 },
  hard: { title: 'Сложный', minBet: 100, maxBet: 300 },
} as const;

export type Mode = keyof typeof MODES;
export type Difficulty = keyof typeof DIFFICULTIES;
export type ChipPile = { value: number; count: number };
type Game = 'russian' | 'ultimate';
const MAX_CHIPS_PER_PILE = 4;

type Payout = { game: Game; rate: number; weight: number };
export type Question = { stake: number; rate: number; answer: number };
export type Attempt = {
  date: number;
  mode: Mode;
  difficulty: Difficulty;
  stake: number;
  rate: number;
  seconds: number;
  mistakes: number;
};
export type Progress = { attempts: Attempt[] };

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

function stakesFor(difficulty: Difficulty) {
  const { minBet, maxBet } = DIFFICULTIES[difficulty];
  return Array.from({ length: (maxBet - minBet) / 5 + 1 }, (_, index) => minBet + index * 5);
}

export function chipPilesOf(chips: readonly number[]): ChipPile[] {
  const piles: ChipPile[] = [];
  for (const value of chips) {
    const last = piles[piles.length - 1];
    if (last?.value === value && last.count < MAX_CHIPS_PER_PILE) last.count++;
    else piles.push({ value, count: 1 });
  }
  return piles;
}

function samePair(attempt: Attempt, stake: number, rate: number) {
  return attempt.stake === stake && attempt.rate === rate;
}

const MAX_RECORDED_SECONDS = 10;
const effectiveSeconds = (seconds: number) => Math.min(seconds, MAX_RECORDED_SECONDS);

function median(values: readonly number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function timeBaseline(history: readonly Attempt[]) {
  return median(history.slice(-20).map(attempt => effectiveSeconds(attempt.seconds)));
}

function isFast(attempt: Attempt, baseline: number | null) {
  return baseline !== null && attempt.mistakes === 0
    && attempt.seconds <= Math.max(2.5, baseline * 0.9);
}

export function focusWeight(stake: number, rate: number, history: readonly Attempt[]): number {
  const recent = history.slice(-40);
  const baseline = timeBaseline(recent);
  const pairAttempts = recent.filter(attempt => samePair(attempt, stake, rate)).slice(-8);
  if (!pairAttempts.length) return 1;

  const errors = pairAttempts.reduce((sum, attempt) => sum + attempt.mistakes, 0);
  const slow = baseline === null ? 0
    : pairAttempts.filter(attempt => attempt.mistakes === 0 && !isFast(attempt, baseline)).length;
  const lastThree = pairAttempts.slice(-3);
  if (lastThree.length === 3 && lastThree.every(attempt => isFast(attempt, baseline))) return 0.1;
  return 1 + Math.min(8, errors * 2 + slow * 2);
}

export function rateWeight(rate: number, history: readonly Attempt[]): number {
  const base = rate <= 3 ? 0.2 : 1;
  const recent = history.filter(attempt => attempt.rate === rate).slice(-10);
  const baseline = timeBaseline(history);
  if (!recent.length || baseline === null) return base;

  const average = recent.reduce((sum, attempt) => sum + effectiveSeconds(attempt.seconds), 0) / recent.length;
  const speedFactor = Math.max(0.1, Math.min(1, (average / Math.max(3, baseline)) ** 1.5));
  const struggle = recent.reduce((score, attempt) =>
    score + attempt.mistakes + (attempt.mistakes === 0 && !isFast(attempt, baseline) ? 0.5 : 0), 0);
  return base * speedFactor * (1 + Math.min(5, struggle * 0.5));
}

export function makeQuestion(
  mode: Mode,
  difficulty: Difficulty,
  history: readonly Attempt[] = [],
  rng = Math.random,
  blackjackPriority = false,
): Question {
  const eligible = payouts.filter(row => row.rate > 1);
  const modeHistory = history.filter(attempt => attempt.mode === mode && attempt.difficulty === difficulty);
  const recentlySeen = new Set(modeHistory.slice(-8).map(attempt => `${attempt.stake}:${attempt.rate}`));
  const rates = blackjackPriority
    ? eligible.filter(payout => payout.rate !== 1.5)
    : eligible;
  const targetRate = blackjackPriority && rng() < 0.7 ? 1.5 : null;
  const candidateRates = targetRate === 1.5
    ? [{ game: 'ultimate' as const, rate: 1.5, weight: 1 }]
    : rates;
  const candidates = candidateRates.flatMap(payout => stakesFor(difficulty).map(stake => ({ payout, stake })));
  const fresh = candidates.filter(({ payout, stake }) => !recentlySeen.has(`${stake}:${payout.rate}`));
  const pool = fresh.length ? fresh : candidates;
  const focusWeights = pool.map(({ payout, stake }) => focusWeight(stake, payout.rate, modeHistory));
  const weights = pool.map(({ payout }, index) =>
    payout.weight * focusWeights[index] * rateWeight(payout.rate, modeHistory));
  const focused = pool.filter((_, index) => focusWeights[index] > 1);
  const useFocus = focused.length > 0 && rng() < 0.3;
  const selectedPool = useFocus ? focused : pool;
  const selectedWeights = useFocus
    ? selectedPool.map(({ payout, stake }) =>
      payout.weight * focusWeight(stake, payout.rate, modeHistory) * rateWeight(payout.rate, modeHistory))
    : weights;
  const selected = weightedPick(selectedPool, selectedWeights, rng);
  return {
    stake: selected.stake,
    rate: selected.payout.rate,
    answer: Math.round(selected.stake * selected.payout.rate * 100) / 100,
  };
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
  const mistakes = attempts.reduce((sum, attempt) => sum + attempt.mistakes, 0);
  return {
    total,
    mistakes,
    accuracy: total + mistakes ? Math.round(total / (total + mistakes) * 100) : 0,
    average: total ? attempts.reduce((sum, attempt) => sum + effectiveSeconds(attempt.seconds), 0) / total : 0,
    fastest: total ? Math.min(...attempts.map(attempt => attempt.seconds)) : null,
  };
}

export function difficultPairs(attempts: readonly Attempt[]) {
  const baseline = median(attempts.slice(-20).map(attempt => effectiveSeconds(attempt.seconds))) ?? 0;
  const pairs = new Map<string, Attempt[]>();
  for (const attempt of attempts) {
    const key = `${attempt.stake}:${attempt.rate}`;
    const rows = pairs.get(key) ?? [];
    rows.push(attempt);
    pairs.set(key, rows);
  }
  return [...pairs.values()]
    .map(rows => ({
      stake: rows[0].stake,
      rate: rows[0].rate,
      total: rows.length,
      mistakes: rows.reduce((sum, attempt) => sum + attempt.mistakes, 0),
      average: rows.reduce((sum, attempt) => sum + effectiveSeconds(attempt.seconds), 0) / rows.length,
    }))
    .filter(pair => pair.stake > 0 && pair.rate > 1)
    .filter(pair => pair.mistakes > 0 || (pair.total >= 2 && baseline > 0 && pair.average > Math.max(2.5, baseline * 1.5)))
    .sort((a, b) => b.mistakes - a.mistakes || b.average - a.average)
    .slice(0, 5);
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
        const difficulty = typeof value.difficulty === 'string' && Object.hasOwn(DIFFICULTIES, value.difficulty)
          ? value.difficulty as Difficulty : 'easy';
        const mistakes = Number.isInteger(value.mistakes)
          ? Math.max(0, value.mistakes as number)
          : value.correct === false ? 1 : 0;
        if (!Number.isFinite(value.date) || !Number.isFinite(value.seconds) || (value.seconds as number) < 0) return [];
        const stake = Number.isFinite(value.stake) ? value.stake as number : 0;
        const rate = Number.isFinite(value.rate) ? value.rate as number : 0;
        return [{ date: value.date as number, mode, difficulty, stake, rate, seconds: value.seconds as number, mistakes }];
      }).slice(-5000),
    };
  } catch {
    return { attempts: [] };
  }
}
