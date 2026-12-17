import { describe, expect, it } from 'vitest';
import { perfect, type RussianRecord } from '../russian-poker/stats';
import { UNANSWERED_HAND } from '../russian-poker/multiplier-model';
import { PUBLIC_RUSSIAN_HISTORY_KEY, readPublicRussianHistory, savePublicRussianRound } from './public-russian-history';
import { PUBLIC_HISTORY_KEY } from './public-history';

function storage(){
 const values=new Map<string,string>();
 return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};
}
function round(id:string,date:number):RussianRecord{
 return {id,date,durationMs:1000,mode:'multiplier',dealerCorrect:true,
 boxes:[{hand:true,outcome:true,payout:true}],
 drill:{style:'traps',kind:'bet',trap:'nearFlush',expected:'flush',answer:'flush',coefficient:5,enteredCoefficient:5,profit:250,enteredProfit:250}};
}
describe('public Russian multiplier history',()=>{
 it('stores only its own multiplier records and deduplicates across tabs',()=>{
  const local=storage();
  local.setItem(PUBLIC_HISTORY_KEY,'holdem data');
  local.setItem('virex.english.russian-poker.history.v1','private data');
  local.setItem('virex.public.russian-poker.simulator.history.v1','old game data');
  const first=round('first',1),second=round('second',2);
  expect(savePublicRussianRound(local,[],first)).toEqual([first]);
  expect(savePublicRussianRound(local,[],second)).toEqual([second,first]);
  expect(savePublicRussianRound(local,[first],second)).toEqual([second,first]);
  expect(readPublicRussianHistory(local)).toEqual([second,first]);
  expect(local.getItem(PUBLIC_HISTORY_KEY)).toBe('holdem data');
  expect(local.getItem('virex.english.russian-poker.history.v1')).toBe('private data');
  expect(local.getItem('virex.public.russian-poker.simulator.history.v1')).toBe('old game data');
 });
 it('keeps separate bonus attempts in local storage and restores them for adaptation',()=>{
  const local=storage(),record=round('bonus',1);
  const drill={...record.drill!,stake:50,combined:true,bonus:{stake:5,mode:'reduced' as const,coefficient:15,enteredCoefficient:50,profit:75,enteredProfit:250}};
  const extended={...record,drill};
  savePublicRussianRound(local,[],extended);
  expect(readPublicRussianHistory(local)).toEqual([extended]);
 });
 it('persists an entirely unanswered round as a mistake instead of discarding it',()=>{
  const local=storage(),record=round('empty',1);
  const undone={...record,boxes:[{hand:false,outcome:true,payout:false}],drill:{...record.drill!,answer:UNANSWERED_HAND,enteredCoefficient:0,enteredProfit:0}};
  expect(savePublicRussianRound(local,[],undone)).toEqual([undone]);
  expect(readPublicRussianHistory(local)).toEqual([undone]);
  expect(perfect(undone)).toBe(false);
 });
 it('ignores malformed and non-multiplier records',()=>{
  const local=storage(),valid=round('valid',1);
  local.setItem(PUBLIC_RUSSIAN_HISTORY_KEY,'broken');
  expect(readPublicRussianHistory(local)).toEqual([]);
  local.setItem(PUBLIC_RUSSIAN_HISTORY_KEY,JSON.stringify([valid,{...valid,id:'other',mode:'basic'},{id:'invalid'}]));
  expect(readPublicRussianHistory(local)).toEqual([valid]);
 });
});
