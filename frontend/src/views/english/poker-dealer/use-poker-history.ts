'use client';

import { useEffect, useRef, useState } from 'react';
import { apiJson } from '@/shared/api/http';
import { PokerHistorySync, type HistorySnapshot } from './history-sync';
import { type RoundRecord } from './stats';

const URL = '/api/admin/english/poker-rounds';
const INITIAL: HistorySnapshot = { history: [], pending: 0, status: 'loading', storageWarning: false };

export function usePokerHistory(userId: string) {
  const [snapshot, setSnapshot] = useState<HistorySnapshot>(INITIAL);
  const historyRef = useRef<RoundRecord[]>([]);
  const engineRef = useRef<PokerHistorySync | null>(null);

  useEffect(() => {
    const engine = new PokerHistorySync(userId, {
      getItem: key => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
      removeItem: key => localStorage.removeItem(key),
    }, {
      load: () => apiJson<RoundRecord[]>(URL),
      save: rounds => apiJson<{ ids: string[] }>(URL, { method: 'POST', body: JSON.stringify({ rounds }) }),
    }, next => {
      historyRef.current = next.history;
      setSnapshot(next);
    });
    engineRef.current = engine;
    const start = requestAnimationFrame(() => { void engine.start(); });
    const refresh = () => { void engine.start(); };
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', visible);
    const interval = window.setInterval(visible, 30_000);
    return () => {
      cancelAnimationFrame(start);
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', visible);
      engine.dispose();
      engineRef.current = null;
    };
  }, [userId]);

  function addRound(record: RoundRecord) {
    const engine = engineRef.current;
    if (!engine) return;
    void engine.start();
    engine.add(record);
  }
  function retry() { void engineRef.current?.start(); }

  return { ...snapshot, historyRef, addRound, retry };
}
