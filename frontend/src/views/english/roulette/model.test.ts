import {describe, expect, it} from 'vitest';
import {BETS,TYPES,RED,WHEEL,NUMBERS,createRound,createDrill,createPositionDeck,sectorStacks,neighbors,settlement,getBet,stakeOf,wins,sameSelection} from './model';

describe('European roulette',()=>{
  const stack=(betId:string,denomination=25,count=1)=>({betId,denomination,count});
  it('covers the actual number, split, street, corner, zero and outside positions',()=>{
    expect(BETS.length).toBe(157);
    expect(new Set(BETS.map(b=>b.id)).size).toBe(BETS.length);
    expect(new Set(BETS.map(b=>b.x+','+b.y)).size).toBe(BETS.length);
    expect(RED.size).toBe(18);
    expect(new Set(WHEEL).size).toBe(37);
    for(const b of BETS){
      expect(new Set(b.numbers).size).toBe(b.numbers.length);
      expect(b.numbers.every(n=>NUMBERS.includes(n))).toBe(true);
      expect((TYPES[b.type].rate+1)*b.numbers.length).toBe(36);
    }
    expect(getBet('split:1-4').numbers).toEqual([1,4]);
    expect(getBet('corner:1-2-4-5').numbers).toEqual([1,2,4,5]);
    expect(getBet('sixLine:1-2-3-4-5-6').numbers).toEqual([1,2,3,4,5,6]);
    expect(BETS.filter(b=>wins(b,0)).length).toBe(7);
    expect(BETS.filter(b=>b.type==='evenMoney').every(b=>!wins(b,0))).toBe(true);
  });
  it('adds the profit and the returned stakes separately',()=>{
    const result=settlement({number:2,stacks:[stack('split:1-2'),stack('trio:0-1-2',5,3),stack('straight:4',100)]});
    expect(result.profit).toBe(25*17+15*11);
    expect(result.returned).toBe(40);
    expect(result.total).toBe(result.profit+40);
    expect(result.lost).toBe(100);
  });
  it('supports only the optional half return on zero for even money',()=>{
    const red=BETS.find(b=>b.label==='RED')!;
    const round={number:0,stacks:[stack(red.id,5),stack('straight:0',5)]};
    expect(settlement(round).total).toBe(180);
    expect(settlement(round,true).total).toBe(182.5);
    expect(settlement(round,true).items[0].half).toBe(true);
  });
  it('has correct announced bets and physical wheel neighbors',()=>{
    expect(sectorStacks('Voisins du Zéro',5).reduce((sum,s)=>sum+s.count,0)).toBe(9);
    expect(sectorStacks('Tiers du Cylindre',5).length).toBe(6);
    expect(sectorStacks('Orphelins',5).length).toBe(5);
    expect(sectorStacks('Jeu Zéro',5).length).toBe(4);
    expect(neighbors(0,2,5).map(s=>getBet(s.betId).numbers[0])).toEqual([3,26,0,32,15]);
  });
  it('trains every hidden position exactly once and avoids a repeat between passes',()=>{
    for(let previous=0;previous<=36;previous++){
      const deck=createPositionDeck(previous);
      expect(deck.length).toBe(37);
      expect(new Set(deck).size).toBe(37);
      expect([...deck].sort((a,b)=>a-b)).toEqual(NUMBERS);
      expect(deck[0]).not.toBe(previous);
    }
  });
  it('generates valid drills with distinct positions and winning and losing bets',()=>{
    for(const difficulty of ['normal','hard'] as const) for(let i=0;i<100;i++){
      const round=createRound(difficulty);
      expect(new Set(round.stacks.map(s=>s.betId)).size).toBe(round.stacks.length);
      const items=settlement(round).items;
      expect(items.some(b=>b.won)).toBe(true);
      expect(items.some(b=>!b.won)).toBe(true);
      expect(items.every(b=>stakeOf(b.stack)>0)).toBe(true);
    }
    for(let i=0;i<100;i++) expect(getBet(createDrill('straight').betId).type).not.toBe('straight');
    expect(sameSelection(['a','b'],['b','a'])).toBe(true);
    expect(sameSelection(['a'],['b'])).toBe(false);
  });
});
