'use client';

import { useTrainingStats } from '../poker-hub/useTrainingStats';
import { TrainingActions } from '../poker-dealer/TrainingActions';
import { useId, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, ChevronDown, Delete, Spade, X } from 'lucide-react';
import { useAuth } from '@/features/auth';
import rules from '../dealer/practice/rules.js';
import { HANDS, handName } from '../poker-dealer/model';
import { deal, outcomes, rateKey, solution, STAKE_RANGES, type Difficulty } from './model';
import { RatesDrill } from './RatesDrill';
import {
  dealAdaptive,
  FOCUS_LABELS,
  loadAdaptive,
  saveAdaptive,
  weaknessSummary,
  type AdaptiveDeal,
  type AdaptiveSample,
} from './adaptive';
import { ProfitChips } from '../russian-poker/ProfitChips';
import { splitAmount, summary, type Stack } from '../russian-poker/profit-chips';
import s from '../poker-dealer/poker-dealer.module.css';
import r from '../russian-poker/russian-poker.module.css';
import m from '../russian-poker/multiplier.module.css';
import css from './table.module.css';

const suits: Record<string,string> = { s:'♠', h:'♥', d:'♦', c:'♣' };
export function Cards({ cards, className = '' }: { cards: string[]; className?: string }) {
  return <div className={m.cards+' '+className}>{cards.map(c =>
    <span key={c} className={m.card+' '+css.card} data-red={'hd'.includes(c[1])}>
      <b>{c[0] === 'T' ? '10' : c[0]}</b>{suits[c[1]]}
    </span>)}</div>;
}

type Props = { rows?: {id:string;rates:number[]}[] };
const difficultyNames: Record<Difficulty, string> = {
  easy: 'Лёгкая',
  medium: 'Средняя',
  hard: 'Сложная',
};
const amountOf = (value?: string) => {
  if (!value?.trim()) return 0;
  const amount = Number(value.replace(',', '.'));
  return Number.isFinite(amount) ? amount : NaN;
};

function Guide({rows}:Props) {
  const blind: Record<string, number> = rules.blind;
  const trips: Record<string, number> = rules.trips;
  return <details className={r.panel+' '+css.guide}>
    <summary>Правила и коэффициенты</summary>
    <p>Выберите лучшие пять карт из семи. Если у дилера нет хотя бы пары, Ante возвращается. Иначе Ante, как и Play, оплачивается 1 к 1 при победе игрока и забирается при проигрыше.</p>
    {rows ? <p>При победе Blind с нулевым коэффициентом возвращается. Trips с нулевым коэффициентом проигрывает. При ничьей основные ставки возвращаются. Trips считается отдельно.</p> : <p>Blind при победе оплачивается от стрита, с более слабой рукой возвращается. При проигрыше Blind забирается. При ничьей все три основные ставки возвращаются. Trips рассчитывается независимо от исхода и проигрывает ниже тройки.</p>}
    <div className={css.tableWrap}>
      <table><thead><tr><th>Рука игрока</th><th>Blind</th><th>Trips</th></tr></thead>
        <tbody>{HANDS.slice(rows ? 0 : 3).reverse().map(h => <tr key={h.id}>
          <td>{h.ru}</td><td>{(rows ? rows.find(row=>row.id===h.id)?.rates[0] : blind[rateKey(h.id)]) || 'Возврат'}</td><td>{rows ? rows.find(row=>row.id===h.id)?.rates[1] ?? 0 : trips[rateKey(h.id)]}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </details>;
}

function Trainer({rows,account}:Props & {account:string}) {
  const formId=useId();
  const checkedAt = useRef(0);
  const results=useTrainingStats(account,'ultimate.showdown','Ультимейт · вскрытие');
  const [entryField, setEntryField] = useState<string|null>(null);
  const entryTrigger = useRef<HTMLButtonElement|null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [adaptiveHistory, setAdaptiveHistory] = useState<AdaptiveSample[]>(() => loadAdaptive(account));
  const [round, setRound] = useState<AdaptiveDeal>(() => dealAdaptive('easy', loadAdaptive(account), Math.random, rows));
  const [answers, setAnswers] = useState<Record<string,string>>({});
  const [checked, setChecked] = useState(false);
  const [stats, setStats] = useState({ total:0, correct:0 });
  const [chipsMode, setChipsMode] = useState(false);
  const [payoutMode, setPayoutMode] = useState<'profit'|'total'>('profit');
  const [chipField, setChipField] = useState<string|null>(null);
  const [stacks, setStacks] = useState<Record<string,Stack>>({});
  const { player, dealer, qualifies, result, lines } = solution(round,rows);
  const weakRows = weaknessSummary(adaptiveHistory);
  const expectedAmount = (l: typeof lines[number]) => payoutMode === 'profit' ? l.profit : l.total;
  const dealNext = (level: Difficulty, hist: AdaptiveSample[]) =>
    dealAdaptive(level, hist, Math.random, rows);
  function openEntry(name: string, trigger: HTMLButtonElement) {
    if (checked) return;
    entryTrigger.current = trigger;
    setEntryField(name);
    if (chipsMode) setChipField(name);
  }
  function enterDigit(key: string) {
    if (!entryField || checked) return;
    setAnswers(old => {
      const cur = old[entryField] ?? '';
      if (key === 'clear') return { ...old, [entryField]: '' };
      if (key === 'delete') return { ...old, [entryField]: cur.slice(0, -1) };
      if (key === '.' && (cur.includes('.') || cur.includes(','))) return old;
      return { ...old, [entryField]: (cur + key).slice(0, 10) };
    });
  }
  const hands = HANDS.map(h => [h.id, h.ru + ' · ' + h.en]);
  const questions = [
    { label:'Рука дилера', expected:dealer.hand, options:hands },
    { label:'Рука игрока', expected:player.hand, options:hands },
    { label:'Кто выиграл?', expected:result, options:Object.entries(outcomes) },
  ];
  const correct = questions.every(q => answers[q.label] === q.expected)
    && lines.every(l => amountOf(answers[l.name]) === expectedAmount(l));
  const update = (name:string, value:string) => setAnswers(old => ({...old, [name]:value}));
  function changeDifficulty(next: Difficulty) {
    setDifficulty(next);
    setRound(dealNext(next, adaptiveHistory));
    setAnswers({});
    setStacks({});
    setChipField(null);
    setEntryField(null);
    setChecked(false);
    results.restart();
  }
  function toggleChips(enabled: boolean) {
    setChipsMode(enabled);
    setChipField(null);
    if (!enabled) return;
    const nextAnswers = {...answers};
    const nextStacks: Record<string,Stack> = {};
    for (const line of lines) {
      const amount = amountOf(answers[line.name]);
      const stack = splitAmount(amount);
      if (!Number.isFinite(amount) || summary(stack).dollars !== amount) {
        nextAnswers[line.name] = '';
        nextStacks[line.name] = {};
      } else {
        nextStacks[line.name] = stack;
      }
    }
    setAnswers(nextAnswers);
    setStacks(nextStacks);
  }
  function next(repeat:boolean) {
    if (Date.now() - checkedAt.current < 250) return;
    results.restart();
    if (!repeat) setRound(dealNext(difficulty, adaptiveHistory));
    setStacks({});
    setChipField(null);
    setEntryField(null);
    setChecked(false);
    setAnswers({});
  }
  function clearAdaptive() {
    setAdaptiveHistory([]);
    saveAdaptive(account, []);
  }
  const activeEntryLine = lines.find(l => l.name === entryField);
  const activeEntryIndex = lines.findIndex(l => l.name === entryField);
  const nextEntryLine = activeEntryIndex >= 0 && activeEntryIndex < lines.length - 1 ? lines[activeEntryIndex + 1] : null;
  const dialogBoard = <div className={m.pickerBoard+' '+css.dialogBoard}>
    <div className={css.dialogCards}>
      <div><small>Игрок</small><Cards cards={round.player}/></div>
      <div><small>Дилер</small><Cards cards={round.dealer}/></div>
    </div>
    <Cards cards={round.board}/>
  </div>;
  const entryDialog = <Dialog.Root open={entryField !== null} onOpenChange={open => { if (!open) setEntryField(null); }}>
    <Dialog.Portal>
      <Dialog.Overlay className={m.pickerOverlay}/>
      <Dialog.Content className={m.pickerDialog+' '+m.numberDialog} onCloseAutoFocus={event => { event.preventDefault(); entryTrigger.current?.focus({ preventScroll: true }); }}>
        <div className={m.pickerHeader}>
          <Dialog.Title>{payoutMode === 'profit' ? 'Чистый выигрыш' : 'Выплата с возвратом'}</Dialog.Title>
          <Dialog.Close asChild>
            <button type="button" className={m.iconButton} aria-label="Закрыть панель"><X size={20}/></button>
          </Dialog.Close>
        </div>
        <Dialog.Description className={m.visuallyHidden}>
          {chipsMode ? 'Нажимайте на фишки, чтобы добавить или убрать сумму.' : 'Введите сумму с экранной клавиатуры.'}
        </Dialog.Description>
        {dialogBoard}
        <div className={m.entryFields}>
          {lines.map(l => <button
            key={l.name}
            type="button"
            aria-pressed={entryField === l.name}
            onClick={() => { setEntryField(l.name); if (chipsMode) setChipField(l.name); }}>
            <small>{l.name} · ставка {l.stake}</small>
            <strong>{answers[l.name] || '0'} <span>{chipsMode ? '$' : 'фишек'}</span></strong>
          </button>)}
        </div>
        {chipsMode && activeEntryLine
          ? <ProfitChips locale="ru" stack={stacks[activeEntryLine.name] ?? {}} onChange={stack => {
              setStacks(old => ({ ...old, [activeEntryLine.name]: stack }));
              setAnswers(old => ({ ...old, [activeEntryLine.name]: String(summary(stack).dollars) }));
            }}/>
          : <div className={m.numberKeys}>
              {['1','2','3','4','5','6','7','8','9','clear','0','delete'].map(key =>
                <button
                  key={key}
                  type="button"
                  aria-label={key === 'delete' ? 'Удалить цифру' : key === 'clear' ? 'Очистить поле' : key}
                  onClick={() => enterDigit(key)}>
                  {key === 'delete' ? <Delete size={22}/> : key === 'clear' ? 'C' : key}
                </button>)}
            </div>}
        <div className={m.entryActions}>
          {nextEntryLine && <button
            type="button"
            className={m.secondary}
            onClick={() => { setEntryField(nextEntryLine.name); if (chipsMode) setChipField(nextEntryLine.name); }}>
            {nextEntryLine.name} →
          </button>}
          <Dialog.Close asChild>
            <button type="button" className={s.primary}>Готово</button>
          </Dialog.Close>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
  const actionsContent = checked ? <>
    <button key="next" type="button" className={s.primary} onClick={() => next(false)}>Следующая раздача</button>
    <button key="repeat" type="button" className={r.secondary} onClick={() => next(true)}>Повторить раздачу</button>
  </> : <button key="check" className={s.primary} type="submit" form={formId}>Проверить</button>;
  return <form id={formId} className={css.practice} onSubmit={e => {
    e.preventDefault();
    if (checked) return;
    checkedAt.current = Date.now();
    const errorNames = [
      ...questions.filter(q=>answers[q.label]!==q.expected).map(q=>q.label),
      ...lines.filter(l=>amountOf(answers[l.name])!==expectedAmount(l)).map(l=>l.name),
    ];
    results.record(handName(player.hand).ru+' · '+(result==='win'?outcomes.win:result==='lose'?outcomes.lose:outcomes.tie), errorNames);
    const sample: AdaptiveSample = {
      date: Date.now(),
      ante: round.ante,
      play: round.play,
      trips: round.side,
      playerHand: player.hand,
      dealerHand: dealer.hand,
      result: result as 'win' | 'tie' | 'lose',
      qualifies,
      errors: errorNames,
    };
    const nextHistory = [sample, ...adaptiveHistory].slice(0, 120);
    setAdaptiveHistory(nextHistory);
    saveAdaptive(account, nextHistory);
    setStats({ total:stats.total+1, correct:stats.correct+Number(correct) });
    setChecked(true);
  }}>
    <div className={css.extraBlock}>{results.panel}</div>
    <div className={r.lessonTop+' '+css.extraBlock}><span>Вскрытие · раздача {stats.total + Number(!checked)}</span>
      <span>Без ошибок за сессию {stats.correct}/{stats.total}</span></div>
    <div className={css.settings+' '+css.extraBlock}>
      <label className={css.difficulty}>Сложность
        <select value={difficulty} onChange={e=>changeDifficulty(e.target.value as Difficulty)}>
          {(Object.keys(STAKE_RANGES) as Difficulty[]).map(level=><option key={level} value={level}>
            {difficultyNames[level]} · Ante {STAKE_RANGES[level].ante.join('–')} · Trips {STAKE_RANGES[level].trips.join('–')}
          </option>)}
        </select>
      </label>
      <label className={css.chipsToggle}>
        <input type="checkbox" checked={chipsMode} disabled={checked} onChange={e=>toggleChips(e.target.checked)}/>
        Оплата фишками
      </label>
    </div>
    <div className={css.felt}>
      <div className={css.playerSeat}>
        <span className={css.seatLabel}>ИГРОК · НАПРОТИВ</span>
        <Cards cards={round.player} className={css.tableCards}/>
      </div>
      <div className={css.community}>
        <span className={css.seatLabel}>ОБЩИЕ КАРТЫ</span>
        <Cards cards={round.board} className={css.tableCards}/>
      </div>
      <div className={css.dealerSeat}>
        <span className={css.seatLabel}>ДИЛЕР · ВЫ</span>
        <Cards cards={round.dealer} className={css.tableCards}/>
        <div className={css.wagers}>
          <span>ANTE <b>{round.ante}</b></span>
          <span>PLAY <b>{round.play}</b></span>
          <span>TRIPS <b>{round.side || '—'}</b></span>
        </div>
      </div>
    </div>
    <fieldset disabled={checked} className={r.panel}>
      {questions.map(({label,expected,options}) => {
        const selected = options.find(([id]) => id === answers[label]);
        const isCorrect = answers[label] === expected;
        return <div className={css.selectRow} key={label}>
          <span className={m.fieldLabel}>{label}</span>
          <Dialog.Root>
            <Dialog.Trigger asChild>
              <button
                type="button"
                className={m.comboTrigger}
                data-correct={checked ? isCorrect : undefined}
                disabled={checked}
                aria-label={`${label}: ${selected?.[1] ?? 'Выберите ответ'}`}>
                <span data-placeholder={!selected}>{selected?.[1] ?? (checked ? 'Нет ответа' : 'Выберите ответ')}</span>
                <ChevronDown size={16} aria-hidden="true"/>
              </button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className={m.pickerOverlay}/>
              <Dialog.Content className={m.pickerDialog}>
                <div className={m.pickerHeader}>
                  <Dialog.Title>{label}</Dialog.Title>
                  <Dialog.Close asChild>
                    <button type="button" className={m.iconButton} aria-label="Закрыть список"><X size={20}/></button>
                  </Dialog.Close>
                </div>
                <Dialog.Description className={m.pickerHint}>Выберите подходящий вариант</Dialog.Description>
                {dialogBoard}
                <div className={m.choiceList}>
                  {options.map(([id,name]) => <Dialog.Close asChild key={id}>
                    <button
                      type="button"
                      className={m.choice}
                      aria-pressed={answers[label] === id}
                      onClick={() => update(label, id)}>
                      <span><strong>{name}</strong></span>
                      {answers[label] === id && <Check size={18} aria-hidden="true"/>}
                    </button>
                  </Dialog.Close>)}
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          {checked && !isCorrect && <small className={s.wrong}>Верно — {options.find(o => o[0] === expected)?.[1]}</small>}
        </div>;
      })}
      <div className={css.payoutHead}>
        <h2>Сколько выплатить игроку?</h2>
        <div className={css.modeSwitch} role="group" aria-label="Режим ввода выплаты">
          <button type="button" aria-pressed={payoutMode==='profit'} onClick={()=>setPayoutMode('profit')}>
            Чистый выигрыш
          </button>
          <button type="button" aria-pressed={payoutMode==='total'} onClick={()=>setPayoutMode('total')}>
            С возвратом ставки
          </button>
        </div>
      </div>
      <p className={css.payoutHint}>
        {payoutMode === 'profit'
          ? 'Укажите только чистый выигрыш (без возврата ставки). Если ставка проиграла или возвращается — введите 0.'
          : 'Укажите выплату вместе с возвращаемой ставкой. Если ставка проиграла, введите 0.'}
      </p>
      <div className={css.fields} data-chips={chipsMode}>
       {lines.map(l => {
        const exp = expectedAmount(l);
        return <label key={l.name}>{l.name} · ставка {l.stake}
        {chipsMode
          ? <button type="button" className={css.chipField} aria-pressed={chipField===l.name || entryField===l.name} onClick={e => openEntry(l.name, e.currentTarget)}>
              {answers[l.name] || '0'} фишек
            </button>
          : <div className={css.fieldWrap}>
              <input inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" maxLength={12}
                placeholder="0" value={answers[l.name] ?? ''} onChange={e => update(l.name,e.target.value)}/>
              <button type="button" className={css.fieldTap} disabled={checked} data-empty={!answers[l.name]} onClick={e => openEntry(l.name, e.currentTarget)}>
                {answers[l.name] || '0'}
              </button>
            </div>}
        {checked && <small className={amountOf(answers[l.name]) === exp ? '' : s.wrong}>
          {l.rate < 0
            ? 'Проигрыш · 0'
            : l.rate === 0
              ? (payoutMode === 'profit' ? 'Возврат · 0 (ставка остаётся)' : `Возврат · ${l.total}`)
              : (payoutMode === 'profit'
                ? `${l.stake} × ${l.rate} = ${l.profit} (с возвратом ${l.total})`
                : `${l.stake} + ${l.stake} × ${l.rate} = ${l.total}`)}
        </small>}
       </label>;
       })}
      </div>
      {entryDialog}
    </fieldset>
    {checked &&
      <section className={r.panel} role="status">
        <h2>
          {correct ? 'Всё верно' : 'Есть ошибки'} · Выигрыш {lines.reduce((sum,l) => sum+l.profit,0)} (с возвратом {lines.reduce((sum,l) => sum+l.total,0)})
        </h2>
        {round.focus && <p className={css.focusNote}>Фокус раздачи: {FOCUS_LABELS[round.focus]}</p>}
        <p>Дилер · {handName(dealer.hand).ru} · {qualifies ? 'есть игра' : 'нет игры'}</p>
        <Cards cards={dealer.best}/>
        <p>Игрок · {handName(player.hand).ru}</p><Cards cards={player.best}/>
      </section>}
    {weakRows.length > 0 && <details className={r.panel+' '+css.guide+' '+css.extraBlock}>
      <summary>Слабые места · {weakRows.length}</summary>
      <p className={css.payoutHint}>Умный подбор чаще даёт ситуации и суммы ставок с такими ошибками (70% прицельно, 30% случайно).</p>
      <ul className={css.weakList}>
        {weakRows.map(w => <li key={w.focus}>
          <span>{w.label}</span>
          <strong>{w.errors} ош. / {w.total}</strong>
        </li>)}
      </ul>
      <button type="button" className={r.secondary} onClick={clearAdaptive}>Сбросить профиль ошибок</button>
    </details>}
    <Guide rows={rows}/>
    <TrainingActions>{actionsContent}</TrainingActions>
  </form>;
}

export function UltimatePokerPage({rows}:Props) {
  const { user } = useAuth();
  const [tab, setTab] = useState<'showdown' | 'rates'>('showdown');
  return <section className={s.page+' '+r.page}>
    <header className={s.header+' '+css.practiceHeader}>
      <div className={s.eyebrow}><Spade size={15}/> DEALER PRACTICE / ULTIMATE TEXAS HOLD’EM</div>
      <h1>Ультимейт покер · дилер</h1>
      <p>Сравните руки и рассчитайте ставки в учебных фишках.</p>
    </header>
    <div className={css.modeTabs} role="tablist" aria-label="Режим тренировки">
      <button type="button" role="tab" aria-selected={tab === 'showdown'} onClick={() => setTab('showdown')}>
        Вскрытие
      </button>
      <button type="button" role="tab" aria-selected={tab === 'rates'} onClick={() => setTab('rates')}>
        Blind / Trips
      </button>
    </div>
    {tab === 'rates'
      ? <><RatesDrill rows={rows}/><Guide rows={rows}/></>
      : user ? <Trainer account={String(user.id)} rows={rows} key={user.id}/> : 'Загрузка тренировки…'}
  </section>;
}
