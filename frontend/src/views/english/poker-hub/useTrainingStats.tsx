import { useRef, useState } from 'react';
import { ChartNoAxesColumnIncreasing } from 'lucide-react';
import s from '../poker-dealer/poker-dealer.module.css';
import r from '../russian-poker/russian-poker.module.css';

type Attempt = { date:number; ms:number; task:string; errors:string[] };
const limit = 500;
function load(key:string):Attempt[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(rows)) return rows.filter(a=>Number.isFinite(a?.date) && Number.isFinite(a.ms)
      && typeof a.task==='string' && Array.isArray(a.errors) && a.errors.every((x:unknown)=>typeof x==='string')).slice(0,limit);
  } catch { /* Storage may be unavailable. */ }
  return [];
}

export function useTrainingStats(account:string, mode:string, label:string) {
  const key = 'dealer.stats.v1.'+account+'.'+mode;
  const [rows,setRows] = useState(()=>load(key));
  const [warning,setWarning] = useState(false);
  const [startTime] = useState(Date.now);
  const start = useRef<number|null>(startTime);
  function restart() { start.current=Date.now(); }
  function record(task:string,errors:string[]) {
    if(start.current===null) return;
    const date=Date.now();
    const entry={date,ms:Math.max(0,date-start.current),task,errors};
    start.current=null;
    const next=[entry,...(warning?rows:load(key))].slice(0,limit);
    setRows(next);
    try { localStorage.setItem(key,JSON.stringify(next)); }
    catch { setWarning(true); }
  }
  return {restart,record,panel:<Statistics rows={rows} label={label} warning={warning}/>};
}

function Statistics({rows,label,warning}:{rows:Attempt[];label:string;warning:boolean}) {
  const [open,setOpen]=useState(false);
  const times=open?rows.map(a=>a.ms).sort((a,b)=>a-b):[];
  const correct=rows.filter(a=>!a.errors.length).length;
  const mistakes=new Map<string,number>();
  if(open) for(const row of rows) for(const error of row.errors)
    mistakes.set(error,(mistakes.get(error)??0)+1);
  return <details className={s.statistics} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary><ChartNoAxesColumnIncreasing size={16}/> Статистика · {label} <span className={s.statSummary}>{rows.length}</span></summary>
    {open && <div className={s.statsContent}>
      {warning && <p>Новые ответы сохраняются только до выхода из тренажёра.</p>}
      {!rows.length ? <p>Здесь появятся результаты после первой проверки.</p> : <>
        <div className={r.metrics}>
          <div><small>Верно</small><strong>{correct}/{rows.length}</strong></div>
          <div><small>Точность</small><strong>{Math.round(correct*100/rows.length)}%</strong></div>
          <div><small>Типичное время</small><strong>{((times[Math.floor((times.length-1)/2)]+times[Math.floor(times.length/2)])/2000).toFixed(1)} с</strong></div>
        </div>
        <strong>Частые ошибки</strong>
        {!mistakes.size && <span>Ошибок пока нет.</span>}
        {[...mistakes].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,count])=>
          <div key={name}>{name} — {count}</div>)}
        <strong>Последние ответы</strong>
        {rows.slice(0,5).map(a=><div key={a.date}>
          <small>{new Date(a.date).toLocaleString('ru-RU')} · {(a.ms/1000).toFixed(1)} с</small>
          <div>{a.errors.length?'✗':'✓'} {a.task}</div>
          {a.errors.length>0 && <small>Ошибки · {a.errors.join(', ')}</small>}
        </div>)}
        <small>В этом браузере хранятся последние {limit} ответов режима.</small>
      </>}
    </div>}
  </details>;
}
