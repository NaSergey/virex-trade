'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Copy, Crosshair, Lock, LockOpen, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Field';
import { cn } from '@/shared/lib/utils/css';
import { COLOR_VAR, DRAWING_COLORS, TEXT_MAX, ZONE_PRESETS, hasExactPrice, type ZonePreset, type Drawing, type DrawingWidth } from '../../lib/drawings/types';

const WIDTHS: DrawingWidth[] = [1, 2, 3];

type Patch = Partial<Pick<Drawing, 'color' | 'width' | 'text' | 'locked' | 'zone'>>;

/** Цвет, толщина, текст, закрепление, копия и удаление выделенной фигуры — поверх левого верхнего угла графика. */
export function DrawingStyleBar({
  drawing,
  onStyle,
  onDelete,
  onCopy,
  onLimit,
  prices,
  onPrices,
}: {
  drawing: Drawing;
  onStyle: (patch: Patch) => void;
  onDelete: () => void;
  onCopy: () => void;
  onLimit?: () => void;
  prices?: number[];
  onPrices?: (prices: number[]) => string | null;
}) {
  const t = useTranslations('backtest.drawings');
  const [editingPrices, setEditingPrices] = useState(false);
  const position = drawing.kind === 'long' || drawing.kind === 'short';
  const priceEditable = hasExactPrice(drawing.kind);
  const colored = drawing.kind !== 'range' && drawing.kind !== 'fib';
  const widths = drawing.kind !== 'range';
  return (
    <div className="draw-style" role="toolbar" aria-label={t('style')}>
      {/* key — новая фигура начинает поле со своего текста, а не с черновика прежней. */}
      {(drawing.kind === 'text' || drawing.kind === 'callout') && (
        <TextField key={drawing.id} value={drawing.text ?? ''} onCommit={(text) => onStyle({ text })} />
      )}
      {colored &&
        DRAWING_COLORS.map((c) => (
          <Button
            key={c}
            variant="none"
            className={cn('draw-swatch', drawing.color === c && 'on')}
            aria-label={t(`color.${c}`)}
            aria-pressed={drawing.color === c}
            onClick={() => onStyle({ color: c })}
          >
            {/* Цвет палитры — значение фигуры, а не оформление кнопки, поэтому инлайном. */}
            <span style={{ background: COLOR_VAR[c] }} />
          </Button>
        ))}
      {widths &&
        WIDTHS.map((w) => (
          <Button
            key={w}
            variant="none"
            className={cn('draw-width', drawing.width === w && 'on')}
            aria-label={drawing.kind === 'text' || drawing.kind === 'callout' ? t('size', { n: w }) : t('width', { n: w })}
            aria-pressed={drawing.width === w}
            onClick={() => onStyle({ width: w })}
          >
            <span style={{ height: w }} />
          </Button>
        ))}
      <Button
        variant="none"
        className={cn('draw-btn', drawing.locked && 'on')}
        aria-pressed={!!drawing.locked}
        aria-label={drawing.locked ? t('unlock') : t('lock')}
        title={drawing.locked ? t('unlock') : t('lock')}
        onClick={() => onStyle({ locked: !drawing.locked })}
      >
        {drawing.locked ? <Lock size={15} /> : <LockOpen size={15} />}
      </Button>
      {drawing.kind === 'rect' && (
        <select className="draw-zone-select" aria-label={t('zonePreset')} value={drawing.zone ?? ''}
          onChange={(e) => {
            const zone = (e.target.value || undefined) as ZonePreset | undefined;
            onStyle(zone ? { zone, color: ZONE_PRESETS[zone].color } : { zone });
          }}>
          <option value="">{t('zonePreset')}</option>
          {Object.entries(ZONE_PRESETS).map(([key, preset]) => <option key={key} value={key}>{preset.label}</option>)}
        </select>
      )}
      {priceEditable && prices && onPrices && !drawing.locked && (
        <Button variant="none" className="draw-btn" aria-expanded={editingPrices}
          aria-label={t('editPrices')} title={t('editPrices')} onClick={() => setEditingPrices((open) => !open)}>
          <Crosshair size={15} />
        </Button>
      )}
      {position && onLimit && (
        <Button variant="none" className="draw-limit-button" onClick={onLimit}>
          <Plus size={14} aria-hidden />{t('prepareLimit')}
        </Button>
      )}
      {editingPrices && prices && onPrices && !drawing.locked && (
        <DrawingPriceForm prices={prices} onApply={onPrices} onClose={() => setEditingPrices(false)} />
      )}
      <Button variant="none" className="draw-btn" aria-label={t('clone')} title={`${t('clone')} (Ctrl+C, Ctrl+V)`} onClick={onCopy}>
        <Copy size={15} />
      </Button>
      <Button variant="none" className="draw-btn" aria-label={t('delete')} title={`${t('delete')} (Delete)`} onClick={onDelete}>
        <Trash2 size={15} />
      </Button>
    </div>
  );
}

function DrawingPriceForm({ prices, onApply, onClose }: {
  prices: number[];
  onApply: (prices: number[]) => string | null;
  onClose: () => void;
}) {
  const t = useTranslations('backtest.drawings');
  const [values, setValues] = useState(() => prices.map(String));
  const [error, setError] = useState<string | null>(null);
  const labels = prices.length === 1 ? ['price'] as const : ['entry', 'stop', 'take'] as const;
  return (
    <form
      className="draw-price-form"
      onSubmit={(e) => {
        e.preventDefault();
        const error = onApply(values.map((value) => Number(value.trim().replace(',', '.'))));
        if (error) setError(error);
        else onClose();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose();
      }}
    >
      {labels.map((label, i) => (
        <label key={label}>
          {t(label)}
          <Input
            full
            autoFocus={i === 0}
            inputMode="decimal"
            value={values[i]}
            onChange={(e) => setValues((values) => values.map((v, j) => i === j ? e.target.value : v))}
          />
        </label>
      ))}
      {error && <p className="neg" role="alert">{error}</p>}
      <Button type="submit" tight>{t('applyPrices')}</Button>
    </form>
  );
}

/**
 * Текст надписи. Пишется в фигуру по Enter и уходу с поля, а не на каждую букву:
 * каждая запись — шаг отмены, и Ctrl+Z стирал бы по букве. Новая надпись
 * приходит пустой — поле сразу в фокусе.
 */
function TextField({ value, onCommit }: { value: string; onCommit: (text: string) => void }) {
  const t = useTranslations('backtest.drawings');
  const [draft, setDraft] = useState(value);
  // Клик по графику снимает выделение, и поле уходит из разметки раньше, чем
  // браузер пришлёт blur, — набранное дописывается при размонтировании.
  const latest = useRef({ draft, saved: value, onCommit });
  useEffect(() => {
    latest.current.onCommit = onCommit;
  });
  useEffect(
    () => () => {
      const l = latest.current;
      if (l.draft !== l.saved) l.onCommit(l.draft);
    },
    [],
  );
  const edit = (text: string) => {
    latest.current.draft = text;
    setDraft(text);
  };
  const commit = () => {
    const l = latest.current;
    if (l.draft === l.saved) return;
    l.saved = l.draft;
    onCommit(l.draft);
  };
  return (
    <Input
      className="draw-text"
      value={draft}
      maxLength={TEXT_MAX}
      placeholder={t('textPlaceholder')}
      aria-label={t('tool.text')}
      autoFocus={!value}
      onChange={(e) => edit(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commit();
          e.currentTarget.blur();
        }
        if (e.key === 'Escape') {
          edit(latest.current.saved);
          e.currentTarget.blur();
        }
      }}
    />
  );
}
