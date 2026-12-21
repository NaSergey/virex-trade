import {describe,it,expect} from 'vitest';
import { OTIUM, bonusProfit, otiumAlias } from './otium';
import { makeDeal, rankHand, qualifies, settleBox, multiplier, type Box, type Weakness } from './model';
const c=(s:string)=>s.split(' ');
const box=(text:string, other:Partial<Box>={}):Box=>({id:1,cards:c(text),ante:25,bet:50,action:'bet',purchase:'none',insurance:0,...other});
describe('Russian poker rules',()=>{
  it('qualifies only Ace-King or pair and higher, regardless of suits',()=>{
    expect(qualifies(rankHand(c('As Qd 9c 6h 2s')))).toBe(false);
    expect(qualifies(rankHand(c('As Kd 9c 6h 2s')))).toBe(true);
    expect(qualifies(rankHand(c('2s 2d 9c 6h 3s')))).toBe(true);
  });
  it('uses BET profit only on qualified win; returns Ante and BET separately',()=>{
    const dealer=rankHand(c('7s 7d 9c 4h 2s'));
    const result=settleBox(dealer,box('As Ks Qs Js 3s'));
    expect(result).toMatchObject({outcome:'win',payout:250,returned:75,collected:0});
  });
  it('no game pays Ante and insurance, folds take Ante, ties return stakes',()=>{
    expect(settleBox(rankHand(c('As Qd 9c 6h 2s')),box('5c 5d 5h 8c 4s',{insurance:50}))).toMatchObject({outcome:'noGame',payout:75,returned:125,collected:0});
    expect(settleBox(rankHand(c('As Qd 9c 6h 2s')),box('5c 5d 5h 8c 4s',{action:'fold',bet:0}))).toMatchObject({outcome:'fold',payout:0,returned:0,collected:25});
    expect(settleBox(rankHand(c('9s 8d 7h 6c 5s')),box('9c 8h 7s 6d 5c 4d',{purchase:'sixth'}))).toMatchObject({outcome:'tie',payout:0,returned:75,collected:25});
  });
  it.each([
    ['9d Ts Qd Qc Jh 8c','straight','pair',5],
    ['5s 6d 7c 8h 9s Ts','straight','straight',8],
    ['As Ks Qs Js Ts 9s','royal','straightFlush',150],
    ['5c 5d 5h Ac Ad Ks','fullHouse','aceKing',8],
    ['Qh Qd 8c 8h 3c 3d','twoPair','twoPair',3],
    ['Jh 9h 7h 6h 5h 8s','flush','straight',9],
    ['Ac Qc Jc Tc 9c 8s','flush','straight',9],
    ['Kd Ac Qc Jc Tc 9c','flush','aceKing',6],
    ['Ah Kh 8c 8d 3s','pair','aceKing',2],
    ['8c 8d Ah Qs 3c 7h','pair',null,1],
  ] as const)('counts distinct significant cards: %s',(text,main,second,pay)=>{
    const hand=rankHand(c(text)); expect(hand.hand).toBe(main); expect(hand.second?.hand??null).toBe(second);expect(multiplier(hand)).toBe(pay);
  });
  it('recognizes instructor examples and explicit bonus columns',()=>{
    const pair=rankHand(c('Ah Ac Kh Th 6h'));
    const two=rankHand(c('Ah Ac Kh 9c 9h'));
    const trips=rankHand(c('Tc Ts Th Ac Kh'));
    expect(multiplier(pair)).toBe(2); expect(otiumAlias(pair)).toContain('Two pairs');
    expect(multiplier(two)).toBe(3); expect(otiumAlias(two)).toContain('Three pairs');
    expect(multiplier(trips)).toBe(4);
    expect(bonusProfit('straight',5,'30')).toBe(40);
    expect(bonusProfit('royal',10,'100')).toBe(10000);
    expect(bonusProfit('trips',5,'100')).toBe(0);
  });
  it('pays three times BET for AA KK 55 without adding Ace-King again',()=>{
    const dealer=rankHand(c('7s 7d 9c 4h 2s'));
    const result=settleBox(dealer,box('As Ah Ks Kh 5s 5h',{purchase:'sixth'}));
    expect(result).toMatchObject({outcome:'win',payout:150,returned:75,collected:25});
    expect(multiplier(rankHand(c('As Ah Ks Kh 5s')))).toBe(2);
  });
  it('never pays a second combination when primary loses or ties',()=>{
    const result=settleBox(rankHand(c('7s 7d 7c 4h 2s')),box('Qh Qd 8c 8h 3c 3d',{purchase:'sixth'}));
    expect(result).toMatchObject({outcome:'lose',payout:0,returned:0,collected:100});
  });
  it('generates unique cards and legal bets across all modes and focus types',()=>{
    let seed=20261215; const rng=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
    const focuses:Weakness[]=['dealer','hand','outcome','payout','double'];
    for(let i=0;i<500;i++){
      const mode=(['basic','advanced','weak'] as const)[i%3];const deal=makeDeal(mode,mode==='weak'?focuses[i%5]:undefined,rng);
      const all=[...deal.dealer,...deal.boxes.flatMap(b=>b.cards)];
      expect(new Set(all).size).toBe(all.length);expect(deal.dealer).toHaveLength(5);
      expect(deal.boxes.length).toBeGreaterThanOrEqual(1);expect(deal.boxes.length).toBeLessThanOrEqual(4);
      for(const b of deal.boxes){
        expect(b.cards.length).toBe(b.purchase==='sixth'?6:5);
        expect(b.ante).toBeGreaterThanOrEqual(OTIUM.anteMin);
        expect(b.ante).toBeLessThanOrEqual(OTIUM.anteMax);
        expect(b.bet).toBe(b.action==='fold'?0:b.ante*2);
        const result=settleBox(rankHand(deal.dealer),b);
        expect(result.payout).toBeGreaterThanOrEqual(0);
        expect(result.returned+result.collected).toBe(b.ante+b.bet+b.insurance+(b.purchase==='none'?0:b.ante));
        if(b.insurance){expect(b.insurance).toBeLessThanOrEqual(b.ante*multiplier(result.hand));expect(b.insurance).toBeGreaterThanOrEqual(b.ante);}
      }
    }
  });
});
