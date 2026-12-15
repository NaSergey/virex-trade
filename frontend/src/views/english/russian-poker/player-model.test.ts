import { describe, expect, it } from 'vitest';
import { startPlayerRound, committed, exchangeCards, buySixth, foldPlayer, placeBet, chooseInsurance, insuranceMax, revealDealer, collectAnte, buyDealerGame, type PlayerRound } from './player-model';

const fixture = (hand:string, dealer:string, next=''):PlayerRound => {
  const h=hand.split(' '), d=dealer.split(' '), n=next?next.split(' '):[];
  const used=new Set([...h,...d,...n]);
  return {...startPlayerRound(25),hand:h,dealer:d,deck:[...n,...[...'23456789TJQKA'].flatMap(r=>[...'shdc'].map(s=>r+s)).filter(c=>!used.has(c))]};
};
const check = (r:PlayerRound) => {
  expect(new Set([...r.hand,...r.dealer,...r.deck,...r.discarded]).size).toBe(52);
  expect(r.hand.length+r.dealer.length+r.deck.length+r.discarded.length).toBe(52);
  if(r.result) {expect(r.result.committed).toBe(r.result.returned+r.result.collected);expect(r.result.totalReturned-r.result.committed).toBe(r.result.net);}
};
describe('player perspective',()=>{
  it('deals unique cards and preserves them through both purchase options',()=>{
    for(let i=0;i<100;i++){
      const r=startPlayerRound(50);check(r);
      const exchanged=exchangeCards(r,[0,2,4]);check(exchanged);expect(exchanged.hand[1]).toBe(r.hand[1]);expect(committed(exchanged)).toBe(100);
      expect(buySixth(exchanged)).toBe(exchanged);
      const sixth=buySixth(r);check(sixth);expect(sixth.hand.length).toBe(6);expect(exchangeCards(sixth,[0])).toBe(sixth);
    }
  });
  it('folds without opening dealer and collects the paid amount',()=>{
    const r=foldPlayer(buySixth(startPlayerRound(25)));check(r);expect(r.exposed).toBe(false);expect(r.result?.collected).toBe(50);expect(r.result?.net).toBe(-50);
  });
  it('offers Ante when dealer has no game',()=>{
    const r=revealDealer(placeBet(fixture('2s 2h 4d 7h 9s','Ac Qh Jd 8h 3c')));
    expect(r.phase).toBe('noGame');const done=collectAnte(r);check(done);expect(done.result?.payout).toBe(25);expect(done.result?.returned).toBe(75);
  });
  it('resolves win and loss when dealer qualifies',()=>{
    const win=revealDealer(placeBet(fixture('Qs Qh 4d 7h 9s','Ac Ah Jd 8h 3c')));
    check(win);expect(win.result?.outcome).toBe('lose');
    const other=revealDealer(placeBet(fixture('As Ah 4d 7h 9s','Qc Qh Jd 8h 3c')));
    check(other);expect(other.result?.payout).toBe(50);expect(other.result?.outcome).toBe('win');
  });
  it('returns identical qualified hands',()=>{
    const r=revealDealer(placeBet(fixture('As Kh 4d 7h 9s','Ac Kc 4h 7d 9c')));check(r);expect(r.result?.outcome).toBe('tie');
  });
  it('offers insurance only on trips and above and settles separately',()=>{
    const r=placeBet(fixture('2s 2h 2d 7h 9s','Ac Qh Jd 8h 3c'));
    expect(r.phase).toBe('insurance');expect(insuranceMax(r)).toBe(75);expect(chooseInsurance(r,76)).toBe(r);
    const done=revealDealer(chooseInsurance(r,50));check(done);expect(done.result?.payout).toBe(75);expect(done.result?.net).toBe(75);
  });
  it('buys dealer qualification, retries same rank once, accounts for fee',()=>{
    const r=revealDealer(placeBet(fixture('2s 2h 4d 7h 9s','Ac Qh Jd 8h 3c','Ad Qd')));
    const done=buyDealerGame(r);check(done);expect(done.dealerFee).toBe(25);expect(done.discarded).toEqual(['Ac','Ad']);expect(done.result?.outcome).toBe('lose');expect(done.result?.collected).toBe(100);
  });
  it('returns stakes but no payout when purchased dealer still has no game',()=>{
    const r=revealDealer(placeBet(fixture('2s 2h 4d 7h 9s','Ac Qh Jd 8h 3c','5s')));
    const done=buyDealerGame(r);check(done);expect(done.result?.payout).toBe(0);expect(done.result?.returned).toBe(75);expect(done.result?.net).toBe(-25);
  });
});
