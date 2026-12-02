'use client';

import { createContext, useCallback, useContext, useEffect, type ReactNode } from 'react';
import { usePersistentValue } from '@/shared/lib/storage/usePersistentValue';
import { TERMINAL_PREFERENCE_KEYS, type TerminalPreferenceKey, type TerminalPreferences } from './terminal-preferences';

const PreferencesContext = createContext<TerminalPreferences>({});
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function readPreferenceCookie(key: TerminalPreferenceKey): string | null {
  const prefix = `${key}=`;
  const value = document.cookie.split('; ').find((item) => item.startsWith(prefix));
  return value == null ? null : value.slice(prefix.length);
}

function writePreferenceCookie(key: TerminalPreferenceKey, value: string | null) {
  document.cookie = `${key}=${encodeURIComponent(value ?? '')}; path=/; max-age=${value == null ? 0 : COOKIE_MAX_AGE}; samesite=lax`;
}

export function TerminalPreferencesProvider({
  initial,
  children,
}: {
  initial: TerminalPreferences;
  children: ReactNode;
}) {
  useEffect(() => {
    // Перенос настроек, сохранённых раньше только в localStorage.
    for (const key of Object.values(TERMINAL_PREFERENCE_KEYS)) {
      const saved = localStorage.getItem(key);
      if (saved != null && saved !== readPreferenceCookie(key)) writePreferenceCookie(key, saved);
    }
  }, [initial]);

  return <PreferencesContext.Provider value={initial}>{children}</PreferencesContext.Provider>;
}

/** Серверный снимок совпадает с кукой, клиентские изменения остаются общими между терминалами. */
export function useTerminalPreference<T extends string | number | null>(
  key: TerminalPreferenceKey,
  decode: (raw: string | null) => T,
  encode: (value: T) => string | null,
): [T, (value: T) => void] {
  const initial = useContext(PreferencesContext)[key];
  const decodeClient = useCallback((raw: string | null) => decode(raw ?? readPreferenceCookie(key)), [decode, key]);
  const [value, setValue] = usePersistentValue(key, decodeClient, decode(initial ?? null), encode);
  const set = useCallback(
    (next: T) => {
      writePreferenceCookie(key, encode(next));
      setValue(next);
    },
    [key, setValue, encode],
  );
  return [value, set];
}
