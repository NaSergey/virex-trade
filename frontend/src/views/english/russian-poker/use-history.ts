'use client';
import { useEffect, useRef, useState } from 'react';
import { apiFetch, resolveApiError } from '@/shared/api/http';
import { PokerHistorySync, type HistorySnapshot, type HistoryConfig } from '../poker-dealer/history-sync';
import { HISTORY_KEY, HISTORY_LIMIT, isRecord, merge, parse, normalizeRussianRecord, type RussianRecord } from './stats';

const URL = '/api/admin/english/russian-poker-rounds';
class HistoryHttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
async function request<T>(options?: RequestInit): Promise<T> {
  const response = await apiFetch(options?.method === 'DELETE' || options?.method === 'POST' ? URL : URL + '/state', { ...options, cache: 'no-store', signal: AbortSignal.timeout(15000) });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false) {
    throw new HistoryHttpError(response.status, 'HTTP ' + response.status + ': ' + resolveApiError(data ?? {}, 'Ошибка сохранения'));
  }
  if (!Number.isSafeInteger(data?.resetAt) || data.resetAt < 0 || (options?.method === 'POST' ? !Array.isArray(data?.ids) : options?.method === 'DELETE' ? false : !Array.isArray(data?.rounds))) {
    throw new Error('Сервер вернул неожиданный формат статистики');
  }
  return data as T;
}
const CONFIG: HistoryConfig<RussianRecord> = { key: HISTORY_KEY, validate: isRecord, parse, recoverCache: true, allowRevision:true, normalize: normalizeRussianRecord, isolateRejected: error => error instanceof HistoryHttpError && [400, 413, 422].includes(error.status), merge: (...lists) => merge(...lists).slice(0, HISTORY_LIMIT) };
const INITIAL: HistorySnapshot<RussianRecord> = { history: [], pending: 0, status: 'loading', storageWarning: false };
export function useRussianHistory(userId: string) {
  const [snapshot, setSnapshot] = useState(INITIAL);
  const engineRef = useRef<PokerHistorySync<RussianRecord> | null>(null);
  useEffect(() => {
    const engine = new PokerHistorySync<RussianRecord>(userId, {
      getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value), removeItem: key => localStorage.removeItem(key),
    }, {
      load: async () => (await request<{ rounds: RussianRecord[]; resetAt: number }>()).rounds,
      loadState: async () => { const state = await request<{ rounds: RussianRecord[]; resetAt: number }>(); return { ...state, serverCount: state.rounds.filter(row => row.mode === 'multiplier' && row.drill).length }; },
      save: rounds => request<{ ids: string[]; resetAt: number }>( { method: 'POST', body: JSON.stringify({ rounds }) }),
      reset: () => request<{ resetAt: number }>({ method: 'DELETE' }),
    }, setSnapshot, CONFIG);
    engineRef.current = engine;
    const refresh = () => { void engine.start(); };
    const frame = requestAnimationFrame(refresh);
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh); window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', visible);
    const interval = window.setInterval(visible, 30000);
    return () => { cancelAnimationFrame(frame); clearInterval(interval); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh); document.removeEventListener('visibilitychange', visible); engine.dispose(); engineRef.current = null; };
  }, [userId]);
  return { ...snapshot, add: (row: RussianRecord) => { void engineRef.current?.start(); engineRef.current?.add(row); }, retry: () => { void engineRef.current?.start(); }, reset: async () => { await engineRef.current?.reset(); } };
}
