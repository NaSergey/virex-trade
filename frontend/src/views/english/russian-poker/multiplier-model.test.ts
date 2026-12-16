import { describe,it,expect } from 'vitest';
import { HANDS,rankHand,multiplier } from './model';
import { BONUS_ROWS } from './otium';
import { MULTIPLIER_ITEMS,cardsForMultiplier,nextMultiplierQuestion,nextBonusQuestion,gradeMultiplier,gradeHandName,nextTrapQuestion,TRAP_ITEMS } from './multiplier-model';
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
 it('shows genuinely matching random hands for every single and compound combination',()=>{
  for(const item of MULTIPLIER_ITEMS)for(let i=0;i<100;i++){
   const cards=cardsForMultiplier(item), ranked=rankHand(cards);
   expect(new Set(cards).size).toBe(cards.length);
   expect(cards.length).toBeGreaterThanOrEqual(5);expect(cards.length).toBeLessThanOrEqual(6);
   expect(ranked.hand).toBe(item.first);expect(ranked.second?.hand).toBe(item.second);
   expect(multiplier(ranked)).toBe(item.coefficient);
  }
 });
 it('checks English hand names, aliases, and formatting independently',()=>{
  const full=MULTIPLIER_ITEMS.find(i=>i.id==='fullHouse')!;
  expect(gradeHandName(full,'  FULL HOUSE ')).toBe(true);
  expect(gradeHandName(full,'Full-house')).toBe(true);
  expect(gradeHandName(full,'Flush')).toBe(false);
  expect(gradeHandName(full,'')).toBe(false);
  const double=MULTIPLIER_ITEMS.find(i=>i.id==='pair-ak')!;
  expect(gradeHandName(double,'Two pairs')).toBe(true);
  expect(gradeHandName(double,'One pair and Ace-King')).toBe(true);
  expect(gradeHandName(double,'Pair')).toBe(false);
  for(const item of MULTIPLIER_ITEMS)expect(gradeHandName(item,item.label)).toBe(true);
 });
 it('uses the exact Otium bonus rows for five cards, six cards and exchange',()=>{
   const seen=new Set<string>();
   for(let i=0;i<1500;i++){
    const q=nextBonusQuestion(), row=BONUS_ROWS.find(r=>r.hand===q.item.first)!;
    const expected=q.bonusMode==='full'?row.full:q.bonusMode==='reduced'?row.reduced:0;
    expect(q.cards).toHaveLength(q.bonusMode==='reduced'?6:5);
    expect(new Set(q.cards).size).toBe(q.cards.length);
    expect(rankHand(q.cards).hand).toBe(row.hand);
    expect(q.item.coefficient).toBe(expected);
    expect(gradeMultiplier(q,String(expected),String(q.bet*expected)).payoutCorrect).toBe(true);
    seen.add(row.hand+':'+q.bonusMode);
   }
   expect(seen.size).toBe(18);
 });
 it('checks coefficient and pure profit separately',()=>{
  const q={item:MULTIPLIER_ITEMS.find(i=>i.id==='fullHouse')!,bet:50,cards:[]};
  expect(gradeMultiplier(q,'7','350')).toEqual({coefficientCorrect:true,payoutCorrect:true,expected:350});
  expect(gradeMultiplier(q,'7','400').payoutCorrect).toBe(false);
  expect(gradeMultiplier(q,'','350').coefficientCorrect).toBe(false);
 });
});

describe('Adaptive trap mode',()=>{
 it('only asks answerable hands with valid cards and correct Otium payouts',()=>{
  for(const kind of ['bet','bonus'] as const){let previous: ReturnType<typeof nextTrapQuestion>|undefined;for(let n=0;n<150;n++){
   const q=nextTrapQuestion(kind,[],previous),rank=rankHand(q.cards);
   expect(new Set(q.cards).size).toBe(q.cards.length);
   expect(TRAP_ITEMS.some(i=>i.id===q.item.id)).toBe(true);
   expect(rank.hand).toBe(q.item.first);
   if(kind==='bet'){expect(rank.second?.hand).toBe(q.item.second);expect(multiplier(rank)).toBe(q.item.coefficient);}
   else {const row=BONUS_ROWS.find(r=>r.hand===rank.hand);expect(q.item.coefficient).toBe(q.bonusMode==='exchange'||!row?0:q.bonusMode==='reduced'?row.reduced:row.full);}
   previous=q;
  }}
 });
 it('weights previously confused combinations more heavily',()=>{
  let normal=0,adapted=0;const error={style:'traps',kind:'bet',trap:'nearFlush',expected:'noGame',answer:'flush',coefficient:0,enteredCoefficient:5,profit:0,enteredProfit:100} as const;
  for(let n=0;n<200;n++){const rng=()=>((n*73%199)+.5)/200;const a=nextTrapQuestion('bet',[],undefined,rng),b=nextTrapQuestion('bet',Array(20).fill(error),undefined,rng);if(a.trap==='nearFlush'||a.item.id==='noGame')normal++;if(b.trap==='nearFlush'||b.item.id==='noGame')adapted++;}
  expect(adapted).toBeGreaterThan(normal);
 });
});
