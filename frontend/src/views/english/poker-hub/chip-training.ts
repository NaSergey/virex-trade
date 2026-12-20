import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { OTIUM } from '../russian-poker/otium';
import { drawStake, mainAmounts } from './stakes';

export const levels = { easy: 'Лёгкий', medium: 'Средний', hard: 'Сложный' };
export type Level = keyof typeof levels;

export type Task = {rate:number; stake:number};
export type Attempt = Task & {payout:boolean};
const pick = <T,>(pool:T[])=>pool[Math.floor(Math.random()*pool.length)];

export function deal(level:Level='medium') {
  const pile=()=>pick([6,7,8,9,11,12,13,14,16,17,18,19]);
  const high=level==='easy' ? pick([[],[100]]) :
    level==='hard' ? pick([[1000,500,100],[500,100,25],[500,100,100,25],[1000,500,100,100]]) :
    pick([[100],[100,100],[500,100],[1000,500,100],[100,25],[500,100,25]]);
  return [...high,25,5].map((value,i)=>({
    value,count:i===0 && Math.random()<0.25?20:
      value>=500?pick([2,3,4,6,7]):pile()
  }));
}

const available=[...new Set(MULTIPLIER_ITEMS.map(item=>item.coefficient))];
const pools = {
  easy: [5,10,15,20,25,30,35,40,45,50],
  medium: [15,25,...mainAmounts.filter(n=>n<=685)],
  hard: mainAmounts.filter(n=>n>=315 && n%25!==0 && hardRates(n).length>0),
};

// Both the units and tens must carry, with the same table odds and payout cap.
function twoCarries(stake:number,rate:number) {
  const units=(stake%10)*rate;
  const tens=(Math.floor(stake/10)%10)*rate+Math.floor(units/10);
  return units>=10 && tens>=10;
}

function hardRates(stake:number) {
  return available.filter(r=>r*stake<=OTIUM.maxPayout && r%10!==0 && twoCarries(stake,r));
}

export function nextTask(history:Attempt[],level:Level='medium'):Task {
  const pool=pools[level];
  const recent=history.slice(0,60);
  const start=recent.length===0;
  const candidates=start && level!=='easy'?pool.filter(n=>n>=135 && n%25!==0):pool;
  const stake=drawStake(candidates,'chips',recent.map(a=>({stake:a.stake,wrong:!a.payout})));
  const possible=level==='hard'?hardRates(stake):available.filter(r=>
    r*stake<=OTIUM.maxPayout && (level!=='easy' || (r>=2 && r<=9)));
  // Only the mixed (medium) drill reserves small bets for high-paying hands.
  if(level==='medium' && stake<35)return {stake,rate:Math.max(...possible)};
  if(level==='medium' && stake<50)return {stake,rate:pick(possible.filter(r=>r>=50))};
  const different=possible.filter(r=>r!==recent[0]?.rate);
  const options=different.length?different:possible;
  const weak=options.filter(r=>{
    const attempts=recent.filter(a=>a.rate===r).slice(0,3);
    return attempts.some(a=>!a.payout) && attempts.slice(0,2).filter(a=>a.payout).length<2;
  });
  // Revisit a missed operation with a different stake.
  const practice=options.filter(rate=>rate!==1 && rate%10!==0 && (!start || rate>=3));
  const rate=pick(weak.length && Math.random()<0.3?weak:
    practice.length && (start || Math.random()<0.92)?practice:options);
  return {rate,stake};
}

export function readAttempts(key:string,rates:number[]):Attempt[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    if(Array.isArray(rows)) return rows.filter(a=>rates.includes(a?.rate) && Number.isInteger(a.stake)
      && a.stake>0 && a.stake<=985 && typeof a.payout==='boolean').slice(0,80);
  } catch { /* Private browsing may disable storage. */ }
  return [];
}
