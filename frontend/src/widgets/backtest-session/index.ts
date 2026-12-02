/**
 * Терминал: график, панель ордера, позиции, ордера, рисование и итог.
 *
 * Живёт в `widgets/`, а не в `views/backtest/`, потому что нужен нескольким
 * страницам — бектесту, турниру и биржевому терминалу. Экран один на все три
 * (`Terminal`): ему подставляют счёт в форме сессии и набор действий, а
 * исполняет ли их наш движок или биржа, он не знает.
 *
 * Бектест и турнир берут `SessionScreen` — он сам грузит сессию и отдаёт её
 * терминалу с действиями нашего сервера. Биржевой терминал собирает снимок
 * счёта и действия биржи сам и рендерит тот же `Terminal`.
 */
export { SessionScreen, Terminal, type TerminalProps } from './components/SessionScreen';
export { ReplayChart, type Level, type LevelKind, type Marker } from './components/ReplayChart';
export { DrawingStyleBar } from './components/drawings/DrawingStyleBar';
export { DrawingToolbar } from './components/drawings/DrawingToolbar';
export { useDrawingTools } from './model/useDrawingTools';
export type { ChartRange } from './lib/ranges';
export { SummaryCells } from './components/SummaryCells';
export { TerminalSkeleton } from './components/TerminalSkeleton';
export {
  backtestSessionQuery,
  backtestSessionsQuery,
  liveSymbolsQuery,
  useBacktestSessions,
  useBacktestStats,
  useCreateSession,
  useDeleteSession,
  useLiveSymbols,
} from './api/hooks';
export { TerminalPreferencesProvider } from './model/TerminalPreferences';
export { TERMINAL_PREFERENCE_KEYS, type TerminalPreferences } from './model/terminal-preferences';
export { readLiveSymbol } from './model/useLiveSymbol';
export { prefetchLiveFeed } from './model/useLiveFeed';
export {
  DEFAULT_SYMBOL,
  coinBase,
  type BacktestCloseOrder,
  type BacktestEntryOrder,
  type BacktestTrade,
  type DataSource,
  type Direction,
  type LiveSymbol,
  type SessionDetail,
  type SessionListItem,
  type StatsSource,
} from './api/types';
export type { TerminalAction, TerminalActions } from './model/actions';
export type { LiveSource, Ticker } from './model/useLiveFeed';
export { fromApi, type ApiCandle } from './lib/candles';
export { belowMinOrder, floorToLot } from './lib/money';
export { trailStop } from './lib/fills';
export { terminalIntl, timeLabelFormats } from './lib/time-labels';
export { EXCHANGE_DRAWINGS, pruneDrawings } from './lib/drawings/store';
export type { TerminalSound } from './lib/sounds';
