'use client';

import type { PointerEvent, ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatMoney, formatPriceGrouped, formatQty } from '@/shared/lib/utils/format';
import { anchorsOf, extend, fibLevels, placement, positionOutcome, positionStats, rulerStats } from '../../lib/drawings/geometry';
import { COLOR_VAR, ZONE_PRESETS, type Drawing } from '../../lib/drawings/types';
import type { Ruler } from './useDrawingGestures';
import { polylineShape, type ShapeCtx } from './shapes/ctx';
import { renderExtra } from './shapes';

/** Прозрачная толщина вокруг линии, за которую её хватают, — в экранных px. */
const HIT_PX = 10;
const ANCHOR_PX = 4;
const ANCHOR_HIT_PX = 10;
/** Кегль надписи по толщине фигуры — толщина у текста и есть размер. */
const TEXT_SIZE = { 1: 11, 2: 13, 3: 16 } as const;

export type PositionPreview = (
  side: 'long' | 'short', entry: number, stop: number, take: number, mark?: number,
) => { qty: number; risk: number; reward: number; pnl: number | null } | null;

export interface LayerGeo {
  xOf: (t: number) => number;
  yOf: (p: number) => number;
  px: (n: number) => number;
  /** Ширина поля свечей и вертикальные границы поля. */
  PW: number;
  top: number;
  bottom: number;
  tfMs: number;
  /** Все показанные свечи, в экранной цене — по ним long/short видит, чем кончилась позиция. */
  candles: { t: number; o: number; h: number; l: number; c: number }[];
  /** Знаков цены у монеты графика; не задано — общее правило `formatPriceGrouped`. */
  priceDecimals?: number;
}

/**
 * Фигуры на графике — чистая отрисовка по готовой геометрии. Жесты решает
 * `useDrawingGestures`; сюда приходят только колбэки нажатия на фигуру и якорь.
 * Пока выбран инструмент, фигуры не ловят указатель: клик по линии должен
 * ставить новую фигуру, а не выделять старую.
 */
export function DrawingLayer({
  drawings,
  selectedId,
  interactive,
  ruler,
  geo,
  positionPreview,
  onPositionLimit,
  onShapeDown,
  onAnchorDown,
}: {
  drawings: Drawing[];
  selectedId: string | null;
  interactive: boolean;
  ruler: Ruler | null;
  geo: LayerGeo;
  positionPreview?: PositionPreview;
  onPositionLimit?: () => void;
  onShapeDown: (d: Drawing, e: PointerEvent<SVGElement>) => void;
  onAnchorDown: (d: Drawing, i: number, e: PointerEvent<SVGElement>) => void;
}) {
  const t = useTranslations('backtest.drawings');
  const { xOf, yOf, px, PW, top, bottom } = geo;
  const reach = PW * 4;
  const font = { fontSize: px(10), fontFamily: 'var(--font-mono)' } as const;

  const hitProps = (d: Drawing) =>
    interactive
      ? { className: 'draw-hit', onPointerDown: (e: PointerEvent<SVGElement>) => onShapeDown(d, e) }
      : { style: { pointerEvents: 'none' as const } };

  /** Невидимая толстая копия линии — за неё и хватают. */
  const hitLine = (d: Drawing, x1: number, y1: number, x2: number, y2: number, key?: string | number) => (
    <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={px(HIT_PX)} pointerEvents="stroke" {...hitProps(d)} />
  );

  /**
   * Наконечник в конце отрезка (x1,y1)→(x2,y2), длиной `len` в единицах холста:
   * точки «крыло — остриё — крыло». Полигоном — залитый треугольник, ломаной — открытая «галочка».
   */
  const arrowHead = (x1: number, y1: number, x2: number, y2: number, len: number) => {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const half = len * 0.5;
    const bx = x2 - Math.cos(ang) * len;
    const by = y2 - Math.sin(ang) * len;
    return `${bx - Math.sin(ang) * half},${by + Math.cos(ang) * half} ${x2},${y2} ${bx + Math.sin(ang) * half},${by - Math.cos(ang) * half}`;
  };

  /** Набор для веток новых видов (`shapes/`): та же краска и тот же хит, что здесь. */
  const ctxOf = (d: Drawing): ShapeCtx => {
    const color = COLOR_VAR[d.color];
    const sw = px(d.width);
    return {
      geo,
      color,
      sw,
      line: { stroke: color, strokeWidth: sw, strokeLinecap: 'round', pointerEvents: 'none' },
      font,
      reach,
      hitLine: (x1, y1, x2, y2, key) => hitLine(d, x1, y1, x2, y2, key),
      hitPath: (p, key) => (
        <path key={key} d={p} fill="none" stroke="transparent" strokeWidth={px(HIT_PX)} pointerEvents="stroke" {...hitProps(d)} />
      ),
      hitProps: () => hitProps(d),
      arrowHead,
      t: (key) => t(key as Parameters<typeof t>[0]),
    };
  };

  const shape = (d: Drawing): ReactNode => {
    const color = COLOR_VAR[d.color];
    const sw = px(d.width);
    const line = { stroke: color, strokeWidth: sw, strokeLinecap: 'round' as const, pointerEvents: 'none' as const };
    const [a, b] = d.points;
    // Фигура из нескольких кликов, пока её ставят, — ломаная по уже поставленным точкам.
    const need = placement(d.kind);
    if (typeof need === 'number' && need >= 3 && d.points.length < need) return polylineShape(d, ctxOf(d));
    switch (d.kind) {
      case 'hline': {
        const y = yOf(a.p);
        return (
          <>
            <line x1={-reach} x2={reach} y1={y} y2={y} {...line} />
            {/* Цену горизонтали рисует график плашкой на полосе цены — как у уровней сделки. */}
            {hitLine(d, -reach, y, reach, y)}
          </>
        );
      }
      case 'hray': {
        const x = xOf(a.t);
        const y = yOf(a.p);
        return (
          <>
            <line x1={x} x2={reach} y1={y} y2={y} {...line} />
            {hitLine(d, x, y, reach, y)}
          </>
        );
      }
      case 'vline': {
        const x = xOf(a.t);
        return (
          <>
            <line x1={x} x2={x} y1={top} y2={bottom} {...line} />
            {hitLine(d, x, top, x, bottom)}
          </>
        );
      }
      case 'cross': {
        const x = xOf(a.t);
        const y = yOf(a.p);
        return (
          <>
            <line x1={-reach} x2={reach} y1={y} y2={y} {...line} />
            <line x1={x} x2={x} y1={top} y2={bottom} {...line} />
            {hitLine(d, -reach, y, reach, y, 'h')}
            {hitLine(d, x, top, x, bottom, 'v')}
          </>
        );
      }
      case 'channel': {
        // Параллельный канал: основная линия, параллельная и пунктир середины, между ними — заливка.
        const c = d.points[2];
        const off = yOf(a.p + (c.p - a.p)) - yOf(a.p);
        const x1 = xOf(a.t);
        const y1 = yOf(a.p);
        const x2 = xOf(b.t);
        const y2 = yOf(b.p);
        return (
          <>
            <polygon points={`${x1},${y1} ${x2},${y2} ${x2},${y2 + off} ${x1},${y1 + off}`} fill={color} fillOpacity={0.1} {...hitProps(d)} />
            <line x1={x1} y1={y1} x2={x2} y2={y2} {...line} />
            <line x1={x1} y1={y1 + off} x2={x2} y2={y2 + off} {...line} />
            <line
              x1={x1}
              y1={y1 + off / 2}
              x2={x2}
              y2={y2 + off / 2}
              stroke={color}
              strokeWidth={px(1)}
              strokeDasharray={`${px(4)} ${px(4)}`}
              pointerEvents="none"
            />
            {hitLine(d, x1, y1, x2, y2, 'a')}
            {hitLine(d, x1, y1 + off, x2, y2 + off, 'b')}
          </>
        );
      }
      case 'range':
        return <RulerShape ruler={{ a, b }} geo={geo} hit={hitProps(d)} />;
      case 'text': {
        const size = px(TEXT_SIZE[d.width]);
        const label = d.text?.trim() || t('textPlaceholder');
        const lines = label.split('\n');
        const x = xOf(a.t);
        const y = yOf(a.p);
        const w = Math.max(...lines.map((l) => l.length)) * size * 0.62;
        return (
          <>
            <rect x={x - px(3)} y={y - size} width={w + px(6)} height={lines.length * size * 1.25 + px(3)} fill="transparent" {...hitProps(d)} />
            <text x={x} y={y} fill={color} fillOpacity={d.text?.trim() ? 1 : 0.55} fontSize={size} fontFamily="var(--font-sans)" pointerEvents="none">
              {lines.map((l, i) => (
                <tspan key={i} x={x} dy={i === 0 ? 0 : size * 1.25}>
                  {l}
                </tspan>
              ))}
            </text>
          </>
        );
      }
      case 'trend':
      case 'ray':
      case 'extended':
      case 'arrow': {
        let x1 = xOf(a.t);
        let y1 = yOf(a.p);
        let x2 = xOf(b.t);
        let y2 = yOf(b.p);
        let head: ReactNode = null;
        if (d.kind === 'ray' || d.kind === 'extended') [x2, y2] = extend(x1, y1, x2, y2, reach);
        if (d.kind === 'extended') [x1, y1] = extend(x2, y2, x1, y1, reach * 2);
        if (d.kind === 'arrow') {
          head = <polygon points={arrowHead(x1, y1, x2, y2, px(9 + d.width * 2))} fill={color} pointerEvents="none" />;
        }
        return (
          <>
            <line x1={x1} y1={y1} x2={x2} y2={y2} {...line} />
            {head}
            {hitLine(d, x1, y1, x2, y2)}
          </>
        );
      }
      case 'arrowUp':
      case 'arrowDown': {
        const x = xOf(a.t);
        const y = yOf(a.p);
        const s = d.kind === 'arrowUp' ? 1 : -1;
        const k = px(1 + d.width * 0.25);
        const pts = [
          [0, 0],
          [-7, 8],
          [-2.5, 8],
          [-2.5, 18],
          [2.5, 18],
          [2.5, 8],
          [7, 8],
        ]
          .map(([dx, dy]) => `${x + dx * k},${y + s * dy * k}`)
          .join(' ');
        return <polygon points={pts} fill={color} {...hitProps(d)} />;
      }
      case 'rect': {
        const x = Math.min(xOf(a.t), xOf(b.t));
        const yy = Math.min(yOf(a.p), yOf(b.p));
        const right = Math.max(xOf(a.t), xOf(b.t));
        const preset = d.zone && ZONE_PRESETS[d.zone];
        const w = (preset ? Math.max(right, PW + px(30)) : right) - x;
        const h = Math.abs(yOf(b.p) - yOf(a.p));
        return (
          <>
            <rect x={x} y={yy} width={w} height={h} fill={color} fillOpacity={preset ? preset.opacity : 0.12}
              stroke={color} strokeWidth={sw} {...hitProps(d)} />
            {preset && (
              <text x={Math.max(x, 0) + px(5)} y={yy + px(12)} fill={color} pointerEvents="none" {...font}>
                {preset.label}
              </text>
            )}
          </>
        );
      }
      case 'fib': {
        // Как в TradingView: у каждого уровня свой цвет, полоса до соседнего
        // уровня залита его цветом, подписи слева от сетки. Цвет фигуры тут не
        // участвует — сетку узнают по цветам уровней.
        const xL = Math.min(xOf(a.t), xOf(b.t));
        const xR = Math.max(xOf(a.t), xOf(b.t));
        const levels = fibLevels(a, b).map((l) => ({ ...l, y: yOf(l.price) }));
        return (
          <>
            {levels.slice(1).map((l, i) => {
              const prev = levels[i];
              return (
                <rect
                  key={`band-${l.level}`}
                  x={xL}
                  y={Math.min(prev.y, l.y)}
                  width={xR - xL}
                  height={Math.abs(l.y - prev.y)}
                  fill={l.color}
                  fillOpacity={0.12}
                  pointerEvents="none"
                />
              );
            })}
            <line
              x1={xOf(a.t)}
              y1={yOf(a.p)}
              x2={xOf(b.t)}
              y2={yOf(b.p)}
              stroke="#787b86"
              strokeWidth={px(1)}
              strokeDasharray={`${px(4)} ${px(4)}`}
              pointerEvents="none"
            />
            {levels.map(({ level, price, color: c, y }) => (
              <g key={level}>
                <line x1={xL} x2={xR} y1={y} y2={y} stroke={c} strokeWidth={sw} pointerEvents="none" />
                <text x={xL - px(4)} y={y + px(3.5)} fill={c} textAnchor="end" pointerEvents="none" {...font}>
                  {level} ({formatPriceGrouped(price, geo.priceDecimals)})
                </text>
                {hitLine(d, xL, y, xR, y)}
              </g>
            ))}
          </>
        );
      }
      case 'long':
      case 'short': {
        const [entry, stop, take] = d.points;
        const x0 = xOf(entry.t);
        const x1 = xOf(stop.t);
        const w = Math.max(px(1), x1 - x0);
        const yE = yOf(entry.p);
        const yT = yOf(take.p);
        const yS = yOf(stop.p);
        const s = positionStats(entry.p, stop.p, take.p);
        const zone = (y1: number, y2: number, fill: string) => (
          <rect x={x0} y={Math.min(y1, y2)} width={w} height={Math.abs(y2 - y1)} fill={fill} fillOpacity={0.18} stroke={fill} strokeOpacity={0.65} strokeWidth={px(1)} {...hitProps(d)} />
        );
        const formatPrice = (price: number) => formatPriceGrouped(price, geo.priceDecimals);
        const badge = (label: string, yy: number, tone: string, inside: boolean) => {
          if (yy < top || yy > bottom || x0 >= PW || x0 + w <= 0) return null;
          const height = px(18);
          const action = inside && interactive && d.id === selectedId ? onPositionLimit : undefined;
          const actionWidth = action ? px(23) : 0;
          const naturalWidth = px(12 + label.length * 6.2);
          const width = Math.min(naturalWidth, PW - px(8) - actionWidth);
          const left = Math.max(px(4), Math.min(x0 + (w - width - actionWidth) / 2, PW - width - actionWidth - px(4)));
          const offset = yy < yE ? -height - px(3) : px(3);
          const badgeY = inside
            ? yy - height / 2
            : yy + offset < top || yy + offset + height > bottom ? yy - offset - height : yy + offset;
          if (badgeY < top || badgeY + height > bottom || (!inside && Math.abs(badgeY + height / 2 - yE) < height)) return null;
          return (
            <g pointerEvents="none">
              <rect x={left} y={badgeY} width={width} height={height} rx={px(3)} fill={tone} />
              <text x={left + width / 2} y={badgeY + px(12)} textAnchor="middle"
                fill="var(--color-background)" fontWeight={650} {...font}
                textLength={naturalWidth > width ? width - px(8) : undefined} lengthAdjust="spacingAndGlyphs">{label}</text>
              {action && (
                <foreignObject x={left + width + px(2)} y={badgeY} width={actionWidth - px(2)} height={height} pointerEvents="auto">
                  <button type="button" className="chart-price-action" aria-label={t('prepareLimit')} title={t('prepareLimit')}
                    onPointerDown={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()} onClick={action}>
                    <Plus size={12} aria-hidden />
                  </button>
                </foreignObject>
              )}
            </g>
          );
        };

        // Как у позиции в TradingView: часть зоны от свечи, где цена дошла до
        // входа, до последней свечи диапазона закрашена поверх плотнее — зелёным,
        // если цена на стороне тейка, красным, если на стороне стопа. До входа
        // цена не дошла — подсветки нет: сделки не было. Задет тейк или стоп —
        // подсветка встаёт на той свече и дальше вправо не идёт.
        const out = positionOutcome(d.kind, d.points, geo.candles);
        const preview = positionPreview?.(d.kind, entry.p, stop.p, take.p, out?.p);
        let played: ReactNode = null;
        if (out) {
          const xs = xOf(out.from);
          const xe = xOf(out.t);
          const ye = yOf(out.p);
          const onTakeSide = d.kind === 'long' ? out.p >= entry.p : out.p <= entry.p;
          const won = out.result === 'take' || (out.result === 'open' && onTakeSide);
          played = (
            <rect
              x={xs}
              y={Math.min(yE, ye)}
              width={Math.max(0, xe - xs)}
              height={Math.abs(ye - yE)}
              fill={won ? 'var(--profit)' : 'var(--loss)'}
              fillOpacity={0.22}
              pointerEvents="none"
            />
          );
        }
        return (
          <>
            {zone(yE, yT, 'var(--profit)')}
            {zone(yE, yS, 'var(--loss)')}
            {played}
            <line x1={x0} x2={x0 + w} y1={yE} y2={yE} stroke={color} strokeWidth={sw} pointerEvents="none" />
            {badge(
              `${t('take')} ${formatPrice(take.p)} · +${s.rewardPct.toFixed(2)}%${preview == null ? '' : ` · ${formatMoney(preview.reward)} USDT`}`,
              yT, 'var(--profit)', false,
            )}
            {badge(
              `${t('stop')} ${formatPrice(stop.p)} · −${s.riskPct.toFixed(2)}%${preview == null ? '' : ` · ${formatMoney(preview.risk)} USDT`}`,
              yS, 'var(--loss)', false,
            )}
            {badge(
              `${t(d.kind === 'long' ? 'positionLong' : 'positionShort')} · ${formatPrice(entry.p)}${s.rr == null ? '' : ` · R:R ${s.rr.toFixed(2)}`}${preview == null ? '' : ` · ${t('positionQty', { qty: formatQty(preview.qty) })}`}${preview?.pnl == null ? '' : ` · P&L ${formatMoney(preview.pnl)}`}`,
              yE, color, true,
            )}
          </>
        );
      }
      case 'brush': {
        const pts = d.points.map((q) => `${xOf(q.t)},${yOf(q.p)}`).join(' ');
        return (
          <>
            <polyline points={pts} fill="none" {...line} strokeLinejoin="round" />
            <polyline
              points={pts}
              fill="none"
              stroke="transparent"
              strokeWidth={px(HIT_PX)}
              pointerEvents="stroke"
              {...hitProps(d)}
            />
          </>
        );
      }
      default:
        return renderExtra(d, ctxOf(d));
    }
  };

  const selected = drawings.find((d) => d.id === selectedId) ?? null;

  return (
    <g className="draw-layer">
      {drawings.map((d) => (
        <g key={d.id}>{shape(d)}</g>
      ))}

      {selected && interactive && selected.locked && <LockedFrame d={selected} geo={geo} />}
      {selected &&
        interactive &&
        !selected.locked &&
        anchorsOf(selected).map((q, i) => {
          const x = selected.kind === 'hline' ? Math.min(Math.max(xOf(q.t), px(12)), PW - px(12)) : xOf(q.t);
          const y = selected.kind === 'vline' ? (top + bottom) / 2 : yOf(q.p);
          return (
            <g key={i}>
              {(selected.kind === 'long' || selected.kind === 'short') && i > 0 ? (
                <rect x={x - px(ANCHOR_PX)} y={y - px(ANCHOR_PX)} width={px(ANCHOR_PX * 2)} height={px(ANCHOR_PX * 2)}
                  rx={px(1.5)} fill="var(--color-background)" stroke={COLOR_VAR[selected.color]} strokeWidth={px(1.5)} pointerEvents="none" />
              ) : (
                <circle cx={x} cy={y} r={px(ANCHOR_PX)} fill="var(--color-background)" stroke={COLOR_VAR[selected.color]} strokeWidth={px(1.5)} pointerEvents="none" />
              )}
              <circle
                className="draw-anchor"
                cx={x}
                cy={y}
                r={px(ANCHOR_HIT_PX)}
                fill="transparent"
                onPointerDown={(e) => onAnchorDown(selected, i, e)}
              />
            </g>
          );
        })}

      {ruler && <RulerShape ruler={ruler} geo={geo} />}
    </g>
  );
}

/** Выделенная закреплённая фигура: вместо якорей — точки без ручек, тянуть нечего. */
function LockedFrame({ d, geo }: { d: Drawing; geo: LayerGeo }) {
  const { xOf, yOf, px, top, bottom } = geo;
  return (
    <g pointerEvents="none">
      {anchorsOf(d).map((q, i) => (
        <rect
          key={i}
          x={xOf(q.t) - px(2.5)}
          y={(d.kind === 'vline' ? (top + bottom) / 2 : yOf(q.p)) - px(2.5)}
          width={px(5)}
          height={px(5)}
          fill={COLOR_VAR[d.color]}
        />
      ))}
    </g>
  );
}

/**
 * Линейка и «Диапазон цены и времени»: разница цены, процент, свечи и время.
 * У линейки событий нет; у диапазона — `hit`, за заливку его хватают как фигуру.
 */
function RulerShape({ ruler, geo, hit }: { ruler: Ruler; geo: LayerGeo; hit?: object }) {
  const t = useTranslations('backtest.drawings');
  const { xOf, yOf, px, tfMs } = geo;
  const { a, b } = ruler;
  const s = rulerStats(a, b, tfMs);
  const color = s.dp >= 0 ? 'var(--profit)' : 'var(--loss)';
  const x1 = xOf(a.t);
  const y1 = yOf(a.p);
  const x2 = xOf(b.t);
  const y2 = yOf(b.p);
  const mins = Math.round(Math.abs(s.ms) / 60_000);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  const dur = [d && `${d}${t('unitD')}`, h && `${h}${t('unitH')}`, (m || mins === 0) && `${m}${t('unitM')}`].filter(Boolean).join(' ');
  const lines = [
    `${s.dp >= 0 ? '+' : '−'}${formatPriceGrouped(Math.abs(s.dp), geo.priceDecimals)} (${s.pct >= 0 ? '+' : ''}${s.pct.toFixed(2)}%)`,
    `${Math.abs(s.bars)} ${t('bars')} · ${dur}`,
  ];
  const boxW = px(8) + Math.max(...lines.map((l) => l.length)) * px(6.2);
  const boxH = px(32);
  const bx = x2 - boxW / 2;
  const by = y2 < y1 ? y2 - boxH - px(6) : y2 + px(6);
  return (
    <g pointerEvents="none">
      <rect
        x={Math.min(x1, x2)}
        y={Math.min(y1, y2)}
        width={Math.abs(x2 - x1)}
        height={Math.abs(y2 - y1)}
        fill={color}
        fillOpacity={0.12}
        {...(hit ? { ...hit, pointerEvents: 'all' } : {})}
      />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={px(1)} />
      <rect x={bx} y={by} width={boxW} height={boxH} fill="var(--color-background)" stroke={color} strokeWidth={px(1)} />
      {lines.map((l, i) => (
        <text key={i} x={x2} y={by + px(13) + i * px(13)} fill={color} textAnchor="middle" fontSize={px(10)} fontFamily="var(--font-mono)">
          {l}
        </text>
      ))}
    </g>
  );
}
