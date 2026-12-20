import { useTrainingStats } from './useTrainingStats';
import { TrainingActions } from '../poker-dealer/TrainingActions';
import action from '../poker-dealer/poker-dealer.module.css';
import { useId, useRef, useState } from 'react';
import { handName } from '../russian-poker/model';
import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { deal, levels, nextTask, readAttempts, type Level } from './chip-training';
import { ProfitChips } from '../russian-poker/ProfitChips';
import { summary, values, type Stack } from '../russian-poker/profit-chips';
import s from './chips.module.css';

type Props={storageKey:string; level:Level; onLevel:(level:Level)=>void};

function LevelSelect({level,onLevel}:Pick<Props,'level'|'onLevel'>) {
  return <select className={s.level} aria-label="Уровень сложности" value={level}
    onChange={event=>onLevel(event.target.value as Level)}>
    {Object.entries(levels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
  </select>;
}

function CountStacks({storageKey,level,onLevel}:Props) {
  const stats=useTrainingStats(storageKey,'count','Подсчёт стопок');
  const [groups, setGroups] = useState(()=>deal(level));
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState(false);
  const formId=useId();
  const input = useRef<HTMLInputElement>(null);
  const total = groups.reduce((sum, group) => sum + group.value * group.count, 0);
  return <section className={s.practice}>
    {stats.panel}
    <div className={s.score}>
      <h1>Сумма фишек</h1>
      <LevelSelect level={level} onLevel={onLevel}/>
    </div>
    <Table stacks={groups}/>
    <form id={formId} onSubmit={event => {
      event.preventDefault();
      if (!checked) {
        const expression=groups.map(g=>g.count+' × '+g.value).join(' + ');
        const correct=Number(answer)===total;
        stats.record(levels[level]+' · '+expression+' = '+total+' · Ответ '+answer,correct?[]:[Number(answer)<total?'Сумма занижена':'Сумма завышена']);
        if (!correct) {
          setChecked(true);
          return;
        }
      }
      stats.restart();
      setGroups(deal(level));
      setAnswer('');
      setChecked(false);
      input.current?.focus();
    }}>
      <label htmlFor="chip-total">Общая сумма фишек</label>
      <input id="chip-total" ref={input} inputMode="numeric" required pattern="[0-9]+"
        readOnly={checked} value={answer} onChange={event => setAnswer(event.target.value)}/>
    </form>
    <p role="status">{checked && <>
      <strong>{Number(answer)<total?'Сумма занижена на ':'Сумма завышена на '}{Math.abs(total-Number(answer))}. Правильная сумма — {total}.</strong>
      <br/>{groups.map(g => g.count + ' × ' + g.value).join(' + ')} = {total}
    </>}</p>
    <TrainingActions>
      <button className={action.primary} type="submit" form={formId}>{checked ? 'Следующее задание' : 'Проверить'}</button>
    </TrainingActions>
  </section>;
}


function Table({stacks}:{stacks:{value:number;count:number;quantity?:number}[]}) {
  return <div className={s.felt} style={stacks.length ? {gridTemplateColumns:'repeat('+stacks.length+',minmax(0,1fr))'} : undefined}>
    {stacks.map(({value,count,quantity},index)=><div key={index} className={s.pile}><svg className={s.stack} data-value={value}
        viewBox={'0 0 120 ' + (64 + count * 12)} role="img" aria-label={(quantity ?? count) + ' фишек по ' + value}>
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
      {quantity && <b>×{quantity}</b>}
      </div>
    )}
  </div>;
}

const standard = MULTIPLIER_ITEMS.map(item=>({
  name:handName(item.first).ru+(item.second?' + '+handName(item.second).ru:''),
  rate:item.coefficient,
}));

export function ChipPractice({storageKey,payout}:{storageKey:string; payout:boolean}) {
  const key = storageKey+'.chip-level.'+(payout?'pay':'count');
  const [level,setLevel] = useState<Level>(()=>{
    try {
      const saved=localStorage.getItem(key);
      if(saved==='easy' || saved==='hard') return saved;
    } catch { /* Use the standard generator without storage. */ }
    return 'medium';
  });
  function onLevel(next:Level) {
    setLevel(next);
    try { localStorage.setItem(key,next); } catch { /* Keep the selection for this session. */ }
  }
  const Exercise=payout?Payout:CountStacks;
  return <Exercise key={level} storageKey={storageKey} level={level} onLevel={onLevel}/>;
}

function Payout({storageKey,level,onLevel}:Props) {
  const stats=useTrainingStats(storageKey,'payout','Выплата фишками');
  const hideKey=storageKey+'.chip-payout.hide-total';
  const [hideTotal,setHideTotal]=useState(()=>{
    try { return localStorage.getItem(hideKey)==='1'; }
    catch { return false; }
  });
  function toggleTotal(hidden:boolean) {
    setHideTotal(hidden);
    try { localStorage.setItem(hideKey,hidden?'1':'0'); }
    catch { /* Keep the selection for this session. */ }
  }
  const hands = standard;
  const rates = [...new Set(hands.map(h=>h.rate).filter(n=>n>0 && Number.isInteger(n)))];
  const key = storageKey+'.chip-payout.'+JSON.stringify(hands);
  const [history,setHistory] = useState(()=>readAttempts(key,rates));
  const [task,setTask] = useState(()=>nextTask(history,level));
  const [stack,setStack] = useState<Stack>({});
  const [checked,setChecked] = useState(false);
  const [warning,setWarning] = useState(false);
  const {count,dollars:given} = summary(stack);
  const compact = values.reduce((n,v)=>n+Math.ceil((stack[v]??0)/10),0)>8;
  const stacks = values.flatMap(value=>{
    const n = stack[value] ?? 0;
    if (compact && n) return [{value,count:Math.min(n,10),quantity:n}];
    return Array.from({length:Math.ceil(n/10)},(_,i)=>({value,count:Math.min(10,n-i*10)}));
  });
  const {rate,stake} = task;
  const total = rate*stake;

  const payout = given===total;
  function submit() {
    let attempts=history;
    if(!checked) {
      stats.record(levels[level]+' · '+rate+' × '+stake+' = '+total+' · Выложено '+given,payout?[]:['Коэффициент ×'+rate,given<total?'Недоплата':'Переплата']);
      attempts=[{rate,stake,payout},...history].slice(0,80);
      setHistory(attempts);
      try {localStorage.setItem(key,JSON.stringify(attempts));} catch {setWarning(true);}
      if(!payout) {
        setChecked(true);
        return;
      }
    }
    stats.restart();
    setTask(nextTask(attempts,level));
    setStack({});
    setChecked(false);
  }
  return <section className={s.practice+' '+s.payout}>
    <div className={s.score}>
      <h1>{stake} × {rate}</h1>
      <LevelSelect level={level} onLevel={onLevel}/>
      <div className={s.total}>
        <label>
          <input type="checkbox" checked={hideTotal} onChange={e=>toggleTotal(e.target.checked)}/>
          Скрыть сумму
        </label>
        {!hideTotal && <output aria-label="Выложено" aria-live="polite">${given.toLocaleString('en-US')}</output>}
      </div>
    </div>

    <fieldset className={s.pad} disabled={checked} aria-label="Фишки для выплаты">
      <ProfitChips stack={stack} onChange={setStack} locale="ru" showTotal={false}/>
    </fieldset>
    {checked && <div role="status" className={s.result}>
      <p>✗ Выложено {given}. {given<total?'Не хватает ':'Переплата '}{Math.abs(total-given)}. {stake} × {rate} = {total}</p>
    </div>}
    {!!count && <Table stacks={stacks}/>}
    {warning && <p>История ошибок доступна только в текущей сессии.</p>}
    {stats.panel}
    <TrainingActions>
      <button className={action.primary} type="button" disabled={!checked && !count} onClick={submit}>{checked?'Следующее задание':'Проверить'}</button>
    </TrainingActions>
  </section>;
}
