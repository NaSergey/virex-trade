import { expect,it } from 'vitest';
import { deal, nextTask, type Attempt } from './chip-training';
import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { splitAmount,summary,values } from '../russian-poker/profit-chips';

it('only uses Russian poker hands and real chips, including after repeated errors',()=>{
  const rates=new Set(MULTIPLIER_ITEMS.map(item=>item.coefficient));
  const history:Attempt[]=[];
  for(let i=0;i<500;i++){
    const task=nextTask(history);
    expect(rates.has(task.rate)).toBe(true);
    expect(task.stake%10).toBe(5);
    expect(history.slice(0,24).some(a=>a.stake===task.stake)).toBe(false);
    const total=task.rate*task.stake;
    expect(total).toBeLessThanOrEqual(5000);
    expect(summary(splitAmount(total)).dollars).toBe(total);
    history.unshift({...task,payout:i%3===0});
  }
});

it('counts only table denominations, up to 20 chips per stack',()=>{
  for(let i=0;i<100;i++)for(const group of deal()){
    expect(values).toContain(group.value);
    expect(group.count).toBeGreaterThan(0);
    expect(group.count).toBeLessThanOrEqual(20);
  }
});

for(const level of ['easy','medium','hard'] as const) {
  it('keeps varied $5 stakes, table odds and valid payouts on '+level,()=>{
    const history:Attempt[]=[];
    const rates=new Set(MULTIPLIER_ITEMS.map(item=>item.coefficient));
    const stakes=new Set<number>();
    for(let i=0;i<500;i++) {
      const {stake,rate}=nextTask(history,level);
      if(level!=='easy') expect(stake%10).toBe(5);
      expect(rates.has(rate)).toBe(true);
      expect(stake*rate).toBeLessThanOrEqual(5000);
      expect(summary(splitAmount(stake*rate)).dollars).toBe(stake*rate);
      expect(history.slice(0,level==='easy'?7:24).some(a=>a.stake===stake)).toBe(false);
      if(level==='easy') {
        expect(stake%5).toBe(0);
        expect(stake).toBeGreaterThanOrEqual(5);
        expect(stake).toBeLessThanOrEqual(50);
        expect(rate).toBeGreaterThanOrEqual(2);
        expect(rate).toBeLessThanOrEqual(9);
      }
      if(level==='hard') {
        expect(stake).toBeGreaterThanOrEqual(315);
        expect(stake%25).not.toBe(0);
        expect((stake%10)*rate).toBeGreaterThanOrEqual(10);
        expect((stake%100)*rate).toBeGreaterThanOrEqual(100);
      }
      stakes.add(stake);
      history.unshift({stake,rate,payout:i%2===0});
    }
    if(level==='easy') expect(stakes).toEqual(new Set([5,10,15,20,25,30,35,40,45,50]));
    else expect(stakes.size).toBeGreaterThanOrEqual(25);
  });

  it('varies the number of stacks on '+level,()=>{
    const [min,max]={easy:[2,3],medium:[3,5],hard:[5,6]}[level];
    for(let i=0;i<100;i++){
      const stacks=deal(level);
      expect(stacks.length).toBeGreaterThanOrEqual(min);
      expect(stacks.length).toBeLessThanOrEqual(max);
      expect(stacks.map(g=>g.value).slice(-2)).toEqual([25,5]);
      for(const group of stacks){
        expect(values).toContain(group.value);
        expect(group.count).toBeGreaterThan(0);
        expect(group.count).toBeLessThanOrEqual(20);
      }
    }
  });
}

it('keeps easy tasks small when switching from high payouts',()=>{
  const history=[{stake:15,rate:150,payout:false},{stake:45,rate:100,payout:false}];
  for(let i=0;i<50;i++){
    const {stake,rate}=nextTask(history,'easy');
    expect(stake).toBeLessThanOrEqual(50);
    expect(rate).toBeLessThanOrEqual(9);
  }
});
