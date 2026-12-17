'use client';

import { ChartNoAxesColumnIncreasing, Spade } from 'lucide-react';
import { useAuth } from '@/features/auth';
import { MultiplierPractice } from './MultiplierPractice';
import { TRAP_ITEMS, TRAP_LABELS, UNANSWERED_HAND, drillBonusCorrect, drillBonusCoefficientCorrect, drillPerfect } from './multiplier-model';
import { timeLabel, type RussianRecord } from './stats';
import { useRussianHistory } from './use-history';
import s from '../poker-dealer/poker-dealer.module.css';
import r from './russian-poker.module.css';

function Stats({ history, pending, status, retry }: { history: RussianRecord[]; pending: number; status: string; retry: () => void }) {
  const drills=history.filter(row=>row.mode==='multiplier'&&row.drill);
  const attempts=drills.map(row=>row.drill!);
  const label=(id:string)=>{if(id===UNANSWERED_HAND)return 'Не выбрано';const item=TRAP_ITEMS.find(i=>i.id===id);return item?item.label+(item.detail?' · '+item.detail:''):id;};
  const confusions:Record<string,{expected:string;answer:string;count:number}>={};
  for(const d of attempts)if(d.expected!==d.answer){const key=d.expected+'→'+d.answer;confusions[key]??={expected:d.expected,answer:d.answer,count:0};confusions[key].count++;}
  const times=drills.map(row=>row.durationMs).sort((a,b)=>a-b);
  const correct=attempts.filter(drillPerfect).length;
  return <details className={s.statistics}>
    <summary><ChartNoAxesColumnIncreasing size={16}/> Статистика Multipliers <span className={s.statSummary}>{attempts.length}</span></summary>
    <div className={s.statsContent}>
      <div className={r.metrics}>
        {[['Ответов',attempts.length],['Без ошибок',attempts.length?Math.round(correct/attempts.length*100)+'%':'—'],['Типичное время',timeLabel(times.length?times[Math.floor(times.length/2)]:null)]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}
      </div>
    <div className={r.panel}><h2>Multiplier & payout · статистика</h2>
      {(['normal','traps'] as const).map(style=>{const a=attempts.filter(d=>d.style===style);return <div key={style}><h3>{style==='traps'?'Ловушки':'Обычный'}</h3><p>Ответов: {a.length} · Без ошибок: {a.filter(drillPerfect).length}</p><p>Комбинации: {a.filter(d=>d.expected===d.answer).length}/{a.length} · BET ×: {a.filter(d=>d.kind==='bet'&&d.coefficient===d.enteredCoefficient).length}/{a.filter(d=>d.kind==='bet').length} · BONUS ×: {a.filter(d=>drillBonusCoefficientCorrect(d)===true).length}/{a.filter(d=>drillBonusCoefficientCorrect(d)!==undefined).length} · BET: {a.filter(d=>d.kind==='bet'&&d.profit===d.enteredProfit).length}/{a.filter(d=>d.kind==='bet').length} · BONUS: {a.filter(d=>drillBonusCorrect(d)===true).length}/{a.filter(d=>drillBonusCorrect(d)!==undefined).length}</p></div>})}
      <h3>Чаще всего путаешь</h3>{Object.values(confusions).sort((a,b)=>b.count-a.count).slice(0,10).map(d=><p key={d.expected+'→'+d.answer}>{label(d.expected)} → {label(d.answer)} · {d.count}</p>)}
      {!Object.keys(confusions).length&&<p className={s.muted}>Пока нет ошибок определения комбинаций.</p>}
      <h3>Ошибки по ловушкам</h3>{Object.entries(TRAP_LABELS).map(([id,name])=>{const a=attempts.filter(d=>d.trap===id);return a.length?<p key={id}>{name}: {a.filter(d=>!drillPerfect(d)).length} из {a.length}</p>:null})}
      <details><summary>Последние ответы</summary>{drills.slice(0,15).map(row=>{const d=row.drill!;return <p key={row.id}>{d.combined?'BET + BONUS':d.kind.toUpperCase()} · {label(d.expected)} · ответ: {label(d.answer)} · коэффициент {d.enteredCoefficient}/{d.coefficient} · выплата {d.enteredProfit}/{d.profit}{d.bonus&&d.bonus.stake>0?' · BONUS '+(d.bonus.enteredCoefficient!==undefined?d.bonus.enteredCoefficient+'/'+d.bonus.coefficient+' × · ':'')+d.bonus.enteredProfit+'/'+d.bonus.profit+' ('+d.bonus.mode+')':''} · {timeLabel(row.durationMs)}</p>})}</details>
    </div>

      <p className={s.muted}>{status==='synced'?'Синхронизировано с аккаунтом':status==='offline'?'Нет связи с сервером':'Синхронизация…'}{pending?' · в очереди '+pending:''}</p>
      {status==='offline'&&<button type="button" className={r.secondary} onClick={retry}>Повторить синхронизацию</button>}
    </div>
  </details>;
}

export function RussianPokerPage() {
  const { user } = useAuth();
  if (!user) return <section className={s.page}><p className={s.muted}>Загрузка тренировок…</p></section>;
  return <Trainer key={user.id} userId={user.id}/>;
}

function Trainer({ userId }: { userId: string }) {
  const history=useRussianHistory(userId);
  const drills=history.history.filter(row=>row.mode==='multiplier'&&row.drill);
  return <section className={s.page+' '+r.page}>
    <header className={s.header}><div className={s.eyebrow}><Spade size={15}/> DEALER PRACTICE / RUSSIAN POKER</div><h1>Русский покер · дилер</h1><p>Комбинации, коэффициенты, выплаты BET и BONUS. Только учебные фишки.</p></header>
    <Stats history={drills} pending={history.pending} status={history.status} retry={history.retry}/>
    <MultiplierPractice history={drills} onSave={history.add}/>
    {history.storageWarning&&<p className={s.wrong}>Не закрывай страницу до синхронизации: локальная очередь недоступна.</p>}
  </section>;
}
