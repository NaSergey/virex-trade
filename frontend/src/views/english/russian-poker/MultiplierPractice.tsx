'use client';
import { TrainingActions } from '../poker-dealer/TrainingActions';
import { useDealerHeader } from '../poker-hub/useDealerHeader';
import { ProfitChips } from './ProfitChips';
import { splitAmount, summary, type Stack } from './profit-chips';
import { useId, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, ChevronDown, Delete, Maximize, Minimize, X } from 'lucide-react';
import picker from '../poker-dealer/poker-dealer.module.css';
import { changeStake, type NumberDifficulty, MULTIPLIER_ITEMS, nextMultiplierQuestion, nextBonusQuestion, gradeMultiplier, gradeBetBonus, gradeBonusMultiplier, multiplierAutoReady, recordedHandAnswer, explainMultiplication, nextTrapQuestion, TRAP_ITEMS, replayQuestion, type MultiplierQuestion, type DrillAttempt } from './multiplier-model';
import s from './multiplier.module.css';
import { BONUS_ROWS } from './otium';
import type { RussianRecord } from './stats';
import { russianCopy, type Locale } from './copy';

const SUITS:Record<string,string>={s:'♠',h:'♥',d:'♦',c:'♣'};
function BonusMarker({ red,locale }: { red:boolean;locale:Locale }) {
 const {t}=russianCopy(locale);
 const label=red?t("Sixth card · reduced bonus"):t("Exchange · bonus cancelled");
 return <svg className={s.bonusChip} viewBox="0 0 32 32" width="26" height="26" role="img" aria-label={label}>
  <title>{label}</title>
  <circle cx="16" cy="16" r="15" fill={red?'#b72235':'#f7f6ed'} stroke={red?'#6e1824':'#77766d'} strokeWidth="1"/>
  <circle cx="16" cy="16" r="13.5" fill="none" stroke={red?'#f6e6da':'#9e9c8e'} strokeWidth="3" strokeDasharray="6 4"/>
  <circle cx="16" cy="16" r="9.5" fill="none" stroke={red?'#f6e6da':'#9e9c8e'} strokeWidth=".6" opacity=".65"/>
  <text x="16" y="16.5" textAnchor="middle" dominantBaseline="central" fill={red?'#fff':'#303030'} fontSize={red?9:14} fontWeight="700" fontFamily="system-ui,sans-serif">{red?'30%':'×'}</text>
 </svg>;
}
export function MultiplierPractice({history,onSave,replay,locale='en',combinedOnly=false,allowChips=true,embedded=false}:{embedded?:boolean;allowChips?:boolean;combinedOnly?:boolean;history:RussianRecord[];onSave:(row:RussianRecord)=>void;replay?:RussianRecord;locale?:Locale}){
 const {t,name,detail,trap}=russianCopy(locale);
 const [initialReplay]=useState(()=>replay?.drill?replayQuestion(replay.drill):null);
 const replayRow=useRef(initialReplay?replay:undefined);
 const lastRow=useRef<RussianRecord|undefined>(undefined);
 const [fullscreen,setFullscreen]=useState(false);
 useDealerHeader(fullscreen);
 const formId=useId();
 const [entry,setEntry]=useState<'coefficient'|'payout'|'bonusCoefficient'|'bonus'|null>(null);
 const entryTrigger=useRef<HTMLButtonElement|null>(null);
 const [style,setStyle]=useState<'normal'|'traps'>(combinedOnly?'traps':initialReplay?replay!.drill!.style:'normal');
 const [initialStart]=useState(Date.now);
 const started=useRef(initialStart),saved=useRef(false);
 const recent=useRef<{id:string;drill:DrillAttempt}[]>([]);
 const past=()=>{const ids=new Set(recent.current.map(r=>r.id));return [...recent.current.map(r=>r.drill),...history.filter(r=>r.drill&&!ids.has(r.id)).map(r=>r.drill!)];};
 const [mode,setMode]=useState<'bet'|'bonus'|'combined'>(initialReplay?(replay!.drill!.combined?'combined':replay!.drill!.kind):combinedOnly?'combined':'bet');
 const betMode=mode!=='bonus';
 const modeTitle=mode==='combined'?'BET + BONUS':mode==='bet'?'BET':'BONUS';
 const [numbers,setNumbers]=useState<NumberDifficulty>({});
 const [q,setQ]=useState<MultiplierQuestion>(()=>initialReplay??(combinedOnly?nextTrapQuestion('bet',history.flatMap(row=>row.drill?[row.drill]:[]),undefined,Math.random,true,numbers):nextMultiplierQuestion(undefined,undefined,Math.random,false,numbers)));
 const [seen,setSeen]=useState<string[]>(()=>[q.item.id]);
 const [hand,setHand]=useState('');
 const [chipsSelected,setChipMode]=useState(false);
 const chipMode=allowChips && chipsSelected;
 const [stacks,setStacks]=useState<{payout:Stack;bonus:Stack}>({payout:{},bonus:{}});
 const chipField=chipMode&&(entry==='payout'||entry==='bonus')?entry:null;
 const [coefficient,setCoefficient]=useState(''),[payout,setPayout]=useState(''),[bonusInput,setBonusInput]=useState(''),[bonusCoefficient,setBonusCoefficient]=useState('');
 const [checked,setChecked]=useState(false),[show,setShow]=useState(!combinedOnly);
 const [attempts,setAttempts]=useState(0),[correct,setCorrect]=useState(0);
 const grade=gradeMultiplier(q,coefficient,payout);
 const sideBonus=gradeBetBonus(q,bonusInput);
 const bonusMultiplier=gradeBonusMultiplier(q,bonusCoefficient);
 // Keypad Done accepts blank zero answers, just like manual Check.
 const autoReady=multiplierAutoReady(q,hand,coefficient,payout,bonusCoefficient,bonusInput);
 const inactiveBonusLabel=q.bonus?.mode==='exchange'?t("Cancelled"):t("No bonus");
 const explanation=checked&&(!grade.payoutCorrect||!grade.coefficientCorrect)?explainMultiplication(q.bet,q.item.coefficient,locale):null;
 const handItems=(style==='traps'?TRAP_ITEMS:MULTIPLIER_ITEMS).filter(item=>betMode||!item.second);
 const handLabel=(item:(typeof handItems)[number])=>name(item.id)+(item.detail?' — '+detail(item.detail):'');
 const chosenHand=handItems.find(item=>item.id===hand);
 const answer=recordedHandAnswer(hand);
 const handCorrect=q.item.id===answer;
 const allCorrect=handCorrect&&grade.coefficientCorrect&&grade.payoutCorrect&&sideBonus.correct&&bonusMultiplier.correct;
 const bonusExplanation=checked&&(!sideBonus.correct||!bonusMultiplier.correct)&&q.bonus?explainMultiplication(q.bonus.stake,q.bonus.coefficient,locale):null;
 function submit(){if(checked||saved.current)return;saved.current=true;setChecked(true);setAttempts(n=>n+1);if(allCorrect)setCorrect(n=>n+1);const previous=replayRow.current;const now=Math.max(Date.now(),(previous?.date??0)+1);const drill:DrillAttempt={cards:q.cards,...(previous?{replayed:true as const}:{}),style,kind:betMode?'bet':'bonus',...(mode==='combined'?{combined:true}:{}),...(q.trap?{trap:q.trap}:{}),expected:q.item.id,answer,coefficient:q.item.coefficient,enteredCoefficient:Number(coefficient),profit:grade.expected,enteredProfit:Number(payout),stake:q.bet,...(q.bonusMode?{bonusMode:q.bonusMode}:{}),...(q.bonus?{bonus:{...q.bonus,enteredProfit:sideBonus.required?Number(bonusInput):0,...(sideBonus.required?{enteredCoefficient:Number(bonusCoefficient)}:{})}}:{})};const id=previous?.id??(globalThis.crypto?.randomUUID?.()??now+'-'+Math.random().toString(36).slice(2));recent.current=[{id,drill},...recent.current.filter(r=>r.id!==id)].slice(0,150);const row:RussianRecord={id,date:now,durationMs:now-started.current,mode:'multiplier',dealerCorrect:true,boxes:[{hand:handCorrect,outcome:true,payout:grade.payoutCorrect}],drill};lastRow.current=row;onSave(row);}
 function reset(fresh:MultiplierQuestion){replayRow.current=undefined;lastRow.current=undefined;setEntry(null);setQ(fresh);setStacks({payout:{},bonus:{}});setHand('');setCoefficient('');setPayout('');setBonusInput('');setBonusCoefficient('');setChecked(false);started.current=Date.now();saved.current=false;}
 function fresh(kind:'bet'|'bonus'|'combined',difficulty:'normal'|'traps',settings=numbers){
  if(difficulty==='traps')return nextTrapQuestion(kind==='bonus'?'bonus':'bet',past(),undefined,Math.random,kind==='combined',settings);
  return kind==='bonus'?nextBonusQuestion(undefined,Math.random,settings):nextMultiplierQuestion(undefined,undefined,Math.random,kind==='combined',settings);
 }
 function switchStake(kind:'bet'|'bonus',hard:boolean){
  const settings={...numbers,[kind==='bet'?'hardBet':'hardBonus']:hard};
  setNumbers(settings);
  if(checked || replayRow.current){
   const question=fresh(combinedOnly?'combined':mode,style,settings);
   if(combinedOnly)setMode('combined');
   reset(question);
   setSeen([question.item.id]);
   return;
  }
  const updated=changeStake(q,kind,settings,past());
  if(updated===q)return;
  setQ(updated);
  if(kind==='bonus' && betMode){
   setBonusInput('');
   setStacks(old=>({...old,bonus:{}}));
  }else{
   setPayout('');
   setStacks(old=>({...old,payout:{}}));
  }
 }
 function switchMode(value:'bet'|'bonus'|'combined'){if(mode===value)return;setMode(value);const question=fresh(value,style);reset(question);setSeen([question.item.id]);setAttempts(0);setCorrect(0);}
 function switchStyle(value:'normal'|'traps'){if(style===value)return;setStyle(value);const question=fresh(mode,value);reset(question);setSeen([question.item.id]);setAttempts(0);setCorrect(0);if(value==='traps')setShow(false);}
 function next(){if(combinedOnly){setMode('combined');reset(nextTrapQuestion('bet',past(),q,Math.random,true,numbers));return;}if(style==='traps'){reset(nextTrapQuestion(betMode?'bet':'bonus',past(),q,Math.random,mode==='combined',numbers));return;}if(mode==='bonus'){reset(nextBonusQuestion(q,Math.random,numbers));return;}const remaining=MULTIPLIER_ITEMS.map(x=>x.id).filter(id=>!seen.includes(id));const question=nextMultiplierQuestion(q,remaining,Math.random,mode==='combined',numbers);setSeen(remaining.length?[...seen,question.item.id]:[question.item.id]);reset(question);}
 // Touch devices use a numeric pad in the game instead of opening the iOS
 // keyboard, which otherwise resizes and pans the fullscreen dialog.
 function openEntry(field:'coefficient'|'payout'|'bonusCoefficient'|'bonus',trigger:HTMLButtonElement){
  if(checked||((field==='bonus'||field==='bonusCoefficient')&&!sideBonus.required))return;
  entryTrigger.current=trigger;
  setEntry(field);
 }
 function enterDigit(key:string){
  if(!entry||checked)return;
  const update=entry==='coefficient'?setCoefficient:entry==='bonus'?setBonusInput:entry==='bonusCoefficient'?setBonusCoefficient:setPayout;
  const limit=entry==='coefficient'||entry==='bonusCoefficient'?4:7;
  update(old=>key==='clear'?'':key==='delete'?old.slice(0,-1):(old+key).slice(0,limit));
 }
 const bonusBadge=betMode?<span className={s.bonusBadge}><span>BONUS</span><b>{q.bonus?.stake||'—'}</b>{q.bonus?.mode==='reduced'?<BonusMarker red locale={locale}/>:q.bonus?.mode==='exchange'?<BonusMarker red={false} locale={locale}/>:null}</span>:null;
 const cards=<div className={s.cards} aria-label={t("Player cards")}>{q.cards.map(c=><span key={c} className={s.card} data-red={['h','d'].includes(c[1])} aria-label={c}><b>{c[0]==='T'?'10':c[0]}</b><span>{SUITS[c[1]]}</span></span>)}</div>;
 const numberPad=<Dialog.Root open={entry!==null} onOpenChange={open=>{if(!open)setEntry(null);}}>
  <Dialog.Portal>
   <Dialog.Overlay className={s.pickerOverlay}/>
   <Dialog.Content lang={locale} className={s.pickerDialog+' '+s.numberDialog} onCloseAutoFocus={event=>{event.preventDefault();entryTrigger.current?.focus({preventScroll:true});}}>
    <div className={s.pickerHeader}><Dialog.Title>{t("Multiplier & profit")}</Dialog.Title><Dialog.Close asChild><button type="button" className={s.iconButton} aria-label={t("Close keypad")}><X size={20}/></button></Dialog.Close></div>
    <Dialog.Description className={s.visuallyHidden}>{chipField?t("Tap a chip to add one, minus to remove one."):t("Enter multiplier and payout in digits.")}</Dialog.Description>
    <div className={s.pickerBoard+' '+s.entryBoard}><div className={s.entryBet}><span>{betMode?'BET':'BONUS'}</span><strong>{q.bet}</strong>{bonusBadge}</div>{cards}</div>
    <div className={s.entryFields} data-bonus={betMode}>
     <button type="button" aria-pressed={entry==='coefficient'} onClick={()=>setEntry('coefficient')}><small>{t("Multiplier")}</small><strong>{coefficient||'0'} <span>: 1</span></strong></button>
     <button type="button" aria-pressed={entry==='payout'} onClick={()=>setEntry('payout')}><small>{t("Profit")}</small><strong>{payout||'0'} <span>{chipMode?"$":t("chips")}</span></strong></button>
     {betMode&&<button type="button" disabled={!sideBonus.required} aria-pressed={entry==='bonusCoefficient'} onClick={()=>setEntry('bonusCoefficient')}><small>{t("Bonus multiplier")}</small><strong>{bonusCoefficient||'0'} <span>: 1</span></strong></button>}
     {betMode&&<button type="button" disabled={!sideBonus.required} aria-pressed={entry==='bonus'} onClick={()=>setEntry('bonus')}><small>{t("Bonus profit")}</small><strong>{bonusInput||'0'} <span>{chipMode?"$":t("chips")}</span></strong></button>}
    </div>
    {chipField?<ProfitChips locale={locale} stack={stacks[chipField]} onChange={stack=>{
      setStacks({...stacks,[chipField]:stack});
      const amount=String(summary(stack).dollars);
      if(chipField==='bonus')setBonusInput(amount);else setPayout(amount);
    }}/>:<div className={s.numberKeys}>{['1','2','3','4','5','6','7','8','9','clear','0','delete'].map(key=><button key={key} type="button" aria-label={key==='delete'?t("Delete digit"):key==='clear'?t("Clear field"):key} onClick={()=>enterDigit(key)}>{key==='delete'?<Delete size={22}/>:key==='clear'?'C':key}</button>)}</div>}
    <div className={s.entryActions}>{entry==='coefficient'&&<button type="button" className={s.secondary} onClick={()=>setEntry('payout')}>{t('Profit')} →</button>}{entry==='payout'&&sideBonus.required&&!bonusCoefficient&&<button type="button" className={s.secondary} onClick={()=>setEntry('bonusCoefficient')}>{t('Bonus multiplier')} →</button>}{entry==='bonusCoefficient'&&<button type="button" className={s.secondary} onClick={()=>setEntry('bonus')}>{t('Bonus profit')} →</button>}{entry==='payout'&&sideBonus.required&&bonusCoefficient&&!bonusInput&&<button type="button" className={s.secondary} onClick={()=>setEntry('bonus')}>{t('Bonus profit')} →</button>}<Dialog.Close asChild><button type="button" className={picker.primary} onClick={()=>{if(autoReady)submit();}}>{t("Done")}</button></Dialog.Close></div>
   </Dialog.Content>
  </Dialog.Portal>
 </Dialog.Root>;
 const reference=<details className={s.reference}>
  <summary><span>{betMode?t("Otium combinations"):t("Otium bonus coefficients")}</span><ChevronDown size={16} aria-hidden="true"/></summary>
  <div className={s.refContent}>
   <button className={s.secondary} type="button" onClick={()=>setShow(v=>!v)} aria-pressed={show}>{show?t("Hide coefficients"):t("Show coefficients")}</button>
   <div className={s.refList}>{mode==='bonus'?<>
    <div className={s.bonusTableHead}><span>{t("Hand")}</span><span>{t("5 cards")}</span><span>{t("6 cards")}</span></div>
    {[...BONUS_ROWS].reverse().map(row=><div key={row.hand} className={s.bonusTableHead}><span>{name(row.hand)}</span><b>{show?row.full+':1':'—'}</b><b>{show?row.reduced+':1':'—'}</b></div>)}<small>{t("Exchange: bonus cancelled.")}</small>
   </>:[...MULTIPLIER_ITEMS].sort((a,b)=>b.coefficient-a.coefficient).map(item=><div key={item.id} className={s.refRow}><span>{name(item.id)}{item.detail&&<small>{detail(item.detail)}</small>}</span><b>{show?item.coefficient+':1':'—'}</b></div>)}</div>
   {betMode&&<div className={s.refList}><strong>{t("BONUS coefficients")}</strong><div className={s.bonusTableHead}><span>{t("Hand")}</span><span>{t("5 cards")}</span><span>{t("6 cards")}</span></div>{[...BONUS_ROWS].reverse().map(row=><div key={row.hand} className={s.bonusTableHead}><span>{name(row.hand)}</span><b>{show?row.full+':1':'—'}</b><b>{show?row.reduced+':1':'—'}</b></div>)}<small>{t("Exchange: bonus cancelled.")}</small></div>}
  </div>
 </details>;
 // Use the same cards in the table and in the chooser, so the active hand
 // stays visible even when the sheet covers the table on a small screen.

 const actionButton=<><button className={picker.primary+' '+s.actionButton} type="submit" form={formId}>
  {checked&&<strong className={s.actionResult} data-correct={allCorrect}>{allCorrect?t("Correct"):!grade.payoutCorrect?t('Profit')+': '+grade.expected+' · '+t('Review'):!bonusMultiplier.correct?t('Bonus multiplier')+' '+bonusMultiplier.expected+' · '+t('Review'):!sideBonus.correct?t('Bonus profit')+': '+sideBonus.expected+' · '+t('Review'):t("Review your answers")}</strong>}
  <span>{checked?t("Next question"):t("Check")}</span>
 </button>{checked&&<button type="button" className={s.secondary} onClick={()=>{const previous=lastRow.current;if(!previous)return;reset(q);replayRow.current=previous;setAttempts(n=>Math.max(0,n-1));if(allCorrect)setCorrect(n=>Math.max(0,n-1));}}>{t("Replay")}</button>}</>;
 const exercise=<form id={formId} className={s.training} onSubmit={e=>{e.preventDefault();if(checked)next();else submit();}}>
  <div className={s.layout}>
   <section className={s.game}>
    {!combinedOnly && <div className={s.modes}>
     <div className={s.modeTabs+' '+s.payoutModes} aria-label={t("Payout type")}><button type="button" aria-pressed={mode==='bet'} onClick={()=>switchMode('bet')}>BET</button><button type="button" aria-pressed={mode==='bonus'} onClick={()=>switchMode('bonus')}>BONUS</button><button type="button" aria-pressed={mode==='combined'} onClick={()=>switchMode('combined')}>BET + BONUS</button></div>
     <div className={s.modeTabs} aria-label={t("Difficulty")}><button type="button" aria-pressed={style==='normal'} onClick={()=>switchStyle('normal')}>{t("Normal")}</button><button type="button" aria-pressed={style==='traps'} onClick={()=>switchStyle('traps')}>{t("Adaptive traps")}</button></div>
    </div>}
    <div className={s.numberDifficulty} role="group" aria-label={t("Number difficulty")}>
     {betMode && <label><input type="checkbox" checked={!!numbers.hardBet} onChange={e=>switchStake('bet',e.target.checked)}/> {t("Hard BET")}</label>}
     <label><input type="checkbox" checked={!!numbers.hardBonus} onChange={e=>switchStake('bonus',e.target.checked)}/> {t("Hard BONUS")}</label>
     {allowChips && <label><input type="checkbox" aria-label={t("Profit in chips")} checked={chipMode} onChange={e=>{
       setChipMode(e.target.checked);
       if(!e.target.checked)return;
       if(Number(payout)%5)setPayout('');
       if(Number(bonusInput)%5)setBonusInput('');
       setStacks({
         payout:summary(stacks.payout).dollars===Number(payout)?stacks.payout:splitAmount(Number(payout)),
         bonus:summary(stacks.bonus).dollars===Number(bonusInput)?stacks.bonus:splitAmount(Number(bonusInput)),
       });
     }}/> {t("chips")}</label>}
    </div>
    {initialReplay===q&&!replay?.drill?.cards&&<small>{t("Original cards not saved: equivalent hand.")}</small>}
    {replay&&!initialReplay&&<small>{t("This old deal cannot be restored.")}</small>}
    <div className={s.board}>
     <div className={s.boardHead}><span>{mode==='bonus'?t("BEST HAND · BONUS"):t("PLAYER HAND")}</span><span className={s.bet}><span aria-hidden="true">◉</span> {betMode?'BET':'BONUS'} <b>{q.bet}</b></span>{bonusBadge}</div>
     {cards}
     {betMode&&q.cards.length===6&&!sideBonus.required&&<small className={s.boardNote}>{t("Sixth card purchased")}</small>}
     {checked&&<div className={s.boardResult}><strong>{name(q.item.id)}</strong>{q.item.detail&&<small>{detail(q.item.detail)}</small>}</div>}
     {mode==='bonus'&&<small className={s.boardNote}>{q.bonusMode==='exchange'?t("Cards exchanged"):q.bonusMode==='reduced'?t("Sixth card purchased"):t("No exchange")}</small>}
    </div>
    <div className={s.inputs} data-chips={chipMode}>
     <div className={s.handField}><span className={s.fieldLabel}>{t("Combination")}</span>
      <Dialog.Root>
       <Dialog.Trigger asChild><button type="button" className={s.comboTrigger} data-correct={checked?handCorrect:undefined} disabled={checked} aria-label={t('Combination')+': '+(chosenHand?handLabel(chosenHand):checked?t("No answer"):t("Select combination"))}><span data-placeholder={!chosenHand}>{chosenHand?handLabel(chosenHand):checked?t("No answer"):t("Select combination")}</span><ChevronDown size={16} aria-hidden="true"/></button></Dialog.Trigger>
       <Dialog.Portal>
        <Dialog.Overlay className={s.pickerOverlay}/>
        <Dialog.Content lang={locale} className={s.pickerDialog}>
         <div className={s.pickerHeader}><Dialog.Title>{t("Combination")}</Dialog.Title><Dialog.Close asChild><button type="button" className={s.iconButton} aria-label={t("Close list")}><X size={20}/></button></Dialog.Close></div>
         <Dialog.Description className={s.pickerHint}>{t("Select the player’s hand")}</Dialog.Description>
         <div className={s.pickerBoard}>
          <div className={s.boardHead}><span>{mode==='bonus'?t("BEST HAND · BONUS"):t("PLAYER HAND")}</span><span className={s.bet}>{betMode?'BET':'BONUS'} <b>{q.bet}</b></span>{bonusBadge}</div>
          {cards}
         </div>
         <div className={s.choiceList}>{handItems.map(item=><Dialog.Close asChild key={item.id}><button type="button" className={s.choice} aria-pressed={hand===item.id} onClick={()=>setHand(item.id)}><span><strong>{name(item.id)}</strong>{item.detail&&<small>{detail(item.detail)}</small>}</span>{hand===item.id&&<Check size={18} aria-hidden="true"/>}</button></Dialog.Close>)}</div>
        </Dialog.Content>
       </Dialog.Portal>
      </Dialog.Root>
      {checked&&!handCorrect&&<small className={s.correction}>{name(q.item.id)}{q.item.detail?' · '+detail(q.item.detail):''}</small>}
     </div>
     <div className={s.numericField}><span className={s.fieldLabel}>{t("Multiplier")} <small>{t("Ratio")}</small></span><div className={s.field} data-correct={checked?grade.coefficientCorrect:undefined}><input aria-label={t("Multiplier")} inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={coefficient} disabled={checked} onChange={e=>setCoefficient(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="0"/><button type="button" className={s.fieldTap} disabled={checked} data-empty={!coefficient} aria-label={t('Multiplier')+': '+(coefficient||'0')} onClick={e=>openEntry('coefficient',e.currentTarget)}>{coefficient||'0'}</button><span>: 1</span></div></div>
     <div className={s.numericField}><span className={s.fieldLabel}>{t("Profit")} <small>{betMode?t("BET only"):t("BONUS only")}</small></span><div className={s.field} data-profit data-correct={checked?grade.payoutCorrect:undefined}><input aria-label={t("Profit")} inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={payout} disabled={checked} onChange={e=>setPayout(e.target.value.replace(/\D/g,'').slice(0,7))} placeholder="0"/><button type="button" className={s.fieldTap} disabled={checked} data-empty={!payout} aria-label={t('Profit')+': '+(payout||'0')} onClick={e=>openEntry('payout',e.currentTarget)}>{payout||'0'}</button><span>{chipMode?"$":t("chips")}</span></div></div>
     {betMode&&<div className={s.bonusField+' '+s.numericField}><span className={s.fieldLabel}>{t("Bonus multiplier")} <small>{sideBonus.required?t("Ratio"):inactiveBonusLabel}</small></span><div className={s.field} data-correct={checked&&sideBonus.required?bonusMultiplier.correct:undefined}><input aria-label={t("Bonus multiplier")} inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={sideBonus.required?bonusCoefficient:'0'} disabled={checked||!sideBonus.required} onChange={e=>setBonusCoefficient(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="0"/><button type="button" className={s.fieldTap} disabled={checked||!sideBonus.required} data-empty={!bonusCoefficient} aria-label={t('Bonus multiplier')+': '+(bonusCoefficient||'0')} onClick={e=>openEntry('bonusCoefficient',e.currentTarget)}>{bonusCoefficient||'0'}</button><span>: 1</span></div></div>}
     {betMode&&<div className={s.bonusField+' '+s.numericField}><span className={s.fieldLabel}>{t("Bonus profit")} <small>{sideBonus.required?t("BONUS only"):inactiveBonusLabel}</small></span><div className={s.field} data-profit data-correct={checked&&sideBonus.required?sideBonus.correct:undefined}><input aria-label={t("Bonus profit")} inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={sideBonus.required?bonusInput:'0'} disabled={checked||!sideBonus.required} onChange={e=>setBonusInput(e.target.value.replace(/\D/g,'').slice(0,7))} placeholder="0"/><button type="button" className={s.fieldTap} disabled={checked||!sideBonus.required} data-empty={!bonusInput} aria-label={t('Bonus profit')+': '+(bonusInput||'0')} onClick={e=>openEntry('bonus',e.currentTarget)}>{bonusInput||'0'}</button><span>{chipMode?"$":t("chips")}</span></div></div>}
    </div>
    {numberPad}
    {checked&&<div className={s.feedback} data-correct={allCorrect} aria-live="polite"><strong>{allCorrect?t("Correct"):t("Review your answers")}</strong><span>{q.bet} × {q.item.coefficient} = {grade.expected}</span>{betMode&&q.bonus&&q.bonus.stake>0&&!bonusMultiplier.correct&&<small className={s.bonusFeedback} data-correct={false}>{t("Bonus multiplier")}: {bonusCoefficient} → {bonusMultiplier.expected}</small>}{betMode&&q.bonus&&q.bonus.stake>0&&<small className={s.bonusFeedback} data-correct={sideBonus.correct}>BONUS: {q.bonus.stake} × {q.bonus.coefficient} = {sideBonus.expected}{q.bonus.mode==='exchange'?' · '+t('Exchange · cancelled'):''}</small>}{q.trap&&<small>{t("Trap type:")} {trap(q.trap)}{!handCorrect?' · '+t('Your answer:')+' '+name(hand||'unanswered'):''}</small>}</div>}
    {explanation&&<div className={s.mathHelp}><strong>{t("Mental calculation")}</strong><p>{explanation.method}</p><ol>{explanation.steps.map((step,index)=><li key={index}>{step}</li>)}</ol></div>}
    {bonusExplanation&&<div className={s.mathHelp}><strong>{t("Calculate BONUS")}</strong><p>{bonusExplanation.method}</p><ol>{bonusExplanation.steps.map((step,index)=><li key={index}>{step}</li>)}</ol></div>}
    <details className={s.instructions}><summary>{t("Instructions")} <ChevronDown size={14} aria-hidden="true"/></summary><p>{betMode?t("Assume the player wins. Calculate BET profit and, if present, BONUS profit separately. Do not include returned stakes. Red marker: sixth card, reduced bonus. White marker: exchange, bonus cancelled."):t("Calculate the bonus payout using the best hand and purchase history. Do not include the original bonus stake.")} {t('Empty numeric fields are treated as zero. An unselected combination counts as an error. Select the hand and say the payout aloud in English.')}</p></details>
   </section>
   <aside className={s.guide}>{reference}</aside>
  </div>
  {fullscreen ? <div className={s.actions}>{actionButton}</div> :
    <TrainingActions className={s.actions}>{actionButton}</TrainingActions>}
 </form>;
 const title=<><div className={s.eyebrow}><span className={s.modeCaption}>OTIUM · {modeTitle} {t('PRACTICE')}{combinedOnly && ' · '+t('Adaptive traps')}</span> <span>{correct}/{attempts}</span></div><h2>{t("Multiplier & payout")}</h2></>;
 if(embedded) return <div className={s.inline}>
   <header className={s.heading}><div>{title}</div></header>
   {exercise}
 </div>;
 return <Dialog.Root modal={false} open={fullscreen} onOpenChange={setFullscreen}>
  <div className={s.inline}>
   <header className={s.heading}><div>{title}</div><Dialog.Trigger asChild><button type="button" className={s.secondary+' '+s.expand} aria-label={t("Fullscreen")}><Maximize size={17} aria-hidden="true"/> <span>{t("Fullscreen")}</span></button></Dialog.Trigger></header>
   {!fullscreen&&exercise}
  </div>
  <Dialog.Portal>
   <Dialog.Content lang={locale} className={s.fullscreen} onInteractOutside={event=>event.preventDefault()}>
    <div className={s.fullInner}>
     <header className={s.heading}><div><div className={s.eyebrow}><span className={s.modeCaption}>OTIUM · {modeTitle} {t('PRACTICE')}{combinedOnly && ' · '+t('Adaptive traps')}</span> <span>{correct}/{attempts}</span></div><Dialog.Title>{t("Multiplier & payout")}</Dialog.Title><Dialog.Description className={s.visuallyHidden}>{t("Fullscreen combination and payout practice")}</Dialog.Description></div><Dialog.Close asChild><button type="button" className={s.iconButton} aria-label={t("Exit fullscreen")}><Minimize size={20}/></button></Dialog.Close></header>
     {fullscreen&&exercise}
    </div>
   </Dialog.Content>
  </Dialog.Portal>
 </Dialog.Root>
}
