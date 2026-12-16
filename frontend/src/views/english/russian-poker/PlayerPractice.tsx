'use client';

import { useState } from 'react';
import { otiumAlias } from './otium';
import { ANTES, startPlayerRound, committed, insuranceMax, exchangeCards, buySixth, placeBet, foldPlayer, chooseInsurance, revealDealer, collectAnte, buyDealerGame, type PlayerRound } from './player-model';
import { handName, rankHand, qualifies, OUTCOMES } from './model';
import s from '../poker-dealer/poker-dealer.module.css';
import r from './russian-poker.module.css';

const suits: Record<string,string> = {s:'♠',h:'♥',d:'♦',c:'♣'};
const stages = ['Ante', 'Карты', 'BET', 'Вскрытие', 'Расчёт'];
function Card({card, hidden = false, selected, onClick}: {card:string;hidden?:boolean;selected?:boolean;onClick?:()=>void}) {
  const content = hidden ? '♠' : <><b>{card[0] === 'T' ? '10' : card[0]}</b><span>{suits[card[1]]}</span></>;
  const attrs = {className:r.card, 'data-red':!hidden && ['h','d'].includes(card[1]), 'data-hidden':hidden,
    'aria-label':hidden ? 'Закрытая карта' : card.replace('T','10').replace(/[shdc]$/, m=>suits[m])};
  return onClick ? <button type="button" {...attrs} aria-pressed={selected} onClick={onClick}>{content}</button> : <span {...attrs}>{content}</span>;
}
export function PlayerPractice() {
  const [ante,setAnte] = useState<number>(25);
  const [round,setRound] = useState<PlayerRound|null>(null);
  const [selected,setSelected] = useState<number[]>([]);
  const [insurance,setInsurance] = useState('25');
  const hand = round ? rankHand(round.hand) : null;
  const dealer = round?.exposed ? rankHand(round.dealer) : null;
  const stage = !round ? 0 : round.phase === 'decision' ? 1 : round.phase === 'insurance' || round.phase === 'reveal' ? 2 : round.phase === 'noGame' ? 3 : 4;
  const canBuy = round?.phase === 'decision' && round.purchase === 'none';
  const change = (next:PlayerRound) => {setRound(next);setSelected([]);};
  const action = (fn:(state:PlayerRound)=>PlayerRound) => {if(round) change(fn(round));};
  const max = round ? insuranceMax(round) : 0;
  return <div className={r.player}>
    <div className={r.playerIntro}><strong>PLAYER PRACTICE / RUSSIAN POKER</strong><p>Ты за игровым боксом, дилер ведёт раздачу. Все фишки условные, для изучения процедур.</p></div>
    <ol className={r.playerSteps} aria-label="Этапы раздачи">{stages.map((label,i)=><li key={label} data-done={i<stage} aria-current={i===stage?'step':undefined}><b>{i+1}</b><span>{label}</span></li>)}</ol>
    {!round ? <div className={r.panel}><h2>1. Поставь Ante</h2><p>Обязательная начальная ставка перед раздачей пяти карт.</p>
      <label className={r.payoutLabel}>Ante (15–100)<select className={r.input} value={ante} onChange={e=>setAnte(Number(e.target.value))}>{ANTES.map(n=><option key={n} value={n}>{n}</option>)}</select></label>
      <button className={s.primary} type="button" onClick={()=>{setInsurance(String(ante));change(startPlayerRound(ante));}}>Раздать карты · Ante {ante}</button></div> : <>
      <div className={r.dealer+' '+r.playerDealer}>
        <div className={r.dealerHead}><strong>DEALER · ДИЛЕР</strong><span>{dealer ? qualifies(dealer) ? 'Есть игра' : 'No game' : 'Одна открытая карта'}</span></div>
        <div className={r.cards}>{round.dealer.map((card,i)=><Card key={i} card={card} hidden={!round.exposed && i!==4}/>)}</div>
        {dealer && <strong>{handName(dealer.hand).en} · {handName(dealer.hand).ru}</strong>}
      </div>
      <div className={r.panel}>
        <div className={r.boxHead}><strong>PLAYER · Твои карты</strong><span>{round.hand.length} карт</span></div>
        <div className={r.cards}>{round.hand.map((card,i)=><Card key={i} card={card} selected={selected.includes(i)} onClick={canBuy?()=>setSelected(old=>old.includes(i)?old.filter(n=>n!==i):[...old,i]):undefined}/>)}</div>
        {hand && <><strong>{handName(hand.hand).en} · {handName(hand.hand).ru}</strong>{hand.second && <p>Вторая комбинация: {handName(hand.second.hand).en}</p>}{otiumAlias(hand) && <p>Otium: {otiumAlias(hand)}</p>}</>}
        <div className={r.money}>
          <span>Ante <strong>{round.ante}</strong></span><span>BET <strong>{round.bet}</strong></span>
          {round.purchase!=='none' && <span>Плата за карты <strong>{round.ante}</strong></span>}
          {!!round.insurance && <span>Insurance <strong>{round.insurance}</strong></span>}
          {!!round.dealerFee && <span>Покупка игры дилеру <strong>{round.dealerFee}</strong></span>}
          <span>Всего внесено <strong>{committed(round)}</strong></span>
        </div>
      </div>
      <div className={r.panel} aria-live="polite">
        {round.phase==='decision' && <><h2>2. Твой ход</h2><p>Выбери пас, продолжение игры или одну покупку карт. BET равен двум Ante.</p>
          {canBuy && <><p>Для обмена отметь от одной до пяти своих карт нажатием.</p><div className={r.playerActions}>
            <button type="button" className={r.secondary} disabled={!selected.length} onClick={()=>action(old=>exchangeCards(old,selected))}>Обмен {selected.length||''} · {round.ante}</button>
            <button type="button" className={r.secondary} onClick={()=>action(buySixth)}>6-я карта · {round.ante}</button>
          </div></>}
          {round.purchase!=='none' && <p>Покупка карт завершена. Осталось принять решение.</p>}
          <div className={r.playerActions}><button type="button" className={r.secondary} onClick={()=>action(foldPlayer)}>Fold · Пас</button><button type="button" className={s.primary} onClick={()=>action(placeBet)}>BET {round.ante*2}</button></div></>}
        {round.phase==='insurance' && <><h2>3. Insurance · Страховка</h2><p>При тройке или старшей комбинации доступна страховка от отсутствия игры у дилера. При No game она оплачивается 1:1, при наличии игры забирается.</p>
          <label className={r.payoutLabel}>Сумма от {round.ante} до {max}<input className={r.input} inputMode="numeric" value={insurance} onChange={e=>setInsurance(e.target.value.replace(/[^0-9]/g,''))}/></label>
          <div className={r.playerActions}><button className={r.secondary} type="button" onClick={()=>action(old=>chooseInsurance(old,0))}>Без страховки</button><button className={s.primary} type="button" disabled={Number(insurance)<round.ante||Number(insurance)>max} onClick={()=>action(old=>chooseInsurance(old,Number(insurance)))}>Страховка</button></div></>}
        {round.phase==='reveal' && <><h2>4. Вскрытие</h2><p>Ставки сделаны. Теперь дилер открывает свои карты и проверяет квалификацию — туз-король или выше.</p><button type="button" className={s.primary} onClick={()=>action(revealDealer)}>Открыть карты дилера</button></>}
        {round.phase==='noGame' && <><h2>4. No game · Нет игры</h2><p>У дилера нет квалификации. Можно получить выплату Ante 1:1 и возврат BET либо купить игру дилеру за один Ante — он заменит старшую карту.</p>
          <p>В учебном варианте при повторном отсутствии игры Ante и BET возвращаются без выигрыша; плата за покупку не возвращается.</p>
          <div className={r.playerActions}><button type="button" className={s.primary} onClick={()=>action(collectAnte)}>Расчёт Ante</button><button type="button" className={r.secondary} onClick={()=>action(buyDealerGame)}>Купить игру · {round.ante}</button></div></>}
        {round.result && <><h2>5. {OUTCOMES.find(o=>o.id===round.result!.outcome)?.ru}</h2><p>{round.result.reason}</p><div className={r.money}>
          <span>Внесено <strong>{round.result.committed}</strong></span>
          <span>Возврат ставок <strong>{round.result.returned}</strong></span>
          <span>Выплата сверх ставок <strong>{round.result.payout}</strong></span>
          <span>Забрано дилером <strong>{round.result.collected}</strong></span>
          <span>Всего получено <strong>{round.result.totalReturned}</strong></span>
          <span>Итог раздачи <strong>{round.result.net>0?'+':''}{round.result.net}</strong></span>
        </div><button type="button" className={s.primary} onClick={()=>{setRound(null);setSelected([]);}}>Новая раздача</button></>}
      </div>
      <details className={r.panel+' '+r.playerHistory} open><summary>Ход раздачи</summary><ol>{round.log.map((line,i)=><li key={i}>{line}</li>)}</ol></details>
    </>}
    <details className={r.panel}><summary>Правила учебного стола</summary><p>Одна колода из 52 карт. Одна покупка: обмен 1–5 карт или шестая карта за Ante. BET = 2 Ante. При наличии игры дилера оплата BET по комбинации, Ante возвращается при победе. При покупке игры повторный обмен бесплатен один раз, если вышел тот же ранг и игры нет. Правила могут отличаться в разных казино.</p></details>
  </div>;
}
