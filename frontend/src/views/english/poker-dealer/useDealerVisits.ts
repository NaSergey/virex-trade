'use client';
import { useEffect, useState } from 'react';
const key = 'dealer.analytics.v1';
type Game = 'holdem' | 'russian';
export function countRound(game: Game, ok: boolean) {
  window.dispatchEvent(
    new CustomEvent('dealer:round', { detail: { game, ok } }),
  );
}

function track(visitor: string, access: (allowed: boolean) => void) {
  let active = true, sequence = 0, discarded = false;
  const fresh = () => ({
    visitor,
    id: crypto.randomUUID(),
    seconds: 0,
    holdem: 0,
    holdemOk: 0,
    russian: 0,
    russianOk: 0,
  });
  let data = fresh(),
    visible = false,
    last = Date.now(),
    ms = 0;
  function send() {
    if (discarded) return;
    const request = ++sequence;
    data.seconds = Math.floor(ms / 1000);
    void fetch('/api/dealer-visits', {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then(async response => {
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!active || request !== sequence) return;
      discarded = result.reset === true;
      access(result.chips === true);
    }).catch(() => {
      if (active && request === sequence) access(false);
    });
  }
  function tick(show: boolean) {
    const now = Date.now(),
      gap = Math.max(0, now - last);
    if (show && (gap >= 1800000 || ms >= 86300000)) {
      discarded = false;
      data = fresh();
      ms = 0;
    } else if (visible) ms += Math.min(gap, 30000);
    if (visible || show) send();
    visible = show;
    last = now;
  }
  const sync = () => tick(!document.hidden);
  const hide = () => tick(false);
  const round = (event: Event) => {
    const { game, ok } = (event as CustomEvent<{ game: Game; ok: boolean }>)
      .detail;
    if (!visible || (game !== 'holdem' && game !== 'russian')) return;
    if (discarded) {
      discarded = false;
      data = fresh();
      ms = 0;
    }
    data[game]++;
    if (ok) data[game === 'holdem' ? 'holdemOk' : 'russianOk']++;
  };
  const start = setTimeout(sync, 0);
  const timer = setInterval(() => {
    if (visible) sync();
  }, 20000);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', sync);
  window.addEventListener('pagehide', hide);
  window.addEventListener('dealer:round', round);
  return () => {
    active = false;
    clearTimeout(start);
    clearInterval(timer);
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('pageshow', sync);
    window.removeEventListener('pagehide', hide);
    window.removeEventListener('dealer:round', round);
    if (visible) hide();
  };
}

export function useDealerVisits() {
  const [chips, setChips] = useState(false);
  useEffect(() => {
    if (typeof crypto.randomUUID !== 'function') return;
    const visitor = crypto.randomUUID();
    try {
      const saved = localStorage.getItem(key);
      if (saved === 'no') return;
      if (
        saved &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          saved,
        )
      ) {
        return track(saved, setChips);
      }
      localStorage.setItem(key, visitor);
    } catch {
      // Storage unavailable: use an ID for this page load only.
    }
    return track(visitor, setChips);
  }, []);
  return chips;
}
