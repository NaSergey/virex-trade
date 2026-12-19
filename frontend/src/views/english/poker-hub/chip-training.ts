import { OTIUM, OTIUM_ANTES } from '../russian-poker/otium';

export type Task = {rate:number; stake:number};
export type Attempt = Task & {payout:boolean};
export const denominations = [5,25,100,500,1000];
const bets = OTIUM_ANTES.map(n=>2*n);
const pick = <T,>(pool:T[])=>pool[Math.floor(Math.random()*pool.length)];

export const levels = ['Лёгкий','Средний','Сложный'];
export const limits = [300,1500,OTIUM.maxPayout];

// Typical player stacks: full barrels, short stacks and loose change.
export function deal(level:number) {
  const small=()=>pick([1,2,3,4,5,5,6,8,10]);
  const pile=()=>pick([5,8,10,10,12,15,18,20,20]);
  const layouts = [
    [ [[25,small()],[5,small()]], [[100,pick([1,2])],[25,small()]], [[5,10],[5,small()]] ],
    [ [[100,small()],[25,pile()],[5,small()]], [[25,20],[25,pile()],[5,small()]], [[500,1],[100,small()],[25,small()],[5,small()]] ],
    [ [[100,20],[100,pile()],[25,pile()],[5,small()]], [[500,small()],[100,pile()],[25,pile()],[5,small()]], [[1000,pick([1,2,3])],[500,small()],[100,pile()],[25,small()],[5,small()]] ]
  ];
  return pick(layouts[level]).map(([value,count])=>({value,count}));
}

export function nextTask(rates:number[], history:Attempt[],level=1):Task|null {
  const tasks=rates.flatMap(rate=>bets.map(stake=>({rate,stake}))).filter(({rate,stake})=>
    rate*stake>(limits[level-1]??0) && rate*stake<=limits[level]);
  if(!tasks.length) return null;
  const same=(a:Task,b:Task)=>a.rate===b.rate && a.stake===b.stake;
  const recent=history.filter(a=>tasks.some(t=>same(a,t))).slice(0,40);
  const due=recent.filter((a,i)=>i>=2 && !a.payout && !same(a,recent[0]) &&
    recent.slice(0,i).filter(b=>same(a,b) && b.payout).length<2);
  if(due.length && (recent.length===3 || Math.random()<0.65)){
    const {rate,stake}=pick(due);
    return {rate,stake};
  }
  const fresh=tasks.filter(t=>!recent.slice(0,Math.min(4,tasks.length-1)).some(a=>same(a,t)));
  // Prefer conventional bets and lower, more frequent hand multipliers.
  return pick(fresh.flatMap(t=>Array<Task>(
    ([30,50,100,150,200].includes(t.stake)?4:1)*(t.rate<=3?5:t.rate<=10?3:1)
  ).fill(t)));
}

export function readAttempts(key:string,rates:number[]):Attempt[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    if(Array.isArray(rows)) return rows.filter(a=>rates.includes(a?.rate) && bets.includes(a.stake)
      && typeof a.payout==='boolean').slice(0,80);
  } catch { /* Private browsing may disable storage. */ }
  return [];
}
