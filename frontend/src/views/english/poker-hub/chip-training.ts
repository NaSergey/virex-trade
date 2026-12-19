import { OTIUM_ANTES } from '../russian-poker/otium';

export type Task = {rate:number; stake:number};
export type Attempt = Task & {hand:boolean; payout:boolean; chosen:number};
export const denominations = [5,25,100,500,1000];
const bets = OTIUM_ANTES.map(n=>2*n);
const pick = <T,>(pool:T[])=>pool[Math.floor(Math.random()*pool.length)];

export function nextTask(rates:number[], history:Attempt[]):Task {
  const last = history[0];
  const recent = history.slice(0,40);
  // A mistake needs two subsequent successes to leave the review pool.
  const due = recent.filter((a,i)=>{
    if(i<2 || (a.hand && a.payout)) return false;
    const later = recent.slice(0,i).filter(b=>b.rate===a.rate && (a.payout || b.stake===a.stake));
    return later.filter(b=>b.hand && b.payout).length<2;
  });
  if(due.length && (history.length===3 || Math.random()<0.65)) {
    const mistake = pick(due);
    if(!mistake.payout && (mistake.rate!==last.rate || mistake.stake!==last.stake))
      return {rate:mistake.rate,stake:mistake.stake};
    const rate = !mistake.hand && rates.includes(mistake.chosen) && last.rate===mistake.rate
      ? mistake.chosen : mistake.rate;
    return {rate,stake:pick(bets.filter(n=>n!==mistake.stake && n!==last.stake))};
  }
  const pool = rates.length>1 ? rates.filter(n=>n!==last?.rate) : rates;
  const rate = pick(pool);
  const unused = bets.filter(n=>!recent.slice(0,4).some(a=>a.rate===rate && a.stake===n));
  return {rate,stake:pick(unused)};
}

export function readAttempts(key:string,rates:number[]):Attempt[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    if(Array.isArray(rows)) return rows.filter(a=>rates.includes(a?.rate) && bets.includes(a.stake)
      && typeof a.hand==='boolean' && typeof a.payout==='boolean').slice(0,80);
  } catch { /* Private browsing may disable storage. */ }
  return [];
}
