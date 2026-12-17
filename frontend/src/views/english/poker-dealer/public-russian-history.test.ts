import { describe, expect, it } from 'vitest';
import type { RussianRecord } from '../russian-poker/stats';
import { PUBLIC_RUSSIAN_HISTORY_KEY, readPublicRussianHistory, savePublicRussianRound } from './public-russian-history';
import { PUBLIC_HISTORY_KEY } from './public-history';

function storage(){
 const values=new Map<string,string>();
 return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};
}
function round(id:string,date:number):RussianRecord{
 return {id,date,durationMs:1000,mode:'simulation',dealerCorrect:true,
 boxes:[1,2,3].map(()=>({hand:true,outcome:true,payout:true})),
 simulation:{errorCount:0,errors:[],actions:20}};
}
describe('public Russian simulator history',()=>{
 it('stores only its own simulation records and deduplicates across tabs',()=>{
  const local=storage();
  local.setItem(PUBLIC_HISTORY_KEY,'holdem data');
  local.setItem('virex.english.russian-poker.history.v1','private data');
  const first=round('first',1),second=round('second',2);
  expect(savePublicRussianRound(local,[],first)).toEqual([first]);
  expect(savePublicRussianRound(local,[],second)).toEqual([second,first]);
  expect(savePublicRussianRound(local,[first],second)).toEqual([second,first]);
  expect(readPublicRussianHistory(local)).toEqual([second,first]);
  expect(local.getItem(PUBLIC_HISTORY_KEY)).toBe('holdem data');
  expect(local.getItem('virex.english.russian-poker.history.v1')).toBe('private data');
 });
 it('ignores malformed and non-simulator records',()=>{
  const local=storage(),valid=round('valid',1);
  local.setItem(PUBLIC_RUSSIAN_HISTORY_KEY,'broken');
  expect(readPublicRussianHistory(local)).toEqual([]);
  local.setItem(PUBLIC_RUSSIAN_HISTORY_KEY,JSON.stringify([valid,{...valid,id:'other',mode:'basic'},{id:'invalid'}]));
  expect(readPublicRussianHistory(local)).toEqual([valid]);
 });
});
