import { drillPerfect, drillBonusCorrect, drillBonusCoefficientCorrect, type DrillAttempt } from './multiplier-model';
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
function validDrill(v:unknown):boolean {if(!v||typeof v!=='object')return false;const d=v as DrillAttempt;return (d.cards===undefined||(Array.isArray(d.cards)&&[5,6].includes(d.cards.length)&&new Set(d.cards).size===d.cards.length&&d.cards.every(c=>typeof c==='string'&&/^[2-9TJQKA][shdc]$/.test(c))))&&(d.replayed===undefined||d.replayed===true)&&['normal','traps'].includes(d.style)&&['bet','bonus'].includes(d.kind)&&[d.expected,d.answer,...(d.trap?[d.trap]:[])].every(x=>typeof x==='string'&&/^[a-zA-Z0-9-]{1,40}$/.test(x))&&[d.coefficient,d.enteredCoefficient,d.profit,d.enteredProfit,...(d.stake===undefined?[]:[d.stake])].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=9999999)&&(d.bonusMode===undefined||['full','reduced','exchange'].includes(d.bonusMode))&&(d.bonus===undefined||(d.kind==='bet'&&validBonus(d.bonus)))&&(d.combined===undefined||(d.combined===true&&d.kind==='bet'&&!!d.bonus&&d.bonus.stake>0));}
function validBonus(v:unknown):boolean{
 if(!v||typeof v!=='object')return false;
 const b=v as NonNullable<DrillAttempt['bonus']>;
 return Number.isInteger(b.stake)&&b.stake>=0&&b.stake<=95&&b.stake%5===0&&['none','full','reduced','exchange'].includes(b.mode)&&
 [b.coefficient,b.profit,b.enteredProfit,...(b.enteredCoefficient===undefined?[]:[b.enteredCoefficient])].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=9999999)&&b.profit===b.stake*b.coefficient&&
 (b.stake===0?b.mode==='none'&&b.coefficient===0&&b.enteredProfit===0&&(b.enteredCoefficient===undefined||b.enteredCoefficient===0):b.mode!=='none'&&(b.mode!=='exchange'||b.coefficient===0));
}
export function normalizeRussianRecord(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const record = value as RussianRecord;
  if (record.mode !== 'multiplier' || !record.drill || typeof record.drill !== 'object') return value;
  const d = record.drill;
  const b = d.bonus;
  // Older builds allowed editing BONUS even when no side stake was present.
  // None of those numbers represented an applicable question.
  const bonus = b && b.stake === 0 && b.mode === 'none' && b.coefficient === 0 && b.profit === 0
    ? {...b, enteredProfit:0, ...(b.enteredCoefficient === undefined ? {} : {enteredCoefficient:0})} : b;
  return {...record, drill:{...d, answer:d.answer === '' ? 'unanswered' : d.answer, ...(bonus ? {bonus} : {})}};
}
export function parse(raw: string | null): RussianRecord[] {
  try { const data: unknown = JSON.parse(raw ?? '[]'); return Array.isArray(data) ? data.map(normalizeRussianRecord).filter(isRecord) : []; } catch { return []; }
}
export function merge(...lists: RussianRecord[][]): RussianRecord[] {
  const map = new Map<string, RussianRecord>();
  for (const list of lists) for (const row of list) { const old=map.get(row.id); if(!old||old.date<=row.date)map.set(row.id,row); }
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

export type SkillStat = { label: string; total: number; errors: number };
export function multiplierWeaknesses(attempts: readonly DrillAttempt[]) {
  const skills = new Map<string, SkillStat>();
  const groups = {
    hands: new Map<string, SkillStat>(),
    betFactors: new Map<string, SkillStat>(),
    betStakes: new Map<string, SkillStat>(),
    betExamples: new Map<string, SkillStat>(),
    bonusFactors: new Map<string, SkillStat>(),
    bonusExamples: new Map<string, SkillStat>(),
  };
  function add(map: Map<string, SkillStat>, label: string, correct: boolean | undefined) {
    if (correct === undefined) return;
    const row = map.get(label) ?? { label, total: 0, errors: 0 };
    row.total++; if (!correct) row.errors++;
    map.set(label, row);
  }
  for (const d of attempts) {
    const hand = d.expected === d.answer;
    add(skills, 'Распознавание комбинаций', hand);
    add(groups.hands, d.expected, hand);
    if (d.kind === 'bet') {
      const factor = d.coefficient === d.enteredCoefficient, payout = d.profit === d.enteredProfit;
      const stake = d.stake ?? (d.coefficient ? d.profit / d.coefficient : undefined);
      add(skills, 'Коэффициент BET', factor);
      add(skills, 'Выплата BET', payout);
      add(groups.betFactors, d.expected + ' · ×' + d.coefficient, factor);
      if (stake !== undefined) {
        add(groups.betStakes, String(stake), payout);
        add(groups.betExamples, stake + ' × ' + d.coefficient, payout);
      }
    }
    const factor = drillBonusCoefficientCorrect(d), payout = drillBonusCorrect(d);
    add(skills, 'Коэффициент BONUS', factor);
    add(skills, 'Выплата BONUS', payout);
    const bonus = d.kind === 'bonus' ? d : d.bonus;
    if (bonus) {
      const stake = bonus.stake ?? (bonus.coefficient ? bonus.profit / bonus.coefficient : undefined);
      const mode = d.kind === 'bonus' ? d.bonusMode : d.bonus?.mode;
      const modeLabel = mode === 'reduced' ? ' · 30%' : mode === 'exchange' ? ' · обмен' : mode === 'full' ? ' · 100%' : '';
      add(groups.bonusFactors, d.expected + ' · ×' + bonus.coefficient + modeLabel, factor);
      if (stake !== undefined) add(groups.bonusExamples, stake + ' × ' + bonus.coefficient + modeLabel, payout);
    }
  }
  const rank = (rows: Map<string, SkillStat>) => [...rows.values()].sort((a,b) =>
    b.errors / b.total - a.errors / a.total || b.errors - a.errors || b.total - a.total);
  const weak = (rows: Map<string, SkillStat>) => rank(rows).filter(row => row.errors > 0).slice(0, 5);
  return { skills: rank(skills), hands: weak(groups.hands), betFactors: weak(groups.betFactors),
    betStakes: weak(groups.betStakes), betExamples: weak(groups.betExamples),
    bonusFactors: weak(groups.bonusFactors), bonusExamples: weak(groups.bonusExamples) };
}
