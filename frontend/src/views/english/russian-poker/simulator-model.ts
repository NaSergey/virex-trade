import { HANDS, handName, rankHand, qualifies, multiplier, settleBox, type HandId, type Ranked } from './model';
import { OTIUM_ANTES, BONUS_STAKES, bonusProfit } from './otium';
import { rankOf } from '../dealer/rank';

export const CHIP_VALUES = [5,10,25,50,100] as const;
export type Chip = typeof CHIP_VALUES[number];
export type Phase = 'prep'|'deal'|'request'|'draw'|'bet'|'reveal'|'buy'|'settle'|'done';
export type Zone = 'ante'|'bonus'|'fee'|'bet'|'changeIn'|'changeOut'|'return'|'payout';
export type CardView = { card:string; up:boolean };
export type Request = 'stand'|'exchange'|'sixth';
export type Issue = {phase:Phase; kind:'procedure'|'cards'|'chips'|'english'|'hand'|'payout'; message:string; box?:number};
type Player = { id:number; ante:number; bonus:number; request:Request; exchangeCount:number; requested:string[]; willFold:boolean; willBuy:boolean; badFee:boolean; cards:CardView[]; initial:string[]; finalCards:string[]; revealed:string[]; marker:'none'|'white'|'red'; zones:Record<Zone,Chip[]>; answer:{hand?:HandId;second?:HandId|'none';mult?:string;profit?:string;bonus?:string;outcome?:string}; change?:{value:Chip;denom:Chip;when:'prep'|'request'|'bet'}; };
type ChipEvent={phase:Phase;from:{box:number;zone:Zone}|null;to:{box:number;zone:Zone}|null;amount:number};
type CardEvent = {phase:Phase;type:'deal'|'discard'|'burn';target:number; card:string};
export type Sim = {phase:Phase; deck:string[]; dealer:CardView[]; discarded:string[]; boxes:Player[]; shuffled:boolean; cut:boolean; loaded:boolean; betsCalled:boolean; issues:Issue[]; events:CardEvent[]; chipEvents:ChipEvent[]; spoken:string[]; dealerAnswer?:HandId; initialDealer?:Ranked; finalDealer?:Ranked; purchaseRank?:number; bought:boolean; started:number; finished?:number; rack:Record<Chip,number>; };
export const PHASES: Record<Phase,string> = {prep:'Подготовка',deal:'Раздача',request:'Решения игроков',draw:'Обмен и шестая карта',bet:'BET / Fold',reveal:'Вскрытие дилера',buy:'Покупка игры',settle:'Расчёт боксов',done:'Разбор'};
export const ZONES:Record<Zone,string>={ante:'ANTE',bonus:'BONUS',fee:'Оплата',bet:'BET',changeIn:'Размен · принять',changeOut:'Размен · выдать',return:'Возврат ставок',payout:'Выигрыш'};
export const sum=(chips:readonly number[])=>chips.reduce((a,b)=>a+b,0);
export function splitChips(amount:number):Chip[]{ const out:Chip[]=[];for(const n of [100,50,25,10,5] as const)while(amount>=n){out.push(n);amount-=n;}return out; }
const deckOf=()=>[...'23456789TJQKA'].flatMap(r=>[...'shdc'].map(s=>r+s));
function shuffled<T>(a:T[],rng:()=>number){const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b;}
const emptyZones=():Record<Zone,Chip[]>=>({ante:[],bonus:[],fee:[],bet:[],changeIn:[],changeOut:[],return:[],payout:[]});
export function newSim(rng=Math.random, simple=false):Sim{
  const boxes=Array.from({length:simple?1:3},(_,i):Player=>({id:i+1,ante:OTIUM_ANTES[Math.floor(rng()*OTIUM_ANTES.length)],bonus:rng()<.7?BONUS_STAKES[Math.floor(rng()*2)]:0,request:(['stand','exchange','sixth'] as const)[Math.floor(rng()*3)],exchangeCount:1+Math.floor(rng()*5),requested:[],willFold:rng()<.23,willBuy:rng()<.55,badFee:rng()<.32,cards:[],initial:[],finalCards:[],revealed:[],marker:'none',zones:emptyZones(),answer:{}}));
  const b=boxes[Math.floor(rng()*boxes.length)];const when=(['prep','request','bet'] as const)[Math.floor(rng()*3)];const exchanges=[{value:100,denom:50},{value:100,denom:25},{value:50,denom:10},{value:25,denom:5}] as const;if(!simple)b.change={...exchanges[Math.floor(rng()*exchanges.length)],when};
  return {phase:'prep',deck:deckOf(),dealer:[],discarded:[],boxes,shuffled:false,cut:false,loaded:false,betsCalled:false,issues:[],events:[],chipEvents:[],spoken:[],bought:false,started:Date.now(),rack:{5:300,10:300,25:300,50:300,100:300}};
}
function clone(s:Sim):Sim {return {...s,deck:[...s.deck],dealer:s.dealer.map(c=>({...c})),discarded:[...s.discarded],boxes:s.boxes.map(b=>({...b,cards:b.cards.map(c=>({...c})),requested:[...b.requested],initial:[...b.initial],finalCards:[...b.finalCards],revealed:[...b.revealed],zones:Object.fromEntries(Object.entries(b.zones).map(([k,v])=>[k,[...v]])) as Player['zones'],answer:{...b.answer}})),issues:[...s.issues],events:[...s.events],chipEvents:[...s.chipEvents],spoken:[...s.spoken],rack:{...s.rack}};}
function issue(s:Sim,kind:Issue['kind'],message:string,box?:number){s.issues.push({phase:s.phase,kind,message,box});}
const requireCheck=(s:Sim,ok:unknown,kind:Issue['kind'],msg:string,box?:number)=>{if(!ok)issue(s,kind,msg,box);};
const player=(s:Sim,id:number)=>s.boxes.find(b=>b.id===id);
const hand=(cards:CardView[]):Ranked|undefined=>cards.length>=5&&cards.length<=6?rankHand(cards.map(c=>c.card)):undefined;
const events=(s:Sim,phase:Phase,type:CardEvent['type'])=>s.events.filter(e=>e.phase===phase&&e.type===type);
const collected=(s:Sim,id:number,z:Zone,phase:Phase)=>s.chipEvents.filter(e=>e.phase===phase&&e.from?.box===id&&e.from.zone===z&&!e.to).reduce((a,e)=>a+e.amount,0);
export type Action =
 | {type:'shuffle'} | {type:'cut'} | {type:'load'} | {type:'advance'} | {type:'burn'}
 | {type:'say';phrase:string;box?:number}
 | {type:'deal';target:number}
 | {type:'flip'|'discard';target:number;card:string}
 | {type:'marker';box:number;marker:Player['marker']}
 | {type:'chips';from:{box:number;zone:Zone}|null;to:{box:number;zone:Zone}|null;chips:Chip[]}
 | {type:'answer';box:number;key:keyof Player['answer'];value:string}
 | {type:'dealerAnswer';value:HandId};
export const PHRASES = [
 'Please place your bets.','No more bets.','Cut the cards, please.','Cards, please.','How many cards?','One Ante, please.','Correct your payment, please.','Bet, please.','Your bet should be twice the Ante.','No game. Ante or buy a card?','Change, please.','Thank you.','Player wins.','Dealer wins.','Push.','No game.'
] as const;
export function expectedBox(s:Sim,b:Player){
 const actual=b.finalCards.length>=5?b.finalCards:b.cards.map(c=>c.card);const h=hand(actual.map(card=>({card,up:true})));
 const d=s.finalDealer??hand(s.dealer); const active=!b.willFold;
 const gaveUp=!!s.initialDealer&&!qualifies(s.initialDealer)&&!b.willBuy;
 let outcome='fold',profit=0,returned=0;
 if(active){
   if(gaveUp){outcome='noGame';profit=b.ante;returned=b.ante*3;}
   else if(d&&h){
     if(s.bought&&!qualifies(d)){outcome='noGame';returned=b.ante*3;}
     else {const v=settleBox(d,{id:b.id,cards:actual,ante:b.ante,bet:b.ante*2,purchase:'none',insurance:0,action:'bet'});outcome=v.outcome;profit=v.payout;returned=v.returned;}
   }
 }
 // Bonus is independent of BET; exchange cancels; sixth card uses the reduced column.
 const bonus=b.bonus&&b.request!=='exchange'&&h?bonusProfit(h.hand,b.bonus,b.request==='sixth'?'30':'100'):0;
 return {h,outcome,profit,returned,bonus,bonusReturn:bonus?b.bonus:0,mult:h?multiplier(h):0};
}
function checkPhase(s:Sim){
 const phase=s.phase;
 if(phase==='prep'){
  requireCheck(s,s.shuffled&&s.cut&&s.loaded,'procedure','Сначала перетасовать, дать снять и поместить колоду в шуз.');
  requireCheck(s,s.betsCalled,'english','Нужно пригласить игроков сделать ставки: Please place your bets.');
  requireCheck(s,s.spoken.includes('No more bets.'),'english','Перед началом раздачи объявить No more bets.');
  requireCheck(s,s.spoken.includes('Cut the cards, please.'),'english','Предложить снять колоду.');
 }
 if(phase==='deal'){
  for(const b of s.boxes){requireCheck(s,b.cards.length===5,'cards','Нужно выдать ровно 5 карт.',b.id);requireCheck(s,b.cards.every(c=>!c.up),'cards','Карты игроков раздаются закрытыми.',b.id);b.initial=b.cards.map(c=>c.card);b.requested=b.request==='exchange'?b.initial.slice(0,b.exchangeCount):[];}
  requireCheck(s,s.dealer.length===5,'cards','Дилеру нужно 5 карт.');
  requireCheck(s,s.dealer.length===5&&s.dealer.slice(0,4).every(c=>!c.up)&&s.dealer[4].up,'cards','Открыта должна быть только последняя карта дилера.');
 }
 if(phase==='request'){
  for(const b of s.boxes){
   if(b.request!=='stand'){requireCheck(s,sum(b.zones.fee)===b.ante,'chips','Оплата за карты должна равняться Ante '+b.ante+'.',b.id);
    requireCheck(s,s.spoken.includes('One Ante, please.:'+b.id+':request'),'english','Попросить оплату: One Ante, please.',b.id);
    if(b.badFee)requireCheck(s,s.spoken.includes('Correct your payment, please.:'+b.id),'english','При неправильной оплате попросить исправить сумму.',b.id);
   }
   if(b.bonus&&b.request==='exchange'){requireCheck(s,b.marker==='white'&&sum(b.zones.bonus)===0&&collected(s,b.id,'bonus','request')===b.bonus,'chips','При обмене забрать Bonus и положить белый маркер.',b.id);}
   if(b.bonus&&b.request==='sixth')requireCheck(s,b.marker==='red'&&sum(b.zones.bonus)===b.bonus,'chips','На Bonus положить красный маркер 30%, не забирая ставку.',b.id);
  }
 }
 if(phase==='draw'){
  const burns=events(s,'draw','burn'), dealt=events(s,'draw','deal');
  const purchases=s.boxes.some(b=>b.request!=='stand');
  requireCheck(s,burns.length===(purchases?1:0),'cards','Перед общим обменом/выдачей дополнительных карт сбросить ровно одну карту.');
  if(purchases&&dealt.length)requireCheck(s,burns.length===1&&s.events.indexOf(burns[0])<s.events.indexOf(dealt[0]),'cards','Сбросить карту до выдачи новых карт.');
  for(const b of s.boxes){
   const given=dealt.filter(e=>e.target===b.id).length, removed=events(s,'draw','discard').filter(e=>e.target===b.id).map(e=>e.card);
   const expected=b.request==='sixth'?1:b.request==='exchange'?b.exchangeCount:0;
   requireCheck(s,given===expected,'cards','Нужно выдать карт: '+expected+', выдано '+given+'.',b.id);
   requireCheck(s,removed.length===b.requested.length&&b.requested.every(c=>removed.includes(c)),'cards','Забрать именно запрошенные карты игрока.',b.id);
   requireCheck(s,b.cards.length===(b.request==='sixth'?6:5),'cards','Неверное итоговое количество карт.',b.id);
   requireCheck(s,sum(b.zones.fee)===0&&collected(s,b.id,'fee','draw')===(b.request==='stand'?0:b.ante),'chips','Забрать в кассу точную оплату за карты: '+(b.request==='stand'?0:b.ante)+'.',b.id);b.finalCards=b.cards.map(c=>c.card);if(s.boxes.length===1)b.revealed=[...b.finalCards];
  }
 }
 if(phase==='bet'){
  requireCheck(s,s.spoken.includes('Bet, please.'),'english','Предложить игрокам BET: Bet, please.');
  for(const b of s.boxes){
   if(b.willFold){requireCheck(s,!b.zones.ante.length&&!b.zones.bet.length&&collected(s,b.id,'ante','bet')===b.ante,'chips','При Fold забрать исходную ставку Ante.',b.id);if(!b.bonus||b.request==='exchange')requireCheck(s,!b.cards.length,'cards','При Fold собрать карты без действующего бонуса.',b.id);}
   else requireCheck(s,sum(b.zones.bet)===b.ante*2,'chips','BET должен быть равен двум Ante ('+b.ante*2+').',b.id);
  }
 }
 if(phase==='reveal'){
  const d=hand(s.dealer);s.initialDealer=d;
  requireCheck(s,s.dealer.length===5&&s.dealer.every(c=>c.up),'cards','Открыть все пять карт дилера.');
  requireCheck(s,!!d&&s.dealerAnswer===d.hand,'hand','Комбинация дилера: '+(d?handName(d.hand).en:'недостаточно карт')+'.');
 }
 if(phase==='buy'){
  const buyers=s.boxes.filter(b=>!b.willFold&&b.willBuy);
  requireCheck(s,s.spoken.includes('No game. Ante or buy a card?'),'english','При No game предложить Ante или покупку игры.');
  for(const b of buyers){
   requireCheck(s,s.spoken.includes('One Ante, please.:'+b.id+':buy'),'english','Попросить оплату покупки игры.',b.id);
   requireCheck(s,!b.zones.fee.length&&collected(s,b.id,'fee','buy')===b.ante,'chips','Забрать плату за покупку игры: '+b.ante+'.',b.id);
  }
  const removed=events(s,'buy','discard'), draws=events(s,'buy','deal'), burns=events(s,'buy','burn');
  if(buyers.length){
   requireCheck(s,removed[0]&&rankOf(removed[0].card)===s.purchaseRank,'cards','Заменить старшую карту дилера.');
   requireCheck(s,draws.length>0&&draws.every(e=>e.target===0)&&burns.length===draws.length&&removed.length===draws.length,'cards','Перед каждой новой картой дилера сбросить одну карту; заменить старшую карту.');
   const order=s.events.filter(e=>e.phase==='buy');
   requireCheck(s,order.length===draws.length*3&&Array.from({length:draws.length},(_,i)=>order.slice(i*3,i*3+3)).every(part=>part[0]?.type==='discard'&&part[1]?.type==='burn'&&part[2]?.type==='deal'),'cards','Порядок: убрать старшую карту, сбросить одну, взять новую.');
   const same=draws.length>0&&rankOf(draws[draws.length-1].card)===s.purchaseRank;
   requireCheck(s,draws.slice(0,-1).every(e=>rankOf(e.card)===s.purchaseRank),'cards','Повторная покупка карты допускается только при том же ранге.');
   requireCheck(s,!same,'cards','Если новая карта того же ранга, повторить сброс и замену.');
   requireCheck(s,s.dealer.length===5&&s.dealer.every(c=>c.up),'cards','Открыть заменённую карту дилера.');
   const revised=hand(s.dealer);requireCheck(s,!!revised&&s.dealerAnswer===revised.hand,'hand','После замены комбинация дилера: '+(revised?handName(revised.hand).en:'нет пяти карт')+'.');
   s.bought=true;
  }else requireCheck(s,!draws.length&&!removed.length&&!burns.length,'cards','Никто не купил игру — не менять карты дилера.');
 }
 if(phase==='settle'){
  requireCheck(s,s.dealer.length===0,'cards','После расчёта всех боксов собрать карты дилера.');
  for(const b of s.boxes){
   const e=expectedBox(s,b), a=b.answer;
   if(!b.willFold||b.bonus&&b.request!=='exchange'){
    requireCheck(s,b.finalCards.every(c=>b.revealed.includes(c)),'cards','Открыть карты бокса для расчёта перед сбором.',b.id);
    requireCheck(s,!!e.h&&a.hand===e.h.hand,'hand','Комбинация: '+(e.h?handName(e.h.hand).en:'недостаточно карт')+'.',b.id);
    requireCheck(s,!!e.h&&a.second===(e.h.second?.hand??'none'),'hand','Дополнительная комбинация: '+(e.h?.second?handName(e.h.second.hand).en:'нет')+'.',b.id);
    requireCheck(s,a.mult!==undefined&&a.mult!==''&&Number(a.mult)===e.mult,'payout','Коэффициент BET: '+e.mult+':1.',b.id);
   }
   requireCheck(s,a.outcome===e.outcome,'hand','Исход: '+e.outcome+'.',b.id);
   const phrase=e.outcome==='win'?'Player wins.':e.outcome==='lose'?'Dealer wins.':e.outcome==='tie'?'Push.':null;
   if(phrase)requireCheck(s,s.spoken.includes(phrase+':'+b.id+':settle'),'english','Объявить '+phrase,b.id);
   const lost=!b.willFold&&e.outcome==='lose'?b.ante*3:0;
   requireCheck(s,collected(s,b.id,'ante','settle')+collected(s,b.id,'bet','settle')===lost,'chips','Забрать проигранные основные ставки в кассу: '+lost+'.',b.id);
   requireCheck(s,a.profit!==undefined&&a.profit!==''&&Number(a.profit)===e.profit,'payout','Выигрыш BET/Ante без возврата: '+e.profit+'.',b.id);
   if(b.bonus)requireCheck(s,a.bonus!==undefined&&a.bonus!==''&&Number(a.bonus)===e.bonus,'payout','Выигрыш Bonus: '+e.bonus+'.',b.id);
   requireCheck(s,sum(b.zones.payout)===e.profit+e.bonus,'chips','Выдать из кассы выигрыш '+(e.profit+e.bonus)+', выдано '+sum(b.zones.payout)+'.',b.id);
   requireCheck(s,sum(b.zones.return)===e.returned+e.bonusReturn,'chips','Вернуть исходные ставки '+(e.returned+e.bonusReturn)+', возвращено '+sum(b.zones.return)+'.',b.id);
   requireCheck(s,['ante','bet','bonus','fee'].every(z=>!b.zones[z as Zone].length),'chips','Все ставки должны быть рассчитаны и убраны из зон Ante/BET/Bonus/оплата.',b.id);
   requireCheck(s,b.cards.length===0,'cards','После расчёта собрать карты бокса.',b.id);
   requireCheck(s,b.marker==='none','chips','Убрать служебный маркер после расчёта.',b.id);
   if(b.change){requireCheck(s,!b.zones.changeIn.length&&s.chipEvents.filter(e=>e.from?.box===b.id&&e.from.zone==='changeIn'&&!e.to).reduce((a,e)=>a+e.amount,0)===b.change.value&&sum(b.zones.changeOut)===b.change.value&&b.zones.changeOut.every(n=>n===b.change!.denom),'chips','Размен: принять '+b.change.value+' и выдать только номинал '+b.change.denom+'.',b.id);}
  }
 }
}
export function act(old:Sim,a:Action,rng=Math.random):Sim{
 if(old.phase==='done')return old; const s=clone(old);
 if(a.type==='shuffle'){requireCheck(s,s.phase==='prep'&&!s.loaded,'procedure','Тасовать до помещения в шуз.');s.deck=shuffled(s.deck,rng);s.shuffled=true;}
 else if(a.type==='cut'){requireCheck(s,s.phase==='prep'&&s.shuffled&&s.betsCalled,'procedure','Снимать колоду после тасовки и приглашения ставок.');const n=1+Math.floor(rng()*Math.max(1,s.deck.length-1));s.deck=[...s.deck.slice(n),...s.deck.slice(0,n)];s.cut=true;}
 else if(a.type==='load'){requireCheck(s,s.phase==='prep'&&s.cut,'procedure','Поместить колоду в шуз после снятия.');s.loaded=true;}
 else if(a.type==='say'){
  const key=a.phrase+(a.box?':'+a.box:'');s.spoken.push(key);if(a.box)s.spoken.push(key+':'+s.phase);
  if(a.phrase==='Please place your bets.'&&!s.betsCalled){s.betsCalled=true;for(const b of s.boxes){b.zones.ante=splitChips(b.ante);b.zones.bonus=splitChips(b.bonus);if(b.change?.when==='prep')b.zones.changeIn=[b.change.value];}}
  if(a.phrase==='Correct your payment, please.'&&a.box){const b=player(s,a.box);if(b&&((s.phase==='request'&&b.request!=='stand')||(s.phase==='buy'&&b.willBuy&&!b.willFold))){b.zones.fee=splitChips(b.ante);}else issue(s,'english','В этом боксе сейчас нет оплаты за карты.',a.box);}
  if(a.phrase==='Your bet should be twice the Ante.'&&a.box&&s.phase==='bet'){const b=player(s,a.box);if(b&&!b.willFold)b.zones.bet=splitChips(b.ante*2);}
 }
 else if(a.type==='burn'||a.type==='deal'){
  const c=s.deck.shift();if(!c){issue(s,'cards','Колода пуста.');return s;}
  if(!s.loaded)issue(s,'procedure','Карты извлекаются до загрузки шуза.');
  if(a.type==='burn'){s.discarded.push(c);s.events.push({phase:s.phase,type:'burn',target:0,card:c});if(s.phase!=='draw'&&s.phase!=='buy')issue(s,'cards','Сброс карты в неверной фазе.');}
  else {const target=a.target===0?s.dealer:player(s,a.target)?.cards;if(!target){s.deck.unshift(c);return s;}
    if(s.phase==='deal'){const sequence=[...s.boxes.map(b=>b.id),0];const count=events(s,'deal','deal').length;requireCheck(s,a.target===sequence[count%sequence.length]&&count<sequence.length*5,'cards','Раздача по кругу: ожидался '+(sequence[count%sequence.length]||'дилер')+'.',a.target||undefined);}
    else if(s.phase==='draw'){const b=player(s,a.target);requireCheck(s,!!b&&b.request!=='stand','cards','Новые карты выдаются только заказавшему обмен/покупку.',a.target||undefined);requireCheck(s,events(s,'draw','burn').length===1,'cards','До выдачи новых карт нужен один общий сброс.',a.target||undefined);}
    else if(s.phase==='buy')requireCheck(s,a.target===0,'cards','При покупке игры карта выдаётся дилеру.',a.target||undefined);
    else issue(s,'cards','Выдача карты в неверной фазе.',a.target||undefined);
    target.push({card:c,up:s.boxes.length===1&&a.target!==0&&s.phase==='draw'});s.events.push({phase:s.phase,type:'deal',target:a.target,card:c});
  }
 }
 else if(a.type==='flip'||a.type==='discard'){
  const cards=a.target===0?s.dealer:player(s,a.target)?.cards;const idx=cards?.findIndex(c=>c.card===a.card)??-1;if(!cards||idx<0)return s;
  if(a.type==='flip'){cards[idx].up=!cards[idx].up;if(a.target&&cards[idx].up&&s.phase==='settle'){const b=player(s,a.target)!;if(!b.revealed.includes(a.card))b.revealed.push(a.card);}if(cards[idx].up&&((a.target!==0&&s.phase!=='settle')||(a.target===0&&!['deal','reveal','buy','settle'].includes(s.phase))))issue(s,'cards','Карта открыта не вовремя.',a.target||undefined);}
  else {const [c]=cards.splice(idx,1);s.discarded.push(c.card);s.events.push({phase:s.phase,type:'discard',target:a.target,card:c.card});if(!['draw','buy','settle','bet'].includes(s.phase))issue(s,'cards','Карта забрана не вовремя.',a.target||undefined);}
 }
 else if(a.type==='marker'){const b=player(s,a.box);if(b)b.marker=a.marker;}
 else if(a.type==='answer'){const b=player(s,a.box);if(b)b.answer={...b.answer,[a.key]:a.value};}
 else if(a.type==='dealerAnswer')s.dealerAnswer=a.value;
 else if(a.type==='chips'){
  if(!a.from&&!a.to)return s;
  if(a.from&&a.to&&a.from.box===a.to.box&&a.from.zone===a.to.zone)return s;
  const src=a.from?player(s,a.from.box)?.zones[a.from.zone]:undefined;
  const dst=a.to?player(s,a.to.box)?.zones[a.to.zone]:undefined;
  const available=src?[...src]:null;const counts={...s.rack};
  for(const c of a.chips){if(!CHIP_VALUES.includes(c))return old;if(available){const i=available.indexOf(c);if(i<0)return old;available.splice(i,1);}else if(--counts[c]<0)return old;}
  if(src&&available)src.splice(0,src.length,...available);else for(const c of a.chips)s.rack[c]--;
  if(dst)dst.push(...a.chips);else for(const c of a.chips)s.rack[c]++;
  s.chipEvents.push({phase:s.phase,from:a.from,to:a.to,amount:sum(a.chips)});
  if(a.to?.zone==='payout'&&s.phase!=='settle')issue(s,'chips','Выигрыш выдан до расчёта бокса.',a.to.box);
  if(a.to?.zone==='payout'&&a.from)issue(s,'chips','Выигрыш выдаётся из кассы, а не из ставки игрока.',a.to.box);
  if(a.to?.zone==='return'&&(!a.from||!['ante','bet','bonus'].includes(a.from.zone)))issue(s,'chips','Возврат исходной ставки — переместить фишки непосредственно из соответствующей зоны.',a.to.box);
  if(a.to?.zone==='changeOut'&&a.from)issue(s,'chips','Размен выдаётся из кассы.',a.to.box);
  if(a.to&&a.from&&a.to.box!==a.from.box)issue(s,'chips','Фишки перенесены между разными боксами.',a.to.box);
 }
 else if(a.type==='advance'){
  checkPhase(s);
  if(s.phase==='prep')s.phase='deal';
  else if(s.phase==='deal'){s.phase='request';for(const b of s.boxes){if(s.boxes.length===1)b.cards.forEach(c=>{c.up=true;});if(b.request!=='stand')b.zones.fee=splitChips(b.badFee?b.ante-5:b.ante);if(b.change?.when==='request')b.zones.changeIn=[b.change.value];}}
  else if(s.phase==='request')s.phase='draw';
  else if(s.phase==='draw'){s.phase='bet';for(const b of s.boxes){if(!b.willFold)b.zones.bet=splitChips(b.ante*2);if(b.change?.when==='bet')b.zones.changeIn=[b.change.value];}}
  else if(s.phase==='bet')s.phase='reveal';
  else if(s.phase==='reveal'){if(s.initialDealer&&!qualifies(s.initialDealer)&&s.boxes.some(b=>!b.willFold)){s.phase='buy';s.purchaseRank=Math.max(...s.dealer.map(c=>rankOf(c.card)));for(const b of s.boxes)if(!b.willFold&&b.willBuy)b.zones.fee=splitChips(b.ante);}else {s.phase='settle';s.finalDealer=hand(s.dealer);}}
  else if(s.phase==='buy'){s.phase='settle';s.finalDealer=hand(s.dealer);}
  else if(s.phase==='settle'){s.phase='done';s.finished=Date.now();}
 }
 return s;
}
export const handChoices=HANDS.map(h=>({id:h.id,label:h.en}));


/** One automatic movement per tick: normal audit rules still apply. */
export function automaticAction(s:Sim):Action|null{
 if(s.phase==='deal'){
  const count=s.events.filter(e=>e.phase==='deal'&&e.type==='deal').length;
  const sequence=[...s.boxes.map(b=>b.id),0];
  if(count<sequence.length*5&&s.deck.length)return {type:'deal',target:sequence[count%sequence.length]};
  const last=s.dealer[4];
  if(last&&!last.up)return {type:'flip',target:0,card:last.card};
  return {type:'advance'};
 }
 if(s.phase==='draw'){
  for(const b of s.boxes){if(s.boxes.length===1&&b.requested.some(c=>b.cards.some(v=>v.card===c)))return null;const card=b.cards.find(c=>b.requested.includes(c.card));if(card)return {type:'discard',target:b.id,card:card.card};}
  if(s.boxes.some(b=>b.request!=='stand')&&!events(s,'draw','burn').length)return {type:'burn'};
  for(const b of s.boxes){const expected=b.request==='sixth'?6:5;if(b.cards.length<expected&&s.deck.length)return {type:'deal',target:b.id};}
 }
 if(s.phase==='reveal'){
  const card=s.dealer.find(c=>!c.up);if(card)return {type:'flip',target:0,card:card.card};
 }
 if(s.phase==='buy'&&s.boxes.some(b=>!b.willFold&&b.willBuy)){
  const removed=events(s,'buy','discard'), burns=events(s,'buy','burn'), draws=events(s,'buy','deal');
  const last=draws[draws.length-1];
  if(!last||rankOf(last.card)===s.purchaseRank){
   if(removed.length===draws.length&&s.deck.length>=2){const card=s.dealer.find(c=>rankOf(c.card)===s.purchaseRank);if(card)return {type:'discard',target:0,card:card.card};}
   if(burns.length<removed.length&&s.deck.length)return {type:'burn'};
   if(draws.length<burns.length&&s.deck.length)return {type:'deal',target:0};
  }
  const card=s.dealer.find(c=>!c.up);if(card)return {type:'flip',target:0,card:card.card};
 }
 if(s.phase==='settle'){
  for(const b of s.boxes){
   if(b.willFold&&(!b.bonus||b.request==='exchange'))continue;
   const card=b.cards.find(c=>!c.up&&!b.revealed.includes(c.card));
   if(card)return {type:'flip',target:b.id,card:card.card};
  }
 }
 return null;
}
