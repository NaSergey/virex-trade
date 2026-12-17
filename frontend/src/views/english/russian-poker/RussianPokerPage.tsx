'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import * as Popover from '@radix-ui/react-popover';
import { BookOpen, ChartNoAxesColumnIncreasing, Check, ChevronDown, RotateCcw, Spade, UserRound } from 'lucide-react';
import { useAuth } from '@/features/auth';
import { HANDS, OUTCOMES, handName, makeDeal, qualifies, rankHand, settleBox, type Deal, type HandId, type Mode, type Outcome, type Weakness } from './model';
import { PlayerPractice } from './PlayerPractice';
import { DealerSimulator } from './DealerSimulator';
import { SoloSimulator } from './SoloSimulator';
import { MultiplierPractice } from './MultiplierPractice';
import { TRAP_ITEMS, TRAP_LABELS, drillBonusCorrect, drillPerfect } from './multiplier-model';
import { BONUS_ROWS, BONUS_STAKES, OTIUM, bonusProfit, otiumAlias, type BonusRate } from './otium';
import { LESSONS } from './lessons';
import { perfect, skillLabels, summarize, timeLabel, type RussianRecord } from './stats';
import { useRussianHistory } from './use-history';
import s from '../poker-dealer/poker-dealer.module.css';
import r from './russian-poker.module.css';

const suits: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const handOptions = HANDS.map(h => ({ value: h.id, label: h.en }));
const secondOptions = [{ value: 'none', label: 'Нет второй' }, ...handOptions.filter(h => h.value !== 'noGame')];
const outcomeOptions = OUTCOMES.map(o => ({ value: o.id, label: o.ru }));
type Answer = { hand?: HandId; second?: HandId | 'none'; outcome?: Outcome; payout?: string };
type Tab = 'learn' | 'practice' | 'player' | 'bonus' | 'simulation' | 'solo' | 'multipliers' | 'stats';
const modes: { id: Mode; label: string; text: string }[] = [
  { id: 'basic', label: 'Основы', text: '5 карт, квалификация и обычные выплаты' },
  { id: 'advanced', label: 'Сложные', text: '6 карт, двойные комбинации и страховка' },
  { id: 'weak', label: 'Слабые места', text: 'Раздачи под наименее точные навыки' },
];

function Cards({ cards, hidden = false, small = false }: { cards: readonly string[]; hidden?: boolean; small?: boolean }) {
  return <div className={small ? r.smallCards : r.cards}>{cards.map((card, i) => <span key={hidden ? i : card} className={r.card}
    data-red={!hidden && (card[1] === 'h' || card[1] === 'd')} data-hidden={hidden} aria-label={hidden ? 'Закрытая карта' : card}>
    {hidden ? '♠' : <><b>{card[0] === 'T' ? '10' : card[0]}</b><span>{suits[card[1]]}</span></>}
  </span>)}</div>;
}
function Pick({ label, value, options, onChange }: { label: string; value?: string; options: {value:string;label:string}[]; onChange: (value: string) => void }) {
  return <Popover.Root><Popover.Trigger asChild><button type="button" className={r.pick} aria-label={label + ': ' + (options.find(o => o.value === value)?.label ?? 'не выбрано')}>
    <span>{options.find(o => o.value === value)?.label ?? label}</span><ChevronDown size={14}/>
  </button></Popover.Trigger><Popover.Portal><Popover.Content className={s.handMenu} aria-label={label} collisionPadding={10} align="start" sideOffset={4}>
    <div className={s.handOptions}>{options.map(o => <Popover.Close asChild key={o.value}>
      <button type="button" className={s.handOption} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
    </Popover.Close>)}</div>
  </Popover.Content></Popover.Portal></Popover.Root>;
}
const subscribe = () => () => {};
function Dock({ label, notice, result, action }: { label: string; notice?: string; result?: boolean; action: () => void }) {
  const body = useSyncExternalStore(subscribe, () => document.body, () => null);
  return <><div className={r.dockSpace} aria-hidden="true"/>{body && createPortal(<div className={s.actionDock}>
    <div className={s.dockInner}><button type="button" className={s.primary + ' ' + s.dockButton} onClick={action}>
      {result !== undefined && <strong className={s.dockResult} data-result={result ? 'success' : 'error'}>{result ? 'Без ошибок' : 'Ошибка'}</strong>}
      <span>{result !== undefined && <RotateCcw size={13}/>} {label}</span>{notice && <small className={s.dockNotice}>{notice}</small>}
    </button></div></div>, body)}</>;
}
function Learn({ onPractice }: { onPractice: () => void }) {
  const [index, setIndex] = useState(0);
  const [choices, setChoices] = useState<Record<number, number>>({});
  const lesson = LESSONS[index], answer = choices[index];
  const learned = LESSONS.filter((l, i) => choices[i] === l.answer).length;
  return <section className={r.learn}>
    <div className={r.lessonTop}><strong>Обучение дилера · Otium</strong><span>{learned}/{LESSONS.length} уроков</span></div>
    <div className={r.progress}><i style={{width: learned / LESSONS.length * 100 + '%'}}/></div>
    <nav className={r.lessonNav} aria-label="Уроки">{LESSONS.map((l, i) => <button key={l.title} type="button" aria-current={i === index ? 'step' : undefined} data-done={choices[i] === l.answer} onClick={() => setIndex(i)}>{i + 1}</button>)}</nav>
    <article className={r.panel}>
      <h2>{lesson.title}</h2>
      {lesson.text.map(p => <p key={p}>{p}</p>)}
      <h3>Проверка знаний</h3>
      <p><strong>{lesson.question}</strong></p>
      <div className={r.options}>{lesson.options.map((option, i) => <button type="button" className={r.option} key={option}
        data-selected={answer === i} data-correct={answer === i ? i === lesson.answer : undefined}
        onClick={() => setChoices(old => ({ ...old, [index]: i }))}>{option}</button>)}</div>
      {answer !== undefined && <p className={answer === lesson.answer ? r.good : s.wrong}>{answer === lesson.answer ? 'Верно. ' : 'Неверно. '}{lesson.explain}</p>}
      <div className={r.lessonActions}><button type="button" className={r.secondary} disabled={index === 0} onClick={() => setIndex(i => i - 1)}>Назад</button>
        <button type="button" className={s.primary} onClick={() => index === LESSONS.length - 1 ? onPractice() : setIndex(i => i + 1)}>{index === LESSONS.length - 1 ? 'К симулятору' : 'Следующий урок'}</button></div>
    </article>
    <Paytable/>
    <BonusTable/>
  </section>;
}
function Paytable() {
  return <details className={r.panel + ' ' + r.paytable}><summary>Таблица выплат BET</summary>
    <div className={r.payRows}>{[...HANDS].reverse().filter(h => h.id !== 'noGame').map(h => <div key={h.id} className={r.payRow}>
      <span><strong>{h.en}</strong><small>{h.ru}</small></span><Cards cards={h.example.split(' ')} small/><strong>{h.multiplier}:1</strong>
    </div>)}</div>
    <p className={s.muted}>Учебный регламент: при победе Ante возвращается, оплачивается BET. При No game выигрыш равен Ante. Правила конкретного казино могут отличаться. <a href="https://tigredecristal.ru/storage/app/media/casino/ENG_GamesRules.pdf#page=4" target="_blank" rel="noreferrer">Регламент</a>.</p>
  </details>;
}
function BonusTable() {
  return <details className={r.panel}><summary>Otium · лимиты и Bonus</summary>
    <p>Ante {OTIUM.anteMin}–{OTIUM.anteMax} · Bonus {OTIUM.bonusMin}–{OTIUM.bonusMax} · Table max payout {OTIUM.maxPayout.toLocaleString('en-US')}</p>
    <div className={r.payRows}>{BONUS_ROWS.map(row => <div className={r.historyRow} key={row.hand}><span><strong>{handName(row.hand).en}</strong><small>100%: {row.full}:1 · 30%: {row.reduced}:1</small></span></div>)}</div>
    <p className={s.muted}>Без обмена — 100%; обмен отменяет бонус (белый маркер); покупка шестой карты — 30% (красный маркер). Эти правила действуют в симуляторе. Порядок применения лимита 5 000 ещё уточняется.</p>
  </details>;
}
function BonusPractice() {
  const makeQuestion = () => ({ row: BONUS_ROWS[Math.floor(Math.random()*BONUS_ROWS.length)], stake: BONUS_STAKES[Math.floor(Math.random()*BONUS_STAKES.length)], rate: (Math.random() < .5 ? '100' : '30') as BonusRate });
  const [q, setQ] = useState(makeQuestion);
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState(false);
  const expected = bonusProfit(q.row.hand, q.stake, q.rate);
  const factor = q.rate === '100' ? q.row.full : q.row.reduced;
  return <section className={r.panel}>
    <h2>Практика Bonus · Otium</h2><p>Колонка выплаты задана в упражнении. Рассчитай выигрыш сверх ставки, без применения лимита и без возврата Bonus.</p>
    <Cards cards={handName(q.row.hand).example.split(' ')}/><p><strong>{handName(q.row.hand).en}</strong> · Bonus {q.stake} · {q.rate}%</p>
    <label className={r.payoutLabel}>Выплата бонуса<input className={r.input} inputMode="numeric" value={answer} disabled={checked} onChange={e=>setAnswer(e.target.value.replace(/[^0-9]/g,''))}/></label>
    {checked && <p role="status" className={Number(answer)===expected?r.good:s.wrong}>{Number(answer)===expected?'Верно':'Ошибка'}: {q.stake} × {factor} = {expected}</p>}
    <button className={s.primary} type="button" disabled={!checked && !answer} onClick={()=>{if(checked){setQ(makeQuestion());setAnswer('');setChecked(false);}else setChecked(true);}}>{checked?'Следующий бонус':'Проверить'}</button>
    <BonusTable/>
  </section>;
}
function Stats({ history, pending, status, retry, onWeak }: { history: RussianRecord[]; pending: number; status: string; retry: () => void; onWeak: () => void }) {
  const summary = summarize(history);
  const drills=history.filter(row=>row.mode==='multiplier'&&row.drill);
  const attempts=drills.map(row=>row.drill!);
  const label=(id:string)=>{const item=TRAP_ITEMS.find(i=>i.id===id);return item?item.label+(item.detail?' · '+item.detail:''):id;};
  const confusions:Record<string,{expected:string;answer:string;count:number}>={};
  for(const d of attempts)if(d.expected!==d.answer){const key=d.expected+'→'+d.answer;confusions[key]??={expected:d.expected,answer:d.answer,count:0};confusions[key].count++;}
  const simulatorRows=history.filter(row=>row.mode==='simulation'&&row.simulation);
  const errors:Record<string,number>={}; for(const row of simulatorRows)for(const e of row.simulation!.errors)errors[e.kind]=(errors[e.kind]??0)+1;
  return <section className={r.stats}>
    <div className={r.metrics}>
      {[['Раздачи', summary.count], ['Без ошибок', summary.count ? Math.round(summary.perfect / summary.count * 100) + '%' : '—'], ['Типичное время', timeLabel(summary.typical)]].map(([label, value]) =>
        <div key={label}><small>{label}</small><strong>{value}</strong></div>)}
    </div>
    <div className={r.panel}><h2>Точность по навыкам</h2>{summary.rows.map(row => <div className={r.skill} key={row.kind}>
      <span>{skillLabels[row.kind]}</span><strong>{row.total ? Math.round(100 * row.correct / row.total) + '%' : '—'}</strong>
      <div className={r.progress}><i style={{ width: (row.total ? 100 * row.correct / row.total : 0) + '%' }}/></div><small>{row.correct}/{row.total}</small>
    </div>)}
      <h3>Слабые места</h3>
      {summary.weaknesses.length ? summary.weaknesses.slice(0,3).map(row => <p key={row.kind}>{skillLabels[row.kind]} — {row.total - row.correct} ошибок из {row.total}.</p>) : <p className={s.muted}>Пока нет выявленных ошибок.</p>}
      <button type="button" className={s.primary} onClick={onWeak}>Тренировать слабые места</button>
    </div>
    {simulatorRows.length>0 && <div className={r.panel}><h2>Симулятор дилера</h2><p>Раздач: {simulatorRows.length} · Ошибок: {simulatorRows.reduce((sum,row)=>sum+row.simulation!.errorCount,0)}</p>{Object.entries(errors).sort((a,b)=>b[1]-a[1]).map(([kind,count])=><p key={kind}>{({procedure:'Порядок действий',cards:'Карты',chips:'Фишки',english:'Английский',hand:'Комбинации',payout:'Расчёт'} as Record<string,string>)[kind]??kind}: {count}</p>)}<details><summary>Ошибки последней раздачи</summary>{simulatorRows[0].simulation!.errors.map((e,i)=><p key={i}>{e.box?'Бокс '+e.box+' · ':''}{e.message}</p>)}</details></div>}
    <div className={r.panel}><h2>Multiplier & payout · статистика</h2>
      {(['normal','traps'] as const).map(style=>{const a=attempts.filter(d=>d.style===style);return <div key={style}><h3>{style==='traps'?'Ловушки':'Обычный'}</h3><p>Ответов: {a.length} · Без ошибок: {a.filter(drillPerfect).length}</p><p>Комбинации: {a.filter(d=>d.expected===d.answer).length}/{a.length} · Коэффициенты: {a.filter(d=>d.coefficient===d.enteredCoefficient).length}/{a.length} · BET: {a.filter(d=>d.kind==='bet'&&d.profit===d.enteredProfit).length}/{a.filter(d=>d.kind==='bet').length} · BONUS: {a.filter(d=>drillBonusCorrect(d)===true).length}/{a.filter(d=>drillBonusCorrect(d)!==undefined).length}</p></div>})}
      <h3>Чаще всего путаешь</h3>{Object.values(confusions).sort((a,b)=>b.count-a.count).slice(0,10).map(d=><p key={d.expected+'→'+d.answer}>{label(d.expected)} → {label(d.answer)} · {d.count}</p>)}
      {!Object.keys(confusions).length&&<p className={s.muted}>Пока нет ошибок определения комбинаций.</p>}
      <h3>Ошибки по ловушкам</h3>{Object.entries(TRAP_LABELS).map(([id,name])=>{const a=attempts.filter(d=>d.trap===id);return a.length?<p key={id}>{name}: {a.filter(d=>!drillPerfect(d)).length} из {a.length}</p>:null})}
      <details><summary>Последние ответы</summary>{drills.slice(0,15).map(row=>{const d=row.drill!;return <p key={row.id}>{d.kind.toUpperCase()} · {label(d.expected)} · ответ: {label(d.answer)} · коэффициент {d.enteredCoefficient}/{d.coefficient} · выплата {d.enteredProfit}/{d.profit}{d.bonus&&d.bonus.stake>0?' · BONUS '+d.bonus.enteredProfit+'/'+d.bonus.profit+' ('+d.bonus.mode+')':''} · {timeLabel(row.durationMs)}</p>})}</details>
    </div>
    <div className={r.panel}><h2>Последние раздачи</h2>{history.filter(row=>row.mode!=='multiplier').slice(0, 10).map(row => <div className={r.historyRow} key={row.id}><span>{new Date(row.date).toLocaleString('ru-RU', {dateStyle:'short',timeStyle:'short'})}<small>{row.mode==='simulation'?'Симулятор':modes.find(m => m.id === row.mode)?.label} · {row.boxes.length} бокса · {timeLabel(row.durationMs)}</small></span><strong className={perfect(row) ? r.good : s.wrong}>{perfect(row) ? 'Без ошибок' : 'Ошибка'}</strong></div>)}
      {!history.length && <p className={s.muted}>Начни практику, чтобы увидеть результаты.</p>}
    </div>
    <p className={s.muted}>{status === 'synced' ? 'Синхронизировано с аккаунтом' : status === 'offline' ? 'Нет связи с сервером' : 'Синхронизация…'}{pending ? ' · в очереди ' + pending : ''}</p>
    {status === 'offline' && <button type="button" className={r.secondary} onClick={retry}>Повторить синхронизацию</button>}
  </section>;
}
function Clock({ started, finished }: { started: number; finished: number | null }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => { if (finished !== null) return; const interval = window.setInterval(() => setElapsed(Date.now() - started), 1000); return () => clearInterval(interval); }, [started, finished]);
  return <span className={s.roundClock}>{timeLabel(finished === null ? elapsed : finished - started)}</span>;
}
function Round({ deal, started, active, onNext, onSave }: { deal: Deal; started: number; active: boolean; onNext: () => void; onSave: (record: RussianRecord) => void }) {
  const [dealerAnswer, setDealerAnswer] = useState<HandId>();
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [checked, setChecked] = useState(false);
  const [attempt, setAttempt] = useState(false);
  const [finished, setFinished] = useState<number | null>(null);
  const recorded = useRef(false);
  const dealer = rankHand(deal.dealer);
  const rows = deal.boxes.map(box => ({ box, result: settleBox(dealer, box) }));
  const advanced = deal.mode !== 'basic';
  const missing = !dealerAnswer ? 'Выбери комбинацию дилера' : rows.some(({box}) => {
    const a = answers[box.id];
    return !a?.outcome || !/^\d+$/.test(a.payout ?? '') || (box.action !== 'fold' && (!a.hand || (advanced && !a.second)));
  }) ? 'Заполни комбинации, исходы и выплаты всех боксов' : '';
  const checks = rows.map(({box,result}) => {
    const a = answers[box.id];
    return { ...(box.action === 'fold' ? {} : {hand: a?.hand === result.hand.hand}),
      outcome: a?.outcome === result.outcome, payout: Number(a?.payout) === result.payout,
      ...(advanced && box.action !== 'fold' ? {double: a?.second === (result.hand.second?.hand ?? 'none')} : {}) };
  });
  const dealerCorrect = dealerAnswer === dealer.hand;
  const correct = dealerCorrect && checks.every(c => c.hand !== false && c.outcome && c.payout && c.double !== false);
  const update = (id: number, answer: Partial<Answer>) => setAnswers(old => ({ ...old, [id]: { ...old[id], ...answer } }));
  function submit() {
    if (checked) { onNext(); return; }
    if (missing) { setAttempt(true); return; }
    if (recorded.current) return;
    recorded.current = true;
    const now = Date.now();
    setFinished(now); setChecked(true);
    onSave({ id: globalThis.crypto?.randomUUID?.() ?? now + '-' + Math.random().toString(36).slice(2), date: now, durationMs: now-started,
      mode: deal.mode, focus: deal.focus, dealerCorrect, boxes: checks });
  }
  return <>
    <div className={r.dealer}>
      <div className={r.dealerHead}><strong>DEALER · SHOWDOWN</strong><span>{deal.boxes.length} бокса</span><Clock started={started} finished={finished}/></div>
      <Cards cards={deal.dealer}/>
      {checked ? <div className={dealerCorrect ? r.good : r.error}>{handName(dealer.hand).en} · {qualifies(dealer) ? 'Есть игра' : 'Нет игры'}{!dealerCorrect && <small>Твой ответ: {dealerAnswer ? handName(dealerAnswer).en : '—'}</small>}</div>
        : <Pick label="Комбинация дилера?" value={dealerAnswer} options={handOptions} onChange={v => setDealerAnswer(v as HandId)}/>}
    </div>
    <div className={r.boxes}>{rows.map(({box,result}, i) => {
      const a = answers[box.id] ?? {}, check = checks[i];
      const good = check.hand !== false && check.outcome && check.payout && check.double !== false;
      return <article className={r.box} key={box.id} data-checked={checked} data-correct={good}>
        <div className={r.boxHead}><strong>Бокс {box.id}</strong><span>Ante <b>{box.ante}</b> · BET <b>{box.bet}</b></span></div>
        <div className={r.tags}>
          {box.action === 'fold' && <span>Fold · пас</span>}
          {box.purchase === 'sixth' && <span>6-я карта · {box.ante}</span>}{box.purchase === 'exchange' && <span>Обмен · {box.ante}</span>}
          {!!box.insurance && <span>Insurance · {box.insurance}</span>}
        </div>
        <Cards cards={box.cards} hidden={box.action === 'fold'}/>
        {!checked ? <div className={r.answers}>
          {box.action !== 'fold' && <><Pick label="Комбинация?" value={a.hand} options={handOptions} onChange={v => update(box.id,{ hand: v as HandId })}/>
            {advanced && <Pick label="Вторая комбинация?" value={a.second} options={secondOptions} onChange={v => update(box.id,{ second: v as HandId | 'none' })}/>}</>}
          <Pick label="Исход бокса?" value={a.outcome} options={outcomeOptions} onChange={v => update(box.id,{ outcome: v as Outcome })}/>
          <label className={r.payoutLabel}>Выигрыш сверх ставок (фишки)<input className={r.input} inputMode="numeric" pattern="[0-9]*" placeholder="0" value={a.payout ?? ''} onChange={e => update(box.id,{ payout: e.target.value.replace(/[^0-9]/g,'') })}/></label>
        </div> : <div className={r.solution}>
          <strong>{OUTCOMES.find(o=>o.id===result.outcome)!.ru}</strong>
          {box.action !== 'fold' && <><span className={check.hand ? r.good : s.wrong}>{handName(result.hand.hand).en}{!check.hand && ' · твой ответ: ' + (a.hand ? handName(a.hand).en : '—')}</span>
            <Cards cards={result.hand.best} small/>{otiumAlias(result.hand) && <span>Otium: {otiumAlias(result.hand)}</span>}
            {(advanced || !!result.hand.second) && <span className={!advanced || check.double ? r.good : s.wrong}>Вторая: {result.hand.second ? handName(result.hand.second.hand).en : 'нет'}{advanced && !check.double && ' · твой ответ: ' + (a.second === 'none' ? 'нет' : a.second ? handName(a.second).en : '—')}</span>}</>}
          <div className={r.money}><span>Выплатить сверху <strong>{result.payout}</strong></span><span>Вернуть ставки <strong>{result.returned}</strong></span><span>Забрать (включая плату) <strong>{result.collected}</strong></span></div>
          {!check.outcome && <p className={s.wrong}>Неверный исход бокса.</p>}
          {!check.payout && <p className={s.wrong}>Твоя выплата: {a.payout}. Правильно: {result.payout}.</p>}
          <p className={s.muted}>{result.reason}</p>
        </div>}
      </article>;
    })}</div>
    {checked && <p className={r.result}>{correct ? 'Раздача без ошибок!' : 'Проверь пояснения у боксов.'}{deal.focus && ' · Фокус: ' + skillLabels[deal.focus]}</p>}
    {active && <Dock label={checked ? 'Следующая раздача' : 'Проверить раздачу'} notice={!checked && attempt ? missing || undefined : undefined} result={checked ? correct : undefined} action={submit}/>}
  </>;
}
export function RussianPokerPage() {
  const { user } = useAuth();
  if (!user) return <section className={s.page}><p className={s.muted}>Загрузка тренировок…</p></section>;
  return <Trainer key={user.id} userId={user.id}/>;
}
function Trainer({ userId }: { userId: string }) {
  const history = useRussianHistory(userId);
  const [tab, setTab] = useState<Tab>('learn');
  const [mode, setMode] = useState<Mode>('basic');
  const [session, setSession] = useState<{ deal: Deal; started: number; id: number } | null>(null);
  const sequence = useRef(0);
  function begin(chosen = mode) {
    const focus = chosen === 'weak' ? summarize(history.history.slice(0,50)).weaknesses[0]?.kind : undefined;
    const deal = makeDeal(chosen, focus);
    setSession({ deal, started: Date.now(), id: ++sequence.current });
    setTab('practice');
  }
  return <section className={s.page + ' ' + r.page}>
    <header className={s.header}><div className={s.eyebrow}><Spade size={15}/> DEALER PRACTICE / RUSSIAN POKER</div><h1>Русский покер · дилер</h1><p>Обучение и расчёт боксов против дилера. Только учебные фишки.</p></header>
    <nav className={r.tabs} aria-label="Разделы русского покера">
      <button type="button" aria-pressed={tab==='learn'} onClick={()=>setTab('learn')}><BookOpen size={15}/> Обучение</button>
      <button type="button" aria-pressed={tab==='practice'} onClick={()=>setTab('practice')}><Spade size={15}/> Практика</button>
      <button type="button" aria-pressed={tab==='player'} onClick={()=>setTab('player')}><UserRound size={15}/> Игра за игрока</button>
      <button type="button" aria-pressed={tab==='bonus'} onClick={()=>setTab('bonus')}>Bonus</button>
      <button type="button" aria-pressed={tab==='simulation'} onClick={()=>setTab('simulation')}>Симулятор</button>
      <button type="button" aria-pressed={tab==='solo'} onClick={()=>setTab('solo')}>Solo Simulator</button>
      <button type="button" aria-pressed={tab==='multipliers'} onClick={()=>setTab('multipliers')}>Multipliers</button>
       <button type="button" aria-pressed={tab==='stats'} onClick={()=>setTab('stats')}><ChartNoAxesColumnIncreasing size={15}/> Статистика</button>
    </nav>
    <section className={r.section} hidden={tab!=='learn'}><Learn onPractice={()=>setTab('simulation')}/></section>
    <section className={r.section} hidden={tab!=='practice'}>
      <div className={r.modeRow}>{modes.map(m => <button type="button" key={m.id} aria-pressed={mode===m.id} onClick={()=>setMode(m.id)}>{m.label}</button>)}</div>
      <p className={s.muted}>{modes.find(m=>m.id===mode)!.text}. Режим применяется к следующей раздаче.</p>
      <Paytable/>
      {session ? <Round key={session.id} deal={session.deal} started={session.started} active={tab==='practice'} onNext={()=>begin()} onSave={history.add}/>
        : tab==='practice' && <><div className={r.panel}><h2>Готов к расчёту боксов?</h2><p>Определи руку дилера, комбинации игроков, результат каждого бокса и сумму выигрыша сверх ставки.</p><p className={s.muted}>Начни с основ. Сложные случаи добавляют шестую карту, двойные комбинации и страховку.</p></div><Dock label="Раздать карты" action={()=>begin()}/></>}
    </section>
    <section className={r.section} hidden={tab!=='player'}><PlayerPractice/></section>
    {tab==='bonus' && <BonusPractice/>}
    <section className={r.section} hidden={tab!=='simulation'}><DealerSimulator onSave={history.add}/></section>
    <section className={r.section} hidden={tab!=='solo'}><SoloSimulator onSave={history.add}/></section>
    {tab==='multipliers' && <MultiplierPractice history={history.history} onSave={history.add}/>}
     {tab==='stats' && <Stats history={history.history} pending={history.pending} status={history.status} retry={history.retry} onWeak={()=>{setMode('weak'); if (!session) begin('weak'); else setTab('practice');}}/>}
    {history.storageWarning && <p className={s.wrong}>Не закрывай страницу до синхронизации: локальная очередь недоступна.</p>}
  </section>;
}
