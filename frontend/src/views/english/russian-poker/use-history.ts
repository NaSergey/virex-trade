'use client';
import { useEffect, useRef, useState } from 'react';
import { apiJson } from '@/shared/api/http';
import { PokerHistorySync, type HistorySnapshot, type HistoryConfig } from '../poker-dealer/history-sync';
import { HISTORY_KEY, HISTORY_LIMIT, isRecord, merge, parse, type RussianRecord } from './stats';

const URL = '/api/admin/english/russian-poker-rounds';
const CONFIG: HistoryConfig<RussianRecord> = { key: HISTORY_KEY, validate: isRecord, parse, merge: (...lists) => merge(...lists).slice(0, HISTORY_LIMIT) };
const INITIAL: HistorySnapshot<RussianRecord> = { history: [], pending: 0, status: 'loading', storageWarning: false };
export function useRussianHistory(userId: string) {
  const [snapshot, setSnapshot] = useState(INITIAL);
  const engineRef = useRef<PokerHistorySync<RussianRecord> | null>(null);
  useEffect(() => {
    const engine = new PokerHistorySync<RussianRecord>(userId, {
      getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value), removeItem: key => localStorage.removeItem(key),
    }, {
      load: () => apiJson<RussianRecord[]>(URL),
      save: rounds => apiJson<{ ids: string[] }>(URL, { method: 'POST', body: JSON.stringify({ rounds }) }),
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
  return { ...snapshot, add: (row: RussianRecord) => { void engineRef.current?.start(); engineRef.current?.add(row); }, retry: () => { void engineRef.current?.start(); } };
}
