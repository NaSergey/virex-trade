import { expect,it } from 'vitest';
import { adjust,splitAmount,summary,values } from './profit-chips';

it('keeps individual chip counts even when a larger denomination exists',()=>{
  const pair=adjust(adjust({},25,1),25,1);
  expect(summary(pair)).toEqual({count:2,dollars:50});
  expect(adjust(pair,50,-1)).toEqual({...pair,50:0});
  expect(summary(adjust(pair,25,-1))).toEqual({count:1,dollars:25});
  expect(summary(pair).count).toBe(2);
});

it.each([0,1,15,99,1234,95000,148500,9999999])('preserves $%i when switching input mode',amount=>{
  expect(summary(splitAmount(amount)).dollars).toBe(amount);
});

it('keeps the existing seven digit input limit',()=>{
  for(const value of values) expect(summary(adjust(splitAmount(9999999),value,1)).dollars).toBe(9999999);
});
