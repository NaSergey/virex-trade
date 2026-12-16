'use client';
import { useState } from 'react';
import { MULTIPLIER_ITEMS, nextMultiplierQuestion, nextBonusQuestion, gradeMultiplier, type MultiplierQuestion } from './multiplier-model';
import s from './multiplier.module.css';
import { BONUS_ROWS } from './otium';
import { handName } from './model';

const SUITS:Record<string,string>={s:'♠',h:'♥',d:'♦',c:'♣'};
export function MultiplierPractice(){
 const [mode,setMode]=useState<'bet'|'bonus'>('bet');
 const [q,setQ]=useState<MultiplierQuestion>(()=>nextMultiplierQuestion());
 const [seen,setSeen]=useState<string[]>(()=>[q.item.id]);
 const [hand,setHand]=useState('');
 const [coefficient,setCoefficient]=useState(''),[payout,setPayout]=useState('');
 const [checked,setChecked]=useState(false),[show,setShow]=useState(true);
 const [attempts,setAttempts]=useState(0),[correct,setCorrect]=useState(0);
 const grade=gradeMultiplier(q,coefficient,payout);
 const handCorrect=q.item.id===hand;
 const allCorrect=handCorrect&&grade.coefficientCorrect&&grade.payoutCorrect;
 function submit(){if(checked||!hand.trim()||!coefficient||!payout)return;setChecked(true);setAttempts(n=>n+1);if(allCorrect)setCorrect(n=>n+1);}
 function switchMode(value:'bet'|'bonus'){if(mode===value)return;setMode(value);const fresh=value==='bet'?nextMultiplierQuestion():nextBonusQuestion();setQ(fresh);setSeen([fresh.item.id]);setHand('');setCoefficient('');setPayout('');setChecked(false);setAttempts(0);setCorrect(0);}
 function next(){if(mode==='bonus'){setQ(nextBonusQuestion(q));setHand('');setCoefficient('');setPayout('');setChecked(false);return;}const remaining=MULTIPLIER_ITEMS.map(x=>x.id).filter(id=>!seen.includes(id));const newQuestion=nextMultiplierQuestion(q,remaining);setSeen(remaining.length?[...seen,newQuestion.item.id]:[newQuestion.item.id]);setQ(newQuestion);setHand('');setCoefficient('');setPayout('');setChecked(false);}
 return <div className={s.layout}>
  <section className={s.game}>
   <div className={s.eyebrow}><span>OTIUM · {mode==='bet'?'BET':'BONUS'} PRACTICE</span><span>{correct}/{attempts}</span></div>
   <h2>Multiplier & payout</h2><div className={s.modeTabs}><button type="button" aria-pressed={mode==='bet'} onClick={()=>switchMode('bet')}>BET</button><button type="button" aria-pressed={mode==='bonus'} onClick={()=>switchMode('bonus')}>BONUS</button></div>
   <div className={s.question}><span>{mode==='bonus'?'BEST HAND · BONUS':'PLAYER HAND'}</span><div className={s.cards} aria-label="Player cards">{q.cards.map(c=><div key={c} className={s.card} data-red={['h','d'].includes(c[1])} aria-label={c}><span>{c[0]==='T'?'10':c[0]}<small>{SUITS[c[1]]}</small></span><b>{SUITS[c[1]]}</b></div>)}</div>{checked&&<><strong>{q.item.label}</strong>{q.item.detail&&<small>{q.item.detail}</small>}</>}{mode==='bonus'&&<small>{q.bonusMode==='exchange'?'Cards exchanged':q.bonusMode==='reduced'?'Sixth card purchased':'No exchange'}</small>}<div className={s.bet}><span>{mode==='bet'?'BET':'BONUS'}</span><b>{q.bet}</b></div></div>
   <form onSubmit={e=>{e.preventDefault();if(checked)next();else submit();}}>
    <div className={s.inputs}>
      <label className={s.handField}><span className={s.fieldLabel}>Combination <small>English</small></span><div className={s.field+' '+s.selectField} data-correct={checked?handCorrect:undefined}><select aria-label="Combination" value={hand} disabled={checked} onChange={e=>setHand(e.target.value)}><option value="" disabled>Select combination</option>{MULTIPLIER_ITEMS.filter(item=>mode==='bet'||!item.second).map(item=><option key={item.id} value={item.id}>{item.label}{item.detail?' — '+item.detail:''}</option>)}</select></div>{checked&&!handCorrect&&<small className={s.correction}>{q.item.label}{q.item.detail?' · '+q.item.detail:''}</small>}</label>
      <label><span className={s.fieldLabel}>Multiplier <small>Ratio</small></span><div className={s.field} data-correct={checked?grade.coefficientCorrect:undefined}><input inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={coefficient} disabled={checked} onChange={e=>setCoefficient(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="0" /><span className={s.suffix}>: 1</span></div></label>
      <label><span className={s.fieldLabel}>Profit <small>{mode==='bet'?'BET only':'BONUS only'}</small></span><div className={s.field} data-correct={checked?grade.payoutCorrect:undefined}><input inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={payout} disabled={checked} onChange={e=>setPayout(e.target.value.replace(/\D/g,'').slice(0,7))} placeholder="0" /><span className={s.suffix}>chips</span></div></label>
    </div>
    {checked&&<div className={s.feedback} data-correct={allCorrect} aria-live="polite"><strong>{allCorrect?'Correct':'Review your answers'}</strong><span>{q.bet} × {q.item.coefficient} = {grade.expected}</span></div>}
    <button className={s.primary} type="submit" disabled={!checked&&(!hand.trim()||!coefficient||!payout)}>{checked?'Next question':'Check'}</button>
   </form>
   <p className={s.note}>{mode==='bet'?'Assume the player wins. Calculate profit before any table limit, not the returned stake.':'Calculate the bonus payout using the best hand and purchase history. Do not include the original bonus stake.'} Select the hand and say the payout aloud in English.</p>
  </section>
  <aside className={s.reference}><div className={s.refHeader}><h3>{mode==='bet'?'Otium combinations':'Otium bonus coefficients'}</h3><button type="button" onClick={()=>setShow(v=>!v)} aria-pressed={show}>{show?'Hide ×':'Show ×'}</button></div><div className={s.refList}>{mode==='bonus'?<><div className={s.bonusTableHead}><span>Hand</span><span>5 cards</span><span>6 cards</span></div>{[...BONUS_ROWS].reverse().map(row=><div key={row.hand} className={s.bonusTableHead}><span>{handName(row.hand).en}</span><b>{show?row.full+':1':'—'}</b><b>{show?row.reduced+':1':'—'}</b></div>)}<small>Exchange: bonus cancelled.</small></>:[...MULTIPLIER_ITEMS].sort((a,b)=>b.coefficient-a.coefficient).map(item=><div key={item.id} className={s.refRow}><span>{item.label}{item.detail&&<small>{item.detail}</small>}</span><b>{show?item.coefficient+':1':'—'}</b></div>)}</div></aside>
 </div>
}
