import { useTrainingStats } from './useTrainingStats';
import { TrainingActions } from '../poker-dealer/TrainingActions';
import action from '../poker-dealer/poker-dealer.module.css';
import { useId, useRef, useState, type FormEvent } from 'react';
import { handName } from '../russian-poker/model';
import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { deal, levelLabels, levels, nextTask, readAttempts, type Level, type TaskOptions } from './chip-training';
import { ProfitChips } from '../russian-poker/ProfitChips';
import { summary, type Stack } from '../russian-poker/profit-chips';
import { PokerChipPile, chipPilesFor } from '@/shared/ui/PokerChipPile';
import s from './chips.module.css';
import m from '../russian-poker/multiplier.module.css';

type Props={storageKey:string; level:Level; onLevel:(level:Level)=>void};

function LevelSelect({level,onLevel,custom=false}:Pick<Props,'level'|'onLevel'>&{custom?:boolean}) {
  return <select className={s.level} aria-label="Уровень сложности" value={level}
    onChange={event=>onLevel(event.target.value as Level)}>
    {Object.entries(custom?levelLabels:levels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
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
      <LevelSelect level={level} onLevel={onLevel} custom/>
    </div>
    <Table stacks={groups}/>
    <form id={formId} onSubmit={event => {
      event.preventDefault();
      if (!checked) {
        const expression=groups.map(g=>g.count+' × '+g.value).join(' + ');
        const correct=Number(answer)===total;
        stats.record(levelLabels[level]+' · '+expression+' = '+total+' · Ответ '+answer,correct?[]:[Number(answer)<total?'Сумма занижена':'Сумма завышена']);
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
      if(saved==='easy' || saved==='medium' || saved==='hard' || saved==='custom') return saved;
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

type PayoutSettings={minStake:number;maxStake:number;adaptive:boolean;rateMode:'otium'|'one-point-five'};
const DEFAULT_PAYOUT_SETTINGS:PayoutSettings={minStake:15,maxStake:100,adaptive:true,rateMode:'otium'};
function readPayoutSettings(key:string):PayoutSettings {
  try {
    const saved=JSON.parse(localStorage.getItem(key)??'null');
    if(saved&&Number.isInteger(saved.minStake)&&Number.isInteger(saved.maxStake)
      &&saved.minStake>=5&&saved.maxStake>=saved.minStake&&saved.maxStake<=3000
      &&typeof saved.adaptive==='boolean'
      &&(saved.rateMode==='otium'||saved.rateMode==='one-point-five')) return saved;
  } catch { /* Use defaults when browser storage is unavailable. */ }
  return DEFAULT_PAYOUT_SETTINGS;
}
function taskOptions(settings:PayoutSettings,storageKey:string):TaskOptions {
  return {...settings,channel:'chips-payout.'+storageKey};
}
function monotonicNow() {
  return typeof performance==='undefined'?Date.now():performance.now();
}

function Payout({storageKey,level,onLevel}:Props) {
  const stats=useTrainingStats(storageKey,'payout','Выплата фишками');
  const hands = standard;
  const rates = [...new Set([...hands.map(h=>h.rate).filter(n=>n>0 && Number.isInteger(n)),1.5])];
  const key = storageKey+'.chip-payout.'+JSON.stringify(hands);
  const settingsKey=storageKey+'.chip-payout.settings.v1';
  const [settings,setSettings]=useState(()=>readPayoutSettings(settingsKey));
  const [history,setHistory] = useState(()=>readAttempts(key,rates));
  const [task,setTask] = useState(()=>nextTask(history,level,taskOptions(settings,storageKey)));
  const [minDraft,setMinDraft]=useState(String(settings.minStake));
  const [maxDraft,setMaxDraft]=useState(String(settings.maxStake));
  const [stack,setStack] = useState<Stack>({});
  const [checked,setChecked] = useState(false);
  const [warning,setWarning] = useState(false);
  const [rangeError,setRangeError]=useState('');
  const startedAt=useRef(monotonicNow());
  const {count,dollars:given} = summary(stack);
  const {rate,stake} = task;
  const total = rate*stake;

  const payout = given===total;
  function saveSettings(next:PayoutSettings,advance=true) {
    setSettings(next);
    try {localStorage.setItem(settingsKey,JSON.stringify(next));} catch {setWarning(true);}
    if(advance) {
      setTask(nextTask(history,level,taskOptions(next,storageKey)));
      setStack({});
      setChecked(false);
      stats.restart();
      startedAt.current=monotonicNow();
    }
  }
  function applyRange(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const min=Number(minDraft),max=Number(maxDraft);
    if(!Number.isInteger(min)||!Number.isInteger(max)||min<5||max>3000||min>max||min%5!==0||max%5!==0) {
      setRangeError('Введите суммы от 5 до 3000 с шагом 5; минимум не должен превышать максимум.');
      return;
    }
    setRangeError('');
    saveSettings({...settings,minStake:min,maxStake:max});
    onLevel('custom');
  }
  function changeSetting(patch:Partial<PayoutSettings>) {
    saveSettings({...settings,...patch});
  }
  function submit() {
    let attempts=history;
    const durationMs=Math.max(0,monotonicNow()-startedAt.current);
    if(!checked) {
      stats.record(levelLabels[level]+' · '+stake+' × '+rate+' = '+total+' · Выложено '+given,payout?[]:['Коэффициент ×'+rate,given<total?'Недоплата':'Переплата']);
      attempts=[{rate,stake,payout,durationMs},...history].slice(0,80);
      setHistory(attempts);
      try {localStorage.setItem(key,JSON.stringify(attempts));} catch {setWarning(true);}
      if(!payout) {
        setChecked(true);
        return;
      }
    }
    stats.restart();
    setTask(nextTask(attempts,level,taskOptions(settings,storageKey)));
    setStack({});
    setChecked(false);
    startedAt.current=monotonicNow();
  }
  return <section className={s.practice+' '+s.payout}>
    <header className={m.heading}>
      <div>
        <div className={m.eyebrow}>OTIUM · Фишки · Практика</div>
        <h2>Multiplier & payout</h2>
      </div>
      <LevelSelect level={level} onLevel={onLevel}/>
    </header>

    <div className={s.payoutSettings}>
      <div className={s.rateModes} role="group" aria-label="Режим коэффициентов">
        <button type="button" aria-pressed={settings.rateMode==='otium'}
          onClick={()=>changeSetting({rateMode:'otium'})}>Таблица OTIUM</button>
        <button type="button" aria-pressed={settings.rateMode==='one-point-five'}
          onClick={()=>changeSetting({rateMode:'one-point-five'})}>Умножение ×1,5</button>
      </div>
      <label className={s.adaptiveToggle}>
        <input type="checkbox" checked={settings.adaptive} onChange={event=>changeSetting({adaptive:event.target.checked})}/>
        Адаптивный подбор по ошибкам и времени
      </label>
      {level==='custom' && <form className={s.customRange} onSubmit={applyRange}>
        <label>Ставка от
          <input aria-label="Минимальная ставка" type="number" min="5" max="3000" step="5"
            value={minDraft} onChange={event=>setMinDraft(event.target.value)}/>
        </label>
        <label>до
          <input aria-label="Максимальная ставка" type="number" min="5" max="3000" step="5"
            value={maxDraft} onChange={event=>setMaxDraft(event.target.value)}/>
        </label>
        <button type="submit">Применить диапазон</button>
        {rangeError&&<span role="alert">{rangeError}</span>}
      </form>}
      {level!=='custom' && <form className={s.customRange} onSubmit={applyRange}>
        <label>Свой диапазон · от
          <input aria-label="Своя минимальная ставка" type="number" min="5" max="3000" step="5"
            value={minDraft} onChange={event=>setMinDraft(event.target.value)}/>
        </label>
        <label>до
          <input aria-label="Своя максимальная ставка" type="number" min="5" max="3000" step="5"
            value={maxDraft} onChange={event=>setMaxDraft(event.target.value)}/>
        </label>
        <button type="submit">Использовать свой диапазон</button>
        {rangeError&&<span role="alert">{rangeError}</span>}
      </form>}
    </div>

    <div className={m.layout}>
      <section className={m.game}>
        <div className={m.board} data-checked={checked?'true':undefined} aria-label={`Ставка фишками, коэффициент ${rate}`}>
          <div className={m.boardHead}>
            <span>Ставка на столе</span>
            <span className={m.bet}>Multiplier <b>{String(rate).replace('.',',')}:1</b></span>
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
