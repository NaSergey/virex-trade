/** Точка рисунка: время (мс UTC) и цена. От таймфрейма не зависит — рисунок виден на любом ТФ. */
export interface DPoint {
  t: number;
  p: number;
}

export type DrawingKind =
  | 'hline'
  | 'hray'
  | 'vline'
  | 'cross'
  | 'trend'
  | 'ray'
  | 'extended'
  | 'channel'
  | 'arrow'
  | 'arrowUp'
  | 'arrowDown'
  | 'rect'
  | 'fib'
  | 'long'
  | 'short'
  | 'range'
  | 'text'
  | 'brush'
  | 'regression'
  | 'pitchfork'
  | 'fibExt'
  | 'fibChannel'
  | 'fibFan'
  | 'fibTime'
  | 'gannFan'
  | 'ellipse'
  | 'triangle'
  | 'polyline'
  | 'path'
  | 'curve'
  | 'arc'
  | 'callout'
  | 'priceLabel'
  | 'flag'
  | 'xabcd'
  | 'headShoulders'
  | 'elliottImpulse'
  | 'elliottCorrection'
  | 'cycleLines'
  | 'volumeProfile'
  | 'vwap';

/** Инструмент панели. Линейка — не фигура: она временная и в хранилище не попадает. */
export type ToolId = DrawingKind | 'ruler';

/** Ключ палитры, а не значение цвета: фигура остаётся читаемой в обеих темах. */
export type DrawingColor = 'fg' | 'blue' | 'green' | 'red' | 'amber' | 'violet';

export type DrawingWidth = 1 | 2 | 3;

/**
 * Фигура на графике. Смысл точек зависит от `kind`:
 * - `hline` — одна точка, используется цена; `vline` — одна, используется время;
 * - `hray` — одна: луч вправо от точки; `cross` — одна, перекрестие через неё;
 * - `arrowUp` / `arrowDown`, `text` — одна;
 * - `trend`, `ray`, `extended`, `arrow`, `rect`, `fib`, `range` — две;
 * - `channel` — три: две точки основной линии и точка параллельной над первой `(a.t, a.p + сдвиг)`;
 * - `long` / `short` — три: вход `(t0, entry)`, стоп `(tEnd, stop)`, тейк `(tEnd, take)`;
 * - `brush` — сколько угодно, уже упрощённые;
 * - новые виды (спека 2026-11-17) — столько, сколько кликов у них в `placement`; `polyline` и `path` — 2–200.
 */
export interface Drawing {
  id: string;
  kind: DrawingKind;
  points: DPoint[];
  color: DrawingColor;
  width: DrawingWidth;
  /** Надпись `text`. */
  text?: string;
  /** Закреплённую фигуру можно выделить, но не сдвинуть. */
  locked?: boolean;
  zone?: ZonePreset;
}

export const hasExactPrice = (kind: DrawingKind) =>
  kind === 'hline' || kind === 'hray' || kind === 'cross' || kind === 'long' || kind === 'short';

export const ZONE_PRESETS = {
  fvg: { label: 'FVG', color: 'violet', opacity: 0.16 },
  orderBlock: { label: 'Order Block', color: 'amber', opacity: 0.15 },
  investZone: { label: 'Invest Zone', color: 'green', opacity: 0.18 },
} as const satisfies Record<string, { label: string; color: DrawingColor; opacity: number }>;

export type ZonePreset = keyof typeof ZONE_PRESETS;

export const DRAWING_KINDS: readonly DrawingKind[] = [
  'hline',
  'hray',
  'vline',
  'cross',
  'trend',
  'ray',
  'extended',
  'channel',
  'arrow',
  'arrowUp',
  'arrowDown',
  'rect',
  'fib',
  'long',
  'short',
  'range',
  'text',
  'brush',
  'regression',
  'pitchfork',
  'fibExt',
  'fibChannel',
  'fibFan',
  'fibTime',
  'gannFan',
  'ellipse',
  'triangle',
  'polyline',
  'path',
  'curve',
  'arc',
  'callout',
  'priceLabel',
  'flag',
  'xabcd',
  'headShoulders',
  'elliottImpulse',
  'elliottCorrection',
  'cycleLines',
  'volumeProfile',
  'vwap',
];

/** Длина надписи: заметка на графике, а не текст статьи. */
export const TEXT_MAX = 200;

export const DRAWING_COLORS: readonly DrawingColor[] = ['fg', 'blue', 'green', 'red', 'amber', 'violet'];

export const COLOR_VAR: Record<DrawingColor, string> = {
  fg: 'var(--color-fg)',
  blue: 'var(--draw-blue)',
  green: 'var(--profit)',
  red: 'var(--loss)',
  amber: 'var(--doubt)',
  violet: 'var(--draw-violet)',
};
