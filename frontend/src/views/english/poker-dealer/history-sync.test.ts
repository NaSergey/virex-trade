import { describe, expect, it } from 'vitest';
import { PokerHistorySync, type HistorySnapshot, type HistoryConfig } from './history-sync';
import { HISTORY_KEY, isRoundRecord, mergeHistory, parseHistory, type RoundRecord } from './stats';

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

it('isolates rejected records without blocking later answers or deleting the rejected answer', async () => {
  const local=storage(), remote=server();
  const config: HistoryConfig<RoundRecord> = {key:HISTORY_KEY, validate:isRoundRecord, parse:parseHistory, merge:mergeHistory, isolateRejected:e=>e instanceof Error && e.message==='HTTP 400'};
  const key=HISTORY_KEY+':pending:owner';
  local.setItem(key,JSON.stringify([round(1),round(2),round(3)]));
  let reject=true;
  let snapshot!:HistorySnapshot;
  const api={load:remote.api.load,save:async(rows:RoundRecord[])=>{
    if(reject&&rows.some(r=>r.id==='round-2'))throw Error('HTTP 400');
    return remote.api.save(rows);
  }};
  const engine=new PokerHistorySync('owner',local,api,s=>{snapshot=s;},config);
  await engine.start();
  expect([...remote.rows.keys()]).toEqual(['round-1','round-3']);
  expect(snapshot.pending).toBe(1);
  expect(snapshot.history).toHaveLength(3);
  expect(snapshot.error).toContain('HTTP 400');
  expect(JSON.parse(local.getItem(key)!)).toEqual([round(2)]);
  reject=false;
  await engine.sync();
  expect(snapshot.pending).toBe(0);
  expect(snapshot.status).toBe('synced');
  expect(snapshot.error).toBeUndefined();
  expect(remote.rows.size).toBe(3);
});
it('keeps acknowledged records in cache if a subsequent server read fails', async()=>{
  const local=storage(), remote=server();
  let snapshot!:HistorySnapshot;
  const engine=new PokerHistorySync('owner',local,{load:async()=>{throw Error('HTTP 500');},save:remote.api.save},s=>{snapshot=s;});
  await engine.start();
  engine.add(round(1)); await engine.sync();
  expect(snapshot.error).toBe('HTTP 500');
  expect(JSON.parse(local.getItem(HISTORY_KEY+':cache:owner')!)).toEqual([round(1)]);
  expect(snapshot.pending).toBe(0);
});

it('recovers a local cached answer missing from account history', async()=>{
 const local=storage(),remote=server();
 local.setItem(HISTORY_KEY+':cache:owner',JSON.stringify([round(1),round(2)]));
 remote.rows.set('round-2',round(2));
 let snapshot!:HistorySnapshot;
 const config:HistoryConfig<RoundRecord>={key:HISTORY_KEY,validate:isRoundRecord,parse:parseHistory,merge:mergeHistory,recoverCache:true};
 const engine=new PokerHistorySync('owner',local,remote.api,s=>{snapshot=s;},config);
 await engine.start();
 expect(remote.rows.size).toBe(2);expect(snapshot.pending).toBe(0);expect(snapshot.status).toBe('synced');
 expect(remote.batches).toEqual([['round-1']]);
});

it('pulls server history even when uploading local data fails',async()=>{
 const local=storage(),remote=server(); remote.rows.set('round-2',round(2));
 local.setItem(HISTORY_KEY+':pending:owner',JSON.stringify([round(1)]));
 let snapshot!:HistorySnapshot;
 const engine=new PokerHistorySync('owner',local,{load:remote.api.load,loadState:async()=>({rounds:await remote.api.load(),resetAt:0}),save:async()=>{throw Error('HTTP 500');}},s=>snapshot=s);
 await engine.start();
 expect(snapshot.history.map(r=>r.id)).toEqual(['round-2','round-1']);
 expect(snapshot.serverCount).toBe(1);expect(snapshot.pending).toBe(1);expect(snapshot.status).toBe('offline');
});
it('merges histories across devices and respects account reset',async()=>{
 const remote=server(),local=storage(),other=storage();
 let resetAt=0;let snap!:HistorySnapshot,otherSnap!:HistorySnapshot;
 const api={...remote.api,loadState:async()=>({rounds:[...remote.rows.values()].filter(r=>r.date>resetAt),resetAt}),reset:async()=>{resetAt=3000;remote.rows.clear();return {resetAt};},save:async(rows:RoundRecord[])=>{await remote.api.save(rows.filter(r=>r.date>resetAt));return{ids:rows.map(r=>r.id),resetAt};}};
 const config:HistoryConfig<RoundRecord>={key:HISTORY_KEY,validate:isRoundRecord,parse:parseHistory,merge:mergeHistory,recoverCache:true};
 const a=new PokerHistorySync('owner',local,api,s=>snap=s,config),b=new PokerHistorySync('owner',other,api,s=>otherSnap=s,config);
 await a.start();await b.start();a.add(round(1));await a.sync();b.add(round(2));await b.sync();await a.sync();
 expect(snap.history).toHaveLength(2);expect(otherSnap.history).toHaveLength(2);
 await a.reset();await b.sync();expect(snap.history).toHaveLength(0);expect(otherSnap.history).toHaveLength(0);
 expect(otherSnap.resetAt).toBe(3000);b.add(round(4));await b.sync();await a.sync();
 expect(snap.history).toEqual([round(4)]);expect(remote.rows.size).toBe(1);
});

it('still uploads local results when server read is temporarily unavailable',async()=>{
 const local=storage(),remote=server();local.setItem(HISTORY_KEY+':pending:owner',JSON.stringify([round(1)]));
 let snapshot!:HistorySnapshot;
 const engine=new PokerHistorySync('owner',local,{load:remote.api.load,loadState:async()=>{throw Error('HTTP 500');},save:remote.api.save},s=>snapshot=s);
 await engine.start();
 expect(remote.rows.size).toBe(1);expect(snapshot.pending).toBe(0);expect(snapshot.error).toBe('HTTP 500');
});
