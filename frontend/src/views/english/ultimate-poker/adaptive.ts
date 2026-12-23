import { drawStake } from '../poker-hub/stakes';
import { deal, solution, STAKE_RANGES, type Difficulty } from './model';
import type { HandId } from '../poker-dealer/model';

export type FocusKind = 'blind' | 'trips' | 'ante' | 'play' | 'hand' | 'compare';

export const FOCUS_LABELS: Record<FocusKind, string> = {
  blind: 'Blind (стрит+ / возврат)',
  trips: 'Trips (боковая ставка)',
  ante: 'Ante (нет игры у дилера)',
  play: 'Play (расчёт 1×–4×)',
  hand: 'Чтение комбинаций',
  compare: 'Сравнение рук и ничьи',
};

export type AdaptiveSample = {
  date: number;
  ante: number;
  play: number;
  trips: number;
  playerHand: HandId;
  dealerHand: HandId;
  result: 'win' | 'tie' | 'lose';
  qualifies: boolean;
  errors: string[];
};

export type AdaptiveDeal = ReturnType<typeof deal> & { focus?: FocusKind };

const LIMIT = 120;
const storageKey = (account: string) => `dealer.adaptive.v1.${account}.ultimate.showdown`;

export function loadAdaptive(account: string): AdaptiveSample[] {
  try {
    const raw = localStorage.getItem(storageKey(account));
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is AdaptiveSample =>
        !!s &&
        typeof s === 'object' &&
        Number.isFinite((s as AdaptiveSample).date) &&
        Number.isFinite((s as AdaptiveSample).ante) &&
        Array.isArray((s as AdaptiveSample).errors),
    ).slice(0, LIMIT);
  } catch {
    return [];
  }
}

export function saveAdaptive(account: string, samples: AdaptiveSample[]) {
  try {
    localStorage.setItem(storageKey(account), JSON.stringify(samples.slice(0, LIMIT)));
  } catch {
    /* Storage may be unavailable. */
  }
}

function matchesFocus(sample: AdaptiveSample, focus: FocusKind): boolean {
  switch (focus) {
    case 'blind':
      return sample.errors.includes('Blind');
    case 'trips':
      return sample.errors.includes('Trips');
    case 'ante':
      return sample.errors.includes('Ante');
    case 'play':
      return sample.errors.includes('Play');
    case 'hand':
      return sample.errors.includes('Рука игрока') || sample.errors.includes('Рука дилера');
    case 'compare':
      return sample.errors.includes('Кто выиграл?');
  }
}

const ALL_FOCUS: FocusKind[] = ['blind', 'trips', 'ante', 'play', 'hand', 'compare'];

export type WeaknessRow = { focus: FocusKind; label: string; errors: number; total: number; pressure: number };

export function weaknessSummary(history: readonly AdaptiveSample[]): WeaknessRow[] {
  const recent = history.slice(0, 40);
  if (!recent.length) return [];
  return ALL_FOCUS.map((focus) => {
    let errors = 0;
    let pressure = 0;
    recent.forEach((sample, idx) => {
      if (matchesFocus(sample, focus)) {
        errors++;
        pressure += 1 / (1 + idx * 0.15);
      }
    });
    return {
      focus,
      label: FOCUS_LABELS[focus],
      errors,
      total: recent.length,
      pressure,
    };
  })
    .filter((row) => row.errors > 0)
    .sort((a, b) => b.pressure - a.pressure || b.errors - a.errors);
}

function stakePool([min, max]: [number, number]): number[] {
  return Array.from({ length: Math.floor((max - min) / 5) + 1 }, (_, i) => min + i * 5);
}

const STRONG_HANDS = new Set<HandId>(['twoPair', 'trips', 'straight', 'flush', 'fullHouse', 'quads', 'straightFlush', 'royal']);
const BLIND_HANDS = new Set<HandId>(['straight', 'flush', 'fullHouse', 'quads', 'straightFlush', 'royal']);
const TRIPS_HANDS = new Set<HandId>(['trips', 'straight', 'flush', 'fullHouse', 'quads', 'straightFlush', 'royal']);

function isPlayable(round: ReturnType<typeof deal>, rows?: { id: string; rates: number[] }[]): boolean {
  const s = solution(round, rows);
  return STRONG_HANDS.has(s.player.hand) || STRONG_HANDS.has(s.dealer.hand) || s.result === 'tie';
}

function matchesTarget(round: ReturnType<typeof deal>, focus: FocusKind, rows?: { id: string; rates: number[] }[]): boolean {
  const s = solution(round, rows);
  switch (focus) {
    case 'blind':
      return s.result === 'win' && BLIND_HANDS.has(s.player.hand);
    case 'trips':
      return TRIPS_HANDS.has(s.player.hand);
    case 'ante':
      return !s.qualifies;
    case 'play':
      return round.play >= round.ante * 3 && STRONG_HANDS.has(s.player.hand);
    case 'hand':
      return STRONG_HANDS.has(s.player.hand) || STRONG_HANDS.has(s.dealer.hand);
    case 'compare':
      return s.result === 'tie' || s.player.hand === s.dealer.hand;
  }
}

export function dealAdaptive(
  difficulty: Difficulty,
  history: readonly AdaptiveSample[],
  rng = Math.random,
  rows?: { id: string; rates: number[] }[],
): AdaptiveDeal {
  const weak = weaknessSummary(history);
  // 30% exploration so the trainer always stays varied.
  let focus: FocusKind | undefined;
  if (weak.length && rng() >= 0.3) {
    const totalWeight = weak.reduce((sum, w) => sum + w.pressure, 0);
    let roll = rng() * totalWeight;
    focus = weak.find((w) => (roll -= w.pressure) <= 0)?.focus ?? weak[0].focus;
  }

  let base = deal(difficulty, rng);
  if (focus) {
    for (let attempt = 0; attempt < 120; attempt++) {
      const candidate = deal(difficulty, rng);
      if (matchesTarget(candidate, focus, rows)) {
        base = candidate;
        break;
      }
    }
  } else if (rng() < 0.6) {
    // Avoid endless high-card/one-pair hands: bias ~60% of general rounds toward playable action.
    for (let attempt = 0; attempt < 60; attempt++) {
      const candidate = deal(difficulty, rng);
      if (isPlayable(candidate, rows)) {
        base = candidate;
        break;
      }
    }
  }

  const range = STAKE_RANGES[difficulty];
  const recent = history.slice(0, 60);
  const ante = drawStake(
    stakePool(range.ante),
    'ultimate-ante',
    recent.map((s) => ({
      stake: s.ante,
      wrong: s.errors.includes('Ante') || s.errors.includes('Play') || s.errors.includes('Blind'),
    })),
    rng,
  );

  let side = base.side;
  if (focus === 'trips' || rng() < 0.85) {
    side = drawStake(
      stakePool(range.trips),
      'ultimate-trips',
      recent.filter((s) => s.trips > 0).map((s) => ({ stake: s.trips, wrong: s.errors.includes('Trips') })),
      rng,
    );
  } else {
    side = 0;
  }

  const playMult = focus === 'play'
    ? 3 + Math.floor(rng() * 2)
    : 1 + Math.floor(rng() * 4);

  return {
    ...base,
    ante,
    play: ante * playMult,
    side,
    focus,
  };
}
