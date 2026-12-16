import { rankOf } from '../dealer/rank';
import { handName, multiplier, qualifies, rankHand, settleBox, type Box, type Settlement } from './model';

import { OTIUM_ANTES } from './otium';

export const ANTES = OTIUM_ANTES;
export type PlayerPhase = 'decision' | 'insurance' | 'reveal' | 'noGame' | 'settled';
export type PlayerResult = Settlement & { committed: number; net: number; totalReturned: number };
export type PlayerRound = {
  phase: PlayerPhase;
  ante: number;
  bet: number;
  purchase: Box['purchase'];
  insurance: number;
  dealerFee: number;
  hand: string[];
  dealer: string[];
  deck: string[];
  discarded: string[];
  exposed: boolean;
  log: string[];
  result?: PlayerResult;
};
const DECK = [...'23456789TJQKA'].flatMap(rank => [...'shdc'].map(suit => rank + suit));
function shuffle(random: () => number) {
  const deck = [...DECK];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
export function startPlayerRound(ante: number, random = Math.random): PlayerRound {
  if (!ANTES.some(n => n === ante)) throw new Error('Invalid training Ante');
  const deck = shuffle(random), hand: string[] = [], dealer: string[] = [];
  for (let i = 0; i < 5; i++) { hand.push(deck.shift()!); dealer.push(deck.shift()!); }
  return { phase: 'decision', ante, bet: 0, purchase: 'none', insurance: 0, dealerFee: 0,
    hand, dealer, deck, discarded: [], exposed: false, log: [
      'Игрок поставил Ante: ' + ante + '.',
      'Дилер раздал по пять карт и открыл свою последнюю карту.',
    ] };
}
export function committed(round: PlayerRound): number {
  return round.ante + round.bet + round.insurance + round.dealerFee + (round.purchase === 'none' ? 0 : round.ante);
}
export function insuranceMax(round: PlayerRound): number {
  const ranked = rankHand(round.hand);
  return handName(ranked.hand).multiplier >= 3 ? round.ante * multiplier(ranked) : 0;
}
export function exchangeCards(round: PlayerRound, positions: number[]): PlayerRound {
  const chosen = [...new Set(positions)];
  if (round.phase !== 'decision' || round.purchase !== 'none' || !chosen.length || chosen.length > 5
    || chosen.some(i => !Number.isInteger(i) || i < 0 || i >= round.hand.length) || round.deck.length < chosen.length) return round;
  const deck = [...round.deck], discarded = [...round.discarded];
  const hand = round.hand.map((card, i) => {
    if (!chosen.includes(i)) return card;
    discarded.push(card); return deck.shift()!;
  });
  return { ...round, hand, deck, discarded, purchase: 'exchange', log: [...round.log,
    'Игрок заплатил ' + round.ante + ' за обмен. Дилер заменил карт: ' + chosen.length + '.'] };
}
export function buySixth(round: PlayerRound): PlayerRound {
  if (round.phase !== 'decision' || round.purchase !== 'none' || round.hand.length !== 5 || !round.deck.length) return round;
  const [card,...deck] = round.deck;
  return { ...round, deck, hand: [...round.hand, card], purchase: 'sixth',
    log: [...round.log, 'Игрок заплатил ' + round.ante + ' за шестую карту. Дилер выдал дополнительную карту.'] };
}
function settle(round: PlayerRound, fold = false, failedDealerPurchase = false): PlayerRound {
  const box: Box = { id: 1, cards: round.hand, ante: round.ante, bet: round.bet, purchase: round.purchase,
    insurance: round.insurance, action: fold ? 'fold' : 'bet' };
  const settled = settleBox(rankHand(round.dealer), box);
  const payout = failedDealerPurchase ? 0 : settled.payout;
  const collected = settled.collected + round.dealerFee;
  const result: PlayerResult = {
    ...settled, payout, collected, committed: committed(round), net: payout - collected,
    totalReturned: settled.returned + payout,
    reason: failedDealerPurchase ? 'После покупки игры дилер снова не квалифицировался. В этом учебном варианте Ante и BET возвращаются без выигрыша, плата за покупку остаётся у казино.' : settled.reason,
  };
  return { ...round, phase: 'settled', result, log: [...round.log, result.reason, 'Расчёт: вернуть ставки ' + result.returned + ', выплатить сверху ' + result.payout + ', забрать ' + result.collected + '.'] };
}
export function foldPlayer(round: PlayerRound): PlayerRound {
  return round.phase === 'decision' ? settle(round, true) : round;
}
export function placeBet(round: PlayerRound): PlayerRound {
  if (round.phase !== 'decision') return round;
  return { ...round, bet: round.ante * 2, phase: insuranceMax(round) ? 'insurance' : 'reveal',
    log: [...round.log, 'Игрок поставил BET: ' + round.ante * 2 + '.'] };
}
export function chooseInsurance(round: PlayerRound, amount: number): PlayerRound {
  const max = insuranceMax(round);
  if (round.phase !== 'insurance' || !Number.isSafeInteger(amount) || amount < 0 || (amount !== 0 && (amount < round.ante || amount > max))) return round;
  return { ...round, insurance: amount, phase: 'reveal', log: [...round.log,
    amount ? 'Игрок поставил страховку: ' + amount + '.' : 'Игрок отказался от страховки.'] };
}
export function revealDealer(round: PlayerRound): PlayerRound {
  if (round.phase !== 'reveal') return round;
  const dealer = rankHand(round.dealer);
  const next: PlayerRound = { ...round, exposed: true, log: [...round.log,
    'Дилер открыл карты. ' + (qualifies(dealer) ? 'Есть игра: ' + handName(dealer.hand).en + '.' : 'No game — нет игры.')] };
  // For an insured box, dealer purchase is not offered in this training profile.
  return !qualifies(dealer) && !round.insurance ? { ...next, phase: 'noGame' } : settle(next);
}
export function collectAnte(round: PlayerRound): PlayerRound {
  return round.phase === 'noGame' ? settle(round) : round;
}
/** Training convention for dealer purchase: pay one Ante, replace the
 * highest card once; one free retry if the same rank still leaves no game.
 * If qualification still fails, return Ante/Bet but do not pay them. */
export function buyDealerGame(round: PlayerRound): PlayerRound {
  if (round.phase !== 'noGame' || round.dealerFee || round.insurance || !round.deck.length) return round;
  const deck = [...round.deck], dealer = [...round.dealer], discarded = [...round.discarded];
  const high = dealer.reduce((best, card, i) => rankOf(card) > rankOf(dealer[best]) ? i : best, 0);
  const oldRank = rankOf(dealer[high]);
  discarded.push(dealer[high]); dealer[high] = deck.shift()!;
  const log = [...round.log, 'Игрок заплатил ' + round.ante + ' за покупку игры. Дилер заменил старшую карту.'];
  if (rankOf(dealer[high]) === oldRank && !qualifies(rankHand(dealer)) && deck.length) {
    discarded.push(dealer[high]); dealer[high] = deck.shift()!;
    log.push('Вышла карта того же ранга, игра не появилась. Дилер один раз бесплатно повторил обмен.');
  }
  const hasGame = qualifies(rankHand(dealer));
  log.push(hasGame ? 'После покупки у дилера есть игра.' : 'После покупки у дилера снова нет игры.');
  return settle({ ...round, deck, dealer, discarded, dealerFee: round.ante, log }, false, !hasGame);
}
