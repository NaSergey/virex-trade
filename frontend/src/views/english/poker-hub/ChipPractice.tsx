import { useTrainingStats } from './useTrainingStats';
import { TrainingActions } from '../poker-dealer/TrainingActions';
import action from '../poker-dealer/poker-dealer.module.css';
import { useId, useRef, useState } from 'react';
import { handName } from '../russian-poker/model';
import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { deal, levels, nextTask, readAttempts, type Level } from './chip-training';
import { ProfitChips } from '../russian-poker/ProfitChips';
import { summary, type Stack } from '../russian-poker/profit-chips';
import { PokerChipPile, chipPilesFor } from '@/shared/ui/PokerChipPile';
import s from './chips.module.css';
import m from '../russian-poker/multiplier.module.css';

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
    {stacks.map(({value,count,quantity},index)=><div key={index} className={s.pile}>
      <PokerChipPile value={value} count={count} label={(quantity ?? count) + ' фишек по ' + value}/>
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
  const hands = standard;
  const rates = [...new Set(hands.map(h=>h.rate).filter(n=>n>0 && Number.isInteger(n)))];
  const key = storageKey+'.chip-payout.'+JSON.stringify(hands);
  const [history,setHistory] = useState(()=>readAttempts(key,rates));
  const [task,setTask] = useState(()=>nextTask(history,level));
  const [stack,setStack] = useState<Stack>({});
  const [checked,setChecked] = useState(false);
  const [warning,setWarning] = useState(false);
  const {count,dollars:given} = summary(stack);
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
    <header className={m.heading}>
      <div>
        <div className={m.eyebrow}>OTIUM · Фишки · Практика</div>
        <h2>Multiplier & payout</h2>
      </div>
      <LevelSelect level={level} onLevel={onLevel}/>
    </header>

    <div className={m.layout}>
      <section className={m.game}>
        <div className={m.board} data-checked={checked?'true':undefined} aria-label={`Ставка фишками, коэффициент ${rate}`}>
          <div className={m.boardHead}>
            <span>Ставка на столе</span>
            <span className={m.bet}>Multiplier <b>{rate}:1</b></span>
          </div>
          <div className={s.chipTask}>
            <div className={s.stakeChips}>
              {chipPilesFor(stake).map(({value,count},index)=>(
                <span className={s.stakePile} key={`${value}-${index}`}>
                  <PokerChipPile value={value} count={count} showValue={false} label={`${count} фишек номиналом ${value}`}/>
                </span>
              ))}
            </div>
            <strong>× {rate}</strong>
          </div>
          {checked && <p role="status" className={m.feedback} data-correct={given===total}>
            <strong>{given===total?'Всё верно':'Есть ошибка'}</strong>
            <span>{stake} × {rate} = {total}</span>
          </p>}
        </div>

        {warning && <p role="status">История ошибок доступна только в текущей сессии.</p>}

        <fieldset className={s.payoutFields} disabled={checked} aria-label="Фишки для выплаты">
          <span className={m.fieldLabel}>Выплата <small>выложить фишками</small></span>
          <ProfitChips stack={stack} onChange={setStack} locale="ru" showTotal={false} compact/>
        </fieldset>
      </section>
    </div>

    <div className={m.actions+' '+s.payoutActions}>
      <button className={action.primary+' '+m.actionButton+' '+s.payoutCheck} type="button" disabled={!checked && !count} onClick={submit}>
        {checked && <strong className={m.actionResult} data-correct={given===total}>
          {given===total?'Выплата верна':`Нужно ${given<total?'ещё':'убрать'} ${Math.abs(total-given)}`}
        </strong>}
        <span>{checked?'Следующее задание':'Проверить'}</span>
      </button>
    </div>
  </section>;
}
