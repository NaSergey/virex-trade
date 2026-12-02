import { DRAWING_COLORS, DRAWING_KINDS, TEXT_MAX, ZONE_PRESETS, hasExactPrice, type DPoint, type Drawing } from './types';
import { storedPoints } from './geometry';

/**
 * Хранение рисунков сессии — единственное место, которое знает про localStorage.
 * Переезд на сервер (см. спек `2026-09-14-chart-drawings-design.md`) переписывает
 * этот модуль и хук `useSessionDrawings`, слой рисунков и панель не меняются.
 */

const PREFIX = 'virex:drawings:backtest:';
const VERSION = 1;

export type DrawingStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

/** Пользователь в ключе: на одном браузере бывают разные учётки (демо и своя), и чистка
    сирот по списку сессий одной не должна стирать рисунки другой. */
export const drawingsKey = (userId: string, sessionId: string) => `${PREFIX}${userId}:${sessionId}`;

/**
 * Чьи рисунки — сессии и монеты. Рисунки BTC — под ключом самой сессии (так они
 * лежали до монет эфира), остальных монет — с монетой после двоеточия.
 */
export const drawingScope = (sessionId: string, symbol: string, defaultSymbol: string) =>
  symbol === defaultSymbol ? sessionId : `${sessionId}:${symbol}`;

/** Число точек нового вида — то, что ставит его постановка (`storedPoints`). */
const pointsFit = (d: Drawing): boolean => {
  const need = storedPoints(d.kind);
  return need == null || (d.points.length >= need.min && d.points.length <= need.max);
};

const isPoint = (v: unknown): v is DPoint =>
  !!v && typeof v === 'object' && Number.isFinite((v as DPoint).t) && Number.isFinite((v as DPoint).p);

function isDrawing(v: unknown): v is Drawing {
  if (!v || typeof v !== 'object') return false;
  const d = v as Drawing;
  return (
    typeof d.id === 'string' &&
    DRAWING_KINDS.includes(d.kind) &&
    DRAWING_COLORS.includes(d.color) &&
    (d.width === 1 || d.width === 2 || d.width === 3) &&
    Array.isArray(d.points) &&
    d.points.length > 0 &&
    d.points.every(isPoint) &&
    (d.text === undefined || (typeof d.text === 'string' && d.text.length <= TEXT_MAX)) &&
    (d.locked === undefined || typeof d.locked === 'boolean') &&
    (d.zone === undefined || (d.kind === 'rect' && Object.hasOwn(ZONE_PRESETS, d.zone))) &&
    (d.kind !== 'channel' || d.points.length === 3) &&
    pointsFit(d)
  );
}

/** Битая или чужая запись не роняет график: плохие фигуры отбрасываются поштучно. */
export function parseDrawings(raw: string | null): Drawing[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as { v?: number; drawings?: unknown };
    if (data?.v !== VERSION || !Array.isArray(data.drawings)) return [];
    return data.drawings.filter(isDrawing);
  } catch {
    return [];
  }
}

/** Точные уровни сохраняются без округления; у свободных фигур достаточно восьми значащих цифр. */
export function serializeDrawings(drawings: Drawing[]): string {
  return JSON.stringify({
    v: VERSION,
    drawings: drawings.map((d) => ({
      ...d,
      points: d.points.map((q) => ({ t: Math.round(q.t), p: hasExactPrice(d.kind) ? q.p : Number(q.p.toPrecision(8)) })),
    })),
  });
}

/** `false` — не хватило места (QuotaExceededError): вызывающий показывает ошибку. */
export function saveDrawings(storage: DrawingStorage, userId: string, sessionId: string, drawings: Drawing[]): boolean {
  try {
    if (drawings.length === 0) storage.removeItem(drawingsKey(userId, sessionId));
    else storage.setItem(drawingsKey(userId, sessionId), serializeDrawings(drawings));
    return true;
  } catch {
    return false;
  }
}

/**
 * «Сессия» рисунков биржевого терминала. Настоящей сессии у него нет — график
 * один и живёт, пока подключена биржа, — поэтому чистка сирот его не трогает.
 */
export const EXCHANGE_DRAWINGS = 'exchange';

/**
 * Удаляет рисунки сессий, которых больше нет: иначе удалённые копятся и съедают лимит.
 *
 * Судит по сессии, а не по ключу целиком: у монеты эфира ключ — «сессия:монета»
 * (см. `useDrawingTools` в терминале), и сверка всего ключа со списком сессий
 * стирала рисунки всех монет, кроме BTC, при каждом открытии списка бектеста.
 */
export function pruneDrawings(storage: DrawingStorage, userId: string, keepIds: ReadonlySet<string>): void {
  const own = `${PREFIX}${userId}:`;
  const stale: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(own)) continue;
    const session = key.slice(own.length).split(':')[0];
    if (session !== EXCHANGE_DRAWINGS && !keepIds.has(session)) stale.push(key);
  }
  stale.forEach((key) => storage.removeItem(key));
}
