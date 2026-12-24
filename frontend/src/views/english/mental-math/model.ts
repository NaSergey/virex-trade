import rules from '../dealer/practice/rules.js';
import { HANDS as RUSSIAN_HANDS } from '../russian-poker/model';
import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { BONUS_ROWS } from '../russian-poker/otium';

export const MODES = {
  russian: { title: 'Русский покер', description: 'BET и бонус Otium: полная и сниженная таблицы.', symbol: 'RP' },
  ultimate: { title: 'Ultimate Poker', description: 'Выплаты Blind и Trips по комбинациям.', symbol: 'UP' },
  mixed: { title: 'Смешанная тренировка', description: 'Коэффициенты обеих игр в одном потоке.', symbol: 'RP + UP' },
  hard: { title: 'Сложные коэффициенты', description: 'Редкие крупные выплаты и непривычные множители.', symbol: '×100+' },
  exam: { title: 'Скоростной экзамен', description: 'Случайные задания без способов решения до ответа.', symbol: 'EXAM' },
} as const;

export type Mode = keyof typeof MODES;
export type Game = 'russian' | 'ultimate';
export type Stage = 0 | 1 | 2;
export const STAGES = [
  { title: 'Разминка', seconds: 10, stakes: [10, 15, 20, 25, 30, 50, 75, 100] },
  { title: 'Рабочий темп', seconds: 7, stakes: [25, 30, 40, 50, 75, 100, 125, 150, 200] },
  { title: 'За столом', seconds: 4, stakes: [50, 75, 100, 125, 150, 200, 250, 500] },
] as const;

export type MethodId = 'round' | 'double' | 'coefficient' | 'stake' | 'direct';
export type Method = { id: MethodId; title: string; steps: string[]; rank: number };
export type Payout = {
  id: string;
  game: Game;
  table: string;
  hand: string;
  rate: number;
  weight: number;
};
export type Question = Payout & { stake: number; answer: number; methods: Method[] };
export type Attempt = {
  date: number;
  mode: Mode;
  game: Game;
  table: string;
  hand: string;
  rate: number;
  stake: number;
  correct: boolean;
  seconds: number;
  method?: MethodId;
};
export type Progress = { attempts: Attempt[]; stages: Partial<Record<Mode, Stage>> };

const RARITY: Record<string, number> = {
  aceKing: 0.62, pair: 0.5, twoPair: 0.22, trips: 0.12, straight: 0.055,
  flush: 0.04, fullHouse: 0.025, quads: 0.006, straightFlush: 0.0012, royal: 0.00015,
};
const HAND_LABELS = new Map(RUSSIAN_HANDS.map(hand => [hand.id, hand.ru]));
const russianRates = rules.russian as Record<string, number>;
const blindRates = rules.blind as Record<string, number>;
const tripsRates = rules.trips as Record<string, number>;

const RUSSIAN_PAYOUTS: Payout[] = MULTIPLIER_ITEMS
  .filter(item => item.id !== 'noGame')
  .map(item => {
    const first = HAND_LABELS.get(item.first) ?? item.first;
    const second = item.second ? HAND_LABELS.get(item.second) ?? item.second : undefined;
    return {
      id: `russian:bet:${item.id}`,
      game: 'russian' as const,
      table: 'BET',
      hand: second ? `${first} + ${second}` : first,
      rate: item.second ? item.coefficient : russianRates[item.first === 'fullHouse' ? 'full' : item.first] ?? item.coefficient,
      weight: item.second
        ? Math.min(RARITY[item.first] ?? 0.1, RARITY[item.second] ?? 0.1) * 0.25
        : RARITY[item.first] ?? 0.1,
    };
  });

for (const bonus of BONUS_ROWS) {
  const hand = HAND_LABELS.get(bonus.hand);
  if (!hand) continue;
  RUSSIAN_PAYOUTS.push(
    { id: `russian:bonus100:${bonus.hand}`, game: 'russian', table: 'Бонус · 100%', hand, rate: bonus.full, weight: (RARITY[bonus.hand] ?? 0.01) * 0.35 },
    { id: `russian:bonus30:${bonus.hand}`, game: 'russian', table: 'Бонус · 30%', hand, rate: bonus.reduced, weight: (RARITY[bonus.hand] ?? 0.01) * 0.35 },
  );
}

function ultimatePayouts(table: 'Blind' | 'Trips', rates: Record<string, number>): Payout[] {
  return Object.entries(rates).flatMap(([key, rate]) => {
    const handId = key === 'full' ? 'fullHouse' : key;
    const hand = HAND_LABELS.get(handId as (typeof RUSSIAN_HANDS)[number]['id']);
    return hand && rate > 0 ? [{
      id: `ultimate:${table.toLowerCase()}:${key}`,
      game: 'ultimate',
      table,
      hand,
      rate,
      weight: (RARITY[handId] ?? 0.01) * (table === 'Trips' ? 0.8 : 1),
    }] : [];
  });
}

export const PAYOUTS: readonly Payout[] = [
  ...RUSSIAN_PAYOUTS,
  ...ultimatePayouts('Blind', blindRates),
  ...ultimatePayouts('Trips', tripsRates),
];

export const gameName: Record<Game, string> = { russian: 'Русский покер', ultimate: 'Ultimate Poker' };

const money = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');

export function solutionMethods(stake: number, rate: number, answer: number): Method[] {
  const methods: Method[] = [];

  for (const base of [1000, 100, 10]) {
    if (rate < base && base % rate === 0) {
      const divisor = base / rate;
      if (divisor > 1) methods.push({
        id: 'round',
        title: `Через круглое число ÷ ${divisor}`,
        steps: [`${stake} × ${base} = ${money(stake * base)}`, `${money(stake * base)} ÷ ${divisor} = ${money(answer)}`],
        rank: base === 1000 ? 1 : 0,
      });
    } else if (rate > base && rate % base === 0) {
      const multiplier = rate / base;
      if (multiplier > 1) methods.push({
        id: 'round',
        title: `Через ${base.toLocaleString('ru-RU')}`,
        steps: [`${stake} × ${multiplier} = ${money(stake * multiplier)}`, `${money(stake * multiplier)} × ${base} = ${money(answer)}`],
        rank: 0,
      });
    }
  }

  if ([10, 100, 1000].includes(rate)) {
    const zeroes = Math.log10(rate);
    methods.push({
      id: 'round',
      title: `Умножение на ${rate}`,
      steps: [`${stake} × ${rate}`, `Добавить ${zeroes} нул${zeroes === 1 ? 'ь' : zeroes < 5 ? 'я' : 'ей'}: ${money(answer)}`],
      rank: 0,
    });
  }

  if (Number.isInteger(rate) && rate > 1 && rate % 2 === 0) {
    const doubledStake = stake * 2;
    const halvedRate = rate / 2;
    methods.push({
      id: 'double',
      title: 'Удвоить ставку, уменьшить множитель',
      steps: [`${stake} × ${rate} = ${doubledStake} × ${halvedRate}`, `${doubledStake} × ${halvedRate} = ${money(answer)}`],
      rank: 1,
    });
  }

  const rateParts = Number.isInteger(rate)
    ? String(rate).split('').map((digit, index, digits) => Number(digit) * 10 ** (digits.length - index - 1)).filter(Boolean)
    : [Math.floor(rate), Number((rate % 1).toFixed(2))].filter(Boolean);
  if (rateParts.length > 1) {
    const chunks = rateParts.map(part => stake * part);
    methods.push({
      id: 'coefficient',
      title: 'Разложить коэффициент',
      steps: [`${stake} × ${rateParts.join(' + ')} = ${chunks.join(' + ')}`, `${chunks.map(money).join(' + ')} = ${money(answer)}`],
      rank: 2,
    });
  }

  const split = stake >= 100 ? Math.floor(stake / 100) * 100
    : stake >= 50 ? Math.floor(stake / 50) * 50
      : Math.floor(stake / 10) * 10;
  const remainder = stake - split;
  const parts = remainder > 0 ? [split, remainder] : [stake / 2, stake / 2];
  if (parts.every(part => Number.isInteger(part) && part > 0)) {
    const products = parts.map(part => part * rate);
    methods.push({
      id: 'stake',
      title: remainder > 0 ? 'Разложить сумму ставки' : 'Разбить ставку пополам',
      steps: [`${parts[0]} × ${rate} + ${parts[1]} × ${rate}`, `${products.map(money).join(' + ')} = ${money(answer)}`],
      rank: 3,
    });
  }

  methods.push({ id: 'direct', title: 'Посчитать напрямую', steps: [`${stake} × ${rate} = ${money(answer)}`], rank: 5 });
  return methods.sort((a, b) => a.rank - b.rank);
}

const stakePool = (stage: Stage) => STAGES[stage].stakes;
const modeGames = (mode: Mode): Game[] => mode === 'russian' ? ['russian'] : mode === 'ultimate' ? ['ultimate'] : ['russian', 'ultimate'];

function isHard(payout: Payout) {
  return payout.rate >= 7 || !Number.isInteger(payout.rate);
}

function pressure(rows: readonly Attempt[], match: (row: Attempt) => boolean, target: number): number {
  const recent = rows.filter(match).slice(0, 40);
  if (!recent.length) return 1;
  const weak = recent.filter(row => !row.correct || row.seconds > target * 0.8).length;
  return 1 + Math.min(7, weak / recent.length * 7);
}

function weightedPick<T>(items: readonly T[], weights: readonly number[], rng: () => number): T {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = rng() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll < 0) return items[i];
  }
  return items[items.length - 1];
}

export function makeQuestion(mode: Mode, stage: Stage, history: readonly Attempt[] = [], rng = Math.random): Question {
  const gameModes = modeGames(mode);
  const eligible = PAYOUTS.filter(row => gameModes.includes(row.game) && (mode !== 'hard' || isHard(row)));
  if (!eligible.length) throw new Error(`No payout rows configured for ${mode}`);
  const ratePressure = (rate: number) => pressure(history, row => row.rate === rate, STAGES[stage].seconds);
  const payout = weightedPick(eligible, eligible.map(row => row.weight * ratePressure(row.rate)), rng);

  const amounts = stakePool(stage);
  const stake = weightedPick(amounts, amounts.map(amount =>
    pressure(history, row => row.stake === amount, STAGES[stage].seconds)), rng);
  const answer = Math.round(stake * payout.rate * 100) / 100;
  return { ...payout, stake, answer, methods: solutionMethods(stake, payout.rate, answer) };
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

export function advanceStage(stage: Stage, streak: number, attempt: Pick<Attempt, 'correct' | 'seconds'>): {
  stage: Stage;
  streak: number;
} {
  if (!attempt.correct) return { stage: streak <= -1 ? Math.max(0, stage - 1) as Stage : stage, streak: -1 };
  const nextStreak = attempt.seconds <= STAGES[stage].seconds * 0.8 ? Math.max(0, streak) + 1 : 0;
  return nextStreak >= 5
    ? { stage: Math.min(2, stage + 1) as Stage, streak: 0 }
    : { stage, streak: nextStreak };
}

export function summarize(attempts: readonly Attempt[]) {
  const total = attempts.length;
  const correct = attempts.filter(row => row.correct);
  const fastest = correct.reduce<number | null>((best, row) => best === null || row.seconds < best ? row.seconds : best, null);
  return {
    total,
    correct: correct.length,
    errors: total - correct.length,
    accuracy: total ? Math.round(correct.length / total * 100) : 0,
    average: total ? attempts.reduce((sum, row) => sum + row.seconds, 0) / total : 0,
    fastest,
  };
}

export function weakestRates(attempts: readonly Attempt[]) {
  const byRate = new Map<number, Attempt[]>();
  for (const attempt of attempts) {
    const rows = byRate.get(attempt.rate) ?? [];
    rows.push(attempt);
    byRate.set(attempt.rate, rows);
  }
  return [...byRate.entries()]
    .filter(([, rows]) => rows.length >= 2 && rows.some(row => !row.correct))
    .map(([rate, rows]) => ({ rate, errors: rows.filter(row => !row.correct).length, total: rows.length }))
    .sort((a, b) => b.errors / b.total - a.errors / a.total || b.errors - a.errors)
    .slice(0, 5);
}

export function weakestStakes(attempts: readonly Attempt[]) {
  const byStake = new Map<number, Attempt[]>();
  for (const attempt of attempts) {
    const rows = byStake.get(attempt.stake) ?? [];
    rows.push(attempt);
    byStake.set(attempt.stake, rows);
  }
  return [...byStake.entries()]
    .filter(([, rows]) => rows.length >= 2 && rows.some(row => !row.correct))
    .map(([stake, rows]) => ({ stake, errors: rows.filter(row => !row.correct).length, total: rows.length }))
    .sort((a, b) => b.errors / b.total - a.errors / a.total || b.errors - a.errors)
    .slice(0, 5);
}

export function methodSummary(attempts: readonly Attempt[]) {
  const labels: Record<MethodId, string> = {
    round: 'Круглые числа',
    double: 'Удвоение / деление',
    coefficient: 'Разложение коэффициента',
    stake: 'Разложение ставки',
    direct: 'Напрямую',
  };
  const byMethod = new Map<MethodId, Attempt[]>();
  for (const attempt of attempts) {
    if (!attempt.method) continue;
    const rows = byMethod.get(attempt.method) ?? [];
    rows.push(attempt);
    byMethod.set(attempt.method, rows);
  }
  return [...byMethod.entries()]
    .map(([id, rows]) => ({ id, label: labels[id], correct: rows.filter(row => row.correct).length, total: rows.length }))
    .sort((a, b) => b.total - a.total);
}

export function loadProgress(raw: string | null): Progress {
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    if (!parsed || typeof parsed !== 'object') return { attempts: [], stages: {} };
    const value = parsed as { attempts?: unknown; stages?: unknown };
    const attempts = Array.isArray(value.attempts) ? value.attempts.filter((row): row is Attempt =>
      !!row && typeof row === 'object'
      && Number.isFinite((row as Attempt).date)
      && Object.hasOwn(MODES, (row as Attempt).mode)
      && ['russian', 'ultimate'].includes((row as Attempt).game)
      && Number.isFinite((row as Attempt).rate)
      && Number.isFinite((row as Attempt).stake)
      && typeof (row as Attempt).correct === 'boolean'
      && Number.isFinite((row as Attempt).seconds)
      && ((row as Attempt).method === undefined
        || ['round', 'double', 'coefficient', 'stake', 'direct'].includes((row as Attempt).method!)),
    ).slice(0, 5000) : [];
    const stages: Partial<Record<Mode, Stage>> = {};
    if (value.stages && typeof value.stages === 'object') {
      for (const mode of Object.keys(MODES) as Mode[]) {
        const stage = (value.stages as Record<string, unknown>)[mode];
        if (stage === 0 || stage === 1 || stage === 2) stages[mode] = stage;
      }
    }
    return { attempts, stages };
  } catch {
    return { attempts: [], stages: {} };
  }
}
