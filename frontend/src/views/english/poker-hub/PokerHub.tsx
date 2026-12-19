'use client';

import { useState } from 'react';
import { useTrainingStats } from './useTrainingStats';
import { GameScreen } from './GameScreen';
import { Settings2, Trash2 } from 'lucide-react';
import { useAuth } from '@/features/auth';
import { PokerDealerPage } from '../poker-dealer/PokerDealerPage';
import { RussianPokerPage } from '../russian-poker/RussianPokerPage';
import { UltimatePokerPage, Cards } from '../ultimate-poker/UltimatePokerPage';
import { columns, defaults, games, payout, question, readTables, validate, type Game, type Row } from './model';
import { ChipPractice } from './ChipPractice';
import s from './hub.module.css';
import r from '../russian-poker/russian-poker.module.css';

export function PokerHub({initial}:{initial:Game}) {
  const {user} = useAuth();
  return user ? <Hub key={user.id} initial={initial} storageKey={'dealer.tables.v1.'+user.id}/> : <p>Загрузка тренировок…</p>;
}

function Hub({initial,storageKey}:{initial:Game;storageKey:string}) {
  const [tables,setTables] = useState(() => readTables(storageKey));
  const [game,setGame] = useState(initial);
  const [payoutMode,setPayoutMode] = useState(false);
  const [chips,setChips] = useState(false);
  const [editing,setEditing] = useState(false);
  const [drill,setDrill] = useState(initial!=='russian-poker' && !!tables[initial]);
  const [warning,setWarning] = useState('');
  const rows = tables[game] ?? defaults(game);
  const [dirty,setDirty] = useState(false);
  function canLeave() {
    if (dirty && !confirm('Закрыть настройки без сохранения?')) return false;
    setDirty(false);
    return true;
  }
  function select(value:Game) {
    if ((!chips && value===game) || !canLeave()) return;
    setChips(false);
    setGame(value);
    setDrill(value!=='russian-poker' && !!tables[value]);
  }
  function save(value:Row[] | undefined) {
    const next = {...tables,[game]:value};
    setDirty(false);
    setTables(next);
    try {
      localStorage.setItem(storageKey,JSON.stringify(next));
      setWarning('');
    } catch { setWarning('Настройки действуют до закрытия страницы. Хранилище браузера недоступно.'); }
    setEditing(false);
    setDrill(game!=='russian-poker');
  }
  const original = game==='poker-dealer' ? 'Делёж банка' : 'Вскрытие';
  const mobileTools = <select className={s.mobileGame} aria-label="Игра и упражнение"
    value={editing?'settings':chips?(payoutMode?'pay':'count'):drill&&game!=='nova'?game+'-rates':game}
    onChange={event=>{
      const id=event.target.value;
      if(!canLeave())return;
      if(id==='settings'){
        setEditing(true);
        return;
      }
      setEditing(false);
      const isChip=id==='pay'||id==='count';
      setChips(isChip);
      if(isChip){setPayoutMode(id==='pay');return;}
      setGame(id.replace(/-rates$/,'') as Game);
      setDrill(id.endsWith('-rates'));
    }}>
    <optgroup label="Фишки">
      <option value="pay">Выплата фишками</option>
      <option value="count">Подсчёт стопок</option>
    </optgroup>
    <optgroup label="Игры">
      <option value="poker-dealer">Делёж банка</option>
      <option value="russian-poker">Русский покер</option>
      <option value="ultimate-poker">Ультимейт</option>
      <option value="nova">Нова</option>
    </optgroup>
    <optgroup label="Коэффициенты">
      <option value="poker-dealer-rates">Покер · выплаты</option>
      <option value="russian-poker-rates">Русский · таблица</option>
      <option value="ultimate-poker-rates">Ультимейт · выплаты</option>
      {!chips && <option value="settings">Настройки · {games[game]}</option>}
    </optgroup>
  </select>;
  return <div className={s.hub}>
    <nav className={s.tabs} aria-label="Покер · дилер">
      {(Object.keys(games) as Game[]).map(id =>
        <button key={id} aria-pressed={!chips && game===id} onClick={() => select(id)}>{games[id]}</button>)}
      <button aria-pressed={chips} onClick={() => {
        if (!canLeave()) return;
        setEditing(false);
        setChips(true);
      }}>Фишки</button>
      {!chips && <button className={s.settings} aria-label="Настройки коэффициентов" title="Настройки коэффициентов" aria-pressed={editing} onClick={() => { if (canLeave()) { setChips(false); setEditing(!editing); } }}>
        <Settings2 size={20}/>
      </button>}
    </nav>
    <GameScreen enabled={!editing} mobileTools={mobileTools}>
    {warning && <p role="alert">{warning}</p>}
    {chips ? <ChipPractice payout={payoutMode} setPayout={setPayoutMode} storageKey={storageKey}/> : editing ? <>
      {game==='russian-poker' && <button className={r.secondary} onClick={()=>{
        if (canLeave()) { setEditing(false); setDrill(true); }
      }}>Тренироваться по сохранённой таблице</button>}
      <Editor key={game} game={game} rows={rows} save={save} markDirty={()=>setDirty(true)}/>
    </> : <>
      {game==='russian-poker' && drill && <button className={r.secondary+' '+s.desktopOnly} onClick={()=>setDrill(false)}>Вернуться к практике Otium</button>}
      {game!=='nova' && game!=='russian-poker' && <div className={s.tabs}>
        <button aria-pressed={!drill} onClick={() => setDrill(false)}>{original}</button>
        <button aria-pressed={drill} onClick={() => setDrill(true)}>Коэффициенты</button>
      </div>}
      {game==='nova' || drill ? <Practice storageKey={storageKey} key={game} game={game} rows={rows} custom={!!tables[game]}/>
        : game==='poker-dealer' ? <PokerDealerPage/>
        : game==='russian-poker' ? <RussianPokerPage/>
        : <UltimatePokerPage rows={tables[game]}/>}
    </>}
    </GameScreen>
  </div>;
}

function Editor({game,rows,save,markDirty}:{markDirty:()=>void;game:Game;rows:Row[];save:(rows?:Row[])=>void}) {
  const [draft,setDraft] = useState(rows);
  const [error,setError] = useState('');
  function update(next:Row[]) {
    markDirty();
    setError('');
    setDraft(next);
  }
  function change(index:number,patch:Partial<Row>) {
    update(draft.map((row,i) => i===index ? {...row,...patch} : row));
  }
  return <form className={s.editor} onSubmit={e => {
    e.preventDefault();
    const message = validate(draft,game);
    if (message) setError(message);
    else save(draft);
  }}>
    <h2>Коэффициенты · {games[game]}</h2>
    <p>Выберите игру сверху. Сохраните изменения перед переключением. Таблицы хранятся в этом браузере отдельно для каждого пользователя.</p>
    <p>Коэффициент задаёт чистый выигрыш на одну фишку. Для новой комбинации укажите пример из 5–7 карт. Масти — s ♠, h ♥, d ♦, c ♣.</p>
    <p>Все строки используются в упражнениях на коэффициенты. Делёж банка и стандартный режим Otium сохраняют исходные правила. Во вскрытии Ультимейта действуют ставки стандартных рук. Удалённая рука не оплачивается по Blind и Trips.</p>
    {draft.map((row,index) => <div key={row.id} className={r.panel}>
      <div className={s.line}>
        <input aria-label="Название" placeholder="Название комбинации" value={row.name} onChange={e=>change(index,{name:e.target.value})}/>
        <button type="button" aria-label={'Удалить '+row.name} onClick={()=>update(draft.filter((_,i)=>i!==index))}><Trash2 size={17}/></button>
      </div>
      <input aria-label="Карты" placeholder="As Kd Qh Jc Ts" value={row.cards} onChange={e=>change(index,{cards:e.target.value})}/>
      <div className={s.line}>{columns[game].map((title,i)=>
        <label key={title}>{title}
          <input type="number" required min="0" max="10000" step="0.01" inputMode="decimal"
            value={Number.isNaN(row.rates[i])?'':row.rates[i]} onChange={e=>change(index,{rates:row.rates.map((n,j)=>j===i?e.target.valueAsNumber:n)})}/>
        </label>)}</div>
    </div>)}
    <button type="button" onClick={()=>update([...draft,{id:'custom-'+(globalThis.crypto?.randomUUID?.() ?? Date.now()),name:'',cards:'',rates:columns[game].map(()=>0)}])}>+ Добавить комбинацию</button>
    <button type="button" onClick={()=>{if(confirm('Восстановить исходную таблицу этой игры?')) save();}}>Восстановить исходную таблицу</button>
    <div className={s.footer}>{error && <p role="alert">{error}</p>}<button>Сохранить · {games[game]}</button></div>
  </form>;
}

function Practice({game,rows,custom,storageKey}:{storageKey:string;game:Game;rows:Row[];custom:boolean}) {
  const results=useTrainingStats(storageKey,game+'.rates',games[game]+' · коэффициенты');
  const [q,setQ] = useState(()=>question(rows));
  const [checked,setChecked] = useState(false);
  const [stats,setStats] = useState({total:0,perfect:0});
  const [hand,setHand] = useState('');
  const [inputs,setInputs] = useState<Record<string,string>>({});
  const fields = columns[game].flatMap((title,i)=>[
    {label:title+' ×',value:q.row.rates[i]},
    {label:'Выигрыш '+title,value:payout(q.stake,q.row.rates[i])},
  ]);
  const matches = (label:string,value:number)=>Number(inputs[label]?.replace(',','.'))===value;
  const perfect = hand===q.row.id && fields.every(f=>matches(f.label,f.value));
  return <form className={s.editor} onSubmit={e=>{
    e.preventDefault();
    if (checked) return;
    setChecked(true);
    if(game==='nova'||game==='ultimate-poker') results.record(q.row.name+' · Ставка '+q.stake,[...(hand===q.row.id?[]:['Комбинация']),...fields.filter(f=>!matches(f.label,f.value)).map(f=>f.label)]);
    setStats({total:stats.total+1,perfect:stats.perfect+Number(perfect)});
  }}>
    <h2>{games[game]} · коэффициенты</h2>
    {(game==='nova'||game==='ultimate-poker') && results.panel}
    {!custom && game!=='ultimate-poker' && game!=='russian-poker' &&
      <p>Учебный шаблон по русскому покеру. Укажите коэффициенты своего стола в настройках.</p>}
    <div className={s.felt}>Ставка на каждую позицию · {q.stake}<Cards cards={q.cards}/></div>
    <p>Определите комбинацию. Рассчитайте каждый вариант отдельно, без возврата ставки. Если выплаты нет, введите 0.</p>
    <select required aria-label="Комбинация" disabled={checked} value={hand} onChange={e=>setHand(e.target.value)}>
      <option value="">Выберите комбинацию</option>
      {rows.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
    </select>
    <div className={s.fields}>{fields.map(({label,value})=>
      <label key={label}>{label}
        <input required disabled={checked} pattern="[0-9]+([.,][0-9]{1,2})?" inputMode="decimal" value={inputs[label]??''}
          onChange={e=>setInputs({...inputs,[label]:e.target.value})}/>
        {checked && <strong data-error={!matches(label,value)}>{matches(label,value)?'✓':'✗'} {value}</strong>}
      </label>)}</div>
    {checked ? <>
      <strong role="status">{perfect?'Всё верно':'Есть ошибки'} · {q.row.name}</strong>
      <button type="button" onClick={()=>{
        results.restart();setQ(question(rows,q.row));setHand('');setInputs({});setChecked(false);
      }}>Следующая раздача</button>
    </> : <button>Проверить</button>}
    <p>Без ошибок за сессию · {stats.perfect}/{stats.total}</p>
  </form>;
}
