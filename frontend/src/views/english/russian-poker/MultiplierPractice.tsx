'use client';
import { useState } from 'react';
import { MULTIPLIER_ITEMS, nextMultiplierQuestion, gradeMultiplier, type MultiplierQuestion } from './multiplier-model';
import s from './multiplier.module.css';

const SUITS:Record<string,string>={s:'♠',h:'♥',d:'♦',c:'♣'};
export function MultiplierPractice(){
 const [q,setQ]=useState<MultiplierQuestion>(()=>nextMultiplierQuestion());
 const [seen,setSeen]=useState<string[]>(()=>[q.item.id]);
 const [coefficient,setCoefficient]=useState(''),[payout,setPayout]=useState('');
 const [checked,setChecked]=useState(false),[show,setShow]=useState(true);
 const [attempts,setAttempts]=useState(0),[correct,setCorrect]=useState(0);
 const grade=gradeMultiplier(q,coefficient,payout);
 function submit(){if(checked||!coefficient||!payout)return;setChecked(true);setAttempts(n=>n+1);if(grade.coefficientCorrect&&grade.payoutCorrect)setCorrect(n=>n+1);}
 function next(){const remaining=MULTIPLIER_ITEMS.map(x=>x.id).filter(id=>!seen.includes(id));const newQuestion=nextMultiplierQuestion(q,remaining);setSeen(remaining.length?[...seen,newQuestion.item.id]:[newQuestion.item.id]);setQ(newQuestion);setCoefficient('');setPayout('');setChecked(false);}
 return <div className={s.layout}>
  <section className={s.game}>
   <div className={s.eyebrow}><span>OTIUM · BET PRACTICE</span><span>{correct}/{attempts}</span></div>
   <h2>Multiplier & payout</h2>
   <div className={s.question}><span>PLAYER HAND</span><div className={s.cards} aria-label="Player cards">{q.cards.map(c=><div key={c} className={s.card} data-red={['h','d'].includes(c[1])} aria-label={c}><span>{c[0]==='T'?'10':c[0]}<small>{SUITS[c[1]]}</small></span><b>{SUITS[c[1]]}</b></div>)}</div>{checked&&<><strong>{q.item.label}</strong>{q.item.detail&&<small>{q.item.detail}</small>}</>}<div className={s.bet}><span>BET</span><b>{q.bet}</b></div></div>
   <form onSubmit={e=>{e.preventDefault();if(checked)next();else submit();}}>
    <div className={s.inputs}><label>Multiplier <span>×</span><input inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={coefficient} disabled={checked} data-correct={checked?grade.coefficientCorrect:undefined} onChange={e=>setCoefficient(e.target.value.replace(/\D/g,'').slice(0,3))} placeholder="?" /></label><label>Profit <span>BET only</span><input inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={payout} disabled={checked} data-correct={checked?grade.payoutCorrect:undefined} onChange={e=>setPayout(e.target.value.replace(/\D/g,'').slice(0,7))} placeholder="?" /></label></div>
    {checked&&<div className={s.feedback} data-correct={grade.coefficientCorrect&&grade.payoutCorrect} aria-live="polite"><strong>{grade.coefficientCorrect&&grade.payoutCorrect?'Correct':'Incorrect'}</strong><span>{q.bet} × {q.item.coefficient} = {grade.expected}</span></div>}
    <button className={s.primary} type="submit" disabled={!checked&&(!coefficient||!payout)}>{checked?'Next question':'Check'}</button>
   </form>
   <p className={s.note}>Assume the player wins. Calculate profit before any table limit, not the returned stake. Say the hand and payout aloud in English.</p>
  </section>
  <aside className={s.reference}><div className={s.refHeader}><h3>Otium combinations</h3><button type="button" onClick={()=>setShow(v=>!v)} aria-pressed={show}>{show?'Hide ×':'Show ×'}</button></div><div className={s.refList}>{[...MULTIPLIER_ITEMS].sort((a,b)=>b.coefficient-a.coefficient).map(item=><div key={item.id} className={s.refRow}><span>{item.label}{item.detail&&<small>{item.detail}</small>}</span><b>{show?item.coefficient+':1':'—'}</b></div>)}</div></aside>
 </div>
}
