'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { ListIndentIncrease, Star } from 'lucide-react';
import { useNonPassiveWheel } from '@/shared/lib/hooks/useNonPassiveWheel';
import { cn } from '@/shared/lib/utils/css';
import { formatPriceGrouped } from '@/shared/lib/utils/format';
import { usePersistentValue } from '@/shared/lib/storage/usePersistentValue';
import { Button } from '@/shared/ui/Button';
import { CoinLogo } from '@/shared/ui/CoinLogo';
import { ErrorNote } from '@/shared/ui/ErrorNote';
import { Input } from '@/shared/ui/Field';
import { watchAdd, watchDefaults, watchRemove, watchShown } from '../lib/watchlist';
import type { LiveSource, Ticker } from '../model/useLiveFeed';

type FavoritesSource = NonNullable<LiveSource['tickers']>;
const coinViews = ['favorites', 'all'] as const;
type CoinView = (typeof coinViews)[number];

const storageValue = (value: string | null) => value;

export interface PickerCoin {
  symbol: string;
  base: string;
  /** Оборот за 24 часа в USDT — есть у монет Bybit; у эфира его нет, и строка без числа. */
  turnover24h?: number;
}

/** Оборот коротко, как у биржи: 5.21B, 864.10M, 12.30K. */
function formatVolume(v: number): string {
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(2)}K`;
  return v.toFixed(0);
}

/**
 * Лицо кнопки выбора монеты: значок списка, логотип и тикер. Отдельно — ради
 * заглушки терминала: она ставит это же лицо невидимым и получает ровно тот
 * же размер (`placeholder` — без запроса картинки).
 */
export function CoinPickerFace({
  symbol,
  base,
  placeholder = false,
}: Omit<PickerCoin, 'turnover24h'> & { placeholder?: boolean }) {
  return (
    <>
      <ListIndentIncrease size={16} className="coin-pick-icon" aria-hidden />
      <CoinLogo base={base} size={20} placeholder={placeholder} />
      <span className="coin-pick-sym">{symbol}</span>
    </>
  );
}

interface CoinMenuProps {
  coins: readonly PickerCoin[];
  value: string;
  error?: Error | null;
  onPick: (symbol: string) => void;
  onClose: () => void;
}

function FavoritesCoinMenu({
  source,
  decimalsOf,
  ...menu
}: CoinMenuProps & { source: FavoritesSource; decimalsOf?: (symbol: string) => number | undefined }) {
  const [view, setView] = useState<CoinView>('all');
  const [saved, setSaved] = usePersistentValue(
    `virex.terminal.watchlist.${source.kind}`,
    storageValue,
    null,
    storageValue,
  );
  const bySymbol = useMemo(() => new Map(menu.coins.map((coin) => [coin.symbol, coin])), [menu.coins]);
  const symbols = useMemo(() => [...bySymbol.keys()], [bySymbol]);
  const favorites = watchShown(saved == null ? watchDefaults(symbols, source.kind) : saved.split(','), symbols);
  const { data } = useQuery({
    queryKey: ['market', 'tickers', source.kind],
    queryFn: source.fetch,
    enabled: view === 'favorites' && favorites.length > 0,
    refetchInterval: 2000,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const tickers = useMemo(() => new Map(data?.map((ticker) => [ticker.symbol, ticker])), [data]);

  return (
    <CoinMenu
      {...menu}
      coins={view === 'favorites' ? favorites.map((symbol) => bySymbol.get(symbol)!) : menu.coins}
      favorites={{
        view,
        setView,
        symbols: new Set(favorites),
        toggle: (symbol) => {
          const list = saved == null ? favorites : saved.split(',').filter(Boolean);
          setSaved((list.includes(symbol) ? watchRemove(list, symbol) : watchAdd(list, symbol)).join(','));
        },
        tickers,
        decimalsOf,
      }}
    />
  );
}

function CoinMenu({
  coins,
  value,
  error,
  onPick,
  onClose,
  favorites,
}: CoinMenuProps & {
  favorites?: {
    view: CoinView;
    setView: (view: CoinView) => void;
    symbols: ReadonlySet<string>;
    toggle: (symbol: string) => void;
    tickers: ReadonlyMap<string, Ticker>;
    decimalsOf?: (symbol: string) => number | undefined;
  };
}) {
  const t = useTranslations('backtest');
  const tt = useTranslations('terminal');
  const [query, setQuery] = useState('');
  const viewId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Колесо над меню прокручивает список, даже если страница длиннее окна.
  const scrollList = useCallback((e: WheelEvent) => {
    const list = listRef.current;
    if (!list) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? list.clientHeight : 1;
    list.scrollTop += e.deltaY * unit;
  }, []);
  useNonPassiveWheel(rootRef, scrollList);
  const q = query.trim().toUpperCase();
  const shown = q ? coins.filter((c) => c.symbol.includes(q)) : coins;
  const showFavorites = favorites?.view === 'favorites';

  const changeView = (view: CoinView) => {
    favorites?.setView(view);
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, view: CoinView) => {
    let next: CoinView;
    switch (e.key) {
      case 'Home': next = 'favorites'; break;
      case 'End': next = 'all'; break;
      case 'ArrowLeft':
      case 'ArrowRight': next = view === 'all' ? 'favorites' : 'all'; break;
      default: return;
    }
    e.preventDefault();
    changeView(next);
    document.getElementById(`${viewId}-${next}`)?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement && shown[0]) {
      e.preventDefault();
      onPick(shown[0].symbol);
    }
  };

  return (
    <div className={cn('coin-menu', favorites && 'coin-menu-favorites')} ref={rootRef} onKeyDown={onKey}>
      <Input
        full
        autoFocus
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          if (listRef.current) listRef.current.scrollTop = 0;
        }}
        placeholder={t('coinSearch')}
        aria-label={t('coinSearch')}
      />
      {favorites && (
        <div className="coin-menu-views" role="tablist" aria-label={t('coin')}>
          {coinViews.map((view) => (
            <Button
              key={view}
              variant="none"
              className="coin-menu-view"
              id={`${viewId}-${view}`}
              role="tab"
              aria-controls={`${viewId}-panel`}
              aria-selected={favorites.view === view}
              tabIndex={favorites.view === view ? 0 : -1}
              onKeyDown={(e) => onTabKey(e, view)}
              onClick={() => changeView(view)}
            >
              {t(`coinViews.${view}`)}
            </Button>
          ))}
        </div>
      )}
      <div
        className="coin-menu-list"
        ref={listRef}
        id={favorites && `${viewId}-panel`}
        role={favorites ? 'tabpanel' : 'group'}
        aria-labelledby={favorites && `${viewId}-${favorites.view}`}
        aria-label={favorites ? undefined : t('coin')}
      >
        {shown.map((coin) => {
          const selected = coin.symbol === value;
          const starred = favorites?.symbols.has(coin.symbol) ?? false;
          const ticker = showFavorites ? favorites?.tickers.get(coin.symbol) : undefined;
          return (
            <div key={coin.symbol} className={cn('coin-menu-item', selected && 'on')}>
              <Button
                variant="none"
                aria-current={selected}
                className="coin-menu-row"
                onClick={() => onPick(coin.symbol)}
              >
                <CoinLogo base={coin.base} size={favorites ? 16 : 18} />
                <span className="coin-menu-symbol">{coin.symbol}</span>
                {showFavorites ? (
                  ticker && (
                    <span className="coin-menu-quote n">
                      <span>{formatPriceGrouped(ticker.last, favorites?.decimalsOf?.(coin.symbol))}</span>
                      <span className={ticker.change24h >= 0 ? 'pos' : 'neg'}>
                        {ticker.change24h > 0 ? '+' : ''}{ticker.change24h.toFixed(2)}%
                      </span>
                    </span>
                  )
                ) : coin.turnover24h != null && coin.turnover24h > 0 && (
                  <span className="coin-menu-vol n">{formatVolume(coin.turnover24h)}</span>
                )}
              </Button>
              {favorites && (
                <Button
                  variant="none"
                  className="coin-menu-star"
                  aria-label={t('coinViews.star', { symbol: coin.symbol })}
                  aria-pressed={starred}
                  onClick={() => favorites.toggle(coin.symbol)}
                >
                  <Star size={13} fill={starred ? 'currentColor' : 'none'} aria-hidden />
                </Button>
              )}
            </div>
          );
        })}
        {error && shown.length === 0 ? (
          <ErrorNote error={error} fallback={tt('coinsUnavailable')} />
        ) : shown.length === 0 && (
          <p className="coin-menu-empty muted">{t(showFavorites && !q ? 'coinViews.empty' : 'coinNotFound')}</p>
        )}
      </div>
    </div>
  );
}

/** Закрыть меню по нажатию мимо узла `root`. */
export function useOutsideClose(open: boolean, root: { current: HTMLElement | null }, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, root, close]);
}

/**
 * Выбор монеты графика — панелька по образцу Bybit: логотип и тикер, по
 * нажатию — список с поиском (`CoinMenu`).
 *
 * Ширина кнопки постоянная (`.coin-pick-btn`): линейка ТФ справа не ездит ни
 * при смене монеты, ни когда список приходит после заглушки.
 */
export function CoinPicker({
  coins,
  value,
  onChange,
  favoritesSource,
  decimalsOf,
  error,
}: {
  coins: readonly PickerCoin[];
  value: string;
  onChange: (symbol: string) => void;
  favoritesSource?: FavoritesSource;
  decimalsOf?: (symbol: string) => number | undefined;
  error?: Error | null;
}) {
  const t = useTranslations('backtest');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useOutsideClose(open, rootRef, close);

  const closeAndFocus = () => {
    close();
    triggerRef.current?.focus();
  };
  const current = coins.find((c) => c.symbol === value);
  const pick = (symbol: string) => {
    closeAndFocus();
    if (symbol !== value) onChange(symbol);
  };

  const menu = { coins, value, error, onPick: pick, onClose: closeAndFocus };

  return (
    <div className="coin-pick" ref={rootRef}>
      <Button
        variant="none"
        className="coin-pick-btn"
        aria-label={t('coin')}
        ref={triggerRef}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <CoinPickerFace symbol={value} base={current?.base ?? value.replace(/USDT$/, '')} />
      </Button>
      {open && (favoritesSource ? (
        <FavoritesCoinMenu {...menu} source={favoritesSource} decimalsOf={decimalsOf} />
      ) : <CoinMenu {...menu} />)}
    </div>
  );
}
