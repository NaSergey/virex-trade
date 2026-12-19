import { useRef, useState } from 'react';

import { OTIUM_ANTES } from '../russian-poker/otium';
import { useReview } from './useReview';
import type { Row } from './model';
import s from './chips.module.css';
import hub from './hub.module.css';

const CHIP_VALUES = [5,25,100,500,1000];
const levels = ['Лёгкий','Средний','Сложный'];
const pick = <T,>(items:T[]) => items[Math.floor(Math.random()*items.length)];
type Group = {value:number; count:number};
const sum = (groups:Group[]) => groups.reduce((n,g)=>n+g.value*g.count,0);
const values = [...CHIP_VALUES].reverse();

function countTask(level:number) {
  const pool = [...CHIP_VALUES];
  const groups:Group[] = Array.from({length:level+1+pick([0,1])},()=>({
    value:pool.splice(Math.floor(Math.random()*pool.length),1)[0],
    count:1+Math.floor(Math.random()*[5,8,12][level]),
  })).sort((a,b)=>b.value-a.value);
  return {groups,stake:0,rate:0,total:sum(groups)};
}

function options(rates:number[], level:number) {
  const bets = OTIUM_ANTES.map(n=>2*n);
  const all = rates.flatMap(rate=>bets.map(stake=>({rate,stake,total:Math.round(rate*stake*100)/100,groups:[] as Group[]})))
    .filter(t=>t.total>0 && t.total%5===0);
  const selected = all.filter(({rate,stake})=>level===0 ? rate<=5 && stake<=100 :
    level===1 ? rate<=20 : rate>5 && stake%50!==0);
  return selected.length ? selected : all;
}

function breakdown(total:number) {
  return values.flatMap(value=>{
    const count = Math.floor(total/value);
    total %= value;
    return count ? [count+' × '+value] : [];
  }).join(' + ');
}

export function ChipPractice({storageKey,rows}:{storageKey:string;rows?:Row[]}) {
  const [level,setLevel] = useState(1);
  const rates = [...new Set(rows?.map(row=>row.rates[0]))];
  const tasks = options(rates,level);
  const id = storageKey+'.chips.v2.'+level+'.'+(rows?rates.join(','):'count');
  return <section className={s.practice}>
    <h1>{rows?'Русский покер · выплата BET':'Сколько всего на столе?'}</h1>
    <div className={hub.tabs}>
      {levels.map((label,i)=><button key={label} aria-pressed={level===i} onClick={()=>setLevel(i)}>{label}</button>)}
    </div>
    {rows && !tasks.length ? <p>Задайте в настройках положительный коэффициент BET с выплатой, кратной 5.</p> :
      <Round key={id} id={id} generate={()=>rows?pick(tasks):countTask(level)}/>}
  </section>;
}

function Round({id,generate}:{id:string;generate:()=>ReturnType<typeof countTask>}) {
  const review = useReview(id,generate);
  const {groups,stake,rate,total} = review.task;
  const [moves,setMoves] = useState<number[][]>([]);
  const placed = moves.flat();
  const [answer,setAnswer] = useState('');
  const [checked,setChecked] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const given = stake ? placed.reduce((a,b)=>a+b,0) : Number(answer);
  const palette = values;
  const stacks = stake ? palette.flatMap(value=>{
    const n = placed.filter(v=>v===value).length;
    return Array.from({length:Math.ceil(n/10)},(_,i)=>({value,count:Math.min(10,n-i*10)}));
  }) : groups;
  return <>
    {review.controls}
    {stake>0 && <div>Выложите выигрыш без возврата ставки
      <h2>BET {stake} × {rate}</h2></div>}
    <div className={s.felt}>
      {stake>0 && !placed.length && <span>Выберите фишки ниже</span>}
      {stacks.map(({value,count},index) =>
<svg key={index} className={s.stack} data-value={value}
        viewBox={'0 0 120 ' + (64 + count * 12)} role="img" aria-label={count + ' фишек по ' + value}>
        <ellipse cx="60" cy={36 + count * 12} rx="59" ry="27" fill="#071e17"/>
        {Array.from({length: count}, (_, i) =>
          <g key={i} transform={'translate(0 ' + ((count - i - 1) * 12) + ')'}>
            <path d="M4 30v12a56 24 0 0 0 112 0V30Z" fill="currentColor"/>
            <path d="M4 30v12a56 24 0 0 0 112 0V30Z" fill="#0003"/>
            <path d="M10 39v12l7 5V44z M31 49v12l11 3V52z M53 53v12h14V53z M78 52v12l11-3V49z M103 44v12l7-5V39z" fill="#fff9e9"/>
            <path d="M4 42a56 24 0 0 0 112 0" fill="none" stroke="#090d11" strokeWidth="2"/>
          </g>)}
        <ellipse cx="60" cy="30" rx="56" ry="24" fill="currentColor" stroke="#fff8"/>
        <ellipse cx="60" cy="30" rx="50" fill="none" stroke="#fff9e9" strokeWidth="10" strokeDasharray="12 19.416" strokeDashoffset="6" transform="translate(0 17.4) scale(1 .42)" ry="50"/>
        <ellipse cx="60" cy="30" rx="39" ry="16" fill="#0002" stroke="#fffb"/>
        <text x="60" y="37" textAnchor="middle" fill="white" fontSize="22" fontWeight="bold">{value}</text>
      </svg>
      )}
    </div>
    {stake>0 && <div className={s.palette}>
      {CHIP_VALUES.map(value=><div className={s.choice} key={value}><button disabled={checked} data-value={value}
        aria-label={'Добавить '+value} onClick={()=>setMoves([...moves,[value]])}><span>{value}</span></button>
        <button disabled={checked} aria-label={'Добавить пять фишек по '+value}
          onClick={()=>setMoves([...moves,Array(5).fill(value)])}>+5 шт.</button></div>)}
      <button disabled={checked || !placed.length} onClick={()=>setMoves(moves.slice(0,-1))}>Отменить</button>
      <button disabled={checked || !placed.length} onClick={()=>setMoves([])}>Очистить</button>
    </div>}
    <form onSubmit={event=>{
      event.preventDefault();
      if (checked) {
        review.next();
        setMoves([]);
        setAnswer('');
        setChecked(false);
        input.current?.focus();
      } else {
        review.grade(given===total);
        setChecked(true);
      }
    }}>
      {!stake && <>
        <label htmlFor="chip-total">Общая сумма фишек</label>
        <input id="chip-total" ref={input} inputMode="numeric" required pattern="[0-9]+"
          readOnly={checked} value={answer} onChange={event=>setAnswer(event.target.value)}/>
      </>}
      <button type="submit" disabled={!!stake && !placed.length}>{checked?'Следующее задание':'Проверить'}</button>
    </form>
    <p role="status">{checked && <>
      <strong>{given===total?'Верно!':'Ваш ответ — '+given+'. '+(given<total?'Не хватает ':'Лишних фишек на ')+Math.abs(total-given)+'.'}</strong>
      <br/>{stake ? stake+' × '+rate : groups.map(g=>g.count+' × '+g.value).join(' + ')} = {total}
      {stake>0 && <><br/>Пример выплаты — {breakdown(total)}</>}
    </>}</p>
  </>;
}
