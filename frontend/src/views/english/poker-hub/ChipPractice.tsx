import { useRef, useState } from 'react';
import { handName } from '../russian-poker/model';
import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { denominations, nextTask, readAttempts } from './chip-training';
import type { Row } from './model';
import hub from './hub.module.css';
import s from './chips.module.css';

function deal() {
  const pool = [...denominations];
  const size = 2 + Math.floor(Math.random() * 3);
  return Array.from({ length: size }, () => ({
    value: pool.splice(Math.floor(Math.random() * pool.length), 1)[0],
    count: 1 + Math.floor(Math.random() * 10),
  })).sort((a,b) => b.value - a.value);
}

function CountStacks() {
  const [groups, setGroups] = useState(deal);
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const total = groups.reduce((sum, group) => sum + group.value * group.count, 0);
  return <section className={s.practice}>
    <h1>Сколько всего на столе?</h1>
    <Table stacks={groups}/>
    <form onSubmit={event => {
      event.preventDefault();
      if (checked) {
        setGroups(deal());
        setAnswer('');
        setChecked(false);
        input.current?.focus();
      } else setChecked(true);
    }}>
      <label htmlFor="chip-total">Общая сумма фишек</label>
      <input id="chip-total" ref={input} inputMode="numeric" required pattern="[0-9]+"
        readOnly={checked} value={answer} onChange={event => setAnswer(event.target.value)}/>
      <button type="submit">{checked ? 'Следующее задание' : 'Проверить'}</button>
    </form>
    <p role="status">{checked && <>
      <strong>{Number(answer) === total ? 'Верно!' : 'Ошибка. Правильная сумма — ' + total + '.'}</strong>
      <br/>{groups.map(g => g.count + ' × ' + g.value).join(' + ')} = {total}
    </>}</p>
  </section>;
}


function Table({stacks}:{stacks:{value:number;count:number}[]}) {
  return <div className={s.felt}>
    {!stacks.length && <span>Нажмите на фишки, чтобы выложить выигрыш</span>}
    {stacks.map(({value,count},index)=><svg key={index} className={s.stack} data-value={value}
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
  </div>;
}

const standard = MULTIPLIER_ITEMS.map(item=>({
  name:handName(item.first).ru+(item.second?' + '+handName(item.second).ru:''),
  rate:item.coefficient,
}));

export function ChipPractice({storageKey,rows}:{storageKey:string;rows?:Row[]}) {
  const [payout,setPayout] = useState(false);
  return <>
    <div className={hub.tabs}>
      <button aria-pressed={!payout} onClick={()=>setPayout(false)}>Подсчёт стопок</button>
      <button aria-pressed={payout} onClick={()=>setPayout(true)}>Комбинация и выплата</button>
    </div>
    {payout ? <Payout storageKey={storageKey} rows={rows}/> : <CountStacks/>}
  </>;
}

function Payout({storageKey,rows}:{storageKey:string;rows?:Row[]}) {
  const hands = rows ? rows.map(row=>({name:row.name,rate:row.rates[0]})) : standard;
  const rates = [...new Set(hands.map(h=>h.rate).filter(n=>n>0 && Number.isInteger(n)))];
  const key = storageKey+'.chip-payout.'+JSON.stringify(hands);
  const [history,setHistory] = useState(()=>readAttempts(key,rates));
  const [task,setTask] = useState(()=>nextTask(rates,history));
  const [selected,setSelected] = useState('');
  const [moves,setMoves] = useState<number[][]>([]);
  const [checked,setChecked] = useState(false);
  const [warning,setWarning] = useState(false);
  if(!rates.length) return <p>В таблице русского покера нет положительных целых коэффициентов BET.</p>;
  const placed = moves.flat();
  const stacks = [...denominations].reverse().flatMap(value=>{
    const n = placed.filter(v=>v===value).length;
    return Array.from({length:Math.ceil(n/10)},(_,i)=>({value,count:Math.min(10,n-i*10)}));
  });
  const {rate,stake} = task;
  const total = rate*stake;
  const given = placed.reduce((a,b)=>a+b,0);
  const chosen = hands[Number(selected)]?.rate;
  const hand = chosen===rate;
  const payout = given===total;
  function submit() {
    if(checked) {
      setTask(nextTask(rates,history));
      setSelected('');
      setMoves([]);
      setChecked(false);
      return;
    }
    const updated = [{rate,stake,hand,payout,chosen},...history].slice(0,80);
    setHistory(updated);
    setChecked(true);
    try {localStorage.setItem(key,JSON.stringify(updated));} catch {setWarning(true);}
  }
  return <section className={s.practice}>
    <div>Русский покер · BET · Адаптивный режим</div>
    <h1>{rate} × {stake}</h1>
    <label>Выберите подходящую комбинацию и выложите выигрыш без возврата ставки.
      <select disabled={checked} value={selected} onChange={e=>setSelected(e.target.value)}>
        <option value="">Выбрать комбинацию</option>
        {hands.map((h,i)=><option key={i} value={i}>{h.name}</option>)}
      </select>
    </label>
    <Table stacks={stacks}/>
<div className={s.palette}>
      {denominations.map(value=><div className={s.choice} key={value}><button disabled={checked} data-value={value}
        aria-label={'Добавить '+value} onClick={()=>setMoves([...moves,[value]])}><span>{value}</span></button>
        <button disabled={checked} aria-label={'Добавить пять фишек по '+value}
          onClick={()=>setMoves([...moves,Array(5).fill(value)])}>+5 шт.</button></div>)}
      <button disabled={checked || !placed.length} onClick={()=>setMoves(moves.slice(0,-1))}>Отменить</button>
      <button disabled={checked || !placed.length} onClick={()=>setMoves([])}>Очистить</button>
    </div>
    {checked && <div role="status" className={s.result}>
      <p>{hand?'✓ Комбинация верна.':'✗ У выбранной комбинации коэффициент '+chosen+'.'} Для ×{rate} подходит: {hands.filter(h=>h.rate===rate).map(h=>h.name).join(', ')}.</p>
      <p>{payout?'✓ Выплата верна.':'✗ Выложено '+given+'. '+(given<total?'Не хватает ':'Переплата ')+Math.abs(given)+'.'} {rate} × {stake} = {total}</p>
    </div>}
    <button disabled={!checked && (!placed.length || selected==='')} onClick={submit}>{checked?'Следующее задание':'Проверить'}</button>
    {warning && <p>История ошибок доступна только в текущей сессии.</p>}
  </section>;
}
