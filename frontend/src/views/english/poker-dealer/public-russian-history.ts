import { HISTORY_LIMIT, merge, parse, type RussianRecord } from '../russian-poker/stats';
import type { LocalStorage } from './public-history';

// Public BET/BONUS multiplier trainer only. Never use admin history keys.
export const PUBLIC_RUSSIAN_HISTORY_KEY = 'virex.public.russian-poker.multiplier.history.v1';
const multipliers=(rows:RussianRecord[])=>rows.filter(row=>row.mode==='multiplier'&&!!row.drill).slice(0,HISTORY_LIMIT);
export function readPublicRussianHistory(storage:LocalStorage):RussianRecord[] {
 return multipliers(merge(parse(storage.getItem(PUBLIC_RUSSIAN_HISTORY_KEY))));
}
export function savePublicRussianRound(storage:LocalStorage,current:RussianRecord[],record:RussianRecord):RussianRecord[] {
 const history=multipliers(merge(current,readPublicRussianHistory(storage),[record]));
 storage.setItem(PUBLIC_RUSSIAN_HISTORY_KEY,JSON.stringify(history));
 return history;
}
