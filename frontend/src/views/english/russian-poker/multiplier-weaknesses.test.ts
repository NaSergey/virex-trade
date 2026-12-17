import {describe,it,expect} from 'vitest';
import {multiplierWeaknesses, parse} from './stats';
import type {DrillAttempt} from './multiplier-model';
const base:DrillAttempt={style:'traps',kind:'bet',expected:'straight',answer:'straight',stake:60,coefficient:4,enteredCoefficient:4,profit:240,enteredProfit:220};
describe('multiplier weaknesses',()=>{
 it('independently ranks each skill and concrete examples, not just failed hands',()=>{
  const result=multiplierWeaknesses([base,{...base,enteredCoefficient:3,enteredProfit:240,bonus:{stake:5,mode:'full',coefficient:25,enteredCoefficient:20,profit:125,enteredProfit:125}},{...base,kind:'bonus',stake:10,coefficient:8,enteredCoefficient:8,profit:80,enteredProfit:0,bonusMode:'reduced'}]);
  expect(result.skills.find(s=>s.label==='Распознавание комбинаций')).toMatchObject({errors:0,total:3});
  expect(result.betStakes).toEqual([{label:'60',errors:1,total:2}]);
  expect(result.betFactors[0]).toMatchObject({label:'straight · ×4',errors:1,total:2});
  expect(result.bonusFactors[0]).toMatchObject({label:'straight · ×25 · 100%',errors:1,total:1});
  expect(result.bonusExamples[0]).toMatchObject({label:'10 × 8 · 30%',errors:1,total:1});
 });
 it('does not count cancelled or missing side bonus fields against the learner',()=>{
  const result=multiplierWeaknesses([{...base,bonus:{stake:5,mode:'exchange',coefficient:0,profit:0,enteredProfit:0}},{...base,bonus:{stake:0,mode:'none',coefficient:0,profit:0,enteredProfit:0}}]);
  expect(result.skills.some(s=>s.label.includes('BONUS'))).toBe(false);
 });
});

it('restores old skipped answers and irrelevant bonus values from local storage',()=>{
 const record={id:'old',date:1000,durationMs:1000,mode:'multiplier',dealerCorrect:true,boxes:[{hand:false,outcome:true,payout:false}],drill:{...base,answer:'',bonus:{stake:0,mode:'none',coefficient:0,profit:0,enteredProfit:12,enteredCoefficient:3}}};
 expect(parse(JSON.stringify([record]))[0]?.drill).toMatchObject({answer:'unanswered',bonus:{enteredProfit:0,enteredCoefficient:0}});
});
