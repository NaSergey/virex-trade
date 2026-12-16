import { mergeHistory, parseHistory, type RoundRecord } from './stats';

// Separate from the authenticated trainer's cache and pending server queue.
export const PUBLIC_HISTORY_KEY = 'virex.public.poker-dealer.history.v1';
export const PUBLIC_LANGUAGE_KEY = 'virex.public.poker-dealer.language';
export const PUBLIC_TIMER_KEY = 'virex.public.poker-dealer.timer';

export type LocalStorage = Pick<Storage, 'getItem' | 'setItem'>;
export function readPublicHistory(storage: LocalStorage): RoundRecord[] {
  return parseHistory(storage.getItem(PUBLIC_HISTORY_KEY));
}
export function savePublicRound(storage: LocalStorage, current: RoundRecord[], round: RoundRecord): RoundRecord[] {
  const history = mergeHistory(current, readPublicHistory(storage), [round]);
  storage.setItem(PUBLIC_HISTORY_KEY, JSON.stringify(history));
  return history;
}
