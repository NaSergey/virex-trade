import { HANDS, handName, rankHand, multiplier, type HandId } from './model';
import { OTIUM_ANTES, BONUS_ROWS, BONUS_STAKES } from './otium';

export type MultiplierItem = { id:string; label:string; detail?:string; coefficient:number; example:string; first:HandId; second?:HandId };
const combined = (id:string,label:string,detail:string,first:HandId,second:HandId,example:string):MultiplierItem=>({
 id,label,detail,first,second,example,coefficient:handName(first).multiplier+handName(second).multiplier,
});
export const MULTIPLIER_ITEMS: readonly MultiplierItem[] = [
 ...HANDS.filter(h=>h.id!=='noGame').map(h=>({id:h.id,label:h.en,coefficient:h.multiplier,example:h.example,first:h.id})),
 combined('pair-ak','Two pairs','One pair + Ace-King','pair','aceKing','Ah Ac Kh Th 6h'),
 combined('two-pair-ak','Three pairs','Two pair + Ace-King','twoPair','aceKing','Ah Ac Kh 9c 9h'),
 combined('three-pairs-six','Three pairs','Six cards: two pair + two pair','twoPair','twoPair','Qh Qd 8c 8h 3c 3d'),
 combined('trips-ak','Three of a kind + Ace-King','Two combinations','trips','aceKing','Tc Ts Th Ac Kh'),
 combined('full-house-ak','Full house + Ace-King','Two combinations','fullHouse','aceKing','5c 5d 5h Ac Ad Ks'),
 combined('double-straight','Straight + Straight','Two combinations','straight','straight','5s 6h 7c 8d 9s Th'),
 combined('flush-straight','Flush + Straight','Two combinations','flush','straight','Jh 9h 7h 6h 5h 8s'),
 combined('royal-straight-flush','Royal flush + Straight flush','Two combinations','royal','straightFlush','As Ks Qs Js Ts 9s'),
];
export type MultiplierQuestion={item:MultiplierItem;bet:number;cards:string[];kind?:'bet'|'bonus';bonusMode?:'full'|'reduced'|'exchange'};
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

export function nextMultiplierQuestion(previous?:MultiplierQuestion, remainingIds?:readonly string[], rng=Math.random):MultiplierQuestion {
 const all=MULTIPLIER_ITEMS.filter(item=>item.id!==previous?.item.id);
 const unused=remainingIds?.length?all.filter(item=>remainingIds.includes(item.id)):all;
 const choices=unused.length?unused:all;
 const item=choices[Math.floor(rng()*choices.length)];
 const bets=OTIUM_ANTES.map(n=>n*2).filter(n=>n!==previous?.bet);
 return {item,bet:bets[Math.floor(rng()*bets.length)],cards:cardsForMultiplier(item,rng)};
}
export function nextBonusQuestion(previous?:MultiplierQuestion,rng=Math.random):MultiplierQuestion{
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
 return {kind:'bonus',bonusMode:mode,item:{...base,coefficient:mode==='full'?row.full:mode==='reduced'?row.reduced:0},bet:BONUS_STAKES[Math.floor(rng()*BONUS_STAKES.length)],cards:shuffle(cards,rng)};
}
export function gradeMultiplier(q:MultiplierQuestion,coefficient:string,payout:string) {
 const expected=q.bet*q.item.coefficient;
 return {coefficientCorrect:coefficient.trim()!==''&&Number(coefficient)===q.item.coefficient,
 payoutCorrect:payout.trim()!==''&&Number(payout)===expected,expected};
}

const normalizeHandName = (value:string) => value.toLowerCase().replace(/&/g,'+').replace(/\band\b/g,'+').replace(/[^a-z0-9+]/g,'');
const HAND_ALIASES:Record<string,string[]> = {
 aceKing:['Ace King','A K','AK'], pair:['Pair','One pair'], twoPair:['Two pairs','2 pairs','2 pair'],
 trips:['Trips','Three of a kind'], quads:['Quads','Four of a kind'], 'pair-ak':['Two pair','One pair + Ace-King','Pair + AK'],
 'two-pair-ak':['Three pair','3 pairs','Two pair + Ace-King','Two pairs + AK'],
 'three-pairs-six':['Three pair','3 pairs','Two pair + Two pair','Two pairs + Two pairs'],
 'trips-ak':['Trips + AK'], 'full-house-ak':['Full house + AK'],
 'double-straight':['Two straights','Double straight'], 'royal-straight-flush':['Royal flush + Straight flush'],
};
export function gradeHandName(item:MultiplierItem,answer:string):boolean{
 const normalized=normalizeHandName(answer);
 return normalized!==''&&[item.label,...(HAND_ALIASES[item.id]??[])].some(name=>normalizeHandName(name)===normalized);
}
