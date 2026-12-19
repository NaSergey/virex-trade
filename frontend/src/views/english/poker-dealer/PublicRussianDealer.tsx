'use client';

import { countRound } from './useDealerVisits';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { MultiplierPractice } from '../russian-poker/MultiplierPractice';
import { TRAP_ITEMS, drillBonusCorrect, drillBonusCoefficientCorrect, drillPerfect } from '../russian-poker/multiplier-model';
import { merge, perfect, timeLabel, type RussianRecord } from '../russian-poker/stats';
import { russianCopy } from '../russian-poker/copy';
import type { PublicLocale } from './public-copy';
import { PUBLIC_RUSSIAN_HISTORY_KEY, readPublicRussianHistory, savePublicRussianRound } from './public-russian-history';
import s from './poker-dealer.module.css';
import p from './public-dealer.module.css';

const translations={
 en:{stats:'Statistics',local:'Saved on this device only.',storageError:'Could not save to local storage. New results are kept in this session.',rounds:'Rounds',perfect:'No mistakes',errors:'Errors',duration:'Median time',history:'Recent rounds',empty:'No completed rounds yet.',accuracy:'Accuracy',hand:'Combinations',coefficient:'BET multipliers',bonusCoefficient:'BONUS multipliers',payout:'BET payouts',bonus:'BONUS payouts',review:'Review',weak:'Weak combinations',normal:'Normal',traps:'Adaptive traps'},
 ru:{stats:'Статистика',local:'Сохраняется только на этом устройстве.',storageError:'Не удалось сохранить данные в браузере. Новые результаты доступны в текущей сессии.',rounds:'Раздачи',perfect:'Без ошибок',errors:'Ошибки',duration:'Медианное время',history:'Последние раздачи',empty:'Завершённых раздач пока нет.',accuracy:'Точность',hand:'Комбинации',coefficient:'Коэффициенты BET',bonusCoefficient:'Коэффициенты BONUS',payout:'Выплаты BET',bonus:'Выплаты BONUS',review:'Разбор',weak:'Слабые комбинации',normal:'Обычный',traps:'Ловушки'},
 ka:{stats:'სტატისტიკა',local:'ინახება მხოლოდ ამ მოწყობილობაზე.',storageError:'ბრაუზერში შენახვა ვერ მოხერხდა. ახალი შედეგები ამ სესიაშია ხელმისაწვდომი.',rounds:'დარიგებები',perfect:'უშეცდომოდ',errors:'შეცდომები',duration:'მედიანური დრო',history:'ბოლო დარიგებები',empty:'დასრულებული დარიგებები ჯერ არ არის.',accuracy:'სიზუსტე',hand:'კომბინაციები',coefficient:'BET კოეფიციენტები',bonusCoefficient:'BONUS კოეფიციენტები',payout:'BET გადახდები',bonus:'BONUS გადახდები',review:'განხილვა',weak:'სუსტი კომბინაციები',normal:'ჩვეულებრივი',traps:'ადაპტიური ხაფანგები'},
} as const;

export function PublicRussianDealer({locale,allowChips}:{locale:PublicLocale;allowChips:boolean}){
 const [history,setHistory]=useState<RussianRecord[]>([]);
 const current=useRef<RussianRecord[]>([]);
 const [warning,setWarning]=useState(false);
 const c=translations[locale];
 useEffect(()=>{
  function refresh(){
   try{current.current=merge(current.current,readPublicRussianHistory(localStorage));setHistory(current.current);setWarning(false);}
   catch{setWarning(true);}
  }
  const frame=requestAnimationFrame(refresh);
  const storage=(event:StorageEvent)=>{if(event.key===PUBLIC_RUSSIAN_HISTORY_KEY)refresh();};
  window.addEventListener('storage',storage);
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('storage',storage);};
 },[]);
 function save(record:RussianRecord){
  countRound("russian",perfect(record));
  let next=merge(current.current,[record]);
  try{next=savePublicRussianRound(localStorage,current.current,record);setWarning(false);}
  catch{setWarning(true);}
  current.current=next;setHistory(next);
 }
 const drills=history.flatMap(row=>row.drill?[row.drill]:[]);
 const count=drills.length;
 const allCorrect=history.filter(perfect).length;
 const errors=drills.reduce((sum,d)=>sum+Number(d.expected!==d.answer)+Number(d.kind==='bet'&&d.coefficient!==d.enteredCoefficient)+Number(drillBonusCoefficientCorrect(d)===false)+Number(d.kind==='bet'&&d.profit!==d.enteredProfit)+Number(drillBonusCorrect(d)===false),0);
 const times=history.map(row=>row.durationMs).sort((a,b)=>a-b);
 const typical=times.length?times[Math.floor(times.length/2)]:null;
 const accuracy=[
  {kind:'hand' as const,correct:drills.filter(d=>d.expected===d.answer).length,total:count},
  {kind:'coefficient' as const,correct:drills.filter(d=>d.kind==='bet'&&d.coefficient===d.enteredCoefficient).length,total:drills.filter(d=>d.kind==='bet').length},
  {kind:'bonusCoefficient' as const,correct:drills.filter(d=>drillBonusCoefficientCorrect(d)===true).length,total:drills.filter(d=>drillBonusCoefficientCorrect(d)!==undefined).length},
  {kind:'payout' as const,correct:drills.filter(d=>d.kind==='bet'&&d.profit===d.enteredProfit).length,total:drills.filter(d=>d.kind==='bet').length},
  {kind:'bonus' as const,correct:drills.filter(d=>drillBonusCorrect(d)===true).length,total:drills.filter(d=>drillBonusCorrect(d)!==undefined).length},
 ];
 const weak=TRAP_ITEMS.map(item=>{
  const attempts=drills.filter(d=>d.expected===item.id);
  return {item,total:attempts.length,errors:attempts.filter(d=>!drillPerfect(d)).length};
 }).filter(row=>row.errors>0).sort((a,b)=>b.errors-a.errors||b.errors/b.total-a.errors/a.total).slice(0,5);
 const {name,detail,trap,bonusMode}=russianCopy(locale);
 const metric=(label:string,value:string|number)=><div className={s.statMetric} key={label}><small>{label}</small><strong>{value}</strong></div>;
 return <section className={p.russianPage}>
  <details className={s.statistics+' '+p.russianStats}>
   <summary>{c.stats} <span className={s.statSummary}>{history.length}</span><ChevronDown className={s.chevron} size={15}/></summary>
   <div className={s.statsContent}>
    <p className={warning?s.wrong:s.muted}>{warning?c.storageError:c.local}</p>
    <div className={s.statGrid}>{metric(c.rounds,count)}{metric(c.perfect,allCorrect)}{metric(c.errors,errors)}{metric(c.duration,timeLabel(typical))}</div>
    {history.length===0?<p className={s.muted}>{c.empty}</p>:<>
     <section className={s.statSection}><h3>{c.accuracy}</h3>{accuracy.map(row=><div className={s.statAccuracyRow} key={row.kind}><span>{c[row.kind]}</span><strong>{row.total?Math.round(row.correct/row.total*100):0}%</strong><span className={s.statMeter}><i style={{width:(row.total?row.correct/row.total*100:0)+'%'}}/></span><small>{row.correct}/{row.total}</small></div>)}</section>
     {weak.length>0&&<section className={s.statSection}><h3>{c.weak}</h3>{weak.map(row=><div className={s.weakPoint} key={row.item.id}><strong>{name(row.item.id)}{row.item.detail?' · '+detail(row.item.detail):''}</strong><span>{row.errors}/{row.total}</span></div>)}</section>}
     <section className={s.statSection}><h3>{c.history}</h3>{history.slice(0,10).map(row=>{const d=row.drill;if(!d)return null;return <details key={row.id}><summary className={s.statHistoryRow}><span>{name(d.expected)} · {d.combined?'BET + BONUS':d.kind.toUpperCase()} · {timeLabel(row.durationMs)}</span><strong className={perfect(row)?s.wonText:s.wrong}>{perfect(row)?c.perfect:c.review}</strong></summary><p className={s.muted}>{new Intl.DateTimeFormat(locale,{dateStyle:'short',timeStyle:'short'}).format(row.date)} · {c[d.style]}</p>{d.trap&&<p className={s.muted}>{trap(d.trap)}</p>}<p className={d.expected===d.answer?s.muted:s.wrong}>{c.hand}: {name(d.answer)} → {name(d.expected)}</p><p className={d.coefficient===d.enteredCoefficient?s.muted:s.wrong}>{d.kind==='bonus'?c.bonusCoefficient:c.coefficient}: {d.enteredCoefficient} → {d.coefficient}</p><p className={d.profit===d.enteredProfit?s.muted:s.wrong}>{d.kind==='bonus'?c.bonus:c.payout}: {d.enteredProfit} → {d.profit}</p>{d.bonus&&d.bonus.stake>0&&d.bonus.enteredCoefficient!==undefined&&<p className={d.bonus.coefficient===d.bonus.enteredCoefficient?s.muted:s.wrong}>{c.bonusCoefficient}: {d.bonus.enteredCoefficient} → {d.bonus.coefficient}</p>}{d.bonus&&d.bonus.stake>0&&<p className={d.bonus.profit===d.bonus.enteredProfit?s.muted:s.wrong}>{c.bonus}: {d.bonus.enteredProfit} → {d.bonus.profit} ({bonusMode(d.bonus.mode)})</p>}</details>})}</section>
    </>}
   </div>
  </details>
  <MultiplierPractice allowChips={allowChips} history={history} onSave={save} locale={locale}/>
 </section>;
}
