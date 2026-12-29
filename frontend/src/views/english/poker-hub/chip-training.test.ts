import { expect,it,vi } from 'vitest';
import { deal, nextTask, type Attempt } from './chip-training';
import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { splitAmount,summary,values } from '../russian-poker/profit-chips';

it('defaults to medium even with an empty history',()=>{
  const {stake}=nextTask([]);
  expect(stake).toBeGreaterThanOrEqual(50);
  expect(stake).toBeLessThanOrEqual(150);
});

it('counts only table denominations, up to 20 chips per stack',()=>{
  for(let i=0;i<100;i++)for(const group of deal()){
    expect(values).toContain(group.value);
    expect(group.count).toBeGreaterThan(0);
    expect(group.count).toBeLessThanOrEqual(20);
  }
});

for(const level of ['easy','medium','hard'] as const) {
  const [min,max,cooldown]={easy:[5,50,7],medium:[50,150,14],hard:[150,500,24]}[level];

  it('includes both ends of the '+level+' range',()=>{
    const rng=vi.spyOn(Math,'random');
    try {
      rng.mockReturnValue(0);
      expect(nextTask([],level).stake).toBe(min);
      rng.mockReturnValue(1-Number.EPSILON);
      expect(nextTask([],level).stake).toBe(max);
    } finally {
      rng.mockRestore();
    }
  });

  it('keeps varied $5 stakes, table odds and valid payouts on '+level,()=>{
    const history:Attempt[]=[];
    const rates=new Set(MULTIPLIER_ITEMS.map(item=>item.coefficient));
    const stakes=new Set<number>();
    for(let i=0;i<500;i++) {
      const {stake,rate}=nextTask(history,level);
      expect(stake%5).toBe(0);
      expect(stake).toBeGreaterThanOrEqual(min);
      expect(stake).toBeLessThanOrEqual(max);
      expect(rates.has(rate)).toBe(true);
      expect(stake*rate).toBeLessThanOrEqual(5000);
      expect(summary(splitAmount(stake*rate)).dollars).toBe(stake*rate);
      expect(history.slice(0,cooldown).some(a=>a.stake===stake)).toBe(false);
      if(level==='easy') {
        expect(rate).toBeGreaterThanOrEqual(2);
        expect(rate).toBeLessThanOrEqual(9);
      }
      if(level==='hard') {
        expect(rate).toBeGreaterThan(1);
        expect(rate%10).not.toBe(0);
        if(stake%10===5 && stake%100>=15) {
          expect((stake%10)*rate).toBeGreaterThanOrEqual(10);
          expect((stake%100)*rate).toBeGreaterThanOrEqual(100);
        }
      }
      stakes.add(stake);
      history.unshift({stake,rate,payout:i%2===0});
    }
    expect(stakes.size).toBeGreaterThan(cooldown);
    expect([...stakes].some(n=>n%10===5)).toBe(true);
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

it('uses the chosen custom stake range and generates exact ×1.5 payouts',()=>{
  const task=nextTask([],'custom',{
    minStake:25,
    maxStake:55,
    rateMode:'one-point-five',
    adaptive:false,
    rng:()=>0,
  });
  expect(task.stake).toBeGreaterThanOrEqual(25);
  expect(task.stake).toBeLessThanOrEqual(55);
  expect(task.stake%5).toBe(0);
  expect(task.rate).toBe(1.5);
  expect(Number.isInteger(task.stake*task.rate)).toBe(false);
  expect(task.stake*task.rate).toBeLessThanOrEqual(5000);
});

it('supports a single-value custom range and rejects invalid ranges',()=>{
  expect(nextTask([],'custom',{minStake:35,maxStake:35,rng:()=>0})).toMatchObject({stake:35});
  expect(()=>nextTask([],'custom',{minStake:40,maxStake:35})).toThrow('Задайте диапазон');
});

it('adapts toward multipliers answered incorrectly or slowly',()=>{
  let seed=20261229;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const history:Attempt[]=[
    ...Array.from({length:8},()=>({stake:50,rate:5,payout:true,durationMs:10000})),
    ...Array.from({length:80},(_,index)=>({
      stake:50,
      rate:[2,3,4,6,7,8,9,10,20,50][index%10],
      payout:true,
      durationMs:500,
    })),
  ];
  let adaptiveRateCount=0;
  let regularRateCount=0;
  for(let i=0;i<500;i++) {
    if(nextTask(history,'custom',{minStake:50,maxStake:50,adaptive:true,rng}).rate===5) adaptiveRateCount++;
    if(nextTask(history,'custom',{minStake:50,maxStake:50,adaptive:false,rng}).rate===5) regularRateCount++;
  }
  expect(adaptiveRateCount).toBeGreaterThan(regularRateCount);
});

it('repeats an exact weak stake instead of always suppressing recent amounts',()=>{
  let seed=87;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const history:Attempt[]=Array.from({length:8},()=>({
    stake:50,rate:1.5,payout:false,durationMs:10000,
  }));
  let weakStakeCount=0;
  for(let i=0;i<200;i++) {
    if(nextTask(history,'custom',{
      minStake:50,maxStake:100,rateMode:'one-point-five',adaptive:true,rng,
    }).stake===55) weakStakeCount++;
  }
  expect(weakStakeCount).toBeGreaterThan(0);
});
