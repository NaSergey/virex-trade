import { describe,it,expect } from 'vitest';
import { HANDS } from './model';
import { MULTIPLIER_ITEMS,nextMultiplierQuestion,gradeMultiplier } from './multiplier-model';
describe('Otium multiplier drills',()=>{
 it('uses the existing payout table and named compound hands',()=>{
  for(const h of HANDS.filter(h=>h.id!=='noGame'))expect(MULTIPLIER_ITEMS.find(i=>i.id===h.id)?.coefficient).toBe(h.multiplier);
  expect(MULTIPLIER_ITEMS.find(i=>i.id==='pair-ak')?.coefficient).toBe(2);
  expect(MULTIPLIER_ITEMS.find(i=>i.id==='three-pairs-six')?.coefficient).toBe(4);
 });
 it('cycles through all hands without repeating a stake immediately',()=>{
  let q=nextMultiplierQuestion(), seen=[q.item.id];
  while(seen.length<MULTIPLIER_ITEMS.length){const old=q;q=nextMultiplierQuestion(q,MULTIPLIER_ITEMS.map(i=>i.id).filter(id=>!seen.includes(id)));expect(seen).not.toContain(q.item.id);expect(q.bet).not.toBe(old.bet);expect(q.bet).toBeGreaterThanOrEqual(30);expect(q.bet).toBeLessThanOrEqual(200);seen.push(q.item.id);}
 });
 it('checks coefficient and pure profit separately',()=>{
  const q={item:MULTIPLIER_ITEMS.find(i=>i.id==='fullHouse')!,bet:50};
  expect(gradeMultiplier(q,'7','350')).toEqual({coefficientCorrect:true,payoutCorrect:true,expected:350});
  expect(gradeMultiplier(q,'7','400').payoutCorrect).toBe(false);
  expect(gradeMultiplier(q,'','350').coefficientCorrect).toBe(false);
 });
});
