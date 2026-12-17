'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { DealerSimulator } from '../russian-poker/DealerSimulator';
import { merge, perfect, summarize, timeLabel, type RussianRecord } from '../russian-poker/stats';
import type { PublicLocale } from './public-copy';
import { PUBLIC_RUSSIAN_HISTORY_KEY, readPublicRussianHistory, savePublicRussianRound } from './public-russian-history';
import s from './poker-dealer.module.css';
import p from './public-dealer.module.css';

const translations={
 en:{stats:'Statistics',local:'Saved on this device only.',storageError:'Could not save to local storage. New results are kept in this session.',rounds:'Rounds',perfect:'No mistakes',errors:'Errors',duration:'Median time',history:'Recent rounds',empty:'No completed rounds yet.',accuracy:'Accuracy',dealer:'Dealer hand',hand:'Hands',outcome:'Outcomes',payout:'Payouts',double:'Second hand',review:'Review'},
 ru:{stats:'Статистика',local:'Сохраняется только на этом устройстве.',storageError:'Не удалось сохранить данные в браузере. Новые результаты доступны в текущей сессии.',rounds:'Раздачи',perfect:'Без ошибок',errors:'Ошибки',duration:'Медианное время',history:'Последние раздачи',empty:'Завершённых раздач пока нет.',accuracy:'Точность',dealer:'Комбинация дилера',hand:'Комбинации',outcome:'Исходы',payout:'Выплаты',double:'Вторая комбинация',review:'Разбор'},
 ka:{stats:'სტატისტიკა',local:'ინახება მხოლოდ ამ მოწყობილობაზე.',storageError:'ბრაუზერში შენახვა ვერ მოხერხდა. ახალი შედეგები ამ სესიაშია ხელმისაწვდომი.',rounds:'დარიგებები',perfect:'უშეცდომოდ',errors:'შეცდომები',duration:'მედიანური დრო',history:'ბოლო დარიგებები',empty:'დასრულებული დარიგებები ჯერ არ არის.',accuracy:'სიზუსტე',dealer:'დილერის კომბინაცია',hand:'კომბინაციები',outcome:'შედეგები',payout:'გადახდები',double:'მეორე კომბინაცია',review:'განხილვა'},
} as const;

export function PublicRussianDealer({locale}:{locale:PublicLocale}){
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
  let next=merge(current.current,[record]);
  try{next=savePublicRussianRound(localStorage,current.current,record);setWarning(false);}
  catch{setWarning(true);}
  current.current=next;setHistory(next);
 }
 const stats=summarize(history);
 const errors=history.reduce((sum,row)=>sum+(row.simulation?.errorCount??0),0);
 const metric=(label:string,value:string|number)=><div className={s.statMetric} key={label}><small>{label}</small><strong>{value}</strong></div>;
 return <section className={p.russianPage}>
  <details className={s.statistics+' '+p.russianStats}>
   <summary>{c.stats} <span className={s.statSummary}>{history.length}</span><ChevronDown className={s.chevron} size={15}/></summary>
   <div className={s.statsContent}>
    <p className={warning?s.wrong:s.muted}>{warning?c.storageError:c.local}</p>
    <div className={s.statGrid}>{metric(c.rounds,stats.count)}{metric(c.perfect,stats.perfect)}{metric(c.errors,errors)}{metric(c.duration,timeLabel(stats.typical))}</div>
    {history.length===0?<p className={s.muted}>{c.empty}</p>:<>
     <section className={s.statSection}><h3>{c.accuracy}</h3>{stats.rows.filter(row=>row.total>0).map(row=><div className={s.statAccuracyRow} key={row.kind}><span>{c[row.kind]}</span><strong>{Math.round(row.correct/row.total*100)}%</strong><span className={s.statMeter}><i style={{width:row.correct/row.total*100+'%'}}/></span><small>{row.correct}/{row.total}</small></div>)}</section>
     <section className={s.statSection}><h3>{c.history}</h3>{history.slice(0,10).map(row=><details key={row.id}><summary className={s.statHistoryRow}><span>{new Intl.DateTimeFormat(locale,{dateStyle:'short',timeStyle:'short'}).format(row.date)} · {timeLabel(row.durationMs)}</span><strong className={perfect(row)?s.wonText:s.wrong}>{perfect(row)?c.perfect:c.errors+': '+(row.simulation?.errorCount??0)}</strong></summary>{row.simulation?.errors.map((error,index)=><p key={index} className={s.muted} lang="ru">{error.message}</p>)}</details>)}</section>
    </>}
   </div>
  </details>
  <DealerSimulator onSave={save}/>
 </section>;
}
