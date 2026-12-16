import { describe, expect, it } from 'vitest';
import { rankPlayers, settle, type Deal } from './model';
import { HISTORY_KEY, isPerfect, recordRound } from './stats';
import { PUBLIC_HISTORY_KEY, readPublicHistory, savePublicRound } from './public-history';

describe('public dealer history', () => {
  it('persists a three-way tie only in the public storage, without duplicate rounds', () => {
    const deal: Deal = {board: ['6c','6d','3s','3d','Ah'], button: 3, players: [
      {id:1, cards:['Qd','Jd'], bet:585}, {id:2, cards:['2d','7h'], bet:585}, {id:3, cards:['5s','Tc'], bet:585},
    ]};
    const ranked = rankPlayers(deal), pots = settle(deal,ranked);
    const record = recordRound('test', 100, 20, ranked, pots, {1:'twoPair',2:'twoPair',3:'twoPair'}, {0:[3,1,2]}, true);
    expect(isPerfect(record)).toBe(true);
    const data = new Map([[HISTORY_KEY, 'admin-only']]);
    const storage = {getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => {data.set(key,value);}};
    expect(savePublicRound(storage, [], record)).toEqual([record]);
    expect(savePublicRound(storage, [], record)).toEqual([record]);
    expect(readPublicHistory(storage)).toEqual([record]);
    expect(data.has(PUBLIC_HISTORY_KEY)).toBe(true);
    expect(data.get(HISTORY_KEY)).toBe('admin-only');
  });
  it('handles corrupt history', () => {
    expect(readPublicHistory({ getItem: () => '{', setItem() {} })).toEqual([]);
  });
});
