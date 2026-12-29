import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { OTIUM } from '../russian-poker/otium';
import { drawStake } from './stakes';

export const levels = { easy: 'Лёгкий', medium: 'Средний', hard: 'Сложный' };
export type Level = keyof typeof levels | 'custom';
export const levelLabels:Record<Level,string>={...levels,custom:'Мой диапазон'};

export type Task = {rate:number; stake:number};
export type Attempt = Task & {payout:boolean;durationMs?:number};
export type TaskOptions={
  minStake?:number;
  maxStake?:number;
  rateMode?:'otium'|'one-point-five';
  adaptive?:boolean;
  channel?:string;
  rng?:()=>number;
};
const pick = <T,>(pool:T[],rng=Math.random)=>pool[Math.floor(rng()*pool.length)];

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
function stakes(min:number,max:number) {
  return Array.from({length:(max-min)/5+1},(_,i)=>min+i*5);
}

const pools = {
  easy: stakes(5,50),
  medium: stakes(50,150),
  hard: stakes(150,500),
};

function twoCarries(stake:number,rate:number) {
  const units=(stake%10)*rate;
  const tens=(Math.floor(stake/10)%10)*rate+Math.floor(units/10);
  return units>=10 && tens>=10;
}

function hardRates(stake:number) {
  const legal=available.filter(r=>r*stake<=OTIUM.maxPayout && r>1 && r%10!==0);
  const carries=legal.filter(r=>twoCarries(stake,r));
  // Some bets (e.g. 150 or 205) cannot carry in both columns.
  return carries.length?carries:legal;
}

function median(values:number[]) {
  const sorted=[...values].sort((a,b)=>a-b);
  return sorted.length?sorted[Math.floor((sorted.length-1)/2)]:0;
}

function slowThreshold(history:Attempt[]) {
  const times=history.slice(0,60).map(a=>a.durationMs).filter((ms):ms is number=>Number.isFinite(ms)&&ms!>=0);
  return times.length>=4?Math.max(3000,median(times)*1.25):Infinity;
}

function isWeak(attempt:Attempt,threshold:number) {
  return !attempt.payout || (attempt.durationMs!==undefined&&attempt.durationMs>=threshold);
}

function pressureFor(rate:number,stake:number,history:Attempt[],threshold:number) {
  let pressure=0,total=0;
  history.slice(0,60).forEach((attempt,index)=>{
    const rateMatch=attempt.rate===rate?1:Math.abs(attempt.rate-rate)<=1?.2:0;
    const stakeMatch=attempt.stake===stake?1:Math.abs(attempt.stake-stake)<=10?.35:
      attempt.stake%100===stake%100?.2:0;
    const relevance=Math.max(rateMatch,stakeMatch);
    if(!relevance)return;
    const recency=Math.pow(.97,index)*relevance;
    pressure+=(isWeak(attempt,threshold)?1:-.2)*recency;
    total+=recency;
  });
  return total?pressure/total:0;
}

function weightedRate(rates:number[],stake:number,history:Attempt[],threshold:number,rng:()=>number) {
  const weights=rates.map(rate=>Math.max(.3,1+Math.max(-.5,pressureFor(rate,stake,history,threshold))*2));
  let roll=rng()*weights.reduce((sum,weight)=>sum+weight,0);
  return rates[weights.findIndex(weight=>(roll-=weight)<0)]??rates[rates.length-1];
}

function customPool(minStake:number,maxStake:number) {
  const min=Math.ceil(minStake/5)*5;
  const max=Math.floor(maxStake/5)*5;
  return Number.isFinite(min)&&Number.isFinite(max)&&min>=5&&max>=min&&max<=3000
    ? stakes(min,max)
    : [];
}

export function nextTask(history:Attempt[],level:Level='medium',options:TaskOptions={}):Task {
  const rng=options.rng??Math.random;
  const adaptive=options.adaptive??true;
  const recent=adaptive?history.slice(0,60):[];
  const threshold=slowThreshold(recent);
  const pool=level==='custom'
    ? customPool(options.minStake??15,options.maxStake??100)
    : pools[level];
  if(!pool?.length)throw new Error('Задайте диапазон ставок от 5 до 3000 с шагом 5.');
  const samples=recent.map(a=>({stake:a.stake,wrong:isWeak(a,threshold)}));
  const stake=drawStake(pool,options.channel??'chips',samples,rng);
  const possible=options.rateMode==='one-point-five'
    ? [1.5]
    : level==='hard'?hardRates(stake):available.filter(r=>
      r*stake<=OTIUM.maxPayout && (level!=='easy' || (r>=2 && r<=9)));
  if(!possible.length)throw new Error('Для этой ставки нет коэффициента с выплатой в пределах стола.');
  const different=possible.filter(r=>r!==recent[0]?.rate);
  const optionsForRate=adaptive?possible:(different.length?different:possible);
  const rate=adaptive
    ? weightedRate(optionsForRate,stake,recent,threshold,rng)
    : pick(optionsForRate,rng);
  return {rate,stake};
}

export function readAttempts(key:string,rates:number[]):Attempt[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    if(Array.isArray(rows)) return rows.filter(a=>rates.includes(a?.rate) && Number.isInteger(a.stake)
      && a.stake>0 && a.stake<=3000 && typeof a.payout==='boolean'
      && (a.durationMs===undefined || (Number.isFinite(a.durationMs)&&a.durationMs>=0))).slice(0,80);
  } catch { /* Private browsing may disable storage. */ }
  return [];
}
