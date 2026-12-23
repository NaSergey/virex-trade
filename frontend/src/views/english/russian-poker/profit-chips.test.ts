import { expect,it } from 'vitest';
import { adjust,splitAmount,summary,values } from './profit-chips';

it('keeps individual chip counts even when a larger denomination exists',()=>{
  const pair=adjust(adjust({},25,1),25,1);
  expect(summary(pair)).toEqual({count:2,dollars:50});
  expect(adjust(pair,100,-1)).toEqual({...pair,100:0});
  expect(summary(adjust(pair,25,-1))).toEqual({count:1,dollars:25});
  expect(summary(pair).count).toBe(2);
});

it.each([0,0.5,5,15,95,1235,95000,148500,9999995])('preserves $%i when switching input mode',amount=>{
  expect(summary(splitAmount(amount)).dollars).toBe(amount);
});

it('supports whole-dollar and half-dollar chip payouts without rounding',()=>{
  expect(summary(splitAmount(22.5)).dollars).toBe(22.5);
  expect(summary(adjust(splitAmount(22.5),0.5,1)).dollars).toBe(23);
  expect(splitAmount(22.25)).toEqual({});
});

it('keeps the existing seven digit input limit',()=>{
  for(const value of values) expect(summary(adjust(splitAmount(9999999),value,1)).dollars).toBe(9999999);
});

it('uses only table chips and never silently rounds an invalid amount',()=>{
  expect(values).toEqual([1000,500,100,25,5,1,0.5]);
  expect(summary(splitAmount(99)).dollars).toBe(99);
  expect(splitAmount(99.25)).toEqual({});
});
