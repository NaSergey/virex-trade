import { describe, it, expect } from 'vitest';
import { act,newSim,expectedBox,splitChips,CHIP_VALUES,automaticAction,type Action } from './simulator-model';
import { rankHand } from './model';
describe('Otium dealer simulator',()=>{
 it('automatically deals one card per tick in round-robin order and opens only the fifth dealer card',()=>{
   let s=newSim(()=>.4);
   for(const a of [{type:'shuffle'},{type:'say',phrase:'Please place your bets.'},{type:'say',phrase:'Cut the cards, please.'},{type:'cut'},{type:'load'},{type:'say',phrase:'No more bets.'},{type:'advance'}] as Action[])s=act(s,a,()=>.4);
   expect(s.phase).toBe('deal');
   for(let i=0;i<20;i++){const next=automaticAction(s);expect(next).toEqual({type:'deal',target:[1,2,3,0][i%4]});s=act(s,next!);}
   expect(s.dealer.every(c=>!c.up)).toBe(true);
   s=act(s,automaticAction(s)!);
   expect(s.dealer.map(c=>c.up)).toEqual([false,false,false,false,true]);
   s=act(s,automaticAction(s)!);
   expect(s.phase).toBe('request');expect(s.boxes.every(b=>b.cards.length===5&&b.cards.every(c=>!c.up))).toBe(true);expect(s.issues).toEqual([]);
 });
 it('solo mode opens the player hand and waits for manual multi-card exchange',()=>{
   let s=newSim(()=>.4,true);
   for(const a of [{type:'shuffle'},{type:'say',phrase:'Please place your bets.'},{type:'say',phrase:'Cut the cards, please.'},{type:'cut'},{type:'load'},{type:'say',phrase:'No more bets.'},{type:'advance'}] as Action[])s=act(s,a,()=>.4);
   for(let i=0;i<10;i++){const next=automaticAction(s);expect(next).toEqual({type:'deal',target:[1,0][i%2]});s=act(s,next!);}
   s=act(s,automaticAction(s)!);s=act(s,automaticAction(s)!);
   expect(s.boxes).toHaveLength(1);expect(s.boxes[0].cards.every(c=>c.up)).toBe(true);expect(s.issues).toEqual([]);
   const requested=s.boxes[0].requested;expect(requested.length).toBeGreaterThan(1);
   s=act(s,{type:'advance'});expect(automaticAction(s)).toBeNull();
   for(const card of requested)s=act(s,{type:'discard',target:1,card});
   for(let i=0;i<requested.length+1;i++)s=act(s,automaticAction(s)!);
   expect(s.boxes[0].cards.every(c=>c.up)).toBe(true);expect(s.boxes[0].cards).toHaveLength(5);
   expect(automaticAction(s)).toBeNull();
 });
 it('opens eligible player cards in box order only at settlement',()=>{
  let s=newSim(()=>.4);
  s.boxes.forEach((b,i)=>{b.willFold=i===1;b.bonus=0;b.cards=['Ac','Kd','2h','3s','4c'].map(card=>({card,up:false}));});
  s.phase='reveal';expect(automaticAction(s)).toBeNull();s.phase='settle';
  for(const target of [1,3])for(let i=0;i<5;i++){const next=automaticAction(s);expect(next).toMatchObject({type:'flip',target});s=act(s,next!);}
  expect(automaticAction(s)).toBeNull();expect(s.boxes[1].cards.every(c=>!c.up)).toBe(true);expect(s.issues).toEqual([]);
 });

 it('uses all five denominations and preserves amounts',()=>{
   expect(CHIP_VALUES).toEqual([5,10,25,50,100]);
   expect(splitChips(190)).toEqual([100,50,25,10,5]);
   const s=newSim(()=>.4);
   for(const n of CHIP_VALUES)expect(s.rack[n]).toBeGreaterThan(0);
   for(let amount=5;amount<=5000;amount+=5)expect(splitChips(amount).reduce((a,b)=>a+b,0)).toBe(amount);
 });
 it('preserves cards and detects out-of-order actions',()=>{
  let s=newSim(()=>.4);s=act(s,{type:'advance'});s=act(s,{type:'deal',target:3});
  expect(s.issues.some(i=>i.kind==='cards')).toBe(true);
  expect(new Set([...s.deck,...s.boxes.flatMap(b=>b.cards.map(c=>c.card)),...s.discarded,...s.dealer.map(c=>c.card)]).size).toBe(52);
 });
 it('permits a manual correction of an underpaid Ante and verifies the actual collection',()=>{
  let s=newSim(()=>.4);s.phase='request';const b=s.boxes[0];b.request='exchange';b.badFee=true;b.zones.fee=splitChips(b.ante-5);
  s=act(s,{type:'say',phrase:'Correct your payment, please.',box:1});
  expect(s.boxes[0].zones.fee.reduce((a,b)=>a+b,0)).toBe(b.ante);
  s=act(s,{type:'chips',from:{box:1,zone:'fee'},to:null,chips:[...s.boxes[0].zones.fee]});
  expect(s.boxes[0].zones.fee).toEqual([]);
  expect(s.chipEvents[0].amount).toBe(b.ante);
 });
 it('requires a repeat burn and replacement for a dealer card of the same rank',()=>{
  let s=newSim(()=>.4);s.phase='buy';s.loaded=true;s.dealer=['Tc','9d','7s','4h','2c'].map(card=>({card,up:true}));
  s.purchaseRank=10;s.initialDealer=rankHand(s.dealer.map(c=>c.card));s.deck=['3c','Td','5d','9s'];
  s.boxes.forEach((b,i)=>{b.willFold=false;b.willBuy=i===0;b.zones.fee=i===0?splitChips(b.ante):[];});
  const doA=(a:Action)=>{s=act(s,a);};
  doA({type:'say',phrase:'No game. Ante or buy a card?'});doA({type:'say',phrase:'One Ante, please.',box:1});
  doA({type:'chips',from:{box:1,zone:'fee'},to:null,chips:[...s.boxes[0].zones.fee]});
  for(const old of ['Tc','Td']){doA({type:'discard',target:0,card:old});doA({type:'burn'});doA({type:'deal',target:0});doA({type:'flip',target:0,card:s.dealer[4].card});}
  doA({type:'dealerAnswer',value:'pair'});doA({type:'advance'});expect(s.phase).toBe('settle');expect(s.issues).toEqual([]);
  expect(expectedBox(s,s.boxes[1]).profit).toBe(s.boxes[1].ante);
 });
});
