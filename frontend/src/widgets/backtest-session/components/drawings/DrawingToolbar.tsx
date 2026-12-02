'use client';

import { useEffect, useRef, useState, type ComponentType } from 'react';
import { useTranslations } from 'next-intl';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Brush,
  ChartBarBig,
  ChevronRight,
  Circle,
  Flag,
  Eye,
  EyeOff,
  Keyboard,
  Magnet,
  MessageSquareText,
  Minus,
  MoveDiagonal,
  MoveUpRight,
  Plus,
  Ruler,
  Route,
  RulerDimensionLine,
  Spline,
  Star,
  Square,
  SeparatorVertical,
  Slash,
  Tag,
  Triangle,
  TrendingDown,
  TrendingUp,
  Trash2,
  Type,
  Waypoints,
} from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { usePersistentValue } from '@/shared/lib/storage/usePersistentValue';
import { cn } from '@/shared/lib/utils/css';
import { TOOL_KEYS, toolShortcut } from '../../lib/drawings/hotkeys';
import { SPEEDS } from '../../lib/playback';
import type { ToolId } from '../../lib/drawings/types';
import { ChannelIcon, FibIcon, HRayIcon } from './FibIcon';
import {
  ArcIcon,
  CycleLinesIcon,
  ElliottCorrectionIcon,
  ElliottImpulseIcon,
  FibChannelIcon,
  FibExtIcon,
  FibFanIcon,
  FibTimeIcon,
  GannFanIcon,
  HeadShouldersIcon,
  PitchforkIcon,
  RegressionIcon,
  VwapIcon,
  XabcdIcon,
} from './ToolIcons';

const ICON = 16;

type Icon = ComponentType<{ size?: number }>;

const TOOL_ICON: Record<ToolId, Icon> = {
  trend: Slash,
  ray: MoveUpRight,
  extended: MoveDiagonal,
  hline: Minus,
  hray: HRayIcon,
  vline: SeparatorVertical,
  cross: Plus,
  channel: ChannelIcon,
  arrow: ArrowUpRight,
  arrowUp: ArrowUp,
  arrowDown: ArrowDown,
  fib: FibIcon,
  long: TrendingUp,
  short: TrendingDown,
  range: RulerDimensionLine,
  brush: Brush,
  rect: Square,
  text: Type,
  ruler: Ruler,
  regression: RegressionIcon,
  pitchfork: PitchforkIcon,
  fibExt: FibExtIcon,
  fibChannel: FibChannelIcon,
  fibFan: FibFanIcon,
  fibTime: FibTimeIcon,
  gannFan: GannFanIcon,
  ellipse: Circle,
  triangle: Triangle,
  polyline: Waypoints,
  path: Route,
  curve: Spline,
  arc: ArcIcon,
  callout: MessageSquareText,
  priceLabel: Tag,
  flag: Flag,
  xabcd: XabcdIcon,
  headShoulders: HeadShouldersIcon,
  elliottImpulse: ElliottImpulseIcon,
  elliottCorrection: ElliottCorrectionIcon,
  cycleLines: CycleLinesIcon,
  volumeProfile: ChartBarBig,
  vwap: VwapIcon,
};

/**
 * Кнопка панели — группа инструментов; у группы из одного выпадающего списка нет.
 * Состав групп — как у TradingView: линии с каналами и вилами, Фибоначчи и Ганн,
 * паттерны и волны, прогнозы и измерения (с объёмами), фигуры, стрелки, метки.
 */
const GROUPS: ToolId[][] = [
  ['trend', 'ray', 'extended', 'hline', 'hray', 'vline', 'cross', 'channel', 'regression', 'pitchfork'],
  ['fib', 'fibExt', 'fibChannel', 'fibFan', 'fibTime', 'gannFan'],
  ['xabcd', 'headShoulders', 'elliottImpulse', 'elliottCorrection', 'cycleLines'],
  ['long', 'short', 'range', 'volumeProfile', 'vwap'],
  ['brush', 'rect', 'ellipse', 'triangle', 'polyline', 'path', 'curve', 'arc'],
  ['arrow', 'arrowUp', 'arrowDown'],
  ['text', 'callout', 'priceLabel', 'flag'],
  ['ruler'],
];

/** Подсказка с клавишей: «Линия (Alt+T)». */
const withKey = (label: string, key: string | null) => (key ? `${label} (${key})` : label);

/** Клавиши без инструмента — для шпаргалки. Инструменты берутся из `TOOL_KEYS`. */
const GENERAL_KEYS = [
  [null, 'measure'],
  ['Shift', 'level'],
  ['Ctrl / ⌘', 'magnetHold'],
  ['Ctrl+Z', 'undo'],
  ['Ctrl+Y', 'redo'],
  ['Ctrl+C, Ctrl+V', 'clone'],
  ['Delete', 'delete'],
  ['Ctrl+Alt+H', 'hideAll'],
  ['Alt+R', 'resetChart'],
  ['Esc', 'cancel'],
] as const;

/** Клавиши прокрутки бектеста — только там, где она есть (`useReplayKeys`). */
const REPLAY_KEYS = [
  [`1 … ${SPEEDS.length}`, 'speed'],
  ['Space', 'pause'],
] as const;

/** Номер «группы» шпаргалки в общем состоянии открытого списка. */
const KEYS_MENU = -1;
const FAVORITES_MENU = -2;
const FAVORITES_DEFAULT = 'hray,rect,long,short';
const decodeFavorites = (raw: string | null) => raw ?? FAVORITES_DEFAULT;
const encodeFavorites = (value: string) => value;

/**
 * Полоса инструментов слева от графика; на узком экране — лента над ним (CSS).
 * Группа помнит последний взятый из неё инструмент и показывает его иконку.
 *
 * Основная кнопка берёт последний инструмент группы, стрелка открывает список.
 */
export function DrawingToolbar({
  tool,
  onTool,
  magnet,
  onMagnet,
  hidden,
  onHidden,
  canClear,
  onClear,
  replayKeys = false,
}: {
  tool: ToolId | null;
  onTool: (tool: ToolId | null) => void;
  magnet: boolean;
  onMagnet: (v: boolean) => void;
  hidden: boolean;
  onHidden: (v: boolean) => void;
  canClear: boolean;
  onClear: () => void;
  /** В шпаргалке — клавиши скорости и паузы: у прокрутки бектеста, не в эфире и не на бирже. */
  replayKeys?: boolean;
}) {
  const t = useTranslations('backtest.drawings');
  const [lastOf, setLastOf] = useState<Record<number, ToolId>>({});
  const [open, setOpen] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = usePersistentValue('virex:drawings:favorites', decodeFavorites, FAVORITES_DEFAULT, encodeFavorites);
  const favorites = saved.split(',').filter((id): id is ToolId => Object.hasOwn(TOOL_ICON, id));
  const toggleFavorite = (id: ToolId) =>
    setSaved((favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id]).join(','));

  useEffect(() => {
    if (open == null) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const pick = (gi: number, id: ToolId) => {
    setLastOf((m) => ({ ...m, [gi]: id }));
    setOpen(null);
    onTool(id);
  };

  const openMenu = (id: number) => setOpen((current) => current === id ? null : id);

  const renderTools = (items: ToolId[]) => items.map((id) => {
    const Glyph = TOOL_ICON[id];
    const starred = favorites.includes(id);
    return (
      <div key={id} className="draw-menu-row">
        <Button variant="none" className={cn('draw-item', tool === id && 'on')} onClick={() => pick(GROUPS.findIndex((group) => group.includes(id)), id)}>
          <Glyph size={ICON} />
          <span>{t(`tool.${id}`)}</span>
          {toolShortcut(id) && <kbd className="draw-kbd">{toolShortcut(id)}</kbd>}
        </Button>
        <Button variant="none" className="draw-favorite"
          aria-label={t('favoriteTool', { tool: t(`tool.${id}`) })} aria-pressed={starred}
          onClick={() => toggleFavorite(id)}>
          <Star size={13} fill={starred ? 'currentColor' : 'none'} />
        </Button>
      </div>
    );
  });

  return (
    <div className="draw-bar" ref={rootRef} role="toolbar" aria-label={t('toolbar')} data-tour="term-draw"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open != null) {
          e.stopPropagation();
          setOpen(null);
        }
      }}>
      <div className="draw-group">
        <Button variant="none" className={cn('draw-btn', open === FAVORITES_MENU && 'on')}
          aria-label={t('favorites')} title={t('favorites')} aria-expanded={open === FAVORITES_MENU}
          onClick={() => openMenu(FAVORITES_MENU)}>
          <Star size={ICON} />
        </Button>
        {open === FAVORITES_MENU && (
          <div className="draw-menu" role="group" aria-label={t('favorites')}>
            {favorites.length ? renderTools(favorites) : <p className="draw-favorites-empty">{t('favoritesEmpty')}</p>}
          </div>
        )}
      </div>
      {GROUPS.map((group, gi) => {
        const current = group.includes(tool as ToolId) ? (tool as ToolId) : (lastOf[gi] ?? group[0]);
        const Glyph = TOOL_ICON[current];
        return (
          <div key={gi} className="draw-group">
            <Button
              variant="none"
              className={cn('draw-btn', group.includes(tool as ToolId) && 'on')}
              aria-label={t(`tool.${current}`)}
              aria-pressed={tool === current}
              aria-keyshortcuts={toolShortcut(current) ?? undefined}
              title={withKey(t(`tool.${current}`), toolShortcut(current))}
              onClick={() => tool === current ? onTool(null) : pick(gi, current)}
            >
              <Glyph size={ICON} />
            </Button>
            {group.length > 1 && (
              <Button variant="none" className="draw-group-toggle"
                aria-label={t('expandTools', { tool: t(`tool.${group[0]}`) })} aria-expanded={open === gi}
                onClick={() => openMenu(gi)}>
                <ChevronRight size={9} aria-hidden />
              </Button>
            )}
            {open === gi && (
              <div className="draw-menu" role="group" aria-label={t(`tool.${group[0]}`)}>
                {renderTools(group)}
              </div>
            )}
          </div>
        );
      })}

      <span className="draw-sep" />
      <Button
        variant="none"
        className={cn('draw-btn', magnet && 'on')}
        aria-pressed={magnet}
        aria-label={t('magnet')}
        title={withKey(t('magnet'), t('magnetHint'))}
        onClick={() => onMagnet(!magnet)}
      >
        <Magnet size={ICON} />
      </Button>
      <Button
        variant="none"
        className={cn('draw-btn', hidden && 'on')}
        aria-pressed={hidden}
        aria-label={hidden ? t('show') : t('hide')}
        title={withKey(hidden ? t('show') : t('hide'), 'Ctrl+Alt+H')}
        onClick={() => onHidden(!hidden)}
      >
        {hidden ? <EyeOff size={ICON} /> : <Eye size={ICON} />}
      </Button>
      <Button variant="none" className="draw-btn" aria-label={t('clearAll')} title={t('clearAll')} disabled={!canClear} onClick={onClear}>
        <Trash2 size={ICON} />
      </Button>
      <div className="draw-group static">
        <Button
          variant="none"
          className={cn('draw-btn', open === KEYS_MENU && 'on')}
          aria-label={t('keys.title')}
          title={t('keys.title')}
          aria-haspopup="dialog"
          aria-expanded={open === KEYS_MENU}
          onClick={() => setOpen(open === KEYS_MENU ? null : KEYS_MENU)}
        >
          <Keyboard size={ICON} />
        </Button>
        {open === KEYS_MENU && (
          <div className="draw-menu draw-keys" role="dialog" aria-label={t('keys.title')}>
            {(Object.keys(TOOL_KEYS) as ToolId[]).map((id) => (
              <div key={id} className="draw-keys-row">
                <span>{t(`tool.${id}`)}</span>
                <kbd className="draw-kbd">{toolShortcut(id)}</kbd>
              </div>
            ))}
            {GENERAL_KEYS.map(([key, id]) => (
              <div key={id} className="draw-keys-row">
                <span>{t(`keys.${id}`)}</span>
                <kbd className="draw-kbd">{key ?? t('keys.shiftClick')}</kbd>
              </div>
            ))}
            {replayKeys &&
              REPLAY_KEYS.map(([key, id]) => (
                <div key={id} className="draw-keys-row">
                  <span>{t(`keys.${id}`)}</span>
                  <kbd className="draw-kbd">{key}</kbd>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
