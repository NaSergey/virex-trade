import { HANDS, betMultiplier, rankHand, multiplier, type HandId } from './model';
import { BONUS_ROWS } from './otium';
import { drawStake } from '../poker-hub/stakes';

export type MultiplierItem = { id:string; label:string; detail?:string; coefficient:number; example:string; first:HandId; second?:HandId };
const combined = (id:string,label:string,detail:string,first:HandId,second:HandId,example:string):MultiplierItem=>({
 id,label,detail,first,second,example,coefficient:betMultiplier(first,second),
});
export const MULTIPLIER_ITEMS: readonly MultiplierItem[] = [
 ...HANDS.filter(h=>h.id!=='noGame').map(h=>({id:h.id,label:h.en,coefficient:h.multiplier,example:h.example,first:h.id})),
 combined('pair-ak','Two pairs','One pair + Ace-King','pair','aceKing','Ah Ac Kh Th 6h'),
 combined('two-pair-ak','Three pairs','Two pair + Ace-King','twoPair','aceKing','Ah Ac Kh 9c 9h'),
 combined('three-pairs-six','Three pairs','Six cards: two pair + two pair','twoPair','twoPair','Qh Qd 8c 8h 3c 3d'),
 combined('trips-ak','Three of a kind + Ace-King','Two combinations','trips','aceKing','Tc Ts Th Ac Kh'),
 combined('full-house-ak','Full house + Ace-King','Two combinations','fullHouse','aceKing','5c 5d 5h Ac Ad Ks'),
 combined('straight-pair','Straight + Pair','Two combinations','straight','pair','9d Ts Qd Qc Jh 8c'),
 combined('double-straight','Straight + Straight','Two combinations','straight','straight','5s 6h 7c 8d 9s Th'),
 combined('flush-ak','Flush + Ace-King','Two combinations','flush','aceKing','Kd Ac Qc Jc Tc 9c'),
 combined('flush-straight','Flush + Straight','Two combinations','flush','straight','Jh 9h 7h 6h 5h 8s'),
 combined('royal-straight-flush','Royal flush + Straight flush','Two combinations','royal','straightFlush','As Ks Qs Js Ts 9s'),
];
export type BonusMode='full'|'reduced'|'exchange';
export type BetBonus={stake:number;mode:BonusMode|'none';coefficient:number;profit:number};
export type BonusAttempt=BetBonus&{enteredProfit:number;enteredCoefficient?:number};
export type MultiplierQuestion={item:MultiplierItem;bet:number;cards:string[];kind?:'bet'|'bonus';bonusMode?:BonusMode;bonus?:BetBonus;trap?:string};
const RANKS='23456789TJQKA', SUITS='shdc';
function shuffle<T>(values:readonly T[],rng:()=>number):T[]{
 const a=[...values];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;
}
export function cardsForMultiplier(item:MultiplierItem,rng=Math.random):string[]{
 const template=item.example.split(' ');
 const isSequence=['straight','straightFlush','royal'].includes(item.first)||!!item.second&&['straight','straightFlush','royal'].includes(item.second);
 const hasAceKing=item.first==='aceKing'||item.second==='aceKing';
 for(let attempt=0;attempt<32;attempt++){
  const suits=shuffle([...SUITS],rng);
  const movable=[...RANKS].filter(r=>!hasAceKing||!['A','K'].includes(r));
  const ranks=shuffle(movable,rng);
  const min=Math.min(...template.map(c=>RANKS.indexOf(c[0]))),max=Math.max(...template.map(c=>RANKS.indexOf(c[0])));
  const offset=Math.floor(rng()*(RANKS.length-(max-min)))-min;
  const cards=template.map(c=>{
   const rank=isSequence?(item.first==='royal'?c[0]:RANKS[RANKS.indexOf(c[0])+offset]):(movable.includes(c[0])?ranks[movable.indexOf(c[0])]:c[0]);
   return rank+suits[SUITS.indexOf(c[1])];
  });
  const hand=rankHand(cards);
  if(hand.hand===item.first&&(hand.second?.hand??undefined)===item.second&&multiplier(hand)===item.coefficient)return shuffle(cards,rng);
 }
 // All source examples are verified against the game evaluator in tests.
 const suits=shuffle([...SUITS],rng);
 return shuffle(template.map(c=>c[0]+suits[SUITS.indexOf(c[1])]),rng);
}

/** A purchased sixth card may leave the original hand unchanged. Only add a
 * card if the full evaluator still recognizes exactly the advertised hand. */
function maybeSixth(cards:string[],item:MultiplierItem,rng:()=>number):string[]{
 if(cards.length!==5||rng()>=.35)return cards;
 const deck=shuffle([...RANKS].flatMap(rank=>[...SUITS].map(suit=>rank+suit)).filter(c=>!cards.includes(c)),rng);
 const extra=deck.find(c=>{const ranked=rankHand([...cards,c]);return ranked.hand===item.first&&ranked.second?.hand===item.second;});
 return extra?shuffle([...cards,extra],rng):cards;
}

// Arithmetic drills use training stakes. Table odds and recorded replays stay intact.
export type NumberDifficulty={hardBet?:boolean;hardBonus?:boolean};
const range=(low:number,high:number)=>Array.from({length:(high-low)/5+1},(_,i)=>low+i*5);
const betPools={normal:range(15,100),hard:range(105,985)};
const bonusPools={normal:range(5,25),hard:range(30,95)};

function practiceStake(kind:'bet'|'bonus',history:readonly DrillAttempt[],rng:()=>number,numbers:NumberDifficulty,previous?:number) {
 const samples=history.slice(0,80).flatMap(a=>{
   if(kind==='bet' && a.kind!=='bet')return [];
   const stake=a.kind===kind?attemptStake(a):a.bonus?.stake;
   return stake?[{stake,wrong:kind==='bet'?arithmeticWrong(a):drillBonusCorrect(a)===false}]:[];
 });
 const pool=kind==='bet'?betPools[numbers.hardBet?'hard':'normal']:bonusPools[numbers.hardBonus?'hard':'normal'];
 // Keep the full range in rotation, but favour bets like 35, 65 and 85.
 const preferUneven=kind==='bet' && rng()<0.6;
 const choices=pool.filter(n=>n!==previous && (!preferUneven || (n%10===5 && n%25!==0)));
 return drawStake(choices,'russian-'+kind,samples,rng);
}
// Redraw only the selected amount, keeping the hand, markers and other stake.
export function changeStake(q:MultiplierQuestion,kind:'bet'|'bonus',numbers:NumberDifficulty,history:readonly DrillAttempt[],rng=Math.random):MultiplierQuestion {
 if(kind===(q.kind??'bet'))return {...q,bet:practiceStake(kind,history,rng,numbers,q.bet)};
 if(kind!=='bonus'||!q.bonus?.stake)return q;
 const stake=practiceStake('bonus',history,rng,numbers,q.bonus.stake);
 return {...q,bonus:{...q.bonus,stake,profit:stake*q.bonus.coefficient}};
}

export function nextMultiplierQuestion(previous?:MultiplierQuestion, remainingIds?:readonly string[], rng=Math.random,forceBonus=false,numbers:NumberDifficulty={}):MultiplierQuestion {
 const all=MULTIPLIER_ITEMS.filter(item=>item.id!==previous?.item.id);
 const unused=remainingIds?.length?all.filter(item=>remainingIds.includes(item.id)):all;
 const choices=unused.length?unused:all;
 const item=choices[Math.floor(rng()*choices.length)];
 const bet=practiceStake('bet',[],rng,numbers,previous?.bet);
 return withBetBonus({item,bet,cards:maybeSixth(cardsForMultiplier(item,rng),item,rng),kind:'bet'},[],rng,forceBonus,numbers);
}
export function nextBonusQuestion(previous?:MultiplierQuestion,rng=Math.random,numbers:NumberDifficulty={}):MultiplierQuestion{
 const items=BONUS_ROWS.filter(row=>row.hand!==previous?.item.id);
 const row=items[Math.floor(rng()*items.length)];
 const mode=(['full','reduced','exchange'] as const)[Math.floor(rng()*3)];
 const base=MULTIPLIER_ITEMS.find(item=>item.id===row.hand)!;
 const cards=cardsForMultiplier(base,rng);
 if(mode==='reduced'){
  const deck=[...RANKS].flatMap(rank=>[...SUITS].map(suit=>rank+suit));
  const extra=shuffle(deck.filter(c=>!cards.includes(c)),rng).find(c=>rankHand([...cards,c]).hand===row.hand);
  if(!extra)throw new Error('No valid sixth card');
  cards.push(extra);
 }
 const bet=practiceStake('bonus',[],rng,numbers,previous?.bet);
 return {kind:'bonus',bonusMode:mode,item:{...base,coefficient:mode==='full'?row.full:mode==='reduced'?row.reduced:0},bet,cards:shuffle(cards,rng)};
}
export function gradeMultiplier(q:MultiplierQuestion,coefficient:string,payout:string) {
 const expected=q.bet*q.item.coefficient;
 return {coefficientCorrect:Number(coefficient)===q.item.coefficient,
 payoutCorrect:Number(payout)===expected,expected};
}

export type MentalMultiplication = { method:string; steps:string[]; result:number };

/** Short, integer arithmetic shortcuts for the actual Otium stake and factor. */
export function explainMultiplication(stake:number, factor:number,locale:'en'|'ru'|'ka'='ru'):MentalMultiplication {
 const l=(ru:string,en:string,ka:string)=>locale==='en'?en:locale==='ka'?ka:ru;
 const result=stake*factor;
 const eq=(a:number,b:number)=>`${a} × ${b} = ${a*b}`;
 const make=(method:string,steps:string[]):MentalMultiplication=>({method,steps,result});
 if(stake===0||factor===0)return make(l('Любое число, умноженное на 0, даёт 0.','Any number multiplied by zero is zero.','ნებისმიერი რიცხვი ნულზე გამრავლებისას ნულია.'),[eq(stake,factor)]);
 if(factor===1||stake===1)return make(l('При умножении на 1 число не меняется.','Multiplying by one leaves the number unchanged.','ერთზე გამრავლებისას რიცხვი უცვლელია.'),[eq(stake,factor)]);
 const powerOfTen=(n:number)=>/^10*$/.test(String(n));
 if(powerOfTen(factor)||powerOfTen(stake)){
  const power=powerOfTen(factor)?factor:stake, value=powerOfTen(factor)?stake:factor;
  return make(l(`При умножении на ${power} допиши нули справа.`,`To multiply by ${power}, append zeros.`,`${power}-ზე გასამრავლებლად მიაწერე ნულები.`),[eq(value,power)]);
 }
 if(factor===5||stake===5||factor===50||factor===500){
  const a=stake===5?factor:stake,b=stake===5?stake:factor,round=b*2,intermediate=a*round;
  return make(l(`Умножь на ${round}, затем раздели пополам.`,`Multiply by ${round}, then halve the result.`,`გაამრავლე ${round}-ზე და გაყავი ორზე.`),[eq(a,round),`${intermediate} ÷ 2 = ${result}`]);
 }
 if(factor===25||factor===250){
  const round=factor*4,intermediate=stake*round;
  return make(l(`Умножь на ${round}, затем раздели на 4 (дважды пополам).`,`Multiply by ${round}, then divide by four (halve twice).`,`გაამრავლე ${round}-ზე და გაყავი ოთხზე (ორჯერ გაანახევრე).`),[eq(stake,round),`${intermediate} ÷ 4 = ${result}`]);
 }
 if(factor===15||factor===150||factor===1500){
  const round=factor*2/3,base=stake*round,half=base/2;
  return make(l(`Умножь на ${round} и прибавь половину результата.`,`Multiply by ${round} and add half the result.`,`გაამრავლე ${round}-ზე და დაუმატე შედეგის ნახევარი.`),[eq(stake,round),`${base} ÷ 2 = ${half}`,`${base} + ${half} = ${result}`]);
 }
 if(factor===2||factor===4||factor===8){
  const steps:string[]=[];let n=stake;
  for(let i=1;i<factor;i*=2){steps.push(eq(n,2));n*=2;}
  return make(l('Удваивай число последовательно.','Double the number repeatedly.','რიცხვი თანმიმდევრულად გააორმაგე.'),steps);
 }
 if(factor===3)return make(l('Удвой ставку и прибавь ещё одну ставку.','Double the stake and add one more stake.','გააორმაგე ფსონი და დაუმატე კიდევ ერთი ფსონი.'),[eq(stake,2),`${stake*2} + ${stake} = ${result}`]);
 if(factor===7||factor===6){
  const five=stake*5,extra=stake*(factor-5);
  return make(l(`Разложи ${factor} на 5 + ${factor-5}.`,`Split ${factor} into 5 + ${factor-5}.`,`დაშალე ${factor} ასე: 5 + ${factor-5}.`),[eq(stake,5),eq(stake,factor-5),`${five} + ${extra} = ${result}`]);
 }
 if(factor%10===0){
  let core=factor,scale=1;while(core%10===0){core/=10;scale*=10;}
  const inner=explainMultiplication(stake,core,locale);
  return make(l(`Сначала умножь на ${core}, потом на ${scale}.`,`Multiply by ${core} first, then by ${scale}.`,`ჯერ გაამრავლე ${core}-ზე, შემდეგ ${scale}-ზე.`),[...inner.steps,eq(inner.result,scale)]);
 }
 // Near a round ten, subtract the difference instead of multiplying by a
 // less convenient number (e.g. ×9 = ×10 − ×1).
 const upper=Math.ceil(factor/10)*10,delta=upper-factor;
 if(delta<=2){
  const full=stake*upper,subtract=stake*delta;
  return make(l(`Умножь на ${upper} и вычти лишнее (${delta} × ставка).`,`Multiply by ${upper}, then subtract the excess (${delta} × stake).`,`გაამრავლე ${upper}-ზე და გამოაკელი ზედმეტი (${delta} × ფსონი).`),[eq(stake,upper),eq(stake,delta),`${full} − ${subtract} = ${result}`]);
 }
 const lower=Math.floor(factor/10)*10,remainder=factor-lower;
 if(lower>0)return make(l(`Разложи ${factor} на ${lower} + ${remainder}.`,`Split ${factor} into ${lower} + ${remainder}.`,`დაშალე ${factor} ასე: ${lower} + ${remainder}.`),[eq(stake,lower),eq(stake,remainder),`${stake*lower} + ${stake*remainder} = ${result}`]);
 return make(l('Разложи ставку на десятки и остаток.','Split the stake into tens and the remainder.','დაშალე ფსონი ათეულებად და ნაშთად.'),[eq(stake,factor)]);
}

const normalizeHandName = (value:string) => value.toLowerCase().replace(/&/g,'+').replace(/\band\b/g,'+').replace(/[^a-z0-9+]/g,'');
const HAND_ALIASES:Record<string,string[]> = {
 aceKing:['Ace King','A K','AK'], pair:['Pair','One pair'], twoPair:['Two pairs','2 pairs','2 pair'],
 trips:['Trips','Three of a kind'], quads:['Quads','Four of a kind'], 'pair-ak':['Two pair','One pair + Ace-King','Pair + AK'],
 'two-pair-ak':['Three pair','3 pairs','Two pair + Ace-King','Two pairs + AK'],
 'three-pairs-six':['Three pair','3 pairs','Two pair + Two pair','Two pairs + Two pairs'],
 'trips-ak':['Trips + AK'], 'full-house-ak':['Full house + AK'],
 'flush-ak':['Flush and Ace-King','Flush + AK','Flush and pair'], 'straight-pair':['Straight and pair','Straight + One pair'], 'double-straight':['Two straights','Double straight'], 'royal-straight-flush':['Royal flush + Straight flush'],
};
export function gradeHandName(item:MultiplierItem,answer:string):boolean{
 const normalized=normalizeHandName(answer);
 return normalized!==''&&[item.label,...(HAND_ALIASES[item.id]??[])].some(name=>normalizeHandName(name)===normalized);
}

export const NO_GAME_ITEM:MultiplierItem={id:'noGame',label:'No game',first:'noGame',coefficient:0,example:'As Qd 9c 6h 2s'};
export const TRAP_ITEMS=[NO_GAME_ITEM,...MULTIPLIER_ITEMS];
export const TRAP_LABELS:Record<string,string>={
 nearStraight:'Почти стрит / повтор ранга', nearFlush:'Четыре карты одной масти', ace:'Туз: младший, старший или разрыв',
 double:'Двойная комбинация или ложная вторая', six:'Шестая карта и лишние пары', royal:'Почти роял / стрит-флеш', bonus:'Бонус без выплаты', mixed:'Контрольная комбинация · разнообразие',
};
const TRAPS:Record<string,string[]>={
 nearStraight:['5s 6d 7c 8h Ts','5s 6d 7c 7h 9s','2s 3d 4c 6h 7s','9s Td Jc Kh As','3s 4d 5c 6h 7s','4s 5d 6c 8h 8s'],
 nearFlush:['As Js 9s 6s 2h','Ks Qs 8s 3s 3d','2s 4s 7s 9s Js','As Js 9s 6s 2h 4d','2h 4h 6h 8h 9c'],
 ace:['As 2d 3h 4c 5s','As 2d 3h 4c 6s','Qs Kd Ah 2c 3s','As Ks 2h 3c 4s','Ts Jd Qh Kc As','As Ad Kh 4c 5s'],
 double:['Ah Ac Kh Th 6h','Ah Ac Kh 9c 9h','Tc Ts Th Ac Kh','5c 5d 5h Ac Ad Ks','5s 6h 7c 8d 9s Th','Jh 9h 7h 6h 5h 8s','As Ks Qs Js Ts 9s','As Ad 9c 9h 2s'],
 six:['Qh Qd 8c 8h 3c 3d','5s 6d 7c 8h 9s 9d','As Ad Ac 6h 6s 2c','As Ad 9c 9h 2s 7d','As 2d 3h 4c 5s 6d','4c 4d 4s 8c 8d 8h','As Ks Qh Jd Tc 2s'],
 royal:['As Ks Qs Js 9s','As Ks Qs Js Th','As Ks Qs Js Ts','5s 6s 7s 8s Ts','5s 6s 7s 8s 9s','As Ks Qs Js Ts 9s'],
};
// A skipped selection is not the valid No game combination. Use a stable
// identifier accepted by existing local and server statistics validators.
export const UNANSWERED_HAND='unanswered';
export function recordedHandAnswer(value:string):string{return value.trim()||UNANSWERED_HAND;}
export type DrillAttempt={cards?:string[];replayed?:true;style:'normal'|'traps';kind:'bet'|'bonus';trap?:string;expected:string;answer:string;coefficient:number;enteredCoefficient:number;profit:number;enteredProfit:number;stake?:number;bonusMode?:BonusMode;bonus?:BonusAttempt;combined?:boolean};

export function replayQuestion(d:DrillAttempt):MultiplierQuestion|null {
 const base=TRAP_ITEMS.find(i=>i.id===d.expected);
 const bet=d.stake??(d.coefficient?d.profit/d.coefficient:undefined);
 if(!base||bet===undefined||!Number.isSafeInteger(bet))return null;
 // Keep the saved stake but apply the current three-pair rule to replays.
 let item=d.kind==='bet' && base.id==='three-pairs-six' ? {...base} : {...base,coefficient:d.coefficient};
 let cards=d.cards?[...d.cards]:cardsForMultiplier(base);
 if(!d.cards&&(d.bonusMode==='reduced'||d.bonus?.mode==='reduced')&&cards.length===5){
  const extra=[...RANKS].flatMap(rank=>[...SUITS].map(suit=>rank+suit)).find(c=>!cards.includes(c)&&rankHand([...cards,c]).hand===base.first&&(d.kind==='bonus'||rankHand([...cards,c]).second?.hand===base.second));
  if(!extra)return null;cards=[...cards,extra];
 }
 // Old saved duplicate-rank straights must be replayed with the corrected hand.
 if(d.kind==='bet'&&d.expected==='double-straight'&&d.cards){const ranked=rankHand(cards);if(ranked.hand==='straight'&&ranked.second?.hand==='pair'){const corrected=TRAP_ITEMS.find(i=>i.id==='straight-pair');if(corrected)item={...corrected};}}
 // Regrade the instructor's flush + Ace-King example on replay as well.
 if(d.kind==='bet'&&d.expected==='flush-straight'&&d.cards){const ranked=rankHand(cards);if(ranked.hand==='flush'&&ranked.second?.hand==='aceKing'){const corrected=TRAP_ITEMS.find(i=>i.id==='flush-ak');if(corrected)item={...corrected};}}
 const bonus=d.bonus?{stake:d.bonus.stake,coefficient:d.bonus.coefficient,profit:d.bonus.profit,mode:d.bonus.mode}:undefined;
 return {item,bet,cards,kind:d.kind,bonusMode:d.bonusMode,bonus,trap:d.trap};
}
export function drillBonusCorrect(d:DrillAttempt):boolean|undefined{
 if(d.kind==='bonus')return d.profit===d.enteredProfit;
 if(d.bonus&&d.bonus.stake>0&&d.bonus.mode!=='exchange')return d.bonus.profit===d.bonus.enteredProfit;
 return undefined;
}
export function drillBonusCoefficientCorrect(d:DrillAttempt):boolean|undefined{
 if(d.kind==='bonus')return d.coefficient===d.enteredCoefficient;
 if(d.bonus&&d.bonus.stake>0&&d.bonus.mode!=='exchange'&&d.bonus.enteredCoefficient!==undefined)return d.bonus.coefficient===d.bonus.enteredCoefficient;
 return undefined;
}
export function drillPerfect(d:DrillAttempt):boolean{
 return d.expected===d.answer&&d.coefficient===d.enteredCoefficient&&d.profit===d.enteredProfit&&drillBonusCorrect(d)!==false&&drillBonusCoefficientCorrect(d)!==false;
}
export function gradeBetBonus(q:MultiplierQuestion,value:string){
 const expected=q.bonus?.profit??0,required=(q.bonus?.stake??0)>0&&q.bonus?.mode!=='exchange';
 return {expected,required,correct:!required||Number(value)===expected};
}
export function gradeBonusMultiplier(q:MultiplierQuestion,value:string){
 const expected=q.bonus?.coefficient??0,required=(q.bonus?.stake??0)>0&&q.bonus?.mode!=='exchange';
 return {expected,required,correct:!required||Number(value)===expected};
}
// An empty numeric input represents zero. Keep nonzero fields pending on
// keypad Done, but never require an explicit zero before checking a round.
export function multiplierAutoReady(q:MultiplierQuestion,hand:string,coefficient:string,payout:string,bonusCoefficient:string,bonusProfit:string):boolean{
 const grade=gradeMultiplier(q,coefficient,payout);
 const bonus=gradeBetBonus(q,bonusProfit);
 const bonusFactor=gradeBonusMultiplier(q,bonusCoefficient);
 const ready=(value:string,expected:number)=>value.trim()!==''||expected===0;
 return !!hand.trim()&&ready(coefficient,q.item.coefficient)&&ready(payout,grade.expected)&&
  (!bonus.required||(ready(bonusCoefficient,bonusFactor.expected)&&ready(bonusProfit,bonus.expected)));
}
const attemptStake=(a:DrillAttempt)=>a.stake??(a.coefficient>0?a.profit/a.coefficient:undefined);
function arithmeticWrong(a:DrillAttempt):boolean{
 const stake=attemptStake(a);
 return stake===undefined?a.coefficient===a.enteredCoefficient&&a.profit!==a.enteredProfit:a.enteredProfit!==stake*a.enteredCoefficient;
}
function errorRate(attempts:readonly DrillAttempt[],matches:(a:DrillAttempt)=>boolean,wrong:(a:DrillAttempt)=>boolean):number{
 let errors=0,total=0;
 for(let i=0;i<attempts.length;i++){
  const a=attempts[i];if(!matches(a))continue;
  const weight=Math.pow(.97,i);total+=weight;if(wrong(a))errors+=weight;
 }
 return errors/(total+2);
}
const bonusModeOf=(a:DrillAttempt)=>a.kind==='bonus'?a.bonusMode:a.bonus?.mode;
const bonusWrong=(a:DrillAttempt)=>drillBonusCorrect(a)===false;
const bonusApplicable=(a:DrillAttempt)=>drillBonusCorrect(a)!==undefined;
const bonusCoefficientWrong=(a:DrillAttempt)=>drillBonusCoefficientCorrect(a)===false;
const bonusCoefficientApplicable=(a:DrillAttempt)=>drillBonusCoefficientCorrect(a)!==undefined;
function bonusPressure(attempts:readonly DrillAttempt[],matches:(a:DrillAttempt)=>boolean=()=>true){
 return .55*errorRate(attempts,a=>matches(a)&&bonusApplicable(a),bonusWrong)+.45*errorRate(attempts,a=>matches(a)&&bonusCoefficientApplicable(a),bonusCoefficientWrong);
}

/** Optional side BONUS, using the best main combination only. The six-card
 * marker uses the exact Otium reduced table; an exchange cancels the bonus. */
export function withBetBonus(q:MultiplierQuestion,history:readonly DrillAttempt[]=[],rng=Math.random,forceBonus=false,numbers:NumberDifficulty={}):MultiplierQuestion{
 const recent=history.slice(0,80);
 const pressure=bonusPressure(recent);
 const presence=.65+.22*pressure;
 if(!forceBonus&&rng()>=presence)return {...q,bonus:{stake:0,mode:'none',coefficient:0,profit:0}};
 const modes:BonusMode[]=q.cards.length===6?['reduced']:['full','exchange'];
 const mode=weightedChoice(modes,m=>(m==='full'?3:1)*(1+5*bonusPressure(recent,a=>bonusModeOf(a)===m)),rng);
 const stake=practiceStake('bonus',recent,rng,numbers);
 const row=BONUS_ROWS.find(r=>r.hand===q.item.first);
 const coefficient=mode==='exchange'||!row?0:mode==='reduced'?row.reduced:row.full;
 return {...q,bonus:{stake,mode,coefficient,profit:stake*coefficient}};
}
/** Error pressure uses a recent, smoothed error rate rather than accumulated
 * mistakes. Correct answers reduce the rate; old answers fade out. */
function drillWeakness(attempts:readonly DrillAttempt[],matches:(a:DrillAttempt)=>boolean):number {
 const hand=errorRate(attempts,matches,a=>a.answer!==a.expected);
 const coefficient=errorRate(attempts,matches,a=>a.enteredCoefficient!==a.coefficient);
 const payout=errorRate(attempts,matches,arithmeticWrong);
 return .55*hand+.25*coefficient+.2*payout;
}
function weightedChoice<T>(items:readonly T[],weight:(item:T)=>number,rng:()=>number):T {
 const weights=items.map(weight);
 let roll=rng()*weights.reduce((sum,w)=>sum+w,0);
 for(let i=0;i<items.length;i++){roll-=weights[i];if(roll<0)return items[i];}
 return items[items.length-1];
}

export function nextTrapQuestion(kind:'bet'|'bonus',history:readonly DrillAttempt[]=[],previous?:MultiplierQuestion,rng=Math.random,forceBonus=false,numbers:NumberDifficulty={}):MultiplierQuestion{
 const candidates:MultiplierQuestion[]=[];
 function addCandidate(cards:string[],trap:string){
  const ranked=rankHand(cards);
  const item=TRAP_ITEMS.find(i=>i.first===ranked.hand&&(kind==='bonus'?!i.second:i.second===ranked.second?.hand));
  if(!item)return; // Existing Otium choices only; never ask an unanswerable question.
  if(kind==='bet')candidates.push({item,bet:0,cards,trap,kind});
  else{
   const bonusMode=cards.length===6?'reduced':rng()<.25?'exchange':'full';
   const row=BONUS_ROWS.find(r=>r.hand===ranked.hand);
   const coefficient=bonusMode==='exchange'||!row?0:bonusMode==='reduced'?row.reduced:row.full;
   candidates.push({item:{...item,coefficient},bet:0,cards,trap,kind,bonusMode});
  }
 }
 // Suit permutations preserve masks; rank shifts add variants without inventing combinations.
 for(const [trap,templates] of Object.entries(TRAPS))for(const template of templates){
  const base=template.split(' ');
  const indices=base.map(c=>RANKS.indexOf(c[0]));
  const lo=Math.min(...indices),hi=Math.max(...indices);
  const shift=trap==='ace'||trap==='royal'||rng()<.45?0:Math.floor(rng()*(13-hi+lo))-lo;
  const suits=shuffle([...SUITS],rng);
  const cards=shuffle(base.map(c=>RANKS[RANKS.indexOf(c[0])+shift]+suits[SUITS.indexOf(c[1])]),rng);
  addCandidate(cards,trap);
 }
 // Templates are intentionally deceptive, but do not cover every Otium hand
 // equally. Add genuine hands for any missing category, not extra copies of
 // already common categories. This provides complete coverage over time.
 const covered=new Set(candidates.map(q=>q.item.id));
 for(const item of TRAP_ITEMS){
  if(covered.has(item.id)||(kind==='bonus'&&item.second))continue;
  const cards=cardsForMultiplier(item,rng);
  addCandidate(kind==='bet'?maybeSixth(cards,item,rng):cards,'mixed');
 }
 const fingerprint=(q:MultiplierQuestion)=>[...q.cards].sort().join(',');
 const distinct=candidates.filter(q=>!previous||fingerprint(q)!==fingerprint(previous));
 const available=distinct.length?distinct:candidates;
 const recent=history.filter(a=>a.kind===kind).slice(0,80);
 const lastTraps=recent.filter(a=>a.style==='traps');
 // Prevent repeating a hand even under a different trap label. Use the last
 // three completed trap rounds, plus the current hand if it was not recorded.
 const cooldown=lastTraps.slice(0,3).map(a=>a.expected);
 if(previous&&cooldown[0]!==previous.item.id)cooldown.unshift(previous.item.id);
 const recentEight=lastTraps.slice(0,8);
 const groups=new Map<string,MultiplierQuestion[]>();
 for(const q of available)groups.set(q.item.id,[...(groups.get(q.item.id)??[]),q]);
 const ids=[...groups.keys()];
 const fresh=ids.filter(id=>!cooldown.slice(0,3).includes(id));
 const balanced=fresh.filter(id=>recentEight.filter(a=>a.expected===id).length<2);
 const targets=balanced.length?balanced:fresh.length?fresh:ids.filter(id=>id!==previous?.item.id);
 const eligible=targets.length?targets:ids;
 // Choose a hand first, independently of the number of templates per hand.
 // About 30% of selections explore the least recently covered hands.
 const explore=rng()<.3;
 const target=weightedChoice(eligible,id=>{
  const exposure=lastTraps.slice(0,20).filter(a=>a.expected===id).length;
  if(explore)return 1/(1+exposure);
  const candidatesForHand=groups.get(id)!;
  const factors=new Set(candidatesForHand.map(q=>q.item.coefficient));
  const hand=errorRate(recent,a=>a.expected===id,a=>a.answer!==a.expected);
  const coefficient=errorRate(recent,a=>factors.has(a.coefficient),a=>a.coefficient!==a.enteredCoefficient);
  const payout=errorRate(recent,a=>factors.has(a.coefficient),arithmeticWrong);
  const confusion=errorRate(recent,a=>a.answer===id&&a.expected!==id,a=>a.answer!==a.expected);
  const bonus=kind==='bet'?bonusPressure(history.slice(0,80),a=>a.expected===id):0;
  return 1+3*hand+1.8*coefficient+1.5*payout+1.1*confusion+2*bonus;
 },rng);
 const handPool=groups.get(target)!;
 const priorTrap=previous?.trap??lastTraps[0]?.trap;
 const otherTraps=handPool.filter(q=>q.trap!==priorTrap);
 const pool=otherTraps.length?otherTraps:handPool;
 // Choose the trap type before the template to avoid counting a type with
 // many templates as more important than an equally weak, rarer type.
 const traps=[...new Set(pool.map(q=>q.trap))];
 const trap=weightedChoice(traps,id=>1+3*drillWeakness(lastTraps,a=>a.trap===id&&a.expected===target),rng);
 const variants=pool.filter(q=>q.trap===trap);
 const selected=weightedChoice(variants,q=>{
  if(explore)return 1;
  if(kind==='bonus')return 1+3*bonusPressure(recent,a=>a.bonusMode===q.bonusMode&&a.coefficient===q.item.coefficient);
  const mode=q.cards.length===6?'reduced':'full';
  return 1+3*bonusPressure(history.slice(0,80),a=>bonusModeOf(a)===mode);
 },rng);
 const bet=practiceStake(kind,history,rng,numbers,previous?.bet);
 if(kind==='bonus')return {...selected,bet};
 return withBetBonus({...selected,bet},history,rng,forceBonus,numbers);
}
