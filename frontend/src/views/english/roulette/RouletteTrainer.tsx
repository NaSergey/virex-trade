'use client';

import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore, type CSSProperties, type FormEvent } from 'react';
import { useAuth } from '@/features/auth';
import { GameScreen } from '../poker-hub/GameScreen';
import {
  BETS, TYPES, SECTORS, WHEEL, NUMBERS, colorOf, coordinates, createRound, createDrill, createPositionDeck,
  getBet, sameSelection, settlement, stakeOf, type Stack, type Round, type BetType,
} from './model';
import s from './roulette.module.css';

type Mode = 'table' | 'rates' | 'positions';
type Difficulty = 'normal' | 'hard' | 'sector';
type Attempt = {mode:Mode; correct:boolean; seconds:number; detail:string; errors:string[]};
const clock=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
const letter=(i:number)=>String.fromCharCode(65+i);
const chipColor=(n:number)=>n===5?'#b83c43':n===25?'#238254':n===100?'#23272c':n===10?'#326aaf':'#72569f';
const pos=(x:number,y:number,w=1,h=1):CSSProperties=>({left:x/5*100+'%',top:y/14*100+'%',width:w/5*100+'%',height:h/14*100+'%'});
const markerPos=(x:number,y:number):CSSProperties=>({left:x/5*100+'%',top:y/14*100+'%'});
const money=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const parse=(value:string)=>value.trim()===''?0:Number(value.replace(',','.'));
const subscribe=()=>()=>{};
const client=()=>true;
const server=()=>false;

type PositionTask={target:number;guess:number|null;onGuess:(number:number)=>void};
type ReverseTask={cell:number|null;answer:number|null;onCell:(number:number)=>void};
function Felt({stacks,number,selected=[],checked=false,onPick,laPartage=false,positionTask,reverseTask}:{
  stacks:Stack[];number?:number;selected?:string[];checked?:boolean;onPick?:(id:string)=>void;laPartage?:boolean;positionTask?:PositionTask;reverseTask?:ReverseTask;
}) {
  const cells=BETS.filter(b=>['dozen','column','evenMoney'].includes(b.type));
  const revealed=positionTask?.guess!==null;
  const resultNumber=positionTask?(revealed?positionTask.target:undefined):number;
  return <div className={s.feltWrap}>
    <div className={s.felt} aria-label={positionTask||reverseTask?'Стол рулетки, закрытые позиции чисел':'Стол европейской рулетки, числа от 0 до 36'}>
      {NUMBERS.map(n=>{
        const {x,y}=coordinates(n), style=n===0?pos(2,0,3,1):pos(x-.5,y-.5);
        if(reverseTask){
          const label=n===0?'Верхний широкий слот':`Ряд ${Math.floor((n-1)/3)+1}, колонка ${(n-1)%3+1}`;
          const active=n===reverseTask.cell, revealed=active&&reverseTask.answer!==null;
          return <button type="button" key={n} className={s.cell+' '+s.positionCell+' '+(revealed?s[colorOf(n)]:s.covered)}
            style={style} aria-label={revealed?`Число ${n}`:label} aria-pressed={active}
            data-position-selected={active&&!revealed}
            data-position-result={revealed?(reverseTask.answer===n?'correct':'wrong'):undefined}
            onClick={()=>reverseTask.onCell(n)}>{revealed?n:'?'}</button>;
        }
        if(positionTask){
          const label=n===0?'Верхний широкий слот':`Ряд ${Math.floor((n-1)/3)+1}, колонка ${(n-1)%3+1}`;
          return <button type="button" key={n}
            className={s.cell+' '+s.positionCell+' '+(revealed?s[colorOf(n)]:s.covered)}
            style={style} aria-label={revealed?`Число ${n}`:label} disabled={revealed}
            data-position-result={revealed?(n===positionTask.target?'correct':n===positionTask.guess?'wrong':undefined):undefined}
            onClick={()=>positionTask.onGuess(n)}>{revealed?n:'?'}</button>;
        }
        return <div key={n} className={s.cell+' '+s[colorOf(n)]} style={style} data-result={resultNumber===n}
          aria-label={resultNumber===n?`Выпавшее число ${n}`:undefined}>{n}</div>;
      })}
      {cells.map(b=>{
        const dozen=b.type==='dozen', column=b.type==='column';
        return <div key={b.id} className={s.cell+' '+(b.label==='RED'?s.red:b.label==='BLACK'?s.black:s.outside)}
          style={pos(b.x-.5,b.y-(dozen?2:column ? .5 : 1),1,dozen?4:column?1:2)}>
          {dozen?<span>{b.label.slice(0,3)}<br/>12</span>:column?'2:1':b.label}
        </div>;
      })}
      {stacks.map((stack,i)=>{
        const b=getBet(stack.betId);
        const paid=number!==undefined&&(b.numbers.includes(number)||(laPartage&&number===0&&b.type==='evenMoney'));
        const props={
          className:s.token,
          style:{...markerPos(b.x,b.y),'--chip':chipColor(stack.denomination)} as CSSProperties,
          'data-selected':selected.includes(b.id),
          'data-result':checked?(paid?'paid':'lost'):undefined,
          'aria-label':`Стопка ${letter(i)}: ${stack.count} × ${stack.denomination}`,
        };
        return onPick?<button key={b.id} type="button" {...props} aria-pressed={selected.includes(b.id)} disabled={checked} onClick={()=>onPick(b.id)}>{letter(i)}</button>:
          <span key={b.id} {...props}>{letter(i)}</span>;
      })}
    </div>
    {reverseTask?<div className={s.feltLegend}><span>Выбранная ячейка выделена рамкой</span></div>:positionTask?<div className={s.feltLegend}><span>{revealed?'Зелёная рамка — верная позиция':'Нажми на закрытую ячейку'}</span>{revealed&&positionTask.guess!==positionTask.target&&<span>Красная — твой выбор</span>}</div>:
      <div className={s.feltLegend}>{number!==undefined&&<span><i className={s.resultKey}/> Выпало {number}</span>}<span><i className={s.tokenKey}/> Стопки A–I</span></div>}
  </div>;
}

function Guide(){
  return <details className={s.guide}>
    <summary>Правила и таблица выплат</summary>
    <div className={s.guideInner}>
      <p>Европейская рулетка: числа 0–36. Коэффициент — чистый выигрыш, исходная ставка возвращается отдельно. Ноль зелёный, не чётный и не нечётный, не красный и не чёрный. По стандартным правилам все внешние ставки при зеро проигрывают.</p>
      <table><thead><tr><th>Ставка</th><th>Выплата</th></tr></thead><tbody>{Object.entries(TYPES).map(([id,t])=><tr key={id}><td>{t.name}</td><td>{t.rate}:1</td></tr>)}</tbody></table>
      <p><strong>Позиции:</strong> Straight — центр числа, Split — граница двух соседних чисел, Street — край одного ряда из трёх, Corner — пересечение четырёх, Six Line — край между двумя рядами. Trio: 0/1/2 и 0/2/3. First Four: 0/1/2/3.</p>
      <p><strong>Сектора:</strong> каждый оплачивается как набор обычных ставок, общего множителя для сектора нет.</p>
      {Object.entries(SECTORS).map(([name,placements])=><div key={name} className={s.sector}><b>{name} · {placements.reduce((a,p)=>a+p.count,0)} фишек</b><span>{placements.map(p=>p.numbers.join('/')+(p.count>1?' × '+p.count:'')).join(' · ')}</span></div>)}
      <p><strong>Neighbors:</strong> число и соседние карманы по порядку колеса; каждый карман — Straight. <strong>Finale:</strong> прямые ставки на числа с одинаковой последней цифрой.</p>
      <div className={s.wheel} aria-label="Порядок чисел европейского колеса">{WHEEL.map(n=><span className={s[colorOf(n)]} key={n}>{n}</span>)}</div>
      <p>Вариант La Partage возвращает половину ставки на равные шансы при зеро. En Prison и локальные регламенты конкретного казино в тренировку не включены.</p>
    </div>
  </details>;
}

function readHistory(key:string):Attempt[]{
  try{
    const data:unknown=JSON.parse(localStorage.getItem(key)??'[]');
    return Array.isArray(data)?data.filter((a):a is Attempt=>a&&typeof a.correct==='boolean'&&typeof a.seconds==='number'&&typeof a.detail==='string'&&Array.isArray(a.errors)&&(a.mode==='table'||a.mode==='rates'||a.mode==='positions')).slice(0,1000):[];
  }catch{return [];}
}
function Stats({history,reset,warning}:{history:Attempt[];reset:()=>void;warning:boolean}){
  const total=history.length, correct=history.filter(a=>a.correct).length;
  const avg=total?Math.round(history.reduce((n,a)=>n+a.seconds,0)/total):0;
  const mistakes:Record<string,number>={};
  for(const a of history) for(const e of a.errors) mistakes[e]=(mistakes[e]??0)+1;
  return <details className={s.guide}>
    <summary>Статистика · {correct}/{total} без ошибок · {total?Math.round(correct*100/total):0}%</summary>
    <div className={s.guideInner}>
      <p>Среднее время: {clock(avg)}. Последние {Math.min(total,1000)} заданий на этом устройстве.</p>
      {Object.entries(mistakes).sort((a,b)=>b[1]-a[1]).map(([label,count])=><div className={s.statRow} key={label}><span>{label}</span><b>{count}</b></div>)}
      {history.slice(0,8).map((a,i)=><div className={s.statRow} key={i}><span>{a.detail} · {clock(a.seconds)}</span><b className={a.correct?s.good:s.bad}>{a.correct?'Верно':'Ошибка'}</b></div>)}
      <button className={s.secondary} type="button" onClick={reset}>Сбросить статистику</button>
      {warning&&<p role="status">Хранилище недоступно. Статистика сохранится только до закрытия страницы.</p>}
    </div>
  </details>;
}

function useClock(checked:boolean,start:number) {
  const [now,setNow]=useState(start);
  useEffect(()=>{
    if(checked)return;
    const update=()=>setNow(Date.now());
    update();
    const t=window.setInterval(update,1000);
    return ()=>window.clearInterval(t);
  },[checked,start]);
  return Math.max(0,Math.floor((now-start)/1000));
}

function AmountInput({label,value,onChange,checked,expected,digits=false}:{label:string;value:string;onChange:(v:string)=>void;checked:boolean;expected:number;digits?:boolean}){
  return <label className={s.field}>{label}
    <input value={value} inputMode={digits?'numeric':'decimal'} type="text" pattern={digits?'[0-9]*':'[0-9]*([.,][0-9]{1,2})?'} disabled={checked} onChange={e=>onChange(e.target.value)} placeholder="0"/>
    {checked&&<small className={parse(value)===expected?s.good:s.bad}>{parse(value)===expected?'Верно':`Ответ: ${money(expected)}`}</small>}
  </label>;
}
function TablePractice({record}:{record:(a:Attempt)=>void}){
  const [difficulty,setDifficulty]=useState<Difficulty>('normal');
  const [rule,setRule]=useState(false);
  const [round,setRound]=useState<Round>(()=>createRound('normal'));
  const [selected,setSelected]=useState<string[]>([]);
  const [profit,setProfit]=useState('');
  const [returned,setReturned]=useState('');
  const [checked,setChecked]=useState(false);
  const [start,setStart]=useState(()=>Date.now());
  const elapsed=useClock(checked,start);
  const result=settlement(round,rule), required=result.items.filter(x=>x.won||x.half).map(x=>x.bet.id);
  const errors=[...(!sameSelection(selected,required)?['Выбор оплачиваемых ставок']:[]),...(parse(profit)!==result.profit?['Чистая выплата']:[]),...(parse(returned)!==result.returned?['Возврат ставок']:[])];
  function reset(d:Difficulty=difficulty){setRound(createRound(d));setSelected([]);setProfit('');setReturned('');setChecked(false);setStart(Date.now());}
  function pick(id:string){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
  function submit(e:FormEvent){
    e.preventDefault();if(checked)return;
    setChecked(true);
    record({mode:'table',correct:errors.length===0,seconds:Math.floor((Date.now()-start)/1000),detail:`Стол · ${round.number}${round.sector?' · '+round.sector:''}`,errors});
  }
  return <form className={s.practice} onSubmit={submit}>
    <div className={s.controls}>
      <label>Сложность <select value={difficulty} onChange={e=>{const d=e.target.value as Difficulty;setDifficulty(d);reset(d);}}><option value="normal">Обычная · 5 стопок</option><option value="hard">Сложная · 9 стопок</option><option value="sector">Секторные ставки</option></select></label>
      <label className={s.check}><input type="checkbox" checked={rule} onChange={e=>{setRule(e.target.checked);reset();}}/> La Partage</label>
      <span className={s.timer}>{clock(elapsed)}</span>
    </div>
    <div className={s.workspace}>
      <div className={s.boardPane}>
        <div className={s.winningOutcome} key={round.number} role="status" aria-live="polite">
          <span className={s.winningNumber+' '+s[colorOf(round.number)]}>{round.number}</span>
          <div><strong>ВЫПАЛО ЧИСЛО {round.number}</strong><small>{round.number===0?'Зеро · зелёное':`${colorOf(round.number)==='red'?'Красное':'Чёрное'} · ${round.number%2?'нечётное':'чётное'}`}</small><b>{round.number===0?'Zero':`${round.number}, ${colorOf(round.number)}, ${round.number%2?'odd':'even'}`}</b></div>
        </div>
        <Felt stacks={round.stacks} number={round.number} selected={selected} checked={checked} onPick={pick} laPartage={rule}/>
      </div>
      <div className={s.exercise}>
        <h2>{round.sector??'Оплата стола'}</h2>
        <p>Отметь все позиции, с которых нужно отдать фишки. Затем посчитай чистый выигрыш и отдельный возврат ставок. Если нечего возвращать, оставь 0.</p>
        <div className={s.stackList}>
          {round.stacks.map((stack,i)=>{
            const item=result.items[i], marked=selected.includes(stack.betId);
            return <button type="button" key={stack.betId} className={s.stackRow} disabled={checked} aria-pressed={marked}
              data-correct={checked?marked===(item.won||item.half):undefined} onClick={()=>pick(stack.betId)}>
              <span className={s.chip} style={{'--chip':chipColor(stack.denomination)} as CSSProperties}>{letter(i)}</span>
              <span>{stack.count} × {stack.denomination}<small>{checked?`${TYPES[item.bet.type].name} · ${item.bet.label}`:'Стопка '+letter(i)}</small></span>
              <b>{money(item.stake)}</b>
              <span className={s.tick}>{marked?'✓':'□'}</span>
              {checked&&<span className={s.resultDetail}>{item.won?`+${money(item.profit)} · возврат ${money(item.returned)}`:item.half?`Половина: ${money(item.returned)}`:'Проигрыш'}</span>}
            </button>;
          })}
        </div>
        <div className={s.fields}>
          <AmountInput label="Чистый выигрыш" value={profit} onChange={setProfit} checked={checked} expected={result.profit}/>
          <AmountInput label="Возврат ставок" value={returned} onChange={setReturned} checked={checked} expected={result.returned}/>
        </div>
        {checked&&<div className={s.feedback} role="status"><strong className={errors.length?s.bad:s.good}>{errors.length?'Есть ошибки':'Всё верно'}</strong><p>Всего выдать: {money(result.total)} · забрать: {money(result.lost)}</p>{errors.map(e=><small key={e}>{e}</small>)}</div>}
        <div className={s.actions}>
          {checked?<button className={s.primary} type="button" onClick={()=>reset()}>Следующая партия</button>:<button type="submit" className={s.primary}>Проверить всё</button>}
          <button type="button" className={s.secondary} onClick={()=>{setSelected([]);setProfit('');setReturned('');setChecked(false);setStart(Date.now());}}>Переиграть</button>
        </div>
      </div>
    </div>
  </form>;
}

function RatePractice({record}:{record:(a:Attempt)=>void}){
  const [hard,setHard]=useState(false);
  const [stack,setStack]=useState<Stack>(()=>createDrill());
  const [type,setType]=useState('');
  const [rate,setRate]=useState('');
  const [profit,setProfit]=useState('');
  const [checked,setChecked]=useState(false);
  const [start,setStart]=useState(()=>Date.now());
  const elapsed=useClock(checked,start);
  const bet=getBet(stack.betId), expected=TYPES[bet.type].rate, payout=stakeOf(stack)*expected;
  const errors=[...(type!==bet.type?['Тип ставки']:[]),...(parse(rate)!==expected?['Коэффициент · '+TYPES[bet.type].name]:[]),...(parse(profit)!==payout?['Расчёт выплаты']:[])];
  function next(newHard=hard){setStack(createDrill(bet.type,newHard));setType('');setRate('');setProfit('');setChecked(false);setStart(Date.now());}
  function submit(e:FormEvent){e.preventDefault();if(checked)return;setChecked(true);record({mode:'rates',correct:errors.length===0,seconds:Math.floor((Date.now()-start)/1000),detail:TYPES[bet.type].name+' · '+stakeOf(stack),errors});}
  return <form className={s.practice} onSubmit={submit}>
    <div className={s.controls}><label className={s.check}><input type="checkbox" checked={hard} onChange={e=>{setHard(e.target.checked);next(e.target.checked);}}/> Сложные суммы</label><span className={s.timer}>{clock(elapsed)}</span></div>
    <div className={s.workspace}>
      <div className={s.boardPane}>
        <div className={s.outcome}><span className={s.chip} style={{'--chip':chipColor(stack.denomination)} as CSSProperties}>A</span><div><small>СТАВКА</small><b>{stack.count} × {stack.denomination} = {money(stakeOf(stack))}</b></div></div>
        <Felt stacks={[stack]}/>
      </div>
      <div className={s.exercise}>
        <h2>Коэффициент выплаты</h2>
        <p>Стопка A выиграла. Определи тип ставки по её месту на столе, коэффициент и чистый выигрыш без возврата исходной ставки.</p>
        <label className={s.field}>Тип ставки<select value={type} disabled={checked} onChange={e=>setType(e.target.value)}><option value="">Выбери тип</option>{(Object.keys(TYPES) as BetType[]).map(id=><option value={id} key={id}>{TYPES[id].name}</option>)}</select>
          {checked&&<small className={type===bet.type?s.good:s.bad}>{TYPES[bet.type].name} · {bet.label}</small>}
        </label>
        <div className={s.fields}><AmountInput label="Коэффициент ×" value={rate} onChange={setRate} checked={checked} expected={expected} digits/><AmountInput label="Чистый выигрыш" value={profit} onChange={setProfit} checked={checked} expected={payout} digits/></div>
        {checked&&<div className={s.feedback} role="status"><strong className={errors.length?s.bad:s.good}>{errors.length?'Есть ошибки':'Всё верно'}</strong><p>{money(stakeOf(stack))} × {expected} = {money(payout)}</p><p>С возвратом ставки: {money(payout+stakeOf(stack))}</p></div>}
        <div className={s.actions}>{checked?<button type="button" className={s.primary} onClick={()=>next()}>Следующая ставка</button>:<button type="submit" className={s.primary}>Проверить всё</button>}
          <button type="button" className={s.secondary} onClick={()=>{setType('');setRate('');setProfit('');setChecked(false);setStart(Date.now());}}>Переиграть</button>
        </div>
      </div>
    </div>
  </form>;
}

function NumberToCellPractice({record}:{record:(a:Attempt)=>void}){
  const [deck,setDeck]=useState(()=>createPositionDeck());
  const [index,setIndex]=useState(0);
  const [guess,setGuess]=useState<number|null>(null);
  const [start,setStart]=useState(()=>Date.now());
  const target=deck[index], answered=guess!==null, correct=guess===target;
  const elapsed=useClock(answered,start);
  function choose(n:number){
    if(answered)return;
    setGuess(n);
    record({mode:'positions',correct:n===target,seconds:Math.floor((Date.now()-start)/1000),
      detail:`Расположение · ${target}${n!==target?' → '+n:''}`,errors:n===target?[]:[`Позиция числа ${target}`]});
  }
  function next(){
    if(index===deck.length-1){setDeck(createPositionDeck(target));setIndex(0);}
    else setIndex(index+1);
    setGuess(null);setStart(Date.now());
  }
  return <section className={s.positionPractice}>
    <div className={s.positionPrompt}>
      <span className={s.targetNumber}>{target}</span>
      <div className={s.positionPromptText}><strong>Найди число {target}</strong><small>Нажми на его место на закрытом столе.</small>
        <span className={s.positionProgress}>{index+1}/37 · {clock(elapsed)}</span></div>
    </div>
    <div className={s.positionActions} role="status" aria-live="polite">
      {answered?<><strong className={correct?s.good:s.bad}>{correct?'Верно!':`Выбрано ${guess}, нужно ${target}`}</strong>
        <button type="button" className={s.primary} onClick={next}>Следующее число</button></>:<span>Выбери одну ячейку</span>}
    </div>
    <Felt stacks={[]} positionTask={{target,guess,onGuess:choose}}/>
  </section>;
}

function CellToNumberPractice({record}:{record:(a:Attempt)=>void}){
  const [cell,setCell]=useState<number|null>(null);
  const [answer,setAnswer]=useState<number|null>(null);
  const [start,setStart]=useState(()=>Date.now());
  const answered=answer!==null, elapsed=useClock(answered||cell===null,start);
  function selectCell(n:number){setCell(n);setAnswer(null);setStart(Date.now());}
  function chooseNumber(n:number){
    if(cell===null||answered)return;
    setAnswer(n);
    record({mode:'positions',correct:n===cell,seconds:Math.floor((Date.now()-start)/1000),
      detail:`Ячейка → число · ${cell}${n!==cell?' (ответ '+n+')':''}`,errors:n===cell?[]:[`Позиция числа ${cell}`]});
  }
  return <section className={s.reversePractice}>
    <div className={s.reverseStatus} role="status" aria-live="polite">
      <strong className={answered?(answer===cell?s.good:s.bad):undefined}>{answered?(answer===cell?`Верно · ${cell}`:`Ошибка: ${answer}. Правильно: ${cell}`):cell===null?'Выбери ячейку на столе':'Выбери число справа'}</strong>
      <span>{clock(elapsed)}</span>
    </div>
    <div className={s.reverseLayout}>
      <Felt stacks={[]} reverseTask={{cell,answer,onCell:selectCell}}/>
      <div className={s.numberPanel}>
        <h2>Число</h2>
        <div className={s.numberChoices} aria-label="Выбери число от 0 до 36">
          {NUMBERS.map(n=><button key={n} type="button"
            aria-label={`Ответ ${n}`} onClick={()=>chooseNumber(n)}
            disabled={cell===null||answered}
            data-answer={answered?(n===cell?'correct':n===answer?'wrong':undefined):undefined}>{n}</button>)}
        </div>
        {answered&&<p>Выбери следующую ячейку.</p>}
      </div>
    </div>
  </section>;
}

function PositionPractice({record}:{record:(a:Attempt)=>void}){
  const [direction,setDirection]=useState<'cell'|'number'>('cell');
  return <>
    <div className={s.directionTabs} aria-label="Направление тренировки">
      <button type="button" aria-pressed={direction==='cell'} onClick={()=>setDirection('cell')}>Ячейка → число</button>
      <button type="button" aria-pressed={direction==='number'} onClick={()=>setDirection('number')}>Число → ячейка</button>
    </div>
    {direction==='cell'?<CellToNumberPractice record={record}/>:<NumberToCellPractice record={record}/>}
  </>;
}

function Trainer({mode,publicPage,storageKey}:{mode:Mode;publicPage:boolean;storageKey:string}){
  const [history,setHistory]=useState(()=>readHistory(storageKey));
  const [warning,setWarning]=useState(false);
  function save(next:Attempt[]){setHistory(next);try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{setWarning(true);}}
  const record=(a:Attempt)=>save([a,...history].slice(0,1000));
  const path=publicPage?'/roulette-dealer':'/english/roulette';
  return <div className={s.shell}>
    <GameScreen adminTools={publicPage?undefined:null}>
      <header className={s.header}><div><h1>Рулетка · дилер</h1><p>Европейская рулетка · 0–36 · учебные фишки</p></div>{!publicPage&&<a className={s.publicLink} href="https://trade-play.com/roulette-dealer" target="_blank" rel="noreferrer">Публичная ссылка ↗</a>}</header>
      <nav className={s.tabs} aria-label="Режим тренировки">
        <Link href={path} aria-current={mode==='table'?'page':undefined} scroll={false}>Игровой стол</Link>
        <Link href={path+'?mode=rates'} aria-current={mode==='rates'?'page':undefined} scroll={false}>Коэффициенты</Link>
        <Link href={path+'?mode=positions'} aria-current={mode==='positions'?'page':undefined} scroll={false}>Найди число</Link>
      </nav>
      <Stats history={history} reset={()=>{if(window.confirm('Сбросить статистику рулетки на этом устройстве?'))save([]);}} warning={warning}/>
      {mode==='table'?<TablePractice record={record}/>:mode==='rates'?<RatePractice record={record}/>:<PositionPractice record={record}/>}
      <Guide/>
    </GameScreen>
  </div>;
}

export function RouletteTrainer({mode='table',publicPage=false}:{mode?:Mode;publicPage?:boolean}){
  const mounted=useSyncExternalStore(subscribe,client,server);
  const {user}=useAuth();
  const storageKey='virex.roulette.v1.'+(publicPage?'public':user?.id??'admin');
  return mounted?<Trainer key={storageKey} mode={mode} publicPage={publicPage} storageKey={storageKey}/>:<div className={s.shell}><h1>Рулетка · дилер</h1><p>Загрузка тренажёра…</p></div>;
}
