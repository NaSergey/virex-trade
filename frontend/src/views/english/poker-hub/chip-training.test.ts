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
