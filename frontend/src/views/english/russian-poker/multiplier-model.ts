import { HANDS, handName, type HandId } from './model';
import { OTIUM_ANTES } from './otium';

export type MultiplierItem = { id:string; label:string; detail?:string; coefficient:number };
const combined = (id:string,label:string,detail:string,first:HandId,second:HandId):MultiplierItem=>({
 id,label,detail,coefficient:handName(first).multiplier+handName(second).multiplier,
});
export const MULTIPLIER_ITEMS: readonly MultiplierItem[] = [
 ...HANDS.filter(h=>h.id!=='noGame').map(h=>({id:h.id,label:h.en,coefficient:h.multiplier})),
 combined('pair-ak','Two pairs','One pair + Ace-King','pair','aceKing'),
 combined('two-pair-ak','Three pairs','Two pair + Ace-King','twoPair','aceKing'),
 combined('three-pairs-six','Three pairs','Six cards: two pair + two pair','twoPair','twoPair'),
 combined('trips-ak','Three of a kind + Ace-King','Two combinations','trips','aceKing'),
 combined('full-house-ak','Full house + Ace-King','Two combinations','fullHouse','aceKing'),
 combined('double-straight','Straight + Straight','Two combinations','straight','straight'),
 combined('flush-straight','Flush + Straight','Two combinations','flush','straight'),
 combined('royal-straight-flush','Royal flush + Straight flush','Two combinations','royal','straightFlush'),
];
export type MultiplierQuestion={item:MultiplierItem;bet:number};
export function nextMultiplierQuestion(previous?:MultiplierQuestion, remainingIds?:readonly string[], rng=Math.random):MultiplierQuestion {
 const all=MULTIPLIER_ITEMS.filter(item=>item.id!==previous?.item.id);
 const unused=remainingIds?.length?all.filter(item=>remainingIds.includes(item.id)):all;
 const choices=unused.length?unused:all;
 const item=choices[Math.floor(rng()*choices.length)];
 const bets=OTIUM_ANTES.map(n=>n*2).filter(n=>n!==previous?.bet);
 return {item,bet:bets[Math.floor(rng()*bets.length)]};
}
export function gradeMultiplier(q:MultiplierQuestion,coefficient:string,payout:string) {
 const expected=q.bet*q.item.coefficient;
 return {coefficientCorrect:coefficient.trim()!==''&&Number(coefficient)===q.item.coefficient,
 payoutCorrect:payout.trim()!==''&&Number(payout)===expected,expected};
}
