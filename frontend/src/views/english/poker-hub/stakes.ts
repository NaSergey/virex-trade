// Training amounts are independent of the casino's hand multipliers.
// Preserve the $5 chip step and avoid round tens in multiplication drills.
export function amounts(min:number,max:number) {
  return Array.from({length:max-min+1},(_,i)=>min+i).filter(n=>
    n%10===5 && n%100>=15);
}

export const mainAmounts=amounts(35,985);
export const sideAmounts=amounts(15,95);

type Sample={stake:number;wrong:boolean};
const sessions=new Map<string,number[]>();

// No cross-request server state. Also space out unsaved skips within the tab.
export function drawStake(pool:readonly number[],channel:string,history:Sample[]=[],rng=Math.random) {
  if(!pool.length) throw new Error('Empty training stake pool');
  const seen=typeof window==='undefined'?[]:sessions.get(channel)??[];
  const recent=[...new Set([...history.slice(0,24).map(a=>a.stake),...seen])];
  const blocked=new Set(recent.filter(n=>pool.includes(n)).slice(0,Math.min(24,Math.floor(pool.length*0.7))));
  const attempts=history.slice(0,60);
  const pressureFor=(stake:number)=>{
    let pressure=0,total=0;
    attempts.forEach((attempt,index)=>{
      const relevance=attempt.stake===stake?1:Math.abs(attempt.stake-stake)<=10?.35:
        attempt.stake%100===stake%100?.2:0;
      const weight=Math.pow(.97,index)*relevance;
      pressure+=(attempt.wrong?1:-.5)*weight;
      total+=weight;
    });
    return total?pressure/total:0;
  };
  const priority=new Map(pool.map(stake=>[stake,pressureFor(stake)]));
  const unblocked=pool.filter(n=>!blocked.has(n));
  const fresh=unblocked.length?unblocked:[...pool];
  const varied=fresh.filter(n=>priority.get(n)!>.35 ||
    !recent.slice(0,2).some(last=>n%100===last%100 || Math.floor(n/100)===Math.floor(last/100)));
  const choices=varied.length?varied:fresh;
  // Transfer errors to new examples with similar endings instead of drilling
  // the same answer. Cap the bias so a missed digit cannot dominate.
  const weights=choices.map(n=>{
    const similar=attempts.slice(0,40).filter(a=>a.stake%100===n%100).slice(0,4);
    const pressure=similar.reduce((v,a,i)=>v+(a.wrong?1:-0.5)/(i+1),0);
    return (n%10===0?0.35:n%25===0?0.55:1)
      *(1+Math.max(0,Math.min(1.5,pressure)))
      *(1+Math.max(0,priority.get(n)??0));
  });
  let roll=rng()*weights.reduce((a,b)=>a+b,0);
  const stake=choices[weights.findIndex(w=>(roll-=w)<0)]??choices[choices.length-1];
  if(typeof window!=='undefined')sessions.set(channel,[stake,...seen].slice(0,24));
  return stake;
}
