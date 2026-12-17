import { drillPerfect, type DrillAttempt } from './multiplier-model';
import type { Mode, Weakness } from './model';
export type RussianRecord = { id: string; date: number; durationMs: number; mode: Mode | 'simulation' | 'multiplier'; drill?: DrillAttempt; focus?: Weakness; dealerCorrect: boolean; boxes: { hand?: boolean; outcome: boolean; payout: boolean; double?: boolean }[]; simulation?: {errors:{phase:string;kind:string;message:string;box?:number}[];errorCount:number;actions:number} };
const MODES = ['basic', 'advanced', 'weak','simulation','multiplier'];
const FOCUS = ['dealer', 'hand', 'outcome', 'payout', 'double'];
export const HISTORY_LIMIT = 2000;
export const HISTORY_KEY = 'virex.english.russian-poker.history.v1';
export function isRecord(value: unknown): value is RussianRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<RussianRecord>;
  return typeof r.id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(r.id) && Number.isSafeInteger(r.date) && r.date! >= 0 && r.date! <= 8640000000000000
    && Number.isSafeInteger(r.durationMs) && r.durationMs! >= 0 && typeof r.dealerCorrect === 'boolean' && MODES.includes(r.mode ?? '')
    && (r.focus === undefined || FOCUS.includes(r.focus)) && Array.isArray(r.boxes) && r.boxes.length >= 1 && r.boxes.length <= 4
    && (r.mode !== 'simulation' || validSimulation(r.simulation)) && (r.mode !== 'multiplier' || validDrill(r.drill)) && r.boxes.every(b => !!b && (b.hand === undefined || typeof b.hand === 'boolean') && typeof b.outcome === 'boolean' && typeof b.payout === 'boolean' && (b.double === undefined || typeof b.double === 'boolean'));
}
function validSimulation(v: unknown): boolean {if(!v||typeof v!=='object')return false;const x=v as NonNullable<RussianRecord['simulation']>;return Number.isSafeInteger(x.errorCount)&&x.errorCount>=0&&Number.isSafeInteger(x.actions)&&x.actions>=0&&Array.isArray(x.errors)&&x.errors.length<=200&&x.errors.every(e=>!!e&&typeof e.phase==='string'&&typeof e.kind==='string'&&typeof e.message==='string'&&e.message.length<=500&& (e.box===undefined||Number.isInteger(e.box)&&e.box>=1&&e.box<=3));}
function validDrill(v:unknown):boolean {if(!v||typeof v!=='object')return false;const d=v as DrillAttempt;return ['normal','traps'].includes(d.style)&&['bet','bonus'].includes(d.kind)&&[d.expected,d.answer,...(d.trap?[d.trap]:[])].every(x=>typeof x==='string'&&/^[a-zA-Z0-9-]{1,40}$/.test(x))&&[d.coefficient,d.enteredCoefficient,d.profit,d.enteredProfit,...(d.stake===undefined?[]:[d.stake])].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=9999999)&&(d.bonusMode===undefined||['full','reduced','exchange'].includes(d.bonusMode))&&(d.bonus===undefined||(d.kind==='bet'&&validBonus(d.bonus)))&&(d.combined===undefined||(d.combined===true&&d.kind==='bet'&&!!d.bonus&&d.bonus.stake>0));}
function validBonus(v:unknown):boolean{
 if(!v||typeof v!=='object')return false;
 const b=v as NonNullable<DrillAttempt['bonus']>;
 return [0,5,10].includes(b.stake)&&['none','full','reduced','exchange'].includes(b.mode)&&
 [b.coefficient,b.profit,b.enteredProfit,...(b.enteredCoefficient===undefined?[]:[b.enteredCoefficient])].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=9999999)&&b.profit===b.stake*b.coefficient&&
 (b.stake===0?b.mode==='none'&&b.coefficient===0&&b.enteredProfit===0&&(b.enteredCoefficient===undefined||b.enteredCoefficient===0):b.mode!=='none'&&(b.mode!=='exchange'||b.coefficient===0));
}
export function parse(raw: string | null): RussianRecord[] {
  try { const data: unknown = JSON.parse(raw ?? '[]'); return Array.isArray(data) ? data.filter(isRecord) : []; } catch { return []; }
}
export function merge(...lists: RussianRecord[][]): RussianRecord[] {
  const map = new Map<string, RussianRecord>();
  for (const list of lists) for (const row of list) map.set(row.id, row);
  return [...map.values()].sort((a, b) => b.date - a.date);
}
export function perfect(row: RussianRecord) { return (row.drill?drillPerfect(row.drill):true) && (!row.simulation || row.simulation.errorCount===0) && row.dealerCorrect && row.boxes.every(b => b.hand !== false && b.outcome && b.payout && b.double !== false); }
export const skillLabels: Record<Weakness, string> = { dealer: 'Квалификация дилера', hand: 'Комбинации', outcome: 'Исход бокса', payout: 'Расчёт выплат', double: 'Вторая комбинация' };
export function summarize(history: RussianRecord[]) {
  history=history.filter(r=>r.mode!=='multiplier');
  const rows = (Object.keys(skillLabels) as Weakness[]).map(kind => ({ kind, total: 0, correct: 0 }));
  function add(kind: Weakness, correct: boolean) { const row = rows.find(r => r.kind === kind)!; row.total++; if (correct) row.correct++; }
  for (const r of history) { add('dealer', r.dealerCorrect); for (const b of r.boxes) {
    if (b.hand !== undefined) add('hand', b.hand); add('outcome', b.outcome); add('payout', b.payout); if (b.double !== undefined) add('double', b.double);
  } }
  const weaknesses = rows.filter(r => r.correct < r.total).sort((a, b) => (b.total - b.correct) / Math.sqrt(b.total) - (a.total - a.correct) / Math.sqrt(a.total));
  const times = history.map(r => r.durationMs).sort((a, b) => a - b);
  return { rows, weaknesses, perfect: history.filter(perfect).length, count: history.length, typical: times.length ? times[Math.floor(times.length / 2)] : null };
}
export function timeLabel(ms: number | null) {
  if (ms === null) return '—';
  const sec = Math.round(ms / 1000); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
