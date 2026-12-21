'use client';

import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useNonPassiveWheel } from '@/shared/lib/hooks/useNonPassiveWheel';
import { formatMoney, formatPriceGrouped, formatQty } from '@/shared/lib/utils/format';
import { DrawingLayer, type PositionPreview } from './drawings/DrawingLayer';
import { COLOR_VAR } from '../lib/drawings/types';
import { isTypingTarget } from '../lib/drawings/hotkeys';
import { useDrawingGestures, type ChartDrawingProps, type ChartGeo } from './drawings/useDrawingGestures';
import {
  anchorTimeAt,
  autoPriceRange,
  frameAtTime,
  frameBounds,
  glidePrice,
  liveAnchorAt,
  priceTicks,
  resolveWindow,
  zoomStep,
  type ViewState,
  type WindowBounds,
} from '../lib/motion';
import type { Candle, CandleGlide } from '../lib/candles';
import { RSI_DEFAULTS, rsiSeries } from '../lib/rsi';
import { legendOf } from '../lib/legend';
import type { ChartRange } from '../lib/ranges';

const W = 720;
/** Высота холста до первого замера коробки; дальше её задаёт сама коробка (см. H в компоненте). */
const DEFAULT_H = 380;
const PT = 14;
const PB = 24;
/** Полоса цены, пока ширину ещё нечем измерить (первый рендер до calibRef) —
    после него настоящая ширина всегда считается по самим цифрам, см. PR ниже. */
const DEFAULT_PR = 58;
/** Не уже: полоса должна оставаться удобной целью для драг-жеста масштаба
    цены (см. startPan), даже когда цифры сами по себе совсем узкие. */
const MIN_PR = 34;
/** Не шире: у монеты с длинной ценой полоса не должна отъедать половину
    графика ради того, что можно было бы сократить переносом разрядов. */
const MAX_PR = 110;
/** Отступ слева от поля свечей до начала текста цены и справа от текста до
    края холста, в экранных пикселях. */
const PRICE_LABEL_GAP_PX = 6;
const PRICE_LABEL_MARGIN_PX = 4;
const PRICE_ACTION_PX = 23;
const PRICE_TAG_HEIGHT_PX = 16;
/** Ширина символа моноширинного шрифта — доля от его кегля. Запасное
    значение на первый кадр, пока calibRef её не измерил по-настоящему
    (см. эффект калибровки ниже); типичный моноширинный шрифт близок к 0.6em. */
const PRICE_CHAR_RATIO_FALLBACK = 0.62;
/** Калибровочная строка для измерения ширины символа: только цифры — в
    моноширинном шрифте у пробела и точки та же ширина, что и у цифры, так
    что мерить их отдельно незачем. Десять разных цифр усредняют шум на
    случай, если шрифт не идеально моноширинный. */
const CALIBRATION_TEXT = '0123456789';
/** Условный кегль калибровочного текста — сам по себе не имеет значения:
    измеренное отношение ширина/кегль не зависит от того, каким кеглем мерить
    (шрифт масштабируется линейно), поэтому не нужно ждать реальный px(10). */
const CALIBRATION_FONT_SIZE = 10;
const DEFAULT_COUNT = 120;
/** Предел приближения — меньше свечей в кадре не показываем: на 20 тело
    свечи расползалось в толстый прямоугольник без полезной детали, а само
    приближение переставало что-либо добавлять к разбору сделки. */
const MIN_COUNT = 80;
/** Предел отдаления. Было 400 — владелец попросил сжимать сильнее (2026-09-30). */
const MAX_COUNT = 600;
const WINDOW_BOUNDS: WindowBounds = { minCount: MIN_COUNT, maxCount: MAX_COUNT };
const TERMINAL_WINDOW_BOUNDS = { ...WINDOW_BOUNDS, rightPaddingRatio: 0.08 };
/** Насколько близко к загруженному краю пан просит родителя догрузить историю. */
const EDGE_THRESHOLD = 15;
/** Наименьший экранный зазор между соседними линиями сетки цены — дальше
    priceTicks сама решает, на каком шаге (1/2/5×10^n) их расставить: линии
    добавляются и убираются по ходу зума, а не стоят фиксированной пятёркой. */
const MIN_TICK_GAP_PX = 46;
const ZOOM_STEP = 1.15;
/** Длительность плавного сдвига окна, если сверху не пришла своя (glide цены
    автопрокрутки) — например, у мгновенного «Шага». */
const FRAME_GLIDE_MS = 220;
/** Насколько узко/широко можно смасштабировать цену вручную — доля от
    натурального (авто) диапазона видимых свечей. */
const MIN_PRICE_FRAC = 0.15;
const MAX_PRICE_FRAC = 6;
/** Поле сверху и снизу натурального диапазона — доля размаха свечей. Оно и
    решает, сколько высоты кадра занимает ряд: при 0.06 — около 89 %. */
const AUTO_PAD = 0.06;
/** С какого смещения по вертикали драг фона считается ещё и сдвигом цены —
    в экранных пикселях. Ноль тут не годится: горизонтальный жест почти всегда
    уводит курсор на пиксель-другой вниз, и любой пан выключал бы
    автоподбор диапазона цены, ни разу его заметно не сдвинув. */
const VPAN_THRESHOLD_PX = 4;
/** Сколько экранных пикселей вертикального драга по полосе цены меняют размах
    в e раз. Чем больше, тем спокойнее шкала отзывается на жест. */
const PRICE_DRAG_PX = 260;
/** Панель RSI — доля высоты холста, как у TradingView: около четверти. */
const RSI_FRAC = 0.24;
/** Высота самого большого столбика объёма — доля поля цены, как у Volume в TradingView. */
const VOLUME_FRAC = 0.18;

/** Объём коротко: 1.2K, 3.4M — в легенде место на одно число. */
function compactVolume(v: number): string {
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(2)}K`;
  return v >= 10 ? v.toFixed(0) : v.toFixed(2);
}
/** Не ниже и не выше этого, в экранных пикселях: на низком экране линия не сплющится в полоску. */
const RSI_MIN_PX = 64;
const RSI_MAX_PX = 200;
/** Зазор между полем цены и панелью RSI, экранные пиксели. */
const RSI_GAP_PX = 10;
/** Поля шкалы 0–100 сверху и снизу — доля высоты панели: крайние значения не прилипают к краю. */
const RSI_PAD = 0.08;
/** Шкала RSI по умолчанию: 0–100 с полями `RSI_PAD` — её же возвращает двойной клик по панели. */
const RSI_AUTO = { lo: (-100 * RSI_PAD) / (1 - 2 * RSI_PAD), hi: 100 + (100 * RSI_PAD) / (1 - 2 * RSI_PAD) };
/** Сколько единиц RSI может показать панель: уже — одна дрожь, шире — линия в нитку. */
const RSI_MIN_SPAN = 5;
const RSI_MAX_SPAN = 400;
/** Шкалу RSI нельзя увести так, чтобы на панели не осталось ничего от 0–100. */
const RSI_KEEP = 10;

/** Диапазон шкалы RSI в границах: размах — от `RSI_MIN_SPAN` до `RSI_MAX_SPAN`, и хоть кусок 0–100 на виду. */
function fitRsi(lo: number, hi: number): { lo: number; hi: number } {
  const span = clamp(hi - lo, RSI_MIN_SPAN, RSI_MAX_SPAN);
  const mid = clamp((lo + hi) / 2, RSI_KEEP - span / 2, 100 - RSI_KEEP + span / 2);
  return { lo: mid - span / 2, hi: mid + span / 2 };
}
/**
 * Цвет дивергенции — по смыслу, как всё в продукте: медвежья (рост слабеет)
 * красная, бычья — зелёная. В исходном скрипте было наоборот, и на графике
 * рядом со свечами это читалось бы обратным сигналом.
 */
const DIV_COLOR = { bear: 'var(--loss)', bull: 'var(--profit)' } as const;

export type LevelKind =
  | 'entry'
  | 'stop'
  | 'take'
  | 'liq'
  | 'limitClose'
  | 'limitEntry'
  | 'gridUpper'
  | 'gridLower'
  | 'gridStep'
  | 'gridTake'
  | 'pendingEntry';

/**
 * Отметка сделки на графике: где вошли и где вышли. Цена своя, а не свечная
 * (вход случается внутри свечи, по цене минутки), а вот позиция по горизонтали
 * — центр своей свечи: стрелка, повисшая между свечами, не читается как
 * «событие вот здесь».
 */
export interface Marker {
  id: string;
  /** `note` — заметка без стрелки: точка и подпись; сторона говорит, где подпись (лонг — под ценой). */
  kind: 'entry' | 'exit' | 'note';
  /** Время события — по нему ищется свеча, над/под которой встанет стрелка. */
  time: number;
  price: number;
  direction: 'long' | 'short';
  /** Итог сделки — только у выхода: он и красит стрелку. */
  tone?: 'profit' | 'loss' | null;
  /** Подпись — только у заметки. У стрелок входа и выхода текста нет (снят владельцем 2026-11-09). */
  label?: string;
}

/** Под свечой — стрелка вверх (вход лонга, выход шорта) и заметка лонга; остальное — над ней. */
const markerBelow = (m: Marker) =>
  m.kind === 'note' ? m.direction === 'long' : (m.kind === 'entry') === (m.direction === 'long');
/** Место отметки от края свечи, в px до масштаба: следующая с той же стороны встаёт дальше. */
const ARROW_SLOT = 13;
const NOTE_SLOT = 18;

export interface Level {
  /** Ключ строки — не kind: лимит-ордеров одного kind может быть несколько. */
  id: string;
  kind: LevelKind;
  price: number;
  draggable: boolean;
  /** Результат в USDT, если цена дойдёт до переданной — не у входа и не у ликвидации.
   * Функцией, а не числом: пока уровень тащат, подпись считается на цене под
   * курсором внутри графика, без рендера родителя на каждый кадр. */
  impactAt?: (price: number) => number | null;
  /** Шанс дойти до тейка раньше стопа, 0..100 (`lib/odds.ts`) — только у тейка с включённым индикатором.
   * Функцией, как `impactAt`: пока тейк тащат, число считается на цене под курсором. */
  oddsAt?: (price: number) => number | null;
  /** Чья это сделка — только у уровней открытой позиции (stop/take/entry/liq того трейда). */
  tradeId?: string;
  /** Объём в монете: позиции, которую закроет/защитит уровень, или размер по черновику. */
  qty?: number;
  /** Результат позиции сейчас в USDT — только у линии входа открытой сделки. */
  pnl?: number | null;
  /** Сторона сделки — у линии входа: красит плашку объёма. */
  direction?: 'long' | 'short';
  /** Готовый текст плашки вместо подписи по виду уровня — у разбора закрытой сделки. */
  label?: string;
  /** Название уровня вместо названия его вида (`levelLabel`) — «подв. стоп» у стопа с подводящим; сумма остаётся. */
  name?: string;
}

/** Лимит на вход — висящий или черновик панели: плашка «Лимит цена | объём», как у позиции. */
const isLimit = (kind: LevelKind) => kind === 'limitEntry' || kind === 'pendingEntry';
/** Линии черновика сетки и бота — плашкой всегда: объём у них появляется со стопом, а вид линии от этого меняться не должен. */
const isGridDraft = (kind: LevelKind) => kind === 'gridUpper' || kind === 'gridLower' || kind === 'gridStep';

const LEVEL_COLOR: Record<LevelKind, string> = {
  entry: 'var(--color-fg)',
  stop: 'var(--loss)',
  take: 'var(--profit)',
  liq: 'var(--loss)',
  limitClose: 'var(--color-muted)',
  limitEntry: 'var(--color-fg)',
  gridUpper: 'var(--color-fg)',
  gridLower: 'var(--color-fg)',
  gridStep: 'var(--color-fg)',
  gridTake: 'var(--profit)',
  pendingEntry: 'var(--color-fg)',
};

/** Id уровня, которого ещё нет: его тянут от цены кнопкой ⇅ на плашке позиции. */
const GHOST_ID = 'ghost';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * График прокрутки: свечи до текущего момента и уровни сделки.
 *
 * Своё SVG, как все графики продукта: библиотеке пришлось бы переопределять
 * цвета, шрифты и рамки по одному свойству. Холст масштабируется целиком,
 * пиксельные мерки переводятся в единицы холста через u = W / box.w.
 *
 * Окно показа (сколько свечей видно и какие) — состояние самого графика: пан
 * (драг) и зум двигают его напрямую, «живой край» включён по умолчанию и
 * возвращается двойным кликом по полю свечей (см. `onDoubleClick` ниже) —
 * двойной клик по полосе цены справа вместо этого сбрасывает ручной зум
 * цены, тем же жестом, каким `RangeCheckChart` сбрасывает `span`. Родитель
 * знает только о запросе догрузить историю, когда пан подходит к
 * загруженному краю (`onNeedHistory`). Смена таймфрейма (`timeframe`) сбрасывает
 * окно и зум цены прямо в рендере, а не пересозданием компонента по `key`: тот
 * терял бы измеренную ширину холста и калибровку шрифта, и первый кадр нового ТФ
 * рисовался бы в чужом масштабе, со сдвигом всего графика следующим кадром.
 *
 * Стоп и тейк перетаскиваются. Их «горячая зона» останавливает событие
 * (`stopPropagation`) — иначе один и тот же клик начинал бы и перетаскивание
 * уровня, и пан фона. Пока палец не отпущен, цена уровня — локальное состояние
 * графика (`drag.price`), и родитель узнаёт о ней один раз, по отпусканию
 * (`onDragLevel`): иначе каждый кадр жеста перерисовывал бы весь экран сессии —
 * панель ордера, таблицу позиций — ради одной линии.
 *
 * Живой сдвиг окна (новая свеча на автопрокрутке) анимирован — иначе на
 * коротком таймфрейме или высокой скорости весь набор точек SVG телепортируется
 * на ширину свечи по нескольку раз в секунду, и это читается как лаг, хотя
 * рендер не тормозит. Анимация — CSS-transition на transform группы свечей
 * (FLIP: перед новым кадром группу мгновенно откатывают на старую позицию,
 * следующим тактом включают transition и снимают откат), а не покадровый
 * пересчёт через requestAnimationFrame: свечи и так пересчитываются на каждый
 * живой тик, второй React-рендер на каждый кадр анимации поверх этого на
 * коротком ТФ/высокой скорости давал реальные просадки FPS, а transform на
 * compositor-потоке — нет, и потому работает на любой скорости одинаково
 * дёшево. Анимируется только сам «живой» прирост счётчика свечей — ручной
 * пан/зум и колёсный зум на живом краю остаются 1:1 с жестом.
 *
 * Полоса цены справа — своя ось: колесо там масштабирует видимый диапазон цены
 * (`priceRange`), а не число свечей, тем же приёмом удержания точки под
 * курсором, что и горизонтальный зум. `priceRange` держится, пока его не
 * сбросят двойным кликом — как `span` в `RangeCheckChart` — а не подстраивается
 * заново под каждую новую свечу, иначе ручной зум и не отличить от авто.
 *
 * Обёрнут в `memo`: рисует до сотен SVG-узлов (по два-три на свечу плюс
 * уровни), и без этого весь график перерисовывался бы на любой ре-рендер
 * родителя — включая тик слайдера риска, который к самому графику отношения
 * не имеет. Пропсы, которые родитель обязан держать стабильными между такими
 * тиками (`levels`, `labelFor`, колбэки), см. в SessionScreen.
 */
export const ReplayChart = memo(function ReplayChart({
  timeframe,
  candles,
  levels,
  markers,
  labelFor,
  levelLabel,
  onDragLevel,
  onNeedHistory,
  historyLoading,
  glide,
  drawing,
  priceDecimals,
  onCloseTrade,
  onClearTake,
  onCancelOrder,
  onCloseGrid,
  onPriceLimit,
  priceLimitDisabled = false,
  positionPreview,
  onPositionLimit,
  rsi = false,
  ranges,
  defaultCount = DEFAULT_COUNT,
  reserveRightSpace = false,
  legend,
  volume = false,
}: {
  /** ТФ свечей в `candles`, в минутах. */
  timeframe: number;
  candles: Candle[];
  levels: Level[];
  /** Входы и выходы сделок сессии; как и `levels`, ссылка обязана быть стабильной — см. memo ниже. */
  markers: Marker[];
  labelFor: (t: number) => string;
  levelLabel: (kind: LevelKind) => string;
  /** Уровень отпущен на новой цене. Вызывается один раз на жест. `levelId` —
   * id уровня (у висящего ордера — id ордера); у уровня, тянутого от ⇅, его нет. */
  onDragLevel?: (kind: LevelKind, price: number, tradeId?: string, levelId?: string) => void;
  /** Пан подошёл к загруженному краю — время догрузить историю назад. */
  onNeedHistory?: () => void;
  historyLoading?: boolean;
  /** В настоящих для экрана (масштабированных) ценах — минутка, которую сейчас анимируем. */
  glide: CandleGlide | null;
  /** Рисунки и инструмент панели; без него график без разметки. Ссылка стабильная — см. memo. */
  drawing?: ChartDrawingProps;
  /**
   * Знаков цены у монеты графика — у монет эфира известны (шаг цены биржи).
   * Не задано — общее правило `formatPriceGrouped`, как у истории BTC.
   */
  priceDecimals?: number;
  /** ✕ на плашке позиции — закрыть её (родитель откроет окно закрытия). */
  onCloseTrade?: (tradeId: string) => void;
  /** ✕ на плашке тейка — снять тейк открытой сделки. */
  onClearTake?: (tradeId: string) => void;
  /** ✕ на плашке висящего ордера — лимита на вход или лимита закрытия: отменить его. */
  onCancelOrder?: (kind: LevelKind, orderId: string) => void;
  /** Кнопка-лесенка на плашке позиции — сетка фиксации (родитель откроет окно). */
  onCloseGrid?: (tradeId: string) => void;
  onPriceLimit?: (price: number) => void;
  priceLimitDisabled?: boolean;
  positionPreview?: PositionPreview;
  onPositionLimit?: () => void;
  /**
   * Панель RSI под свечами (индикатор владельца «RSI Divergence», `lib/rsi.ts`).
   * Внутри того же холста, а не отдельным графиком: пан, зум и вертикаль
   * перекрестия у неё общие со свечами, и колбэк на каждый кадр жеста наружу
   * не нужен.
   */
  rsi?: boolean;
  /**
   * Рамки боковиков (`lib/ranges.ts`) и диапазоны грид-бота — во времени и
   * экранных ценах. Ссылка стабильная — см. memo.
   */
  ranges?: ChartRange[];
  /** Сколько свечей видно на старте и после сброса вида; без него — обычное окно терминала. */
  defaultCount?: number;
  /** Добавляет место после последней свечи в начальном и живом виде. */
  reserveRightSpace?: boolean;
  /**
   * Первая строка легенды слева вверху — «BTCUSDT · 15м · Bybit». Под ней цены
   * свечи под перекрестием (без курсора — последней) и изменение; их пишет
   * `paintLegend` прямо в DOM. Не задано — легенды нет.
   */
  legend?: string;
  /** Гистограмма объёма у нижнего края поля цены и объём в легенде (индикатор «Объём»). */
  volume?: boolean;
}) {
  const t = useTranslations('backtest');
  const windowBounds = reserveRightSpace ? TERMINAL_WINDOW_BOUNDS : WINDOW_BOUNDS;
  const svgRef = useRef<SVGSVGElement>(null);
  // Перекрестие — узлы, которые двигаются напрямую в DOM (см. updateCross): мышь
  // шлёт события чаще кадров, и рендер сотен узлов графика на каждое был бы
  // ровно тем лагом, от которого onMove откладывает жесты на кадр.
  const crossRef = useRef<SVGGElement>(null);
  const crossV = useRef<SVGLineElement>(null);
  const crossH = useRef<SVGLineElement>(null);
  const crossPriceBox = useRef<SVGRectElement>(null);
  const crossPriceText = useRef<SVGTextElement>(null);
  const crossTimeBox = useRef<SVGRectElement>(null);
  const crossTimeText = useRef<SVGTextElement>(null);
  const crossPos = useRef<{ x: number; y: number } | null>(null);
  /** Меню правой кнопки: место в коробке графика и цена под курсором, уже строкой для буфера. */
  const [menu, setMenu] = useState<{ left: number; top: number; price: string; value: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Двоеточия из useId в url(#...) не годятся — убираем; своего счётчика не
  // заводим: два графика на странице получили бы один id и один обрезался бы
  // по чужой области.
  const clipId = `replay-plot-${useId().replace(/:/g, '')}`;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [drag, setDrag] = useState<{ id: string; kind: LevelKind; tradeId?: string; price: number } | null>(null);
  // Курсор — единственная подсказка, что фон вообще можно тащить: без неё
  // рабочий пан на глаз неотличим от графика, прибитого к живому краю.
  const [grabbing, setGrabbing] = useState(false);
  const frozen = useRef<{ lo: number; hi: number } | null>(null);
  const lastDrag = useRef<number | null>(null);
  /** Указатель, который тащит уровень — чтобы движение/отпускание другого пальца его не задевало. */
  const dragPointerId = useRef<number | null>(null);
  const [view, setView] = useState<ViewState>({ count: defaultCount, anchorTime: null });
  // Якорь пана/пинча — время свечи, а не индекс: догрузка истории при подходе
  // к краю (onNeedHistory) может прямо во время того же жеста добавить свечи
  // в начало массива и сдвинуть все индексы — время сдвиг не портит.
  const panRef = useRef<{
    startX: number;
    anchorT: number | null;
    count: number;
    slot: number;
    /** Вертикальная часть жеста: с какой точки и от какого диапазона цены
        считать сдвиг. Включается только после VPAN_THRESHOLD_PX (см. там). */
    startY: number;
    lo: number;
    hi: number;
    vertical: boolean;
    /** Где начат жест: вертикаль двигает шкалу своей панели — цену или RSI. */
    pane: 'price' | 'rsi';
    rsiLo: number;
    rsiHi: number;
  } | null>(null);
  /** Драг по полосе цены справа — масштаб цены курсором, без колеса. */
  const priceDragRef = useRef<{ startY: number; lo: number; hi: number } | null>(null);
  /** То же по полосе справа напротив панели RSI — масштаб её шкалы. */
  const rsiDragRef = useRef<{ startY: number; lo: number; hi: number } | null>(null);
  /**
   * Формирующаяся свеча в середине анимации — с ТФ, на котором её посчитали.
   * Не состояние: кадр анимации пишет её прямо в DOM (см. paintLast). Анимация
   * в автопрокрутке идёт без перерыва — её длина равна шагу, — и состояние
   * перерисовывало бы весь график с уровнями, RSI и отметками на каждом кадре,
   * хотя меняются в нём только последняя свеча и линия цены.
   */
  const animRef = useRef<(Candle & { tf: number }) | null>(null);
  // Узлы, которые пишет paintLast: последняя свеча, линия текущей цены и её плашка.
  const lastWickRef = useRef<SVGLineElement>(null);
  const lastBodyRef = useRef<SVGRectElement>(null);
  const priceLineRef = useRef<SVGLineElement>(null);
  const priceTagRef = useRef<SVGGElement>(null);
  const priceTagBox = useRef<SVGRectElement>(null);
  const priceTagText = useRef<SVGTextElement>(null);
  const priceActionRef = useRef<SVGForeignObjectElement>(null);
  const paintedPrice = useRef<number | null>(null);
  const marketPriceTag = useRef<{ price: number; top: number } | null>(null);
  const cursorPriceTag = useRef<{ price: number; top: number } | null>(null);
  const paintLastRef = useRef<() => void>(() => undefined);
  // Ручной зум цены — null, пока не тронут (тогда диапазон авто-подгоняется
  // под видимые свечи); сброс — двойной клик, как у span в RangeCheckChart.
  const [priceRange, setPriceRange] = useState<{ lo: number; hi: number } | null>(null);
  // Ручной диапазон шкалы RSI — тем же приёмом: null — по умолчанию (0–100), сброс — двойной клик по панели.
  const [rsiRange, setRsiRange] = useState<{ lo: number; hi: number } | null>(null);
  // Новый ТФ — окно к живому краю, зум цены сброшен: пан и зум, набранные на одних
  // свечах, на другом наборе бессмысленны. Прямо в рендере — тот же кадр уже с новым видом.
  // Шкала RSI остаётся: у неё одни и те же 0–100 на любом ТФ, и настроенный под себя
  // масштаб сбрасывался на каждой смене (жалоба владельца 2026-10-03). Назад к 0–100 —
  // двойной клик по панели.
  const [viewTf, setViewTf] = useState(timeframe);
  if (viewTf !== timeframe) {
    setViewTf(timeframe);
    setView({ count: defaultCount, anchorTime: null });
    setPriceRange(null);
  }
  // Alt+R — вид графика по умолчанию (как в TradingView): окно к живому краю, зум цены и RSI сброшены.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || e.code !== 'KeyR' || isTypingTarget(e.target)) return;
      e.preventDefault();
      setView({ count: defaultCount, anchorTime: null });
      setPriceRange(null);
      setRsiRange(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [defaultCount]);
  // Плавный сдвиг «живого» окна (FLIP через CSS-transition) — группа свечей
  // и меток времени, которую двигаем; остальное — снимок предыдущего тика,
  // чтобы отличить «появилась новая свеча» от пана/зума/клика «→ сейчас».
  const shiftGroupRef = useRef<SVGGElement>(null);
  const prevFrameStartRef = useRef<number | null>(null);
  const prevTotalRef = useRef<number | null>(null);
  const prevCountRef = useRef<number | null>(null);
  const prevTfRef = useRef(timeframe);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ dist: number; count: number; anchorT: number | null; midFrac: number } | null>(null);
  /** Жесты применяются раз в кадр (см. onMove): здесь копятся последние координаты
      указателя, тащащего уровень; координаты фона лежат в pointersRef. */
  const levelMoveY = useRef<number | null>(null);
  const moveRaf = useRef(0);
  const applyMoveRef = useRef<() => void>(() => undefined);
  /**
   * Колёсный зум висит на нативном (не React) листенере, чтобы звать
   * preventDefault — React с версии 17 держит onWheel пассивным, и внутри
   * него preventDefault просто не работает. Листенеру нужны свежие
   * frameStart/count/candles на момент события, а не из замыкания при монтаже —
   * отсюда ref, обновляемый каждый рендер.
   */
  const latestRef = useRef({
    frameStart: 0,
    count: DEFAULT_COUNT,
    candles: [] as Candle[],
    lo: 0,
    hi: 1,
    autoLo: 0,
    autoHi: 1,
    pw: W - DEFAULT_PR,
    h: DEFAULT_H,
    /** Низ поля цены: при панели RSI он выше низа холста. */
    bottom: DEFAULT_H - PB,
    /** Панель RSI: верх, высота и диапазон шкалы — для колеса над её полосой. */
    rsiTop: DEFAULT_H - PB,
    rsiH: 0,
    rsiLo: RSI_AUTO.lo,
    rsiHi: RSI_AUTO.hi,
  });

  // До отрисовки: с box.w = 0 первый кадр шёл бы в масштабе u = 1 — крупные подписи и
  // другая ширина полосы цены, и следующим кадром весь график съезжал бы на место.
  useLayoutEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const measure = (w: number, h: number) => setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    const r = el.getBoundingClientRect();
    measure(r.width, r.height);
    const ro = new ResizeObserver(([entry]) => measure(entry.contentRect.width, entry.contentRect.height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const u = box.w > 0 ? W / box.w : 1;
  const px = (n: number) => n * u;
  // Высота холста — по форме самой коробки, а не константой: график заполняет то, что
  // ему отдала раскладка (остаток экрана над кнопками шага), и `viewBox` совпадает с
  // ней по пропорции — без полей по краям и без растяжения текста. Ширина по-прежнему W,
  // поэтому мерки в пикселях (px) остаются теми же.
  const H = box.w > 0 && box.h > 0 ? box.h * u : DEFAULT_H;

  /**
   * Ширина полосы цены считается по самим цифрам (см. PR ниже), а не
   * фиксированной константой — та либо оставляла зазор впустую у короткой
   * цены (мелкая монета, «0.1234»), либо теснила крупную («123 456.00»).
   * Символы моноширинные, поэтому измерять реальный лейбл на каждый кадр
   * пана не нужно — достаточно знать долю кегля на один символ ОДИН раз (её
   * и меряет `charRatio`), а дальше ширина — число символов × эта доля ×
   * кегль, чистая арифметика.
   *
   * Мерка — в useLayoutEffect (до отрисовки кадра браузером), а не при
   * монтировании через промис: калибровочный текст уже стоит в DOM после
   * первого рендера (со запасным `PRICE_CHAR_RATIO_FALLBACK`), и синхронная
   * поправка перед покраской не даёт мигнуть неверной шириной. Довесок на
   * `document.fonts.ready` — на случай, если веб-шрифт в момент первого
   * измерения ещё не подгрузился и браузер мерил по запасному системному.
   */
  const calibRef = useRef<SVGTextElement>(null);
  const [charRatio, setCharRatio] = useState(PRICE_CHAR_RATIO_FALLBACK);
  useLayoutEffect(() => {
    const measure = () => {
      const el = calibRef.current;
      if (!el) return;
      const len = el.getComputedTextLength();
      const ratio = len / (CALIBRATION_TEXT.length * CALIBRATION_FONT_SIZE);
      if (ratio > 0) setCharRatio((prev) => (Math.abs(prev - ratio) > 0.002 ? ratio : prev));
    };
    measure();
    document.fonts?.ready?.then(measure).catch(() => undefined);
  }, []);

  // Колёсному зуму нужны свежие frameStart/count/candles на момент события, а не
  // из замыкания при монтаже — читает их из latestRef, а не из состояния,
  // поэтому сам колбэк стабилен и слушатель не перевешивается на каждый рендер.
  const onWheel = useCallback((e: WheelEvent) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const xFrac = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    // Вниз по колесу над свечами — крупнее (меньше свечей в кадре), вверх —
    // мельче: развёрнуто относительно «естественного» deltaY>0 = «отдалить».
    const factor = e.deltaY > 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
    // Полоса цены справа — своя ось: колесо там масштабирует видимый диапазон
    // цены, а не число свечей. Тот же приём, что у горизонтального зума —
    // точка под курсором (здесь по вертикали) остаётся на месте. Ширина
    // полосы (`pw`) теперь сама зависит от рендера (см. PR у return-выражения
    // компонента) — колбэк стабилен (deps: []), поэтому читает её из
    // latestRef, а не из замыкания, как и остальные быстро устаревающие поля.
    const { h, bottom, rsiTop: rTop, rsiH: rH, rsiLo: rLo, rsiHi: rHi } = latestRef.current;
    const yCanvas = ((e.clientY - rect.top) / rect.height) * h;
    // Полоса справа напротив панели RSI — своя шкала, тот же жест, что у цены:
    // вниз по колесу — шире, вверх — уже, значение под курсором остаётся на месте.
    if (xFrac > latestRef.current.pw / W && rH > 0 && yCanvas >= rTop && yCanvas <= rTop + rH) {
      const yFrac = (yCanvas - rTop) / rH;
      const anchor = rHi - yFrac * (rHi - rLo);
      const span = clamp((rHi - rLo) * (e.deltaY > 0 ? ZOOM_STEP : 1 / ZOOM_STEP), RSI_MIN_SPAN, RSI_MAX_SPAN);
      const newHi = anchor + yFrac * span;
      setRsiRange(fitRsi(newHi - span, newHi));
      return;
    }
    // Полоса цены — только напротив поля цены: напротив панели RSI колесо двигает время.
    if (xFrac > latestRef.current.pw / W && yCanvas <= bottom) {
      const { lo: curLo, hi: curHi, autoLo, autoHi } = latestRef.current;
      const plotH = bottom - PT;
      const yFrac = clamp(yCanvas - PT, 0, plotH) / plotH;
      const anchor = curHi - yFrac * (curHi - curLo);
      const autoRange = autoHi - autoLo;
      // Направление развёрнуто относительно горизонтального зума нарочно:
      // вниз по колесу над полосой цены — диапазон шире (вид отдаляется),
      // вверх — уже. Тем же разворотом отвечает и драг по полосе (см. applyMove).
      const priceFactor = e.deltaY > 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
      const newRange = clamp((curHi - curLo) * priceFactor, autoRange * MIN_PRICE_FRAC, autoRange * MAX_PRICE_FRAC);
      const newHi = anchor + yFrac * newRange;
      setPriceRange({ lo: newHi - newRange, hi: newHi });
      return;
    }
    const { frameStart: s, count: c, candles: cs } = latestRef.current;
    setView(zoomStep(cs, s, c, xFrac, factor, windowBounds));
  }, [windowBounds]);
  useNonPassiveWheel(svgRef, onWheel);

  const { frameStart, startIdx, endIdx, count, live } = resolveWindow(candles, view, windowBounds);
  const shown = candles.slice(startIdx, endIdx);

  // Пан подошёл к загруженному краю — просим родителя догрузить историю
  // назад. Догрузка добавляет свечи в начало массива; окно держится за
  // anchorTime, а не за индекс, поэтому сдвиг массива его не портит.
  useEffect(() => {
    if (!live && startIdx <= EDGE_THRESHOLD && !historyLoading) onNeedHistory?.();
  }, [startIdx, live, historyLoading, onNeedHistory]);

  /**
   * Плавный сдвиг «живого» окна — FLIP на группе свечей/меток времени:
   * свечи и так уже пересчитаны на новую (верную) позицию обычным рендером,
   * этот эффект в useLayoutEffect (до отрисовки кадра браузером) на мгновение
   * откатывает группу назад transform'ом без transition, вынуждает браузер
   * применить откат синхронным чтением layout (`getBoundingClientRect`), а
   * следующим шагом включает transition и снимает откат — дальше анимацию
   * ведёт сам браузер на compositor-потоке, без дополнительных React-рендеров.
   *
   * Срабатывает узко: только когда `count` не менялся (не зум) и в массиве
   * реально появились новые свечи (не пан, не клик «→ сейчас» — там frameStart
   * прыгает по другой причине и должен остаться мгновенным, 1:1 с жестом).
   */
  useLayoutEffect(() => {
    const prevTarget = prevFrameStartRef.current;
    const prevTotal = prevTotalRef.current;
    const prevCount = prevCountRef.current;
    const prevTf = prevTfRef.current;
    prevFrameStartRef.current = frameStart;
    prevTotalRef.current = candles.length;
    prevCountRef.current = count;
    prevTfRef.current = timeframe;
    const el = shiftGroupRef.current;
    if (!el) return;
    const dragging = drag != null || panRef.current != null || pinchRef.current != null;
    // Смена ТФ тоже двигает frameStart и число свечей, но это другой ряд, а не новая
    // свеча — «проезд» старого графика в новый был бы враньём.
    const isLiveTick =
      live &&
      !dragging &&
      prevTf === timeframe &&
      prevTarget != null &&
      prevTarget !== frameStart &&
      prevCount === count &&
      prevTotal !== candles.length;
    if (!isLiveTick) {
      // Запись в style только если там что-то стоит: на пане frameStart меняется
      // каждый кадр, и безусловная запись каждый кадр же инвалидировала бы стили
      // группы со всеми свечами.
      if (el.style.transform || el.style.transition) {
        el.style.transition = 'none';
        el.style.transform = '';
      }
      return;
    }
    const slotNow = count > 0 ? PW / count : PW;
    const deltaPx = (frameStart - prevTarget) * slotNow;
    el.style.transition = 'none';
    el.style.transform = `translateX(${deltaPx}px)`;
    // Форсируем применение отката ДО включения transition — иначе браузер
    // схлопнёт оба присваивания в один кадр, и анимации не будет видно.
    void el.getBoundingClientRect();
    const duration = glide?.durationMs ?? FRAME_GLIDE_MS;
    el.style.transition = `transform ${duration}ms cubic-bezier(0.22, 0.61, 0.36, 1)`;
    el.style.transform = 'translateX(0px)';
    // Зависимости — узко только то, что решает isLiveTick: без них эффект
    // перезапускался бы на КАЖДЫЙ ре-рендер и обрубал бы transition ещё до
    // того, как он успел бы визуально доиграть.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameStart, live, count, candles.length, timeframe]);

  useLayoutEffect(() => {
    if (!glide || glide.timeframe !== timeframe) return;
    const { minute, durationMs } = glide;
    const base = glide.base ?? { o: minute.o, h: minute.o, l: minute.o };
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const ph = Math.min(1, (now - t0) / durationMs);
      const price = glidePrice(minute.o, minute.h, minute.l, minute.c, ph);
      // Доигралось — дальше рисуем настоящие финальные значения.
      animRef.current =
        ph < 1 ? { tf: timeframe, t: minute.t, o: base.o, h: Math.max(base.h, price), l: Math.min(base.l, price), c: price } : null;
      paintLastRef.current();
      if (ph < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      animRef.current = null;
    };
  }, [glide, timeframe]);

  // Натуральный (авто) диапазон — считается всегда, а не только когда
  // используется: он же служит базой для границ ручного зума цены, которые
  // должны отталкиваться от текущих видимых свечей, а не от застывшего
  // значения на момент первого зума. Уровни сделки в него не входят — см.
  // autoPriceRange: масштаб задают свечи, иначе ликвидация или далёкий стоп
  // сплющивают весь ряд, а при смене ТФ это повторяется каждый раз заново.
  const { lo: autoLo, hi: autoHi } = autoPriceRange(shown, AUTO_PAD);

  let lo: number;
  let hi: number;
  if (drag && frozen.current) {
    ({ lo, hi } = frozen.current);
  } else if (priceRange) {
    ({ lo, hi } = priceRange);
  } else {
    lo = autoLo;
    hi = autoHi;
  }

  // Панель RSI отнимает высоту у поля цены снизу; подписи времени остаются под ней.
  const rsiH = rsi ? clamp(H * RSI_FRAC, px(RSI_MIN_PX), px(RSI_MAX_PX)) : 0;
  const rsiBottom = H - PB;
  const rsiTop = rsiBottom - rsiH;
  const plotBottom = rsi ? rsiTop - px(RSI_GAP_PX) : H - PB;
  const plotH = plotBottom - PT;
  const rsiLo = rsiRange?.lo ?? RSI_AUTO.lo;
  const rsiHi = rsiRange?.hi ?? RSI_AUTO.hi;
  const y = (p: number) => PT + ((hi - p) / (hi - lo)) * plotH;
  const priceAt = (yy: number) => clamp(hi - ((yy - PT) / plotH) * (hi - lo), lo, hi);

  // Сетка цены — раньше slot/cx/bodyW ниже: та зависит от PW, а PW теперь
  // сам зависит от того, сколько места нужно самим цифрам (см. PR).
  const ticks = priceTicks(lo, hi, ((hi - lo) * px(MIN_TICK_GAP_PX)) / plotH);
  const tickLabels: [number, string][] = ticks.map((p) => [p, formatPriceGrouped(p, priceDecimals)]);
  // Полоса цены — по размеру самих цифр, не фиксированной константой: та
  // либо теснила крупную монету, либо впустую отъедала место у свечей ради
  // мелкой. Знак моноширинный, так что ширину даёт готовая арифметика
  // (число знаков × ширина знака), без измерения каждого лейбла на каждый
  // кадр пана.
  const maxLabelChars = tickLabels.reduce((m, [, label]) => Math.max(m, label.length), 0);
  const PR =
    maxLabelChars > 0
      ? clamp(maxLabelChars * charRatio * px(10) + px(PRICE_LABEL_GAP_PX) + px(PRICE_LABEL_MARGIN_PX), MIN_PR, MAX_PR)
      : DEFAULT_PR;
  const priceActionWidth = px(PRICE_ACTION_PX);
  const priceTagHeight = px(PRICE_TAG_HEIGHT_PX);
  const priceTagTop = (yy: number) => yy - priceTagHeight / 2;
  // Кнопка лежит поверх поля свечей слева от ценника, а не занимает свою полосу.
  const PW = W - PR;

  const paintPriceAction = () => {
    const action = priceActionRef.current;
    // Без перекрестия (в том числе на сенсорном экране) оставляем быстрый
    // доступ по текущей рыночной цене. При перекрестии — именно по его цене.
    const tag = cursorPriceTag.current ?? marketPriceTag.current;
    paintedPrice.current = action && tag ? tag.price : null;
    if (!action) return;
    action.style.visibility = tag ? 'visible' : 'hidden';
    if (tag) action.setAttribute('y', String(tag.top));
  };

  const slot = count > 0 ? PW / count : PW;
  useEffect(() => {
    latestRef.current = {
      frameStart,
      count,
      candles,
      lo,
      hi,
      autoLo,
      autoHi,
      pw: PW,
      h: H,
      bottom: plotBottom,
      rsiTop,
      rsiH,
      rsiLo,
      rsiHi,
    };
  });
  // Позиция свечи по её АБСОЛЮТНОМУ индексу в candles — всегда «верная»
  // (без анимационного отставания): сам сдвиг окна визуально доигрывает FLIP
  // выше через transform группы, а не эта формула.
  const cx = (absIdx: number) => (absIdx - frameStart) * slot + slot / 2;
  const bodyW = Math.max(px(1), slot * 0.66);

  const svgY = (clientY: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    return ((clientY - r.top) / r.height) * H;
  };
  const svgX = (clientX: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * W;
  };

  /**
   * Геометрия для жестов рисования: обработчики событий читают её из рефа, а не
   * из замыкания рендера, в котором их повесили, — между рендером и событием
   * успевают пройти пан и зум.
   */
  const geoRef = useRef<ChartGeo>(null as unknown as ChartGeo);
  const draw = useDrawingGestures(drawing, geoRef);
  const tfMs = timeframe * 60_000;
  const xOfTime = (t: number) => (frameAtTime(candles, t) - frameStart) * slot + slot / 2;
  useLayoutEffect(() => {
    geoRef.current = {
      svg: svgRef.current,
      svgX,
      svgY,
      timeAt: (x, snap) => {
        const f = frameStart + (x - slot / 2) / slot;
        return anchorTimeAt(candles, snap ? Math.round(f) : f) ?? 0;
      },
      priceAt,
      yOf: y,
      candleAt: (t) => {
        const i = Math.round(frameAtTime(candles, t));
        return i >= 0 && i < candles.length ? candles[i] : null;
      },
      px,
      PW,
      lo,
      hi,
      tfMs,
    };
  });

  /** Узлы чисел легенды — их пишет paintLegend, React в них ничего не рендерит. */
  const legendVals = useRef<Record<'o' | 'h' | 'l' | 'c' | 'change', SVGTSpanElement | null>>({
    o: null,
    h: null,
    l: null,
    c: null,
    change: null,
  });
  const legendRsi = useRef<SVGTSpanElement>(null);
  const legendVol = useRef<SVGTSpanElement>(null);

  /**
   * Легенда, как в TradingView: O H L C и изменение свечи под перекрестием, без
   * курсора (или вне поля) — последней, вместе с её анимацией; в панели RSI —
   * его значение у той же свечи. Пишется в DOM, а не состоянием: зовётся на
   * каждое движение мыши и каждый кадр анимации последней свечи, и состояние
   * перерисовывало бы весь график ради одной строки.
   */
  const paintLegend = () => {
    const pos = crossPos.current;
    let f = lastIdx;
    if (pos && !drag) {
      const x = svgX(pos.x);
      const yy = svgY(pos.y);
      if (x >= 0 && x <= PW && yy >= PT && yy <= (rsi ? rsiBottom : plotBottom)) {
        const i = Math.round(frameStart + (x - slot / 2) / slot);
        if (i >= 0 && i < candles.length) f = i;
      }
    }
    if (f < 0) return;
    if (legend) {
      const a = animRef.current;
      const real = candles[f];
      const bar = f === lastIdx && a != null && a.tf === timeframe && a.t === real.t ? a : real;
      const line = legendOf(bar, f > 0 ? candles[f - 1] : undefined, priceDecimals);
      const color = line.up ? 'var(--profit)' : 'var(--loss)';
      for (const k of ['o', 'h', 'l', 'c', 'change'] as const) {
        const node = legendVals.current[k];
        if (!node) continue;
        node.textContent = line[k];
        node.setAttribute('fill', color);
      }
      const vol = legendVol.current;
      if (vol) vol.textContent = bar.v != null ? compactVolume(bar.v) : '—';
    }
    const r = legendRsi.current;
    if (r) {
      const v = rsiData?.rsi[f];
      r.textContent = v != null && Number.isFinite(v) ? v.toFixed(2) : '';
    }
  };

  /**
   * Перекрестие по мыши, как в TradingView: пунктир по горизонтали и вертикали,
   * цена на полосе справа и время внизу. Вертикаль липнет к центру свечи под
   * курсором; правее последней свечи времени нет — там линия идёт за курсором,
   * а плашка времени прячется. Координаты берутся из последнего положения мыши,
   * поэтому после каждого рендера (новая свеча, пан, зум) эффект ниже ставит
   * перекрестие заново, а не оставляет старое.
   */
  const updateCross = () => {
    const g = crossRef.current;
    const pos = crossPos.current;
    if (!g) return;
    const x = pos ? svgX(pos.x) : -1;
    const yy = pos ? svgY(pos.y) : -1;
    // Пока тянут уровень, его линия и плашка цены — единственное, что на виду: белая
    // плашка перекрестия закрывала бы цветную цену уровня на полосе справа.
    // Горизонталь и подпись — в той панели, над которой курсор: в поле цены — цена,
    // в панели RSI — его значение. В зазоре между ними горизонтали нет.
    const inPrice = yy >= PT && yy <= plotBottom;
    const inRsi = rsi && yy >= rsiTop && yy <= rsiBottom;
    if (drag || !pos || x < 0 || x > PW || (!inPrice && !inRsi)) {
      g.style.visibility = 'hidden';
      cursorPriceTag.current = null;
      paintPriceAction();
      return;
    }
    g.style.visibility = 'visible';
    const f = Math.round(frameStart + (x - slot / 2) / slot);
    const candle = f >= 0 && f < candles.length ? candles[f] : null;
    const xs = candle ? cx(f) : x;
    crossV.current?.setAttribute('x1', String(xs));
    crossV.current?.setAttribute('x2', String(xs));
    crossH.current?.setAttribute('y1', String(yy));
    crossH.current?.setAttribute('y2', String(yy));

    const top = priceTagTop(yy);
    const price = inPrice ? priceAt(yy) : null;
    crossPriceBox.current?.setAttribute('y', String(top));
    crossPriceText.current?.setAttribute('y', String(yy + px(3.5)));
    if (crossPriceText.current) {
      crossPriceText.current.textContent = price != null ? formatPriceGrouped(price, priceDecimals) : rsiAt(yy).toFixed(2);
    }
    cursorPriceTag.current = price != null ? { price, top } : null;
    paintPriceAction();

    const timeBox = crossTimeBox.current;
    const timeText = crossTimeText.current;
    if (!timeBox || !timeText) return;
    if (!candle) {
      timeBox.style.display = 'none';
      timeText.style.display = 'none';
      return;
    }
    const label = labelFor(candle.t);
    const w = label.length * charRatio * px(10) + px(14);
    const x0 = clamp(xs - w / 2, 0, Math.max(0, PW - w));
    timeBox.style.display = '';
    timeText.style.display = '';
    timeBox.setAttribute('x', String(x0));
    timeBox.setAttribute('width', String(w));
    timeText.setAttribute('x', String(x0 + w / 2));
    timeText.textContent = label;
  };
  useLayoutEffect(updateCross);

  const onSvgMove = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse') {
      crossPos.current = { x: e.clientX, y: e.clientY };
      updateCross();
      paintLegend();
    }
    onMove(e);
  };

  const onSvgLeave = () => {
    crossPos.current = null;
    updateCross();
    paintLegend();
  };

  /** Правая кнопка — меню «Копировать цену» на уровне курсора. */
  const openMenu = (e: MouseEvent<SVGSVGElement>) => {
    e.preventDefault();
    const wrap = svgRef.current?.parentElement;
    if (!wrap) return;
    const yy = svgY(e.clientY);
    if (yy < PT || yy > plotBottom) return;
    const rect = wrap.getBoundingClientRect();
    const price = formatPriceGrouped(priceAt(yy), priceDecimals).replace(/\s/g, '');
    setMenu({ left: e.clientX - rect.left, top: e.clientY - rect.top, price, value: priceAt(yy) });
  };

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onDown = (e: globalThis.PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('wheel', close, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', close);
    };
  }, [menu]);

  // Пункты «поставить тейк/стоп сюда» — по каждой открытой сделке монеты графика,
  // только на верной стороне текущей цены (та же проверка, что checkLevels).
  const lastClose = candles.length ? candles[candles.length - 1].c : null;
  const levelItems =
    menu && onDragLevel && lastClose != null
      ? levels
          .filter((l) => l.kind === 'entry' && l.tradeId != null && l.direction != null)
          .flatMap((l) => {
            const long = l.direction === 'long';
            const items: { kind: 'stop' | 'take'; tradeId: string; direction: 'long' | 'short' }[] = [];
            if (long ? menu.value < lastClose : menu.value > lastClose) items.push({ kind: 'stop', tradeId: l.tradeId!, direction: l.direction! });
            if (long ? menu.value > lastClose : menu.value < lastClose) items.push({ kind: 'take', tradeId: l.tradeId!, direction: l.direction! });
            return items;
          })
      : [];
  const placeLevel = (kind: 'stop' | 'take', tradeId: string) => {
    if (!menu) return;
    onDragLevel?.(kind, menu.value, tradeId);
    setMenu(null);
  };

  const copyPrice = async () => {
    if (!menu) return;
    try {
      await navigator.clipboard.writeText(menu.price);
    } catch {
      // Буфера нет (страница не по HTTPS) — цену всё равно видно на полосе справа.
    }
    setMenu(null);
  };

  /**
   * Сторона уровня, который тянут от цены: вверх от неё у лонга — тейк, вниз —
   * стоп; у шорта наоборот. Сторону сделки берём с её линии входа.
   */
  const ghostKind = (tradeId: string, p: number): 'stop' | 'take' => {
    const dir = levels.find((l) => l.kind === 'entry' && l.tradeId === tradeId)?.direction;
    const last = candles.length ? candles[candles.length - 1].c : p;
    const above = p > last;
    return (dir === 'short' ? !above : above) ? 'take' : 'stop';
  };

  /** Зажали ⇅ на плашке позиции — от текущей цены идёт стоп или тейк, пока держим. */
  const startGhost = (tradeId: string) => (e: PointerEvent<SVGElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const last = candles.length ? candles[candles.length - 1].c : null;
    if (last == null) return;
    svgRef.current?.setPointerCapture(e.pointerId);
    frozen.current = { lo, hi };
    dragPointerId.current = e.pointerId;
    lastDrag.current = null;
    setDrag({ id: GHOST_ID, kind: 'take', tradeId, price: last });
  };

  const startDrag = (level: Level) => (e: PointerEvent<SVGElement>) => {
    // Не пускаем событие к фоновому пану — иначе на одном клике начались бы
    // сразу оба жеста. preventDefault — иначе браузер начинает своё выделение
    // текста рядом с курсором вместо перетаскивания уровня.
    e.stopPropagation();
    e.preventDefault();
    svgRef.current?.setPointerCapture(e.pointerId);
    frozen.current = { lo, hi };
    dragPointerId.current = e.pointerId;
    lastDrag.current = null;
    setDrag({ id: level.id, kind: level.kind, tradeId: level.tradeId, price: level.price });
  };

  const startPan = (e: PointerEvent<SVGSVGElement>) => {
    // Правая кнопка — меню (openMenu), а не пан.
    if (e.button === 2) return;
    // Рисунки живут в поле цены: в панели RSI нажатие — просто сдвиг графика.
    const inRsiPane = svgY(e.clientY) > plotBottom;
    if (!inRsiPane && draw.down(e)) return;
    // Без этого браузер начинает нативное выделение текста (подписи цен и
    // времени внутри SVG) вместо сдвига графика — драг визуально «залипает».
    e.preventDefault();
    svgRef.current?.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setGrabbing(true);
    if (pointersRef.current.size === 2) {
      panRef.current = null;
      const [a, b] = [...pointersRef.current.values()];
      const rect = svgRef.current!.getBoundingClientRect();
      pinchRef.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        count,
        anchorT: anchorTimeAt(candles, frameStart),
        midFrac: clamp(((a.x + b.x) / 2 - rect.left) / rect.width, 0, 1),
      };
      return;
    }
    // Полоса цены справа — своя ось, и жест на ней свой: вертикальный драг
    // масштабирует диапазон цены. Тем же движением, что и колесо над полосой,
    // — иначе одна и та же ось отвечала бы на два жеста по-разному.
    if (svgX(e.clientX) > PW) {
      panRef.current = null;
      if (inRsiPane) rsiDragRef.current = { startY: svgY(e.clientY), lo: rsiLo, hi: rsiHi };
      else priceDragRef.current = { startY: svgY(e.clientY), lo, hi };
      return;
    }
    panRef.current = {
      startX: svgX(e.clientX),
      anchorT: anchorTimeAt(candles, frameStart),
      count,
      slot,
      startY: svgY(e.clientY),
      lo,
      hi,
      vertical: false,
      // Вертикаль жеста двигает шкалу той панели, где он начат: из панели RSI — RSI, а не цену.
      pane: inRsiPane ? 'rsi' : 'price',
      rsiLo,
      rsiHi,
    };
  };

  /**
   * Применение жеста — по накопленным координатам, раз в кадр (см. onMove).
   */
  const applyMove = () => {
    if (drag && levelMoveY.current != null) {
      const p = priceAt(svgY(levelMoveY.current));
      levelMoveY.current = null;
      // В ref — для отпускания: endDrag читает цену в том же обработчике, где
      // обновление состояния ниже ещё не применено.
      lastDrag.current = p;
      setDrag((d) => (d ? { ...d, price: p, kind: d.id === GHOST_ID && d.tradeId ? ghostKind(d.tradeId, p) : d.kind } : d));
    }
    const pts = [...pointersRef.current.values()];
    if (pts.length === 0) return;
    const rsiDrag = rsiDragRef.current;
    if (rsiDrag) {
      // Тот же жест, что у полосы цены: вниз — шире, вверх — уже, от середины.
      const dy = svgY(pts[0].y) - rsiDrag.startY;
      const span = clamp((rsiDrag.hi - rsiDrag.lo) * Math.exp(dy / px(PRICE_DRAG_PX)), RSI_MIN_SPAN, RSI_MAX_SPAN);
      const mid = (rsiDrag.hi + rsiDrag.lo) / 2;
      setRsiRange(fitRsi(mid - span / 2, mid + span / 2));
      return;
    }
    const priceDrag = priceDragRef.current;
    if (priceDrag) {
      // Вниз — растянуть (диапазон шире, вид отдаляется), вверх — сжать:
      // тот же разворот, что и у колеса над полосой (см. onWheel), чтобы
      // жест и прокрутка не спорили друг с другом. Экспонента, а не линейный
      // коэффициент: масштаб мультипликативен, и одинаковое движение руки
      // должно давать одинаковое изменение и в растянутом, и в сжатом виде.
      const dy = svgY(pts[0].y) - priceDrag.startY;
      const { autoLo: aLo, autoHi: aHi } = latestRef.current;
      const autoRange = aHi - aLo;
      const base = priceDrag.hi - priceDrag.lo;
      const mid = (priceDrag.hi + priceDrag.lo) / 2;
      const range = clamp(base * Math.exp(dy / px(PRICE_DRAG_PX)), autoRange * MIN_PRICE_FRAC, autoRange * MAX_PRICE_FRAC);
      setPriceRange({ lo: mid - range / 2, hi: mid + range / 2 });
      return;
    }
    const pinch = pinchRef.current;
    if (pinch && pts.length === 2) {
      const [a, b] = pts;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      // Защита от деления на ноль — редкий, но возможный случай, когда два
      // указателя совпадают по координате в момент начала пинча.
      const ratio = pinch.dist === 0 ? 1 : dist / pinch.dist;
      const baseFrame = pinch.anchorT != null ? frameAtTime(candles, pinch.anchorT) : 0;
      setView(zoomStep(candles, baseFrame, pinch.count, pinch.midFrac, 1 / ratio, windowBounds));
      return;
    }
    const pan = panRef.current;
    if (!pan) return;
    const pt = pts[0];

    // Вертикальная часть того же драга: диапазон цены едет за курсором, чтобы
    // график можно было поставить выше или ниже. До порога жест считается
    // чисто горизонтальным и авто-подбор диапазона не трогается; в момент
    // превышения отсчёт начинается заново от текущей точки — иначе график
    // прыгнул бы на накопленные пиксели.
    const dyRaw = svgY(pt.y) - pan.startY;
    if (!pan.vertical && Math.abs(dyRaw) > px(VPAN_THRESHOLD_PX)) {
      pan.vertical = true;
      pan.startY = svgY(pt.y);
      pan.lo = lo;
      pan.hi = hi;
      pan.rsiLo = rsiLo;
      pan.rsiHi = rsiHi;
    }
    if (pan.vertical && pan.pane === 'rsi') {
      // Значение RSI под курсором остаётся под курсором — как цена в поле цены.
      const shift = ((svgY(pt.y) - pan.startY) / rsiH) * (pan.rsiHi - pan.rsiLo);
      setRsiRange(fitRsi(pan.rsiLo + shift, pan.rsiHi + shift));
    } else if (pan.vertical) {
      // Цена под курсором обязана остаться под курсором: сдвигаем обе границы
      // на то же расстояние в ценах, что курсор прошёл в долях поля.
      const shift = ((svgY(pt.y) - pan.startY) / plotH) * (pan.hi - pan.lo);
      setPriceRange({ lo: pan.lo + shift, hi: pan.hi + shift });
    }

    const dx = svgX(pt.x) - pan.startX;
    // Сдвиг в долях свечи, без округления: жест непрерывный, и кадр обязан
    // идти за курсором 1:1. Округление до целой свечи копило отставание до
    // полуслота и отдавало его скачком — на быстром движении это читается как
    // лаг, хотя рендер успевает.
    const deltaSlots = dx / pan.slot;
    const baseFrame = pan.anchorT != null ? frameAtTime(candles, pan.anchorT) : 0;
    // Зажимаем сразу здесь, а не только в resolveWindow — иначе «запас»
    // перескролла копится сверх видимого, и жест на возврате едет вхолостую,
    // прежде чем кадр вообще сдвинется с места.
    const { min: minFrame, max: maxFrame } = frameBounds(candles, pan.count);
    const newFrame = clamp(baseFrame - deltaSlots, minFrame, maxFrame);
    const anchorTime = liveAnchorAt(candles, newFrame, pan.count, windowBounds.rightPaddingRatio);
    // Сверяемся с прежним состоянием: движение поперёк графика и любое,
    // упёршееся в границу, иначе гоняло бы перерисовку сотен узлов SVG
    // впустую — новый объект состояния React принял бы за изменение.
    setView((v) => (v.count === pan.count && v.anchorTime === anchorTime ? v : { count: pan.count, anchorTime }));
  };

  // Свежая версия — для кадра, запланированного на прошлом рендере: иначе rAF
  // применил бы жест со значениями lo/hi/candles того рендера, где его завели.
  useEffect(() => {
    applyMoveRef.current = applyMove;
  });
  useEffect(() => () => cancelAnimationFrame(moveRaf.current), []);

  /** Применить отложенный кадр жеста сейчас — перед отпусканием, чтобы последнее движение не потерялось. */
  const flushMove = () => {
    if (!moveRaf.current) return;
    cancelAnimationFrame(moveRaf.current);
    moveRaf.current = 0;
    applyMoveRef.current();
  };

  /**
   * Событие указателя только запоминает координаты, а жест применяется раз в
   * кадр. Мышь с высокой частотой опроса и тачпад шлют сотни pointermove в
   * секунду — больше, чем экран показывает кадров, — и каждое раньше
   * перерисовывало весь график: на отдалённом графике сотни свечей
   * пересчитывались по нескольку раз между двумя кадрами, из которых на экран
   * попадал только последний. Так работают и биржевые терминалы: сколько бы
   * событий ни пришло, отрисовка — одна на кадр.
   */
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (draw.move(e)) return;
    // Только указатель, начавший драг уровня — иначе второй палец на фоне (пан)
    // дёргал бы уровень чужим движением.
    if (drag && e.pointerId === dragPointerId.current) levelMoveY.current = e.clientY;
    else if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    else return;
    if (!moveRaf.current) {
      moveRaf.current = requestAnimationFrame(() => {
        moveRaf.current = 0;
        applyMoveRef.current();
      });
    }
  };

  const endDrag = (e: PointerEvent<SVGSVGElement>) => {
    if (draw.up(e)) return;
    flushMove();
    priceDragRef.current = null;
    rsiDragRef.current = null;
    pointersRef.current.delete(e.pointerId);
    const remaining = [...pointersRef.current.entries()];
    if (remaining.length < 2) pinchRef.current = null;
    if (remaining.length === 0) setGrabbing(false);
    if (drag && e.pointerId === dragPointerId.current) {
      if (onDragLevel && lastDrag.current != null) {
        const kind = drag.id === GHOST_ID && drag.tradeId ? ghostKind(drag.tradeId, lastDrag.current) : drag.kind;
        onDragLevel(kind, lastDrag.current, drag.tradeId, drag.id === GHOST_ID ? undefined : drag.id);
      }
      setDrag(null);
      frozen.current = null;
      lastDrag.current = null;
      dragPointerId.current = null;
      return;
    }
    if (remaining.length === 1) {
      // Пинч завершился отпусканием одного из двух пальцев — продолжаем
      // панорамирование оставшимся, а не ждём нового касания.
      const [, pos] = remaining[0];
      panRef.current = {
        startX: svgX(pos.x),
        anchorT: anchorTimeAt(candles, frameStart),
        count,
        slot,
        startY: svgY(pos.y),
        lo,
        hi,
        vertical: false,
        pane: 'price',
        rsiLo,
        rsiHi,
      };
    } else {
      panRef.current = null;
    }
  };

  const goLive = () => setView((v) => ({ ...v, anchorTime: null }));

  /**
   * Свечи — четыре пути на весь кадр (фитили и тела, отдельно по цвету), а не
   * `<g><line/><rect/></g>` на свечу. Отдалённый график — это до 600 свечей, то
   * есть больше тысячи SVG-узлов, которые React сверял бы и браузер
   * перекладывал бы в каждом кадре пана. Строка пути на 600 свечей
   * собирается за доли миллисекунды, а узлов остаётся четыре при любом
   * масштабе — тот же принцип, по которому терминалы рисуют весь ряд одним
   * проходом.
   *
   * Последняя свеча ряда в пути не участвует никогда — её рисует отдельная пара
   * узлов ниже (см. paintLast): glide двигает её каждый кадр анимации прямо в
   * DOM, и путь, собранный рендером, не знал бы, где она сейчас.
   */
  const lastIdx = candles.length - 1;
  const candlePaths = useMemo(() => {
    const plotHeight = plotBottom - PT;
    const yOf = (p: number) => PT + ((hi - p) / (hi - lo)) * plotHeight;
    const r = (v: number) => Math.round(v * 100) / 100;
    const minBody = u; // один экранный пиксель в единицах холста
    let upWicks = '';
    let upBodies = '';
    let downWicks = '';
    let downBodies = '';
    for (let i = startIdx; i < endIdx; i++) {
      if (i === lastIdx) continue;
      const c = candles[i];
      const x = (i - frameStart) * slot + slot / 2;
      const top = yOf(Math.max(c.o, c.c));
      const height = Math.max(minBody, yOf(Math.min(c.o, c.c)) - top);
      const wick = `M${r(x)} ${r(yOf(c.h))}V${r(yOf(c.l))}`;
      const body = `M${r(x - bodyW / 2)} ${r(top)}h${r(bodyW)}v${r(height)}h${r(-bodyW)}z`;
      if (c.c >= c.o) {
        upWicks += wick;
        upBodies += body;
      } else {
        downWicks += wick;
        downBodies += body;
      }
    }
    return { upWicks, upBodies, downWicks, downBodies };
  }, [candles, lastIdx, startIdx, endIdx, frameStart, slot, lo, hi, bodyW, u, plotBottom]);

  /**
   * Гистограмма объёма: столбики от нижнего края поля цены, самый большой в кадре —
   * `VOLUME_FRAC` высоты поля. Своей шкалы нет — важно соотношение, а не число
   * (число — в легенде). Свечи без объёма (тренажёр) столбиков не дают.
   */
  const volumePaths = useMemo(() => {
    if (!volume) return null;
    let max = 0;
    for (let i = startIdx; i < endIdx; i++) max = Math.max(max, candles[i]?.v ?? 0);
    if (!(max > 0)) return null;
    const hMax = (plotBottom - PT) * VOLUME_FRAC;
    const r = (v: number) => Math.round(v * 100) / 100;
    let up = '';
    let down = '';
    for (let i = startIdx; i < endIdx; i++) {
      const c = candles[i];
      const v = c.v ?? 0;
      if (!(v > 0)) continue;
      const x = (i - frameStart) * slot + slot / 2;
      const h = Math.max(u, (v / max) * hMax);
      const bar = `M${r(x - bodyW / 2)} ${r(plotBottom - h)}h${r(bodyW)}v${r(h)}h${r(-bodyW)}z`;
      if (c.c >= c.o) up += bar;
      else down += bar;
    }
    return { up, down };
  }, [volume, candles, startIdx, endIdx, frameStart, slot, bodyW, u, plotBottom]);

  /**
   * RSI — по всем загруженным свечам таймфрейма, как у TradingView по всем
   * барам графика (иначе у левого края кадра был бы разгон), а пути — только
   * по видимым, тем же приёмом, что свечи: несколько узлов на весь кадр.
   */
  const rsiData = useMemo(() => (rsi ? rsiSeries(candles) : null), [rsi, candles]);
  const yRsi = (v: number) => rsiTop + ((rsiHi - v) / (rsiHi - rsiLo)) * rsiH;
  const rsiAt = (yy: number) => rsiHi - ((yy - rsiTop) / rsiH) * (rsiHi - rsiLo);
  // Сетка шкалы RSI — тем же шагом 1/2/5, что у цены: при зуме деления добавляются и убираются.
  const rsiTicks = rsi && rsiH > 0 ? priceTicks(rsiLo, rsiHi, ((rsiHi - rsiLo) * px(MIN_TICK_GAP_PX)) / rsiH) : [];
  const rsiPaths = useMemo(() => {
    if (!rsiData) return null;
    const r = (v: number) => Math.round(v * 100) / 100;
    const xOf = (i: number) => (i - frameStart) * slot + slot / 2;
    const yOf = (v: number) => rsiTop + ((rsiHi - v) / (rsiHi - rsiLo)) * rsiH;
    // Одна свеча запаса с каждой стороны: линия входит в кадр от края, а не обрывается у первой видимой.
    const from = Math.max(0, startIdx - 1);
    const to = Math.min(candles.length, endIdx + 1);
    const line = (values: number[]) => {
      let d = '';
      let pen = false;
      for (let i = from; i < to; i++) {
        const v = values[i];
        if (Number.isNaN(v)) {
          pen = false;
          continue;
        }
        d += `${pen ? 'L' : 'M'}${r(xOf(i))} ${r(yOf(v))}`;
        pen = true;
      }
      return d;
    };
    // Подсветка зоны — на всю высоту панели, прямоугольником на подряд идущие свечи.
    const zone = (inside: (v: number) => boolean) => {
      let d = '';
      let run = -1;
      for (let i = from; i <= to; i++) {
        const hit = i < to && !Number.isNaN(rsiData.rsi[i]) && inside(rsiData.rsi[i]);
        if (hit && run < 0) run = i;
        if (!hit && run >= 0) {
          const x0 = r(xOf(run) - slot / 2);
          const x1 = r(xOf(i - 1) + slot / 2);
          d += `M${x0} ${r(rsiTop)}H${x1}V${r(rsiTop + rsiH)}H${x0}z`;
          run = -1;
        }
      }
      return d;
    };
    return {
      rsi: line(rsiData.rsi),
      avg: line(rsiData.avg),
      over: zone((v) => v > RSI_DEFAULTS.overbought),
      under: zone((v) => v < RSI_DEFAULTS.oversold),
      // Линии цены и RSI — каждая по своим точкам: пик RSI стоит у вершины цены, но не обязательно на ней.
      divergences: rsiData.divergences
        .filter((dv) => Math.max(dv.to, dv.rsiTo) >= from && Math.min(dv.from, dv.rsiFrom) < to)
        .map((dv) => ({
          ...dv,
          px1: xOf(dv.from),
          px2: xOf(dv.to),
          x1: xOf(dv.rsiFrom),
          y1: yOf(dv.fromValue),
          x2: xOf(dv.rsiTo),
          y2: yOf(dv.toValue),
        })),
    };
  }, [rsiData, candles.length, startIdx, endIdx, frameStart, slot, rsiTop, rsiH, rsiLo, rsiHi]);
  const rsiLast = rsiData ? rsiData.rsi[rsiData.rsi.length - 1] : NaN;

  /**
   * Рамки боковиков: пунктир — задним числом (от вершины импульса до свечи, на
   * которой о рамке узнали), дальше — заливка и границы ступенями, какими их
   * знали. Диапазон бота — двумя линиями, без пунктира и заливки. Несколько путей
   * на весь кадр, тем же приёмом, что свечи.
   */
  const rangePaths = useMemo(() => {
    if (!ranges || ranges.length === 0 || candles.length === 0) return null;
    const r = (v: number) => Math.round(v * 100) / 100;
    const xAt = (t: number) => (frameAtTime(candles, t) - frameStart) * slot;
    const plotHeight = plotBottom - PT;
    const yOf = (p: number) => PT + ((hi - p) / (hi - lo)) * plotHeight;
    const lastT = candles[candles.length - 1].t + timeframe * 60_000;
    let dash = '';
    let edge = '';
    let fill = '';
    let bot = '';
    for (const rg of ranges) {
      const x0 = xAt(rg.from);
      const x1 = xAt(rg.seen);
      const x2 = xAt(rg.end ?? lastT);
      if (x2 < -slot || x0 > PW + slot) continue;
      const s0 = rg.steps[0];
      if (rg.kind === 'bot') {
        bot += `M${r(x1)} ${r(yOf(s0.hi))}H${r(x2)}M${r(x1)} ${r(yOf(s0.lo))}H${r(x2)}`;
        continue;
      }
      if (x1 > x0) dash += `M${r(x0)} ${r(yOf(s0.hi))}H${r(x1)}V${r(yOf(s0.lo))}H${r(x0)}z`;
      rg.steps.forEach((st, k) => {
        const a = xAt(st.t);
        const b = k + 1 < rg.steps.length ? xAt(rg.steps[k + 1].t) : x2;
        fill += `M${r(a)} ${r(yOf(st.hi))}H${r(b)}V${r(yOf(st.lo))}H${r(a)}z`;
        edge += `M${r(a)} ${r(yOf(st.hi))}H${r(b)}M${r(a)} ${r(yOf(st.lo))}H${r(b)}`;
      });
      edge += `M${r(x1)} ${r(yOf(s0.hi))}V${r(yOf(s0.lo))}`;
      const sl = rg.steps[rg.steps.length - 1];
      if (rg.end != null) edge += `M${r(x2)} ${r(yOf(sl.hi))}V${r(yOf(sl.lo))}`;
    }
    return { dash, edge, fill, bot };
  }, [ranges, candles, frameStart, slot, plotBottom, hi, lo, timeframe, PW]);

  /**
   * Последняя свеча, линия текущей цены и её плашка пишутся прямо в DOM, как
   * перекрестие (см. updateCross): кадр анимации зовёт это без рендера, а после
   * каждого рендера эффект ниже ставит их заново по новой геометрии — пан, зум и
   * новая свеча двигают их вместе со всем остальным.
   *
   * У формирующейся свечи в прокрутке — анимированные значения, иначе линия цены
   * обгоняла бы свечу. Кадр от прежнего ТФ, успевший прийти между сменой ряда и
   * остановкой анимации, не берётся — он лёг бы на чужую свечу с тем же временем
   * открытия.
   *
   * Линия цены — цветом самой свечи: растёт — зелёная, падает — красная. Без неё
   * на часовом графике движение в несколько пунктов не видно вовсе: свеча не
   * меняется на пиксель.
   */
  const paintLast = () => {
    const real = lastIdx >= 0 ? candles[lastIdx] : null;
    const a = animRef.current;
    const bar = a != null && real != null && a.tf === timeframe && a.t === real.t ? a : real;
    const color = bar && bar.c >= bar.o ? 'var(--profit)' : 'var(--loss)';

    const wick = lastWickRef.current;
    const body = lastBodyRef.current;
    if (wick && body) {
      const inFrame = bar != null && lastIdx >= startIdx && lastIdx < endIdx;
      wick.style.display = inFrame ? '' : 'none';
      body.style.display = inFrame ? '' : 'none';
      if (bar && inFrame) {
        const x = cx(lastIdx);
        const top = y(Math.max(bar.o, bar.c));
        wick.setAttribute('x1', String(x));
        wick.setAttribute('x2', String(x));
        wick.setAttribute('y1', String(y(bar.h)));
        wick.setAttribute('y2', String(y(bar.l)));
        wick.setAttribute('stroke', color);
        body.setAttribute('x', String(x - bodyW / 2));
        body.setAttribute('y', String(top));
        body.setAttribute('width', String(bodyW));
        body.setAttribute('height', String(Math.max(px(1), y(Math.min(bar.o, bar.c)) - top)));
        body.setAttribute('fill', color);
      }
    }

    const line = priceLineRef.current;
    const tag = priceTagRef.current;
    if (!line || !tag) return;
    const py = bar ? y(bar.c) : -1;
    const shown = bar != null && py >= PT && py <= plotBottom;
    line.style.display = shown ? '' : 'none';
    tag.style.display = shown ? '' : 'none';
    const top = priceTagTop(py);
    marketPriceTag.current = bar && shown ? { price: bar.c, top } : null;
    paintPriceAction();
    if (!bar || !shown) return;
    line.setAttribute('y1', String(py));
    line.setAttribute('y2', String(py));
    line.setAttribute('stroke', color);
    priceTagBox.current?.setAttribute('y', String(top));
    priceTagBox.current?.setAttribute('fill', color);
    priceTagText.current?.setAttribute('y', String(py + px(3.5)));
    if (priceTagText.current) priceTagText.current.textContent = formatPriceGrouped(bar.c, priceDecimals);
  };
  useLayoutEffect(() => {
    paintLastRef.current = () => {
      paintLast();
      paintLegend();
    };
    paintLastRef.current();
  });

  // Маркеры в кадре: позиция — своя свеча (floor от дробного места во
  // времени), а не точка между свечами. Уехавшие по цене за видимый диапазон
  // пропускаем совсем, иначе они лепились бы к краю поля, показывая не своё
  // место.
  // Свеча каждого маркера ищется бинарным поиском — один раз на смену сделок
  // или свечей, а не в каждом кадре пана по всем сделкам сессии.
  // Отметки одной свечи с одной стороны встают друг за другом от её края, а не в
  // одну точку: доборы сеткой в одной свече, вход лонга и выход шорта, вход и свип.
  const markerIdx = useMemo(() => {
    const used = new Map<string, number>();
    return markers.map((m) => {
      const idx = Math.floor(frameAtTime(candles, m.time));
      const below = markerBelow(m);
      const key = `${idx}${below ? 'b' : 'a'}`;
      const offset = used.get(key) ?? 0;
      used.set(key, offset + (m.kind === 'note' ? NOTE_SLOT : ARROW_SLOT));
      return { m, idx, below, offset };
    });
  }, [markers, candles]);
  const shownMarkers = markerIdx.filter(
    ({ m, idx }) => idx >= startIdx - 1 && idx < endIdx + 1 && m.price >= lo && m.price <= hi,
  );

  const shownDrawings = drawing
    ? [
        ...(draw.override ? drawing.drawings.map((d) => (d.id === draw.override!.id ? draw.override! : d)) : drawing.drawings),
        ...(draw.preview ? [draw.preview] : []),
      ]
    : [];

  // Уровень, который тянут от ⇅, — новый тейк или стоп: рисуется тем же кодом и с той же
  // плашкой, что и настоящий. Прежний стоит на месте, пока новый не отпустят.
  const drawnLevels: Level[] = (() => {
    if (drag?.id !== GHOST_ID || !drag.tradeId) return levels;
    const entry = levels.find((l) => l.kind === 'entry' && l.tradeId === drag.tradeId);
    const impactAt = levels.find((l) => l.tradeId === drag.tradeId && l.impactAt)?.impactAt;
    const ghost: Level = { id: GHOST_ID, kind: drag.kind, price: drag.price, draggable: false, tradeId: drag.tradeId, qty: entry?.qty, impactAt };
    return [...levels, ghost];
  })();

  const timeIdx = shown.length ? [...new Set([0.15, 0.5, 0.85].map((f) => Math.floor(f * (shown.length - 1))))] : [];

  return (
    <div className="replay-chart-wrap">
      <svg
        ref={svgRef}
        className="replay-chart"
        style={{ cursor: grabbing ? 'grabbing' : 'crosshair' }}
        viewBox={`0 0 ${W} ${H}`}
        onPointerDown={startPan}
        onPointerMove={onSvgMove}
        onPointerLeave={onSvgLeave}
        onContextMenu={openMenu}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={(e) => {
          if (draw.blocksDoubleClick()) return;
          // Панель RSI — сброс её шкалы к 0–100, и в поле, и на полосе справа.
          if (rsi && svgY(e.clientY) > plotBottom) {
            setRsiRange(null);
            return;
          }
          // Полоса цены — сбрасывает только ручной зум цены, независимо от
          // того, live график или нет: та же граница, что у startPan
          // (svgX > PW), и тот же жест, каким RangeCheckChart сбрасывает span.
          if (svgX(e.clientX) > PW) {
            setPriceRange(null);
            return;
          }
          // Поле свечей: если график отведён от живого края — двойной клик
          // возвращает к нему (замена убранной кнопки «→ сейчас», см. live
          // выше). Если уже live, вести назад некуда — тогда клик сбрасывает
          // ручной зум цены, как раньше делал в любой точке графика.
          if (!live) {
            goLive();
            return;
          }
          setPriceRange(null);
        }}
      >
        {/* Кадр стоит дробно, поэтому крайние свечи видны половинками —
            поле со свечами режется по ширине, иначе правая половинка налезала
            бы на полосу цены. Левая ушла бы за viewBox и так, но резать обе
            одним прямоугольником честнее, чем полагаться на это. */}
        <defs>
          <clipPath id={clipId}>
            <rect x={0} y={0} width={PW} height={H} />
          </clipPath>
          {/* Поле цены по высоте — внутри сдвигаемой группы, поэтому по ширине с
              запасом в обе стороны: FLIP двигает группу вбок, и узкая обрезка
              уехала бы вместе с ней. Ширину режет внешняя обрезка выше. */}
          <clipPath id={`${clipId}-price`}>
            <rect x={-W} y={0} width={W * 3} height={plotBottom} />
          </clipPath>
          {/* Уровни и их плашки на полосе цены — неподвижны, ширина полная. */}
          <clipPath id={`${clipId}-levels`}>
            <rect x={0} y={0} width={W} height={plotBottom} />
          </clipPath>
          {rsi && (
            <clipPath id={`${clipId}-rsi`}>
              <rect x={-W} y={rsiTop} width={W * 3} height={rsiH} />
            </clipPath>
          )}
          {/* Неподвижная часть панели RSI: при зуме её шкалы коридор и подписи
              уходят за край панели — и не должны заходить на свечи. */}
          {rsi && (
            <clipPath id={`${clipId}-rsi-static`}>
              <rect x={0} y={rsiTop} width={W} height={rsiH} />
            </clipPath>
          )}
        </defs>

        {/* Невидимая (за пределами viewBox) калибровка ширины символа —
            измеряется в useLayoutEffect выше, ею считается PR. */}
        <text ref={calibRef} x={-1000} y={-1000} fontSize={CALIBRATION_FONT_SIZE} fontFamily="var(--font-mono)" aria-hidden="true">
          {CALIBRATION_TEXT}
        </text>

        {/* Ключ — само значение линии, не индекс: priceTicks отдаёт круглые
            числа (см. её комментарий про побитовую стабильность между
            кадрами), и почти все они остаются теми же при небольшом сдвиге
            lo/hi — React должен подвинуть существующую линию по y, а не
            снести и создать всю сетку заново. Новый индекс не годится тем
            же способом: при входе новой линии с любого края он переехал бы
            под уже нарисованной линией, поменяв её подпись без движения. */}
        {tickLabels.map(([p, label]) => (
          <g key={p}>
            <line x1={0} x2={PW} y1={y(p)} y2={y(p)} stroke="var(--color-line)" strokeWidth={px(1)} />
            <text
              x={PW + px(PRICE_LABEL_GAP_PX)}
              y={y(p) + px(3.5)}
              fill="var(--color-muted)"
              fontSize={px(10)}
              fontFamily="var(--font-mono)"
            >
              {label}
            </text>
          </g>
        ))}

        {/* Обрезка — на отдельной группе, снаружи той, что двигает FLIP:
            область обрезки живёт в системе координат своего элемента, и,
            повесь её на ту же группу, она ехала бы вместе с ней — во время
            живого сдвига окно обрезки уходило бы на полосу цены. */}
        <g clipPath={`url(#${clipId})`}>
          {/* Группа, которую двигает FLIP выше: свечи и подписи времени —
              всё, чья x зависит от frameStart. Сетка цены и уровни снаружи —
              они привязаны к 0..PW, а не к окну свечей. */}
          <g ref={shiftGroupRef}>
            {/* Всё, что относится к цене, — в поле цены: при ручном зуме свечи и
                рисунки иначе заходили бы на панель RSI. */}
            <g clipPath={`url(#${clipId}-price)`}>
            {/* Рамки боковиков — под свечами: свечи важнее разметки поверх них. */}
            {rangePaths && (
              <g pointerEvents="none">
                <path d={rangePaths.fill} fill="var(--color-fg)" fillOpacity={0.05} />
                <path
                  d={rangePaths.dash}
                  fill="none"
                  stroke="var(--color-muted)"
                  strokeWidth={px(1)}
                  strokeDasharray={`${px(4)} ${px(4)}`}
                />
                <path d={rangePaths.edge} fill="none" stroke="var(--color-fg)" strokeOpacity={0.55} strokeWidth={px(1)} />
                <path
                  d={rangePaths.bot}
                  fill="none"
                  stroke="var(--color-muted)"
                  strokeWidth={px(1)}
                  strokeDasharray={`${px(2)} ${px(3)}`}
                />
              </g>
            )}
            {volumePaths && (
              <g pointerEvents="none" opacity={0.35}>
                <path d={volumePaths.up} fill="var(--profit)" />
                <path d={volumePaths.down} fill="var(--loss)" />
              </g>
            )}
            <path d={candlePaths.upWicks} stroke="var(--profit)" strokeWidth={px(1)} fill="none" />
            <path d={candlePaths.downWicks} stroke="var(--loss)" strokeWidth={px(1)} fill="none" />
            <path d={candlePaths.upBodies} fill="var(--profit)" />
            <path d={candlePaths.downBodies} fill="var(--loss)" />
            {/* Последняя свеча — отдельно от путей (см. candlePaths); положение пишет paintLast. */}
            <line ref={lastWickRef} strokeWidth={px(1)} />
            <rect ref={lastBodyRef} />

            {/* Рисунки — внутри сдвигаемой группы, как свечи: иначе на живом сдвиге
                окна фигуры отставали бы от свечей, к которым привязаны. Под
                отметками и уровнями сделок — разметка не закрывает стоп и тейк. */}
            {drawing && !drawing.hidden && (
              <DrawingLayer
                drawings={shownDrawings}
                selectedId={drawing.selectedId}
                interactive={!drawing.tool}
                ruler={draw.ruler}
                geo={{ xOf: xOfTime, yOf: y, px, PW, top: PT, bottom: plotBottom, tfMs, candles, priceDecimals }}
                positionPreview={positionPreview}
                onPositionLimit={onPositionLimit}
                onShapeDown={draw.startShape}
                onAnchorDown={draw.startAnchor}
              />
            )}

            {/* Отметки сделок — внутри сдвигаемой группы: они привязаны к своим
                свечам и обязаны ехать вместе с ними, а не висеть над полем.
                Стрелка стоит СНАРУЖИ свечи, как у TradingView (belowbar/abovebar):
                у лонга вход под минимумом, выход над максимумом, у шорта наоборот.
                От цены сделки она ложилась на тело и тени (владелец 2026-11-10). */}
            {shownMarkers.map(({ m, idx, below, offset }) => {
              const bar = candles[idx] as Candle | undefined;
              // Цена за краем свечи (исполнение вне её) — край по цене: отметка не ложится на неё.
              const edge = y(below ? Math.min(bar?.l ?? m.price, m.price) : Math.max(bar?.h ?? m.price, m.price));
              const side = below ? 1 : -1;
              const x = cx(idx);
              if (m.kind === 'note') {
                const dot = edge + side * px(offset > 0 ? offset + 3 : 0);
                return (
                  <g key={m.id}>
                    <circle cx={x} cy={dot} r={px(2.5)} fill="var(--color-muted)" />
                    <text
                      x={x}
                      y={below ? dot + px(13) : dot - px(6)}
                      fill="var(--color-muted)"
                      fontSize={px(9)}
                      fontFamily="var(--font-mono)"
                      textAnchor="middle"
                    >
                      {m.label}
                    </text>
                  </g>
                );
              }
              const color =
                m.kind === 'entry'
                  ? 'var(--color-fg)'
                  : m.tone === 'loss'
                    ? 'var(--loss)'
                    : m.tone === 'profit'
                      ? 'var(--profit)'
                      : 'var(--color-muted)';
              const tip = edge + side * px(offset + 4);
              const tail = tip + side * px(7);
              return (
                <polygon
                  key={m.id}
                  points={`${x},${tip} ${x - px(4.5)},${tail} ${x + px(4.5)},${tail}`}
                  fill={color}
                  stroke="var(--color-background)"
                  strokeWidth={px(0.75)}
                />
              );
            })}

            {/* Дивергенция на самих свечах — между максимумами (минимумами) двух
                вершин цены, по которым она и найдена: расхождение видно там, где
                его и ищут, — цена идёт в одну сторону, индикатор в другую. */}
            {rsiPaths?.divergences.map((dv) => (
              <line
                key={`p-${dv.kind}-${dv.from}-${dv.to}`}
                x1={dv.px1}
                y1={y(dv.fromPrice)}
                x2={dv.px2}
                y2={y(dv.toPrice)}
                stroke={DIV_COLOR[dv.kind]}
                strokeWidth={px(1.5)}
                strokeDasharray={`${px(5)} ${px(3)}`}
                pointerEvents="none"
              />
            ))}
            </g>

            {/* Панель RSI — по скрипту владельца: RSI цветом текста в 2 (белый на
                тёмной теме, на светлой он бы пропал), средняя серая в 1, подсветка
                зон на 80 % прозрачности. Дивергенции — линией в 2 и отметкой у
                второй вершины: ▼ над медвежьей, ▲ под бычьей. */}
            {rsiPaths && (
              <g clipPath={`url(#${clipId}-rsi)`} pointerEvents="none">
                <path d={rsiPaths.over} fill="var(--profit)" fillOpacity={0.2} />
                <path d={rsiPaths.under} fill="var(--loss)" fillOpacity={0.2} />
                <path d={rsiPaths.avg} stroke="var(--color-muted)" strokeWidth={px(1)} fill="none" />
                <path d={rsiPaths.rsi} stroke="var(--color-fg)" strokeWidth={px(2)} fill="none" strokeLinejoin="round" />
                {rsiPaths.divergences.map((dv) => {
                  const bear = dv.kind === 'bear';
                  // Отметка снаружи вершины и смотрит на неё — как стрелки сделок на свечах.
                  const tip = bear ? dv.y2 - px(4) : dv.y2 + px(4);
                  const tail = bear ? tip - px(6) : tip + px(6);
                  return (
                    <g key={`${dv.kind}-${dv.from}-${dv.to}`}>
                      <line x1={dv.x1} y1={dv.y1} x2={dv.x2} y2={dv.y2} stroke={DIV_COLOR[dv.kind]} strokeWidth={px(2)} />
                      <polygon
                        points={`${dv.x2},${tip} ${dv.x2 - px(4)},${tail} ${dv.x2 + px(4)},${tail}`}
                        fill={DIV_COLOR[dv.kind]}
                      />
                    </g>
                  );
                })}
              </g>
            )}

            {timeIdx.map((i) => (
              <text
                key={i}
                x={cx(startIdx + i)}
                y={H - px(7)}
                fill="var(--color-muted)"
                fontSize={px(10)}
                textAnchor="middle"
              >
                {labelFor(shown[i].t)}
              </text>
            ))}
          </g>
        </g>

        {/* Неподвижная часть панели RSI: разделитель, коридор 30–70 с заливкой,
            подписи шкалы и текущее значение — плашкой на полосе справа, как цена. */}
        {rsi && (
          <line
            x1={0}
            x2={W}
            y1={plotBottom + px(RSI_GAP_PX) / 2}
            y2={plotBottom + px(RSI_GAP_PX) / 2}
            stroke="var(--color-line)"
            strokeWidth={px(1)}
            pointerEvents="none"
          />
        )}
        {rsi && (
          <g pointerEvents="none" clipPath={`url(#${clipId}-rsi-static)`}>
            {rsiTicks.map((v) => (
              <g key={v}>
                <line x1={0} x2={PW} y1={yRsi(v)} y2={yRsi(v)} stroke="var(--color-line)" strokeWidth={px(1)} />
                <text x={PW + px(PRICE_LABEL_GAP_PX)} y={yRsi(v) + px(3.5)} fill="var(--color-muted)" fontSize={px(10)} fontFamily="var(--font-mono)">
                  {v.toFixed(2)}
                </text>
              </g>
            ))}
            <rect
              x={0}
              y={yRsi(RSI_DEFAULTS.overbought)}
              width={PW}
              height={yRsi(RSI_DEFAULTS.oversold) - yRsi(RSI_DEFAULTS.overbought)}
              fill="var(--color-fg)"
              fillOpacity={0.08}
            />
            {[RSI_DEFAULTS.overbought, RSI_DEFAULTS.oversold].map((v) => (
              <line key={v} x1={0} x2={PW} y1={yRsi(v)} y2={yRsi(v)} stroke="var(--color-fg)" strokeOpacity={0.24} strokeWidth={px(1)} />
            ))}
            <text x={px(6)} y={rsiTop + px(11)} fontSize={px(10)} fontFamily="var(--font-mono)">
              <tspan fill="var(--color-muted)">RSI {RSI_DEFAULTS.length} </tspan>
              {/* Значение у свечи под перекрестием, без курсора — последнее: пишет paintLegend. */}
              <tspan ref={legendRsi} fill="var(--color-fg)" />
            </text>
            {!Number.isNaN(rsiLast) && (
              <>
                <rect x={PW} y={yRsi(rsiLast) - px(8)} width={W - PW} height={px(16)} fill="var(--color-fg)" />
                <text
                  x={PW + px(PRICE_LABEL_GAP_PX)}
                  y={yRsi(rsiLast) + px(3.5)}
                  fill="var(--color-background)"
                  fontSize={px(10)}
                  fontFamily="var(--font-mono)"
                >
                  {rsiLast.toFixed(2)}
                </text>
              </>
            )}
          </g>
        )}

        {/* Уровни, линии разметки и их плашки — в поле цены: далёкий стоп иначе
            лёг бы линией поперёк панели RSI. */}
        <g clipPath={`url(#${clipId}-levels)`}>
        {/* Горизонтальные линии разметки (линия, луч, перекрестие): цена — плашкой на полосе цены, как у уровней сделки. */}
        {drawing &&
          !drawing.hidden &&
          shownDrawings.map((d) => {
            if (d.kind !== 'hline' && d.kind !== 'hray' && d.kind !== 'cross') return null;
            const yy = y(d.points[0].p);
            if (yy < PT || yy > plotBottom) return null;
            return (
              <g key={`hline-tag-${d.id}`} pointerEvents="none">
                <rect x={PW} y={yy - px(8)} width={W - PW} height={px(16)} fill={COLOR_VAR[d.color]} />
                <text
                  x={PW + px(PRICE_LABEL_GAP_PX)}
                  y={yy + px(3.5)}
                  fill="var(--color-background)"
                  fontSize={px(10)}
                  fontFamily="var(--font-mono)"
                >
                  {formatPriceGrouped(d.points[0].p, priceDecimals)}
                </text>
              </g>
            );
          })}

        {/* Линия текущей цены — под уровнями: захват у совпавших линий
            достаётся уровню, а событий она не ловит вовсе. Высоту и цвет пишет paintLast. */}
        <line
          ref={priceLineRef}
          x1={0}
          x2={PW}
          strokeWidth={px(1)}
          strokeDasharray={`${px(1)} ${px(3)}`}
          pointerEvents="none"
        />
        {drawnLevels.map((l) => {
          const price = drag?.id === l.id ? drag.price : l.price;
          const impact = l.impactAt?.(price) ?? null;
          return (
            <g key={l.id} data-tour={`term-lvl-${l.kind}`}>
              <line
                x1={0}
                x2={PW}
                y1={y(price)}
                y2={y(price)}
                stroke={LEVEL_COLOR[l.kind]}
                strokeWidth={px(1.25)}
                strokeDasharray={l.kind === 'entry' ? undefined : `${px(5)} ${px(4)}`}
              />
              <rect
                className={l.draggable && onDragLevel ? 'lvl-hit' : 'lvl-static'}
                x={0}
                y={y(price) - px(8)}
                width={PW}
                height={px(16)}
                fill="transparent"
                onPointerDown={l.draggable && onDragLevel ? startDrag(l) : undefined}
              />
              {l.label != null || l.qty != null || l.pnl != null || isLimit(l.kind) || isGridDraft(l.kind) ? (
                (() => {
                  // Плашка на линии, как у бирж: результат | объём в монете | ⇅ | ✕.
                  // Вход — белая, стоп — красная, тейк — зелёная: цвет уровня. Цена слева
                  // не нужна — она на полосе справа. Исключение — лимит на вход: результата
                  // у него ещё нет, и первым полем стоит его цена («Лимит 95 000»).
                  const yy = y(price);
                  const h = px(15);
                  const pad = px(5);
                  const fs = px(9);
                  const charW = charRatio * fs;
                  const isEntry = l.kind === 'entry';
                  const odds = l.kind === 'take' || l.kind === 'stop' ? (l.oddsAt?.(price) ?? null) : null;
                  const first = l.label != null
                    ? l.label
                    : isEntry
                    ? `P&L ${l.pnl != null ? formatMoney(l.pnl) : '—'}`
                    : isLimit(l.kind)
                      ? `${levelLabel(l.kind)} ${formatPriceGrouped(price, priceDecimals)}`
                      : `${l.name ?? levelLabel(l.kind)}${impact != null ? ` ${formatMoney(impact)}` : ''}${odds != null ? ` · ${Math.round(odds)} %` : ''}`;
                  const qtyText = l.qty != null ? formatQty(Number(l.qty.toFixed(4))) : '';
                  const onX: (() => void) | null =
                    (l.kind === 'pendingEntry' || l.kind === 'limitClose') && onCancelOrder
                      ? () => onCancelOrder(l.kind, l.id)
                      : l.tradeId == null
                        ? null
                        : isEntry && onCloseTrade
                          ? () => onCloseTrade(l.tradeId!)
                          : l.kind === 'take' && onClearTake
                            ? () => onClearTake(l.tradeId!)
                            : null;
                  const tone = isEntry ? 'var(--color-fg)' : LEVEL_COLOR[l.kind];
                  const canPick = l.tradeId != null && onDragLevel != null && (isEntry || l.kind === 'stop' || l.kind === 'take');
                  const w1 = first.length * charW + pad * 2;
                  const w2 = qtyText ? qtyText.length * charW + pad * 2 : 0;
                  const wBtn = px(17);
                  const x0 = px(4);
                  const top = yy - h / 2;
                  const textY = yy + fs * 0.35;
                  const edge = { fill: 'var(--color-background)', stroke: tone, strokeWidth: px(1) };
                  const hasGrid = isEntry && l.tradeId != null && onCloseGrid != null;
                  const xPick = x0 + w1 + w2;
                  const xGrid = xPick + (canPick ? wBtn : 0);
                  const xClose = xGrid + (hasGrid ? wBtn : 0);
                  const cxp = xPick + wBtn / 2;
                  const cxg = xGrid + wBtn / 2;
                  const a = px(1);
                  // Плашка перетаскиваемого уровня — сама ручка, как у биржи: её берут
                  // первой, и нажатие по ней уходило в сдвиг графика — уровень можно было
                  // взять только за линию правее плашки.
                  const bodyDrag = l.draggable && onDragLevel != null;
                  return (
                    <g>
                      <g
                        className={bodyDrag ? 'lvl-hit' : undefined}
                        onPointerDown={bodyDrag ? startDrag(l) : undefined}
                      >
                        {/* Что значит процент у тейка — при наведении на плашку. */}
                        {odds != null && <title>{t('exp.takeHint')}</title>}
                        <rect x={x0} y={top} width={w1} height={h} {...edge} />
                        <text x={x0 + pad} y={textY} fill={tone} fontSize={fs} fontFamily="var(--font-mono)">
                          {first}
                        </text>
                        {w2 > 0 && (
                          <>
                            <rect x={x0 + w1} y={top} width={w2} height={h} fill={tone} />
                            <text x={x0 + w1 + pad} y={textY} fill="var(--color-background)" fontSize={fs} fontFamily="var(--font-mono)">
                              {qtyText}
                            </text>
                          </>
                        )}
                      </g>
                      {canPick && (
                        <g
                          data-tour="term-plate-pick"
                          style={{ cursor: 'pointer' }}
                          // Зажать и тянуть: у входа — от цены, стоп или тейк по стороне сделки
                          // (startGhost); у стопа и тейка — сам уровень.
                          onPointerDown={isEntry ? startGhost(l.tradeId!) : startDrag(l)}
                        >
                          <rect x={xPick} y={top} width={wBtn} height={h} {...edge} />
                          {/* Стрелки вверх и вниз — «потяни и поставь стоп или тейк». */}
                          <path
                            d={`M${cxp - 3 * a} ${yy + 3.5 * a}V${yy - 3.5 * a}M${cxp - 5 * a} ${yy - 1.5 * a}L${cxp - 3 * a} ${yy - 3.5 * a}L${cxp - a} ${yy - 1.5 * a}M${cxp + 3 * a} ${yy - 3.5 * a}V${yy + 3.5 * a}M${cxp + a} ${yy + 1.5 * a}L${cxp + 3 * a} ${yy + 3.5 * a}L${cxp + 5 * a} ${yy + 1.5 * a}`}
                            fill="none"
                            stroke={tone}
                            strokeWidth={px(1)}
                          />
                        </g>
                      )}
                      {hasGrid && (
                        <g
                          data-tour="term-plate-grid"
                          style={{ cursor: 'pointer' }}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => onCloseGrid!(l.tradeId!)}
                        >
                          <title>{t('closeGrid')}</title>
                          <rect x={xGrid} y={top} width={wBtn} height={h} {...edge} />
                          {/* Три растущих столбика — лесенка тейков, та же иконка, что в таблице позиций. */}
                          <path
                            d={`M${cxg - 3 * a} ${yy + 3.5 * a}V${yy + 1.5 * a}M${cxg} ${yy + 3.5 * a}V${yy - 0.5 * a}M${cxg + 3 * a} ${yy + 3.5 * a}V${yy - 3.5 * a}`}
                            fill="none"
                            stroke={tone}
                            strokeWidth={px(1.5)}
                          />
                        </g>
                      )}
                      {onX && (
                        <g
                          data-tour="term-plate-x"
                          style={{ cursor: 'pointer' }}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={onX}
                        >
                          <rect x={xClose} y={top} width={wBtn} height={h} {...edge} />
                          <text x={xClose + wBtn / 2} y={textY} fill={tone} fontSize={fs} fontFamily="var(--font-mono)" textAnchor="middle">
                            ✕
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })()
              ) : (
                // Сквозь подпись — к линии под ней: иначе нажатие по тексту уходило
                // в сдвиг графика, а не в перетаскивание уровня.
                <text
                  x={px(4)}
                  y={y(price) - px(4)}
                  fill={LEVEL_COLOR[l.kind]}
                  fontSize={px(10)}
                  fontFamily="var(--font-mono)"
                  pointerEvents="none"
                >
                  {l.kind === 'stop' || l.kind === 'take' || l.kind === 'limitClose'
                    ? `${l.name ?? levelLabel(l.kind)}${impact != null ? ` ${formatMoney(impact)} USDT` : ''}`
                    : levelLabel(l.kind)}
                </text>
              )}
              {/* Цена уровня на полосе цены — плашкой в цвете линии, как у бирж. */}
              <rect x={PW} y={y(price) - px(8)} width={W - PW} height={px(16)} fill={LEVEL_COLOR[l.kind]} pointerEvents="none" />
              <text
                x={PW + px(PRICE_LABEL_GAP_PX)}
                y={y(price) + px(3.5)}
                fill="var(--color-background)"
                fontSize={px(10)}
                fontFamily="var(--font-mono)"
                pointerEvents="none"
              >
                {formatPriceGrouped(price, priceDecimals)}
              </text>
            </g>
          );
        })}
        {/* Цена — плашкой на полосе цены поверх плашек уровней: её смотрят
            чаще всего, и подпись входа рядом не должна её закрывать. Высоту,
            цвет и число пишет paintLast. */}
        <g ref={priceTagRef} pointerEvents="none">
          <rect ref={priceTagBox} x={PW} width={PR} height={priceTagHeight} />
          <text
            ref={priceTagText}
            x={PW + px(PRICE_LABEL_GAP_PX)}
            fill="var(--color-background)"
            fontSize={px(10)}
            fontFamily="var(--font-mono)"
          />
        </g>
        </g>

        {/* Полоса цены ловит жест масштаба — прозрачный прямоугольник поверх
            подписей: иначе про то, что шкалу можно тянуть, сообщал бы только
            курсор над самими цифрами. Событие всплывает к svg, где startPan сам
            разбирает, что жест начался на полосе. Напротив панели RSI её нет:
            шкала RSI не тянется. */}
        <rect x={PW} y={0} width={W - PW} height={plotBottom} fill="transparent" style={{ cursor: 'ns-resize' }} />
        {rsi && <rect x={PW} y={rsiTop} width={W - PW} height={rsiH} fill="transparent" style={{ cursor: 'ns-resize' }} />}

        {legend && (
          // Обводка цветом фона — чтобы строка читалась поверх свечей, которые под ней проходят.
          <text
            x={px(8)}
            y={PT + px(12)}
            fontSize={px(11)}
            fontFamily="var(--font-mono)"
            pointerEvents="none"
            stroke="var(--color-app)"
            strokeWidth={px(3)}
            paintOrder="stroke"
          >
            <tspan fill="var(--color-fg)" fontWeight={600}>
              {legend}
            </tspan>
            {(['o', 'h', 'l', 'c'] as const).map((k, i) => (
              <tspan key={k} x={i === 0 ? px(8) : undefined} dy={i === 0 ? px(16) : undefined} dx={i === 0 ? undefined : px(8)}>
                <tspan fill="var(--color-muted)">{t(`legend.${k}`)} </tspan>
                <tspan
                  ref={(node) => {
                    legendVals.current[k] = node;
                  }}
                />
              </tspan>
            ))}
            <tspan
              dx={px(8)}
              ref={(node) => {
                legendVals.current.change = node;
              }}
            />
            {volume && (
              <tspan dx={px(8)}>
                <tspan fill="var(--color-muted)">{t('legend.v')} </tspan>
                <tspan ref={legendVol} fill="var(--color-fg)" />
              </tspan>
            )}
          </text>
        )}

        {/* Перекрестие — поверх всего, событий не ловит; положение пишет updateCross. */}
        <g ref={crossRef} pointerEvents="none" style={{ visibility: 'hidden' }}>
          <line
            ref={crossV}
            y1={PT}
            y2={H - PB}
            stroke="var(--color-muted)"
            strokeWidth={px(1)}
            strokeDasharray={`${px(4)} ${px(3)}`}
          />
          <line
            ref={crossH}
            x1={0}
            x2={PW}
            stroke="var(--color-muted)"
            strokeWidth={px(1)}
            strokeDasharray={`${px(4)} ${px(3)}`}
          />
          <rect ref={crossPriceBox} x={PW} width={PR} height={priceTagHeight} fill="var(--color-fg)" />
          <text
            ref={crossPriceText}
            x={PW + px(PRICE_LABEL_GAP_PX)}
            fill="var(--color-background)"
            fontSize={px(10)}
            fontFamily="var(--font-mono)"
          />
          <rect ref={crossTimeBox} y={H - PB + px(3)} height={px(16)} fill="var(--color-fg)" />
          <text
            ref={crossTimeText}
            y={H - PB + px(14.5)}
            fill="var(--color-background)"
            fontSize={px(10)}
            fontFamily="var(--font-mono)"
            textAnchor="middle"
          />
        </g>
        {onPriceLimit && (
          <foreignObject
            ref={priceActionRef}
            x={PW - priceActionWidth}
            width={priceActionWidth}
            height={priceTagHeight}
            style={{ visibility: 'hidden' }}
            // При наведении на плюс сохраняем выбранную цену, чтобы кнопка
            // не убегала из-под мыши при попытке нажать на неё.
            onPointerMove={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="chart-price-action"
              style={{ boxSizing: 'border-box', margin: 0, gap: 0 }}
              disabled={priceLimitDisabled}
              aria-label={t('drawings.limitAtPrice')}
              title={t('drawings.limitAtPrice')}
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onClick={() => {
                if (paintedPrice.current != null) onPriceLimit(paintedPrice.current);
              }}
            >
              <Plus size={13} aria-hidden />
            </button>
          </foreignObject>
        )}
      </svg>
      {menu && (
        <div ref={menuRef} className="chart-menu" style={{ left: menu.left, top: menu.top }} role="menu">
          <button type="button" role="menuitem" className="chart-menu-item" onClick={copyPrice}>
            {t('copyPrice', { price: menu.price })}
          </button>
          {levelItems.map((it) => (
            <button
              key={`${it.kind}-${it.tradeId}`}
              type="button"
              role="menuitem"
              className="chart-menu-item"
              onClick={() => placeLevel(it.kind, it.tradeId)}
            >
              {t('setLevelHere', {
                level: levelLabel(it.kind),
                price: menu.price,
                side: levels.filter((l) => l.kind === 'entry').length > 1 ? ` (${t(`direction.${it.direction}`)})` : '',
              })}
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
