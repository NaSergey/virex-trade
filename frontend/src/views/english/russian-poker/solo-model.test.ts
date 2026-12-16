import { describe, expect, it } from 'vitest';
import { newRound, finishPurchase, result, checkChange, type Round } from './solo-model';
describe('Solo dealer practice',()=>{
 it('deals unique cards, and replaces or adds cards without creating duplicates',()=>{
  for(let i=0;i<200;i++){
   const initial=newRound(), final=finishPurchase(initial);
   expect(final.player).toHaveLength(initial.purchase==='sixth'?6:5);
   const all=[...final.player,...final.dealer,...final.deck];
   expect(new Set(all).size).toBe(all.length);
   expect(result(final).bet).toBe(final.fold?0:final.ante*2);
  }
 });
 it('uses Otium multipliers, bonus rules and distinguishes return from profit',()=>{
  const round:Round={player:['As','Ad','Ac','Ah','2s'],dealer:['7c','7d','4c','3h','2h'],deck:[],ante:25,bonus:5,purchase:'none',requested:[],fold:false,change:null};
  const win=result(round);
  expect(win.mult).toBe(20);expect(win.main.payout).toBe(1000);expect(win.bonus).toBe(1500);
  expect(win.returnStakes).toEqual({ante:true,bet:true,bonus:true});
  expect(result({...round,purchase:'exchange'}).bonus).toBe(0);
  expect(result({...round,fold:true}).bet).toBe(0);
  expect(result({...round,fold:true}).returnStakes.ante).toBe(false);
 });
 it('requires collection and exact denominations in change',()=>{
  const change={amount:100,denom:25 as const};
  expect(checkChange(change,true,[25,25,25,25])).toBe(true);
  expect(checkChange(change,true,[50,50])).toBe(false);
  expect(checkChange(change,false,[25,25,25,25])).toBe(false);
 });
});
