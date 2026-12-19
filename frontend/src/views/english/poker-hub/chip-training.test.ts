import { describe, expect, it } from 'vitest';
import { deal, denominations, limits, nextTask, type Attempt } from './chip-training';

describe('chip practice', () => {
  it.each([0,1,2])('keeps level %i playable after switching levels', level => {
    const history:Attempt[] = [];
    for(let i=0;i<100;i++) {
      const task=nextTask([1,2,3,5,7,10,20,50,100],history,level);
      if (!task) throw Error('Missing task');
      const total=task.rate*task.stake;
      expect(total).toBeGreaterThan(limits[level-1]??0);
      expect(total).toBeLessThanOrEqual(limits[level]);
      expect(total%5).toBe(0);
      history.unshift({...task,payout:i%3!==0});
      const piles=deal(level);
      expect(piles.length).toBeGreaterThanOrEqual(level+2);
      for(const group of piles) {
        expect(denominations).toContain(group.value);
        expect(group.count).toBeGreaterThan(0);
        expect(group.count).toBeLessThanOrEqual(20);
      }
    }
  });

  it('reviews mistakes only within their payout band', () => {
    const history=[
      {rate:1,stake:30,payout:true},
      {rate:2,stake:50,payout:true},
      {rate:1,stake:50,payout:false},
    ];
    expect(nextTask([1,2],history,0)).toEqual({rate:1,stake:50});
    expect(nextTask([1,2],history,1)?.stake).toBeGreaterThan(150);
    expect(nextTask([1,2],history,2)).toBeNull();
  });
});
