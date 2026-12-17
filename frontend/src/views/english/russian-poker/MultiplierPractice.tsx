'use client';
import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, ChevronDown, Maximize, Minimize, X } from 'lucide-react';
import picker from '../poker-dealer/poker-dealer.module.css';
import { MULTIPLIER_ITEMS, nextMultiplierQuestion, nextBonusQuestion, gradeMultiplier, nextTrapQuestion, TRAP_ITEMS, TRAP_LABELS, type MultiplierQuestion, type DrillAttempt } from './multiplier-model';
import s from './multiplier.module.css';
import { BONUS_ROWS } from './otium';
import type { RussianRecord } from './stats';
import { handName } from './model';

const SUITS:Record<string,string>={s:'♠',h:'♥',d:'♦',c:'♣'};
export function MultiplierPractice({history,onSave}:{history:RussianRecord[];onSave:(row:RussianRecord)=>void}){
 const [fullscreen,setFullscreen]=useState(false);
 const fullscreenRef=useRef<HTMLDivElement>(null);
 const [style,setStyle]=useState<'normal'|'traps'>('normal');
 const started=useRef(Date.now()),saved=useRef(false);
 const recent=useRef<{id:string;drill:DrillAttempt}[]>([]);
 const past=()=>{const ids=new Set(recent.current.map(r=>r.id));return [...recent.current.map(r=>r.drill),...history.filter(r=>r.drill&&!ids.has(r.id)).map(r=>r.drill!)];};
 const [mode,setMode]=useState<'bet'|'bonus'>('bet');
 const [q,setQ]=useState<MultiplierQuestion>(()=>nextMultiplierQuestion());
 const [seen,setSeen]=useState<string[]>(()=>[q.item.id]);
 const [hand,setHand]=useState('');
 const [coefficient,setCoefficient]=useState(''),[payout,setPayout]=useState('');
 const [checked,setChecked]=useState(false),[show,setShow]=useState(true);
 // Safari shrinks the visual viewport when the numeric keyboard opens.
 useEffect(()=>{
  if(!fullscreen)return;
  const viewport=window.visualViewport;
  const panel=fullscreenRef.current;
  if(!viewport||!panel)return;
  const resize=()=>{
   panel.style.setProperty('--visible-height',viewport.height+'px');
   panel.style.setProperty('--visible-top',viewport.offsetTop+'px');
  };
  resize();
  viewport.addEventListener('resize',resize);
  viewport.addEventListener('scroll',resize);
  return()=>{viewport.removeEventListener('resize',resize);viewport.removeEventListener('scroll',resize);};
 },[fullscreen]);
 const [attempts,setAttempts]=useState(0),[correct,setCorrect]=useState(0);
 const grade=gradeMultiplier(q,coefficient,payout);
 const handItems=(style==='traps'?TRAP_ITEMS:MULTIPLIER_ITEMS).filter(item=>mode==='bet'||!item.second);
 const handLabel=(item:(typeof handItems)[number])=>item.label+(item.detail?' — '+item.detail:'');
 const chosenHand=handItems.find(item=>item.id===hand);
 const handCorrect=q.item.id===hand;
 const allCorrect=handCorrect&&grade.coefficientCorrect&&grade.payoutCorrect;
 function submit(){if(checked||saved.current||!hand.trim()||!coefficient||!payout)return;saved.current=true;setChecked(true);setAttempts(n=>n+1);if(allCorrect)setCorrect(n=>n+1);const now=Date.now();const drill:DrillAttempt={style,kind:mode,...(q.trap?{trap:q.trap}:{}),expected:q.item.id,answer:hand,coefficient:q.item.coefficient,enteredCoefficient:Number(coefficient),profit:grade.expected,enteredProfit:Number(payout)};const id=globalThis.crypto?.randomUUID?.()??now+'-'+Math.random().toString(36).slice(2);recent.current=[{id,drill},...recent.current].slice(0,150);onSave({id,date:now,durationMs:now-started.current,mode:'multiplier',dealerCorrect:true,boxes:[{hand:handCorrect,outcome:true,payout:grade.payoutCorrect}],drill});}
 function reset(fresh:MultiplierQuestion){setQ(fresh);setHand('');setCoefficient('');setPayout('');setChecked(false);started.current=Date.now();saved.current=false;}
 function fresh(kind:'bet'|'bonus',difficulty:'normal'|'traps'){return difficulty==='traps'?nextTrapQuestion(kind,past()):kind==='bet'?nextMultiplierQuestion():nextBonusQuestion();}
 function switchMode(value:'bet'|'bonus'){if(mode===value)return;setMode(value);const question=fresh(value,style);reset(question);setSeen([question.item.id]);setAttempts(0);setCorrect(0);}
 function switchStyle(value:'normal'|'traps'){if(style===value)return;setStyle(value);const question=fresh(mode,value);reset(question);setSeen([question.item.id]);setAttempts(0);setCorrect(0);if(value==='traps')setShow(false);}
 function next(){if(style==='traps'){reset(nextTrapQuestion(mode,past(),q));return;}if(mode==='bonus'){reset(nextBonusQuestion(q));return;}const remaining=MULTIPLIER_ITEMS.map(x=>x.id).filter(id=>!seen.includes(id));const question=nextMultiplierQuestion(q,remaining);setSeen(remaining.length?[...seen,question.item.id]:[question.item.id]);reset(question);}
 const reference=<details className={s.reference}>
  <summary><span>{mode==='bet'?'Otium combinations':'Otium bonus coefficients'}</span><ChevronDown size={16} aria-hidden="true"/></summary>
  <div className={s.refContent}>
   <button className={s.secondary} type="button" onClick={()=>setShow(v=>!v)} aria-pressed={show}>{show?'Hide coefficients':'Show coefficients'}</button>
   <div className={s.refList}>{mode==='bonus'?<>
    <div className={s.bonusTableHead}><span>Hand</span><span>5 cards</span><span>6 cards</span></div>
    {[...BONUS_ROWS].reverse().map(row=><div key={row.hand} className={s.bonusTableHead}><span>{handName(row.hand).en}</span><b>{show?row.full+':1':'—'}</b><b>{show?row.reduced+':1':'—'}</b></div>)}<small>Exchange: bonus cancelled.</small>
   </>:[...MULTIPLIER_ITEMS].sort((a,b)=>b.coefficient-a.coefficient).map(item=><div key={item.id} className={s.refRow}><span>{item.label}{item.detail&&<small>{item.detail}</small>}</span><b>{show?item.coefficient+':1':'—'}</b></div>)}</div>
  </div>
 </details>;
 // Use the same cards in the table and in the chooser, so the active hand
 // stays visible even when the sheet covers the table on a small screen.
 const cards=<div className={s.cards} aria-label="Player cards">{q.cards.map(c=><span key={c} className={s.card} data-red={['h','d'].includes(c[1])} aria-label={c}><b>{c[0]==='T'?'10':c[0]}</b><span>{SUITS[c[1]]}</span></span>)}</div>;
 const exercise=<form className={s.training} onSubmit={e=>{e.preventDefault();if(checked)next();else submit();}}>
  <div className={s.layout}>
   <section className={s.game}>
    <div className={s.modes}>
     <div className={s.modeTabs} aria-label="Тип выплаты"><button type="button" aria-pressed={mode==='bet'} onClick={()=>switchMode('bet')}>BET</button><button type="button" aria-pressed={mode==='bonus'} onClick={()=>switchMode('bonus')}>BONUS</button></div>
     <div className={s.modeTabs} aria-label="Сложность"><button type="button" aria-pressed={style==='normal'} onClick={()=>switchStyle('normal')}>Обычный</button><button type="button" aria-pressed={style==='traps'} onClick={()=>switchStyle('traps')}>Ловушки · адаптивный</button></div>
    </div>
    <div className={s.board}>
     <div className={s.boardHead}><span>{mode==='bonus'?'BEST HAND · BONUS':'PLAYER HAND'}</span><span className={s.bet}><span aria-hidden="true">◉</span> {mode==='bet'?'BET':'BONUS'} <b>{q.bet}</b></span></div>
     {cards}
     {checked&&<div className={s.boardResult}><strong>{q.item.label}</strong>{q.item.detail&&<small>{q.item.detail}</small>}</div>}
     {mode==='bonus'&&<small className={s.boardNote}>{q.bonusMode==='exchange'?'Cards exchanged':q.bonusMode==='reduced'?'Sixth card purchased':'No exchange'}</small>}
    </div>
    <div className={s.inputs}>
     <div className={s.handField}><span className={s.fieldLabel}>Combination <small>English</small></span>
      <Dialog.Root>
       <Dialog.Trigger asChild><button type="button" className={s.comboTrigger} data-correct={checked?handCorrect:undefined} disabled={checked} aria-label={'Combination: '+(chosenHand?handLabel(chosenHand):'Select combination')}><span data-placeholder={!chosenHand}>{chosenHand?handLabel(chosenHand):'Select combination'}</span><ChevronDown size={16} aria-hidden="true"/></button></Dialog.Trigger>
       <Dialog.Portal>
        <Dialog.Overlay className={s.pickerOverlay}/>
        <Dialog.Content className={s.pickerDialog}>
         <div className={s.pickerHeader}><Dialog.Title>Combination</Dialog.Title><Dialog.Close asChild><button type="button" className={s.iconButton} aria-label="Закрыть список"><X size={20}/></button></Dialog.Close></div>
         <Dialog.Description className={s.pickerHint}>Select the player’s hand</Dialog.Description>
         <div className={s.pickerBoard}>
          <div className={s.boardHead}><span>{mode==='bonus'?'BEST HAND · BONUS':'PLAYER HAND'}</span><span className={s.bet}>{mode==='bet'?'BET':'BONUS'} <b>{q.bet}</b></span></div>
          {cards}
         </div>
         <div className={s.choiceList}>{handItems.map(item=><Dialog.Close asChild key={item.id}><button type="button" className={s.choice} aria-pressed={hand===item.id} onClick={()=>setHand(item.id)}><span><strong>{item.label}</strong>{item.detail&&<small>{item.detail}</small>}</span>{hand===item.id&&<Check size={18} aria-hidden="true"/>}</button></Dialog.Close>)}</div>
        </Dialog.Content>
       </Dialog.Portal>
      </Dialog.Root>
      {checked&&!handCorrect&&<small className={s.correction}>{q.item.label}{q.item.detail?' · '+q.item.detail:''}</small>}
     </div>
     <label><span className={s.fieldLabel}>Multiplier <small>Ratio</small></span><div className={s.field} data-correct={checked?grade.coefficientCorrect:undefined}><input inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={coefficient} disabled={checked} onChange={e=>setCoefficient(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="0"/><span>: 1</span></div></label>
     <label><span className={s.fieldLabel}>Profit <small>{mode==='bet'?'BET only':'BONUS only'}</small></span><div className={s.field} data-correct={checked?grade.payoutCorrect:undefined}><input inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={payout} disabled={checked} onChange={e=>setPayout(e.target.value.replace(/\D/g,'').slice(0,7))} placeholder="0"/><span>chips</span></div></label>
    </div>
    {checked&&<div className={s.feedback} data-correct={allCorrect} aria-live="polite"><strong>{allCorrect?'Correct':'Review your answers'}</strong><span>{q.bet} × {q.item.coefficient} = {grade.expected}</span>{q.trap&&<small>Тип ловушки: {TRAP_LABELS[q.trap]}{!handCorrect?' · твой ответ: '+TRAP_ITEMS.find(i=>i.id===hand)?.label:''}</small>}</div>}
    <details className={s.instructions}><summary>Instructions <ChevronDown size={14} aria-hidden="true"/></summary><p>{mode==='bet'?'Assume the player wins. Calculate profit before any table limit, not the returned stake.':'Calculate the bonus payout using the best hand and purchase history. Do not include the original bonus stake.'} Select the hand and say the payout aloud in English.</p></details>
   </section>
   <aside className={s.guide}>{reference}</aside>
  </div>
  <div className={s.actions}><button className={picker.primary+' '+s.actionButton} type="submit" disabled={!checked&&(!hand.trim()||!coefficient||!payout)}>{checked?'Next question':'Check'}</button></div>
 </form>;
 const title=<><div className={s.eyebrow}>OTIUM · {mode==='bet'?'BET':'BONUS'} PRACTICE <span>{correct}/{attempts}</span></div><h2>Multiplier &amp; payout</h2></>;
 return <Dialog.Root open={fullscreen} onOpenChange={setFullscreen}>
  <div className={s.inline}>
   <header className={s.heading}><div>{title}</div><Dialog.Trigger asChild><button type="button" className={s.secondary+' '+s.expand} aria-label="На весь экран"><Maximize size={17} aria-hidden="true"/> <span>На весь экран</span></button></Dialog.Trigger></header>
   {!fullscreen&&exercise}
  </div>
  <Dialog.Portal>
   <Dialog.Overlay className={s.fullOverlay}/>
   <Dialog.Content ref={fullscreenRef} className={s.fullscreen}>
    <div className={s.fullInner}>
     <header className={s.heading}><div><div className={s.eyebrow}>OTIUM · {mode==='bet'?'BET':'BONUS'} PRACTICE <span>{correct}/{attempts}</span></div><Dialog.Title>Multiplier &amp; payout</Dialog.Title><Dialog.Description className={s.visuallyHidden}>Полноэкранная тренировка комбинаций и выплат</Dialog.Description></div><Dialog.Close asChild><button type="button" className={s.iconButton} aria-label="Выйти из полноэкранного режима"><Minimize size={20}/></button></Dialog.Close></header>
     {fullscreen&&exercise}
    </div>
   </Dialog.Content>
  </Dialog.Portal>
 </Dialog.Root>
}
