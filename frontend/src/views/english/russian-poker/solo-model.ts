import { HANDS, rankHand, multiplier, settleBox, qualifies, type HandId } from './model';
import { rankOf } from '../dealer/rank';
import { OTIUM_ANTES, BONUS_STAKES, bonusProfit } from './otium';

export const DENOMS = [5, 10, 25, 50, 100] as const;
export type Denom = typeof DENOMS[number];
export type Purchase = 'none' | 'exchange' | 'sixth';
export type Stake = 'ante' | 'bonus' | 'bet';
export type Round = {
  player: string[]; dealer: string[]; deck: string[];
  ante: number; bonus: number; purchase: Purchase; requested: number[];
  fold: boolean; dealerPurchase?: { index: number; variant: boolean; done: boolean; replaced: string[] }; change: { amount: number; denom: Denom } | null;
};
const deck = [...'23456789TJQKA'].flatMap(r => [...'shdc'].map(s => r+s));
const pick = (n: number, rng: () => number) => Math.floor(rng()*n);
function shuffle<T>(values: readonly T[], rng: () => number): T[] {
  const result = [...values];
  for (let i=result.length-1;i>0;i--) {const j=pick(i+1,rng);[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
export function newRound(rng = Math.random): Round {
  // Mix ordinary hands with practice hands so rare multipliers are actually seen.
  const target = rng()<.48 ? HANDS[1+pick(HANDS.length-1,rng)].example.split(' ') : [];
  const suits = shuffle([... 'shdc'], rng);
  const player = target.map(c=>c[0]+suits['shdc'.indexOf(c[1])]);
  const remaining = shuffle(deck.filter(c=>!player.includes(c)),rng);
  if (!player.length) player.push(...remaining.splice(0,5));
  const dealer = remaining.splice(0,5);
  const purchase: Purchase = target.length ? (rng()<.25?'sixth':'none') : (['none','exchange','sixth'] as const)[pick(3,rng)];
  const requested = purchase==='exchange'?shuffle([0,1,2,3,4],rng).slice(0,1+pick(5,rng)):[];
  const changes = [{amount:100,denom:25},{amount:100,denom:50},{amount:50,denom:10},{amount:25,denom:5}] as const;
  return {player,dealer,deck:remaining,ante:OTIUM_ANTES[pick(OTIUM_ANTES.length,rng)],bonus:rng()<.35?BONUS_STAKES[pick(2,rng)]:0,purchase,requested,fold:rng()<.7,change:rng()<.25?changes[pick(changes.length,rng)]:null};
}
export function finishPurchase(round: Round): Round {
  const rest=[...round.deck], player=[...round.player];
  if(round.purchase!=='none') {
    rest.shift(); // one burn
    if(round.purchase==='sixth') player.push(rest.shift()!);
    else for (const index of round.requested) player[index]=rest.shift()!;
  }
  return {...round,player,deck:rest,fold:rankHand(player).hand==='noGame'&&round.fold};
}
// Existing Otium no-game rule, plus an explicitly separate practice variant.
export function offerDealerPurchase(round: Round, rng = Math.random): Round {
  if (round.fold || round.dealerPurchase) return round;
  const ranked = rankHand(round.dealer);
  const variant = qualifies(ranked);
  if (rng() >= (variant ? .15 : .65)) return round;
  const repeated = ['pair','twoPair','trips','fullHouse','quads'].includes(ranked.hand);
  const candidates = round.dealer.map((card,index)=>({card,index}))
    .filter(({card})=>!variant||!repeated||round.dealer.filter(other=>rankOf(other)===rankOf(card)).length>1);
  const chosen = candidates.sort((a,b)=>rankOf(b.card)-rankOf(a.card))[0];
  return {...round,dealerPurchase:{index:chosen.index,variant,done:false,replaced:[]}};
}
export function buyDealerCardStep(round: Round): Round {
  const request = round.dealerPurchase;
  if (!request || request.done || round.fold || round.deck.length < 2) return round;
  const remaining = [...round.deck], dealer = [...round.dealer];
  const originalRank = rankOf(request.replaced[0] ?? dealer[request.index]);
  const replaced = [...request.replaced,dealer[request.index]];
  remaining.shift(); // burn one before every replacement, including repeats
  dealer[request.index] = remaining.shift()!;
  const done = rankOf(dealer[request.index]) !== originalRank;
  return {...round,dealer,deck:remaining,dealerPurchase:{...request,done,replaced}};
}
export function buyDealerCard(round: Round): Round {
  let next = round;
  while(next.dealerPurchase && !next.dealerPurchase.done && !next.fold && next.deck.length>=2) next=buyDealerCardStep(next);
  return next;
}
export function result(round: Round) {
  const hand=rankHand(round.player), dealer=rankHand(round.dealer), bet=round.fold?0:round.ante*2;
  let main=settleBox(dealer,{id:1,cards:round.player,ante:round.ante,bet,action:round.fold?'fold':'bet',purchase:round.purchase,insurance:0});
  if(round.dealerPurchase?.done && !qualifies(dealer) && !round.fold) main={...main,payout:0,reason:'Purchased dealer card; still no game. Return Ante and BET without profit.'};
  const bonus=round.bonus&&round.purchase!=='exchange'?bonusProfit(hand.hand,round.bonus,round.purchase==='sixth'?'30':'100'):0;
  const returnStakes: Record<Stake,boolean>={ante:main.returned>0,bet:main.returned>0,bonus:bonus>0};
  return {hand,dealer,bet,main,bonus,returnStakes,mult:multiplier(hand),profit:main.payout+bonus};
}
/** Written arithmetic and physical chip payout are deliberately graded separately. */
export function checkWrittenPayout(round: Round, main: string, bonus: string) {
  const expected=result(round);
  return {
    mainCorrect:round.fold||(main.trim()!==''&&Number(main)===expected.main.payout),
    bonusCorrect:round.bonus===0||(bonus.trim()!==''&&Number(bonus)===expected.bonus),
  };
}
export const total=(chips: readonly number[])=>chips.reduce((a,b)=>a+b,0);
export function checkChange(change: NonNullable<Round['change']>, collected:boolean, chips:readonly Denom[]) {
  return collected&&total(chips)===change.amount&&chips.every(c=>c===change.denom);
}
export type HandAnswer = HandId | '';
