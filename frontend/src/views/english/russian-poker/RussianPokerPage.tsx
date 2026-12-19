'use client';

import { useState, type ReactNode } from 'react';
import { ChartNoAxesColumnIncreasing, Spade } from 'lucide-react';
import { useAuth } from '@/features/auth';
import { MultiplierPractice } from './MultiplierPractice';
import { TRAP_ITEMS, TRAP_LABELS, UNANSWERED_HAND, drillBonusCorrect, drillBonusCoefficientCorrect, drillPerfect } from './multiplier-model';
import { timeLabel, multiplierWeaknesses, type SkillStat, type RussianRecord } from './stats';
import { useRussianHistory } from './use-history';
import s from '../poker-dealer/poker-dealer.module.css';
import r from './russian-poker.module.css';

function Stats({ history, footer, onReplay }: { history: RussianRecord[]; footer: ReactNode; onReplay:(row:RussianRecord)=>void }) {
  const drills=history.filter(row=>row.mode==='multiplier'&&row.drill);
  const recent=drills.slice(0,5);
  const attempts=drills.map(row=>row.drill!);
  const label=(id:string)=>{if(id===UNANSWERED_HAND)return 'Не выбрано';const item=TRAP_ITEMS.find(i=>i.id===id);return item?item.label+(item.detail?' · '+item.detail:''):id;};
  const confusions:Record<string,{expected:string;answer:string;count:number}>={};
  for(const d of attempts)if(d.expected!==d.answer){const key=d.expected+'→'+d.answer;confusions[key]??={expected:d.expected,answer:d.answer,count:0};confusions[key].count++;}
  const times=drills.map(row=>row.durationMs).sort((a,b)=>a-b);
  const correct=attempts.filter(drillPerfect).length;
  const weak=multiplierWeaknesses(attempts);
  const factorLabel=(name:string)=>{const [id,...rest]=name.split(' · ');return [label(id),...rest].join(' · ');};
  const group=(title:string,rows:SkillStat[],format=(name:string)=>name)=>rows.length?<div className={r.weakGroup}><h4>{title}</h4>{rows.map(row=><div className={r.skill} key={row.label}><span>{format(row.label)}</span><b className={r.error}>{row.errors}/{row.total}</b></div>)}</div>:null;
  return <details className={s.statistics}>
    <summary><ChartNoAxesColumnIncreasing size={16}/> Статистика Multipliers <span className={s.statSummary}>{attempts.length}</span></summary>
    <div className={s.statsContent}>
      <div className={r.metrics}>
        {[['Ответов',attempts.length],['Без ошибок',attempts.length?Math.round(correct/attempts.length*100)+'%':'—'],['Типичное время',timeLabel(times.length?times[Math.floor(times.length/2)]:null)]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}
      </div>
    <div className={r.panel}><h2>Multiplier & payout · статистика</h2>
      <section className={r.weaknesses}>
        <h3>Твои слабые места</h3>
        <p>От самых проблемных навыков к освоенным · ошибки / попытки. Включая ответы в локальной очереди.</p>
        {!weak.skills.length&&<p>Пока нет ответов для анализа.</p>}
        {weak.skills.map(row=><div className={r.skill} key={row.label}><span>{row.label}</span><b className={row.errors?r.error:r.good}>{Math.round(100*(row.total-row.errors)/row.total)}%</b><div className={r.progress} aria-hidden="true"><i style={{width:100*(row.total-row.errors)/row.total+'%'}}/></div><small>{row.errors}/{row.total} ошибок</small></div>)}
        {attempts.length>0&&!weak.skills.some(row=>row.errors>0)&&<p>Ошибок пока нет.</p>}
        <div className={r.weakGrid}>
          {group('Комбинации',weak.hands,label)}
          {group('Коэффициенты BET',weak.betFactors,factorLabel)}
          {group('Проблемные ставки BET',weak.betStakes)}
          {group('Примеры BET',weak.betExamples)}
          {group('Коэффициенты BONUS',weak.bonusFactors,factorLabel)}
          {group('Примеры BONUS',weak.bonusExamples)}
        </div>
      </section>
      {(['normal','traps'] as const).map(style=>{const a=attempts.filter(d=>d.style===style);return <div key={style}><h3>{style==='traps'?'Ловушки':'Обычный'}</h3><p>Ответов: {a.length} · Без ошибок: {a.filter(drillPerfect).length}</p><p>Комбинации: {a.filter(d=>d.expected===d.answer).length}/{a.length} · BET ×: {a.filter(d=>d.kind==='bet'&&d.coefficient===d.enteredCoefficient).length}/{a.filter(d=>d.kind==='bet').length} · BONUS ×: {a.filter(d=>drillBonusCoefficientCorrect(d)===true).length}/{a.filter(d=>drillBonusCoefficientCorrect(d)!==undefined).length} · BET: {a.filter(d=>d.kind==='bet'&&d.profit===d.enteredProfit).length}/{a.filter(d=>d.kind==='bet').length} · BONUS: {a.filter(d=>drillBonusCorrect(d)===true).length}/{a.filter(d=>drillBonusCorrect(d)!==undefined).length}</p></div>})}
      <h3>Чаще всего путаешь</h3>{Object.values(confusions).sort((a,b)=>b.count-a.count).slice(0,10).map(d=><p key={d.expected+'→'+d.answer}>{label(d.expected)} → {label(d.answer)} · {d.count}</p>)}
      {!Object.keys(confusions).length&&<p className={s.muted}>Пока нет ошибок определения комбинаций.</p>}
      <h3>Ошибки по ловушкам</h3>{Object.entries(TRAP_LABELS).map(([id,name])=>{const a=attempts.filter(d=>d.trap===id);return a.length?<p key={id}>{name}: {a.filter(d=>!drillPerfect(d)).length} из {a.length}</p>:null})}
      <details>
        <summary>Последние игры ({recent.length})</summary>
        <div style={{display:'grid',gap:5,marginTop:7,minWidth:0}}>
          {recent.map(row=>{
            const d=row.drill!;
            const correct=drillPerfect(d);
            return <article className={r.weakGroup} key={row.id}>
              <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) auto',alignItems:'start',gap:6}}>
                <details style={{minWidth:0,overflowWrap:'anywhere'}}>
                  <summary style={{cursor:'pointer',fontSize:'.8rem'}}>
                    <b className={correct?r.good:r.error}>{correct?'Без ошибок':'Ошибка'}</b> · {timeLabel(row.durationMs)}
                    <br/><small>{new Date(row.date).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})} · {d.style==='traps'?'Ловушки':'Обычный'}</small>
                  </summary>
                  <p>{d.combined?'BET + BONUS':d.kind.toUpperCase()} · {label(d.expected)}</p>
                  <p>Ответ: {label(d.answer)}</p>
                  <p>Коэффициент: {d.enteredCoefficient}/{d.coefficient} · Выплата: {d.enteredProfit}/{d.profit}</p>
                  {d.bonus&&d.bonus.stake>0&&<p>BONUS: {d.bonus.enteredCoefficient!==undefined?d.bonus.enteredCoefficient+'/'+d.bonus.coefficient+' × · ':''}{d.bonus.enteredProfit}/{d.bonus.profit} ({d.bonus.mode})</p>}
                </details>
                <button type="button" className={r.statsReset} aria-label="Переиграть партию" onClick={()=>onReplay(row)}>Переиграть</button>
              </div>
            </article>;
          })}
          {!recent.length&&<p>Пока нет игр.</p>}
        </div>
      </details>
    </div>
    {footer}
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
  const [replay,setReplay]=useState<{row:RussianRecord;token:number}|null>(null);
  const [resetting,setResetting]=useState(false);
  const [resetError,setResetError]=useState('');
  async function resetStats(){
    if(!window.confirm('Сбросить статистику русского покера на всех устройствах? Все предыдущие ответы и слабые места будут удалены.')) return;
    setResetting(true);setResetError('');
    try{await history.reset();setReplay(null);}catch(error){setResetError(error instanceof Error?error.message:'Не удалось сбросить статистику');}
    finally{setResetting(false);}
  }
  const drills=history.history.filter(row=>row.mode==='multiplier'&&row.drill);
  return <section className={s.page+' '+r.page}>
    <header className={s.header}><div className={s.eyebrow}><Spade size={15}/> DEALER PRACTICE / RUSSIAN POKER</div><h1>Русский покер · дилер</h1><p>Комбинации, коэффициенты, выплаты BET и BONUS. Только учебные фишки.</p></header>
    <Stats history={drills} onReplay={row=>{setReplay(old=>({row,token:(old?.token??0)+1}));requestAnimationFrame(()=>document.getElementById('russian-practice')?.scrollIntoView({block:'start'}));}} footer={<div className={r.statsFooter}>
      <div className={r.statsFooterRow}>
        <div className={r.syncInfo} aria-live="polite">
          <span className={history.status==='offline'?r.error:s.muted}>{history.status==='synced'?'Синхронизировано':history.status==='offline'?'Ошибка синхронизации':'Синхронизация…'}</span>
          <span>На сервере: {history.serverCount??'—'}{history.pending>0?' · В очереди: '+history.pending:''}</span>
        </div>
        <button type="button" className={r.statsReset} onClick={()=>void resetStats()} disabled={resetting||history.status==='loading'}>{resetting?'Сброс…':'Сбросить статистику'}</button>
      </div>
      {history.error&&<p className={s.wrong} role="status">{history.error}</p>}
      {resetError&&<p className={s.wrong} role="status">{resetError}</p>}
    </div>}/>
    <div id="russian-practice" style={{scrollMarginTop:80,minWidth:0}}><MultiplierPractice embedded combinedOnly key={(history.resetAt??0)+':'+(replay?.token??0)} history={drills} onSave={history.add} replay={replay?.row}/></div>
    {history.storageWarning&&<p className={s.wrong}>Не закрывай страницу до синхронизации: локальная очередь недоступна.</p>}
  </section>;
}
