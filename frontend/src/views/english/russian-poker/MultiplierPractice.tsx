'use client';
import { useEffect, useRef, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { ChevronDown } from 'lucide-react';
import picker from '../poker-dealer/poker-dealer.module.css';
import { MULTIPLIER_ITEMS, nextMultiplierQuestion, nextBonusQuestion, gradeMultiplier, nextTrapQuestion, TRAP_ITEMS, TRAP_LABELS, type MultiplierQuestion, type DrillAttempt } from './multiplier-model';
import s from './multiplier.module.css';
import { BONUS_ROWS } from './otium';
import type { RussianRecord } from './stats';
import { handName } from './model';

const SUITS:Record<string,string>={s:'♠',h:'♥',d:'♦',c:'♣'};
export function MultiplierPractice({history,onSave}:{history:RussianRecord[];onSave:(row:RussianRecord)=>void}){
 const gameRef=useRef<HTMLElement>(null);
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
 useEffect(()=>{
  const game=gameRef.current;
  if(!game||!window.matchMedia('(max-width:680px)').matches)return;
  const height=window.visualViewport?.height??window.innerHeight;
  if(game.getBoundingClientRect().bottom>height-12)game.scrollIntoView({block:'start',behavior:'auto'});
 },[checked,mode,style]);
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
 return <div className={s.layout}>
  <section ref={gameRef} className={s.game}>
   <div className={s.eyebrow}><span>OTIUM · {mode==='bet'?'BET':'BONUS'} PRACTICE</span><span>{correct}/{attempts}</span></div>
   <h2>Multiplier & payout</h2><div className={s.modeTabs}><button type="button" aria-pressed={mode==='bet'} onClick={()=>switchMode('bet')}>BET</button><button type="button" aria-pressed={mode==='bonus'} onClick={()=>switchMode('bonus')}>BONUS</button></div>
   <div className={s.modeTabs} aria-label="Сложность"><button type="button" aria-pressed={style==='normal'} onClick={()=>switchStyle('normal')}>Обычный</button><button type="button" aria-pressed={style==='traps'} onClick={()=>switchStyle('traps')}>Ловушки · адаптивный</button></div>
   <div className={s.question}><span>{mode==='bonus'?'BEST HAND · BONUS':'PLAYER HAND'}</span><div className={s.cards} aria-label="Player cards">{q.cards.map(c=><div key={c} className={s.card} data-red={['h','d'].includes(c[1])} aria-label={c}><span>{c[0]==='T'?'10':c[0]}<small>{SUITS[c[1]]}</small></span><b>{SUITS[c[1]]}</b></div>)}</div>{checked&&<><strong>{q.item.label}</strong>{q.item.detail&&<small>{q.item.detail}</small>}</>}{mode==='bonus'&&<small>{q.bonusMode==='exchange'?'Cards exchanged':q.bonusMode==='reduced'?'Sixth card purchased':'No exchange'}</small>}<div className={s.bet}><span>{mode==='bet'?'BET':'BONUS'}</span><b>{q.bet}</b></div></div>
   <form onSubmit={e=>{e.preventDefault();if(checked)next();else submit();}}>
    <div className={s.inputs}>
      <div className={s.handField}><span className={s.fieldLabel}>Combination <small>English</small></span>
        <div className={s.field+' '+s.selectField} data-correct={checked?handCorrect:undefined}>
          <select className={s.nativePicker} aria-label="Combination" value={hand} disabled={checked} onChange={e=>setHand(e.target.value)}><option value="" disabled>Select combination</option>{handItems.map(item=><option key={item.id} value={item.id}>{handLabel(item)}</option>)}</select>
          <div className={s.compactPicker}><Popover.Root>
            <Popover.Trigger asChild><button type="button" className={s.comboTrigger} disabled={checked} aria-label={'Combination: '+(chosenHand?handLabel(chosenHand):'Select combination')}><span>{chosenHand?handLabel(chosenHand):'Select combination'}</span><ChevronDown size={16} aria-hidden="true"/></button></Popover.Trigger>
            <Popover.Portal><Popover.Content className={picker.handMenu} aria-label="Combination" side="bottom" align="start" sideOffset={5} collisionPadding={12}>
              <div className={picker.handOptions}>{handItems.map(item=><Popover.Close asChild key={item.id}><button type="button" className={picker.handOption} aria-pressed={hand===item.id} onClick={()=>setHand(item.id)}>{handLabel(item)}</button></Popover.Close>)}</div>
            </Popover.Content></Popover.Portal>
          </Popover.Root></div>
        </div>{checked&&!handCorrect&&<small className={s.correction}>{q.item.label}{q.item.detail?' · '+q.item.detail:''}</small>}</div>
      <label><span className={s.fieldLabel}>Multiplier <small>Ratio</small></span><div className={s.field} data-correct={checked?grade.coefficientCorrect:undefined}><input inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={coefficient} disabled={checked} onChange={e=>setCoefficient(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="0" /><span className={s.suffix}>: 1</span></div></label>
      <label><span className={s.fieldLabel}>Profit <small>{mode==='bet'?'BET only':'BONUS only'}</small></span><div className={s.field} data-correct={checked?grade.payoutCorrect:undefined}><input inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={payout} disabled={checked} onChange={e=>setPayout(e.target.value.replace(/\D/g,'').slice(0,7))} placeholder="0" /><span className={s.suffix}>chips</span></div></label>
    </div>
    {checked&&<div className={s.feedback} data-correct={allCorrect} aria-live="polite"><strong>{allCorrect?'Correct':'Review your answers'}</strong><span>{q.bet} × {q.item.coefficient} = {grade.expected}</span>{q.trap&&<small style={{width:'100%'}}>Тип ловушки: {TRAP_LABELS[q.trap]}{!handCorrect?' · твой ответ: '+TRAP_ITEMS.find(i=>i.id===hand)?.label:''}</small>}</div>}
    <button className={s.primary} type="submit" disabled={!checked&&(!hand.trim()||!coefficient||!payout)}>{checked?'Next question':'Check'}</button>
   </form>
   <p className={s.note}>{mode==='bet'?'Assume the player wins. Calculate profit before any table limit, not the returned stake.':'Calculate the bonus payout using the best hand and purchase history. Do not include the original bonus stake.'} Select the hand and say the payout aloud in English.</p>
  </section>
  <aside className={s.reference}><div className={s.refHeader}><h3>{mode==='bet'?'Otium combinations':'Otium bonus coefficients'}</h3><button type="button" onClick={()=>setShow(v=>!v)} aria-pressed={show}>{show?'Hide ×':'Show ×'}</button></div><div className={s.refList}>{mode==='bonus'?<><div className={s.bonusTableHead}><span>Hand</span><span>5 cards</span><span>6 cards</span></div>{[...BONUS_ROWS].reverse().map(row=><div key={row.hand} className={s.bonusTableHead}><span>{handName(row.hand).en}</span><b>{show?row.full+':1':'—'}</b><b>{show?row.reduced+':1':'—'}</b></div>)}<small>Exchange: bonus cancelled.</small></>:[...MULTIPLIER_ITEMS].sort((a,b)=>b.coefficient-a.coefficient).map(item=><div key={item.id} className={s.refRow}><span>{item.label}{item.detail&&<small>{item.detail}</small>}</span><b>{show?item.coefficient+':1':'—'}</b></div>)}</div></aside>
 </div>
}
