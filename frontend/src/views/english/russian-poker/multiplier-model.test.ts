import { describe,it,expect } from 'vitest';
import { HANDS,rankHand,multiplier } from './model';
import { BONUS_ROWS } from './otium';
import { changeStake,MULTIPLIER_ITEMS,cardsForMultiplier,nextMultiplierQuestion,nextBonusQuestion,gradeMultiplier,recordedHandAnswer,UNANSWERED_HAND,explainMultiplication,gradeBetBonus,gradeBonusMultiplier,multiplierAutoReady,withBetBonus,drillBonusCorrect,drillBonusCoefficientCorrect,drillPerfect,gradeHandName,nextTrapQuestion,replayQuestion,TRAP_ITEMS } from './multiplier-model';
describe('Otium multiplier drills',()=>{
 it('uses the existing payout table and named compound hands',()=>{
  for(const h of HANDS.filter(h=>h.id!=='noGame'))expect(MULTIPLIER_ITEMS.find(i=>i.id===h.id)?.coefficient).toBe(h.multiplier);
  expect(MULTIPLIER_ITEMS.find(i=>i.id==='pair-ak')?.coefficient).toBe(2);
  expect(MULTIPLIER_ITEMS.find(i=>i.id==='three-pairs-six')?.coefficient).toBe(3);
 });
 it('regrades saved six-card three-pair drills at three times the original BET',()=>{
  const q=replayQuestion({style:'traps',kind:'bet',expected:'three-pairs-six',answer:'three-pairs-six',
   coefficient:4,enteredCoefficient:4,profit:140,enteredProfit:140,cards:['As','Ah','Ks','Kh','5s','5h']})!;
  expect(q.bet).toBe(35);
  expect(gradeMultiplier(q,'3','105')).toMatchObject({coefficientCorrect:true,payoutCorrect:true,expected:105});
  expect(gradeMultiplier(q,'4','140')).toMatchObject({coefficientCorrect:false,payoutCorrect:false});
 });
 it('cycles through all hands without repeating a stake immediately',()=>{
  let q=nextMultiplierQuestion(), seen=[q.item.id];
  while(seen.length<MULTIPLIER_ITEMS.length){const old=q;q=nextMultiplierQuestion(q,MULTIPLIER_ITEMS.map(i=>i.id).filter(id=>!seen.includes(id)));expect(seen).not.toContain(q.item.id);expect(q.bet).not.toBe(old.bet);expect(q.bet).toBeGreaterThanOrEqual(15);expect(q.bet).toBeLessThanOrEqual(100);expect(q.bet%5).toBe(0);seen.push(q.item.id);}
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
 it('corrects duplicate-rank straight replays and pays the pair separately',()=>{
  const cards='9d Ts Qd Qc Jh 8c'.split(' ');
  const q=replayQuestion({style:'traps',kind:'bet',expected:'double-straight',answer:'pair',coefficient:8,enteredCoefficient:1,profit:480,enteredProfit:60,stake:60,cards,bonus:{stake:5,mode:'reduced',coefficient:8,profit:40,enteredProfit:0}});
  expect(q?.item.id).toBe('straight-pair');
  expect(q?.cards).toEqual(cards);
  expect(gradeMultiplier(q!,'5','300')).toEqual({coefficientCorrect:true,payoutCorrect:true,expected:300});
  expect(q?.bonus?.profit).toBe(40);
 });
 it('matches both Otium instructor flush examples and regrades old replays',()=>{
  const cards='Kd Ac Qc Jc Tc 9c'.split(' ');
  const q=replayQuestion({style:'traps',kind:'bet',expected:'flush-straight',answer:'flush',coefficient:9,enteredCoefficient:5,profit:540,enteredProfit:300,stake:60,cards,bonus:{stake:5,mode:'reduced',coefficient:15,profit:75,enteredProfit:0}});
  expect(q?.item.id).toBe('flush-ak');
  expect(gradeMultiplier(q!,'6','360')).toEqual({coefficientCorrect:true,payoutCorrect:true,expected:360});
  expect(q?.bonus?.profit).toBe(75);
  expect(multiplier(rankHand('Ac Qc Jc Tc 9c 8s'.split(' ')))).toBe(9);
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
 function seeded(seed:number){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
 it('favours uneven bets while retaining the full range',()=>{
  for(const hardBet of [false,true]){
   const q=nextMultiplierQuestion();
   const draw=(rng:()=>number)=>changeStake({...q,bet:0},'bet',{hardBet},[],rng).bet;
   expect(draw(()=>0)).toBe(hardBet?105:15);
   expect(draw(()=>1-Number.EPSILON)).toBe(hardBet?985:100);
   const rng=seeded(271);
   const bets=Array.from({length:1000},()=>draw(rng));
   expect(bets.filter(bet=>bet%10===5 && bet%25!==0).length).toBeGreaterThan(600);
  }
 });
 function attempt(expected:string,answer=expected,trap='mixed',kind:'bet'|'bonus'='bet'){
  return {style:'traps' as const,kind,trap,expected,answer,coefficient:5,enteredCoefficient:5,profit:100,enteredProfit:100};
 }
 it('never repeats any of the last three hands and covers the available hands even after many mistakes',()=>{
  for(const kind of ['bet','bonus'] as const){
   const rng=seeded(321),history:ReturnType<typeof attempt>[]=[];
   let previous:ReturnType<typeof nextTrapQuestion>|undefined;
   const seen=new Set<string>();
   for(let i=0;i<180;i++){
    const question=nextTrapQuestion(kind,history,previous,rng);
    expect(history.slice(0,3).map(a=>a.expected)).not.toContain(question.item.id);
    expect(history.slice(0,8).filter(a=>a.expected===question.item.id).length).toBeLessThan(2);
    seen.add(question.item.id);
    history.unshift(attempt(question.item.id,question.item.id==='flush'?'pair':'flush',question.trap,kind));
    previous=question;
   }
   const expected=TRAP_ITEMS.filter(item=>kind==='bet'||!item.second).map(item=>item.id);
   expect([...seen].sort()).toEqual(expected.sort());
  }
 });
 it('prioritizes confused hands after cooldown but reduces priority after correct answers',()=>{
  const mistakes=Array.from({length:20},()=>attempt('noGame','flush','nearFlush'));
  const cooldown=['pair','trips','straight','flush','quads','fullHouse','twoPair','aceKing'].map(id=>attempt(id));
  const recovered=Array.from({length:25},()=>attempt('noGame','noGame','nearFlush'));
  const count=(history:ReturnType<typeof attempt>[])=>{
   const rng=seeded(481);let hits=0;
   for(let i=0;i<500;i++)if(nextTrapQuestion('bet',history,undefined,rng).item.id==='noGame')hits++;
   return hits;
  };
  const neutral=count(cooldown),weak=count([...cooldown,...mistakes]),mastered=count([...cooldown,...recovered,...mistakes]);
  expect(weak).toBeGreaterThan(neutral);
  expect(mastered).toBeLessThan(weak);
 });
 it('prevents the immediate repeat even when one hand has many recent errors',()=>{
  const history=Array.from({length:30},()=>attempt('noGame','flush','nearFlush'));
  const rng=seeded(42);
  for(let i=0;i<40;i++)expect(nextTrapQuestion('bet',history,undefined,rng).item.id).not.toBe('noGame');
 });
});

describe('Mental multiplication explanations',()=>{
 it('explains 110 × 150 using a round hundred and half',()=>{
  expect(explainMultiplication(110,150)).toEqual({
   method:'Умножь на 100 и прибавь половину результата.',
   steps:['110 × 100 = 11000','11000 ÷ 2 = 5500','11000 + 5500 = 16500'],result:16500,
  });
 });
 it('uses easy halves, quarters and small factors',()=>{
  expect(explainMultiplication(180,50).steps).toEqual(['180 × 100 = 18000','18000 ÷ 2 = 9000']);
  expect(explainMultiplication(80,25).steps).toEqual(['80 × 100 = 8000','8000 ÷ 4 = 2000']);
  expect(explainMultiplication(130,7).steps).toEqual(['130 × 5 = 650','130 × 2 = 260','650 + 260 = 910']);
  expect(explainMultiplication(80,20).steps.at(-1)).toBe('160 × 10 = 1600');
  expect(explainMultiplication(5,1000).result).toBe(5000);
  expect(explainMultiplication(110,0).steps).toEqual(['110 × 0 = 0']);
 });
 it('produces valid arithmetic at every step for all Otium stakes and rates',()=>{
  const bets=[5,10,...Array.from({length:18},(_,i)=>30+i*10)];
  const factors=[0,...MULTIPLIER_ITEMS.map(item=>item.coefficient),...BONUS_ROWS.flatMap(row=>[row.full,row.reduced])];
  for(const bet of bets)for(const factor of factors){
   const explanation=explainMultiplication(bet,factor);
   expect(explanation.result).toBe(bet*factor);
   expect(explanation.steps.length).toBeGreaterThan(0);
   for(const step of explanation.steps){
    const match=step.match(/^(\d+) ([×÷+−]) (\d+) = (\d+)$/);
    expect(match).not.toBeNull();
    const [,a,op,b,c]=match!,x=Number(a),y=Number(b);
    expect(op==='×'?x*y:op==='÷'?x/y:op==='+'?x+y:x-y).toBe(Number(c));
   }
   expect(explanation.steps.at(-1)?.endsWith('= '+explanation.result)).toBe(true);
  }
 });
});

describe('Independent BET and side BONUS variations',()=>{
 const item=MULTIPLIER_ITEMS.find(i=>i.id==='royal-straight-flush')!;
 const question={item,bet:50,cards:item.example.split(' '),kind:'bet' as const};
 it('also generates sixth cards for ordinary single combinations without changing the answer',()=>{
  let six=0,five=0;
  for(let i=0;i<150;i++){
   const q=nextMultiplierQuestion(undefined,['straight']);
   const rank=rankHand(q.cards);
   expect(rank.hand).toBe('straight');expect(rank.second).toBeNull();
   if(q.cards.length===6)six++;else five++;
  }
  expect(six).toBeGreaterThan(0);expect(five).toBeGreaterThan(0);
 });
 it('uses the best hand only and the 30% six-card table',()=>{
  const q=withBetBonus(question,[],()=>0);
  expect(q.bonus).toEqual({stake:5,mode:'reduced',coefficient:300,profit:1500});
  expect(gradeMultiplier(q,'150','7500').payoutCorrect).toBe(true);
  expect(gradeBetBonus(q,'').correct).toBe(false);
  expect(gradeBetBonus(q,'5000').correct).toBe(false);
  expect(gradeBetBonus(q,'1500')).toEqual({expected:1500,required:true,correct:true});
 });
 it('generates no bonus, full bonus and exchanged/cancelled bonus',()=>{
  const straight=MULTIPLIER_ITEMS.find(i=>i.id==='straight')!;
  const q={item:straight,bet:50,cards:straight.example.split(' ')};
  expect(withBetBonus(q,[],()=>.99).bonus).toEqual({stake:0,mode:'none',coefficient:0,profit:0});
  expect(withBetBonus(q,[],()=>0).bonus).toEqual({stake:5,mode:'full',coefficient:25,profit:125});
  const values=[0,.99,0];const exchanged=withBetBonus(q,[],()=>values.shift()??0);
  expect(exchanged.bonus).toEqual({stake:5,mode:'exchange',coefficient:0,profit:0});
  expect(gradeBetBonus(exchanged,'')).toEqual({expected:0,required:false,correct:true});
  expect(gradeBonusMultiplier(exchanged,'')).toEqual({expected:0,required:false,correct:true});
  expect(gradeBetBonus(exchanged,'0').correct).toBe(true);
  expect(gradeBetBonus(withBetBonus(q,[],()=>.99),'').correct).toBe(true);
 });
 it('records bonus correctness independently of BET and ignores legacy records without bonus',()=>{
  const base={style:'traps' as const,kind:'bet' as const,expected:item.id,answer:item.id,stake:50,coefficient:150,enteredCoefficient:150,profit:7500,enteredProfit:7500};
  expect(drillBonusCorrect(base)).toBeUndefined();
  expect(drillPerfect(base)).toBe(true);
  const d={...base,bonus:{...withBetBonus(question,[],()=>0).bonus!,enteredProfit:5000}};
  expect(drillBonusCorrect(d)).toBe(false);
  expect(drillPerfect(d)).toBe(false);
  expect(drillPerfect({...d,bonus:{...d.bonus,enteredProfit:d.bonus.profit}})).toBe(true);
 });
 it('increases side bonus exposure after bonus-only mistakes without changing BET correctness',()=>{
  const bonus=withBetBonus(question,[],()=>0).bonus!;
  const attempt={style:'traps' as const,kind:'bet' as const,expected:item.id,answer:item.id,coefficient:150,enteredCoefficient:150,stake:50,profit:7500,enteredProfit:7500,bonus:{...bonus,enteredProfit:0}};
  const history=Array(30).fill(attempt);
  const run=(h:typeof history)=>Array.from({length:100},(_,i)=>withBetBonus(question,h,()=>i/100).bonus!.stake>0).filter(Boolean).length;
  expect(run(history)).toBeGreaterThan(run([]));
  expect(run(history.map(d=>({...d,bonus:{...d.bonus,enteredProfit:d.bonus.profit}})))).toBe(run([]));
 });
});

describe('Combined BET + BONUS with independent bonus multiplier',()=>{
 for(const hardBet of [false,true])for(const hardBonus of [false,true]){
  it('keeps stakes independent in normal and adaptive rounds, hard BET '+hardBet+', hard BONUS '+hardBonus,()=>{
   const settings={hardBet,hardBonus};
   const checkBonus=(value:number)=>{
    expect(value%5).toBe(0);
    expect(value).toBeGreaterThanOrEqual(hardBonus?30:5);
    expect(value).toBeLessThanOrEqual(hardBonus?95:25);
   };
   for(let i=0;i<50;i++){
    const a=nextMultiplierQuestion(undefined,undefined,Math.random,true,settings);
    const b=nextTrapQuestion('bet',[],undefined,Math.random,true,settings);
    for(const q of [a,b]){
     expect(q.bet%5).toBe(0);
     expect(q.bet).toBeGreaterThanOrEqual(hardBet?105:15);
     expect(q.bet).toBeLessThanOrEqual(hardBet?985:100);
     checkBonus(q.bonus!.stake);
     expect(q.bonus!.profit).toBe(q.bonus!.stake*q.bonus!.coefficient);
    }
    checkBonus(nextBonusQuestion(undefined,Math.random,settings).bet);
    checkBonus(nextTrapQuestion('bonus',[],undefined,Math.random,false,settings).bet);
   }
  });
 }
 it('changes only the selected amount, preserving cards, bonus rules and original record',()=>{
  const item=MULTIPLIER_ITEMS.find(i=>i.id==='royal-straight-flush')!;
  const q=withBetBonus({item,bet:50,cards:item.example.split(' ')},[],()=>0,true);
  const highBet=changeStake(q,'bet',{hardBet:true},[],()=>0);
  expect(highBet).toEqual({...q,bet:105});
  const highBoth=changeStake(highBet,'bonus',{hardBonus:true},[],()=>0);
  expect(highBoth).toEqual({...highBet,bonus:{...q.bonus,stake:30,profit:9000}});
  expect(changeStake(highBoth,'bet',{},[],()=>0).bet).toBe(15);
  expect(changeStake(highBoth,'bonus',{},[],()=>0).bonus).toEqual(q.bonus);
  expect(q.bonus?.profit).toBe(1500);
 });
 it('checks the bonus coefficient separately from the payout and legacy records',()=>{
  const item=MULTIPLIER_ITEMS.find(i=>i.id==='royal-straight-flush')!;
  const q=withBetBonus({item,bet:50,cards:item.example.split(' ')},[],()=>0,true);
  expect(gradeBonusMultiplier(q,'')).toEqual({expected:300,required:true,correct:false});
  expect(gradeBonusMultiplier(q,'300').correct).toBe(true);
  expect(gradeBonusMultiplier(q,'1000').correct).toBe(false);
  const base={style:'traps' as const,kind:'bet' as const,combined:true,expected:item.id,answer:item.id,coefficient:150,enteredCoefficient:150,profit:7500,enteredProfit:7500,bonus:{...q.bonus!,enteredProfit:q.bonus!.profit}};
  expect(drillBonusCoefficientCorrect(base)).toBeUndefined();
  expect(drillPerfect(base)).toBe(true);
  const wrong={...base,bonus:{...base.bonus,enteredCoefficient:1000}};
  expect(drillBonusCorrect(wrong)).toBe(true);expect(drillBonusCoefficientCorrect(wrong)).toBe(false);expect(drillPerfect(wrong)).toBe(false);
  expect(drillPerfect({...wrong,bonus:{...wrong.bonus,enteredCoefficient:300}})).toBe(true);
 });
});

describe('Blank numeric inputs are zero',()=>{
 it('accepts blank coefficient and profit for a zero payout, but not a positive payout',()=>{
  const item=TRAP_ITEMS.find(i=>i.id==='noGame')!;
  expect(gradeMultiplier({item,bet:160,cards:[]},'','')).toEqual({coefficientCorrect:true,payoutCorrect:true,expected:0});
  const flush=MULTIPLIER_ITEMS.find(i=>i.id==='flush')!;
  expect(gradeMultiplier({item:flush,bet:160,cards:[]},'','')).toEqual({coefficientCorrect:false,payoutCorrect:false,expected:800});
 });
 it('treats blank active bonus fields as zero, while preserving wrong answers on payable bonuses',()=>{
  const pair=MULTIPLIER_ITEMS.find(i=>i.id==='pair')!;
  const q={item:pair,bet:50,cards:pair.example.split(' '),bonus:{stake:5,mode:'full' as const,coefficient:0,profit:0}};
  expect(gradeBetBonus(q,'')).toEqual({expected:0,required:true,correct:true});
  expect(gradeBonusMultiplier(q,'')).toEqual({expected:0,required:true,correct:true});
  const payable={...q,bonus:{stake:5,mode:'full' as const,coefficient:50,profit:250}};
  expect(gradeBetBonus(payable,'').correct).toBe(false);
  expect(gradeBonusMultiplier(payable,'').correct).toBe(false);
 });
 it('does not include a cancelled side bonus in bonus accuracy',()=>{
  const d={style:'normal' as const,kind:'bet' as const,expected:'flush',answer:'flush',coefficient:5,enteredCoefficient:5,profit:800,enteredProfit:800,bonus:{stake:10,mode:'exchange' as const,coefficient:0,profit:0,enteredProfit:0}};
  expect(drillBonusCorrect(d)).toBeUndefined();
  expect(drillBonusCoefficientCorrect(d)).toBeUndefined();
  expect(drillPerfect(d)).toBe(true);
 });
});

describe('Manual check without a combination',()=>{
 it('records an omitted hand as a distinct incorrect answer even for No game',()=>{
  expect(recordedHandAnswer('')).toBe(UNANSWERED_HAND);
  expect(recordedHandAnswer('noGame')).toBe('noGame');
  const d={style:'traps' as const,kind:'bet' as const,expected:'noGame',answer:recordedHandAnswer(''),coefficient:0,enteredCoefficient:0,profit:0,enteredProfit:0};
  expect(drillPerfect(d)).toBe(false);
  expect(drillPerfect({...d,answer:'noGame'})).toBe(true);
 });
});

describe('Keypad Done accepts blank zeros',()=>{
 it('checks Ace-King and two pair without requiring explicit bonus zeros',()=>{
  for(const id of ['aceKing','twoPair']){
   const item=MULTIPLIER_ITEMS.find(i=>i.id===id)!;
   const q={item,bet:170,cards:item.example.split(' '),bonus:{stake:10,mode:'full' as const,coefficient:0,profit:0}};
   expect(multiplierAutoReady(q,id,String(item.coefficient),String(170*item.coefficient),'','')).toBe(true);
   expect(gradeBonusMultiplier(q,'').correct).toBe(true);
   expect(gradeBetBonus(q,'').correct).toBe(true);
   expect(gradeBonusMultiplier(q,'1').correct).toBe(false);
  }
 });
 it('does not treat absent positive answers as complete and accepts explicit wrong answers for grading',()=>{
  const item=MULTIPLIER_ITEMS.find(i=>i.id==='flush')!;
  const q={item,bet:160,cards:item.example.split(' '),bonus:{stake:10,mode:'full' as const,coefficient:50,profit:500}};
  expect(multiplierAutoReady(q,'flush','5','800','','')).toBe(false);
  expect(multiplierAutoReady(q,'flush','5','800','0','0')).toBe(true);
  expect(gradeBonusMultiplier(q,'0').correct).toBe(false);
  expect(multiplierAutoReady(q,'flush','5','800','50','500')).toBe(true);
  expect(multiplierAutoReady(q,'','5','800','50','500')).toBe(false);
 });
 it('accepts empty zero answers in BONUS-only and cancelled or absent side bonus rounds',()=>{
  const item=TRAP_ITEMS.find(i=>i.id==='noGame')!;
  expect(multiplierAutoReady({item,bet:10,cards:[],kind:'bonus'},'noGame','','','','')).toBe(true);
  const flush=MULTIPLIER_ITEMS.find(i=>i.id==='flush')!;
  for(const bonus of [{stake:0,mode:'none' as const,coefficient:0,profit:0},{stake:10,mode:'exchange' as const,coefficient:0,profit:0}]){
   expect(multiplierAutoReady({item:flush,bet:160,cards:[],bonus},'flush','5','800','','')).toBe(true);
  }
 });
});
