import { describe, expect, it } from 'vitest';
import { PokerHistorySync, type HistorySnapshot } from './history-sync';
import { HISTORY_KEY, type RoundRecord } from './stats';

const round = (n: number): RoundRecord => ({
  id: 'round-' + n, date: n * 1000, durationMs: 1000, bankCorrect: true,
  hands: [{ actual: 'pair', selected: 'pair' }, { actual: 'straight', selected: 'straight' }, { actual: 'high', selected: 'high' }],
  pots: [{ correct: true, split: false, missed: 0, extra: 0 }],
});
function storage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
}
function server() {
  const rows = new Map<string, RoundRecord>();
  let online = true;
  const batches: string[][] = [];
  return {
    rows, batches, setOnline: (value: boolean) => { online = value; },
    api: {
      load: async () => { if (!online) throw Error('offline'); return [...rows.values()]; },
      save: async (records: RoundRecord[]) => {
        if (!online) throw Error('offline');
        batches.push(records.map(r => r.id));
        records.forEach(r => { if (!rows.has(r.id)) rows.set(r.id, r); });
        return { ids: records.map(r => r.id) };
      },
    },
  };
}

describe('poker history database sync', () => {
  it('imports previous device history in bounded batches, merging without duplicates', async () => {
    const local = storage(), remote = server();
    const legacy = Array.from({length: 61}, (_, i) => round(i + 1));
    local.setItem(HISTORY_KEY, JSON.stringify(legacy));
    remote.rows.set('round-1', round(1));
    remote.rows.set('round-100', round(100));
    let snapshot!: HistorySnapshot;
    const sync = new PokerHistorySync('owner', local, remote.api, state => { snapshot = state; });
    await sync.start();
    expect(remote.rows.size).toBe(62);
    expect(remote.batches.map(b => b.length)).toEqual([25, 25, 11]);
    expect(snapshot.history[0].id).toBe('round-100');
    expect(snapshot.pending).toBe(0); expect(snapshot.status).toBe('synced');
    expect(local.getItem(HISTORY_KEY)).toBeNull();
    expect(local.getItem(HISTORY_KEY + ':pending:owner')).toBeNull();
    await sync.sync(); expect(remote.batches).toHaveLength(3);
  });
  it('keeps unsent rounds across reload while offline and retries when connected', async () => {
    const local = storage(), remote = server();
    remote.setOnline(false);
    local.setItem(HISTORY_KEY, JSON.stringify([round(1)]));
    let snapshot!: HistorySnapshot;
    let sync = new PokerHistorySync('owner', local, remote.api, state => { snapshot = state; });
    await sync.start();
    sync.add(round(2)); await sync.sync();
    expect(snapshot.status).toBe('offline');
    expect(snapshot.pending).toBe(2);
    sync.dispose();
    sync = new PokerHistorySync('owner', local, remote.api, state => { snapshot = state; });
    await sync.start(); expect(snapshot.history).toHaveLength(2);
    remote.setOnline(true);
    await sync.sync();
    expect(snapshot.pending).toBe(0);
    expect(snapshot.status).toBe('synced');
    expect(remote.rows.size).toBe(2);
  });
  it('does not remove unacknowledged rounds and does not mix local accounts', async () => {
    const local = storage(), remote = server();
    let snapshot!: HistorySnapshot;
    const sync = new PokerHistorySync('one', local, { load: remote.api.load, save: async () => ({ ids: [] }) }, state => { snapshot = state; });
    await sync.start();
    sync.add(round(1)); await sync.sync();
    expect(snapshot.pending).toBe(1); expect(snapshot.status).toBe('offline');
    const other = new PokerHistorySync('two', local, remote.api, state => { snapshot = state; });
    await other.start();
    expect(snapshot.pending).toBe(0); expect(snapshot.history).toEqual([]);
    expect(remote.rows.size).toBe(0);
  });
  it('loads server history on another device with empty storage', async () => {
    const remote = server();
    remote.rows.set('round-5', round(5));
    let snapshot!: HistorySnapshot;
    const sync = new PokerHistorySync('owner', storage(), remote.api, state => { snapshot = state; });
    await sync.start();
    expect(snapshot.history).toEqual([round(5)]);
    expect(snapshot.status).toBe('synced');
    expect(remote.batches).toEqual([]);
  });
  it('keeps uploading batches when storage writes fail instead of resending the first batch forever', async () => {
    const local = storage(), remote = server();
    local.setItem(HISTORY_KEY + ':pending:owner', JSON.stringify(Array.from({ length: 60 }, (_, i) => round(i + 1))));
    const blocked = { ...local, setItem: () => { throw Error('blocked'); }, removeItem: () => { throw Error('blocked'); } };
    let snapshot!: HistorySnapshot;
    const sync = new PokerHistorySync('owner', blocked, remote.api, state => { snapshot = state; });
    await sync.start();
    expect(snapshot.status).toBe('synced');
    expect(remote.batches.map(b => b.length)).toEqual([25, 25, 10]);
    expect(remote.rows.size).toBe(60);
  });
  it('keeps rounds added while a save is in flight', async () => {
    const local = storage(), remote = server();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let snapshot!: HistorySnapshot;
    const sync = new PokerHistorySync('owner', local, {
      load: remote.api.load, save: async rows => { await gate; return remote.api.save(rows); }
    }, state => { snapshot = state; });
    await sync.start();
    sync.add(round(1)); sync.add(round(2)); release();
    await sync.sync();
    expect(remote.rows.size).toBe(2);
    expect(snapshot.pending).toBe(0); expect(snapshot.history).toHaveLength(2);
  });
});
