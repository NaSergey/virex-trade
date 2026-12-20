'use client';

import { useTrainingStats } from '../poker-hub/useTrainingStats';
import { TrainingActions } from '../poker-dealer/TrainingActions';
import { useId, useState } from 'react';
import { Spade } from 'lucide-react';
import { useAuth } from '@/features/auth';
import rules from '../dealer/practice/rules.js';
import { HANDS, handName } from '../poker-dealer/model';
import { deal, outcomes, rateKey, solution } from './model';
import s from '../poker-dealer/poker-dealer.module.css';
import r from '../russian-poker/russian-poker.module.css';
import m from '../russian-poker/multiplier.module.css';
import css from './table.module.css';

const suits: Record<string,string> = { s:'♠', h:'♥', d:'♦', c:'♣' };
export function Cards({ cards }: { cards: string[] }) {
  return <div className={m.cards}>{cards.map(c =>
    <span key={c} className={m.card} data-red={'hd'.includes(c[1])}>
      <b>{c[0] === 'T' ? '10' : c[0]}</b>{suits[c[1]]}
    </span>)}</div>;
}

type Props = { rows?: {id:string;rates:number[]}[] };
function Guide({rows}:Props) {
  const blind: Record<string, number> = rules.blind;
  const trips: Record<string, number> = rules.trips;
  return <details className={r.panel}>
    <summary>Правила и коэффициенты</summary>
    <p>Выберите лучшие пять карт из семи. Если у дилера нет хотя бы пары, Ante возвращается. Иначе Ante, как и Play, оплачивается 1 к 1 при победе игрока и забирается при проигрыше.</p>
    {rows ? <p>При победе Blind с нулевым коэффициентом возвращается. Trips с нулевым коэффициентом проигрывает. При ничьей основные ставки возвращаются. Trips считается отдельно.</p> : <p>Blind при победе оплачивается от стрита, с более слабой рукой возвращается. При проигрыше Blind забирается. При ничьей все три основные ставки возвращаются. Trips рассчитывается независимо от исхода и проигрывает ниже тройки.</p>}
    <table><thead><tr><th>Рука игрока</th><th>Blind</th><th>Trips</th></tr></thead>
      <tbody>{HANDS.slice(rows ? 0 : 3).reverse().map(h => <tr key={h.id}>
        <td>{h.ru}</td><td>{(rows ? rows.find(row=>row.id===h.id)?.rates[0] : blind[rateKey(h.id)]) || 'Возврат'}</td><td>{rows ? rows.find(row=>row.id===h.id)?.rates[1] ?? 0 : trips[rateKey(h.id)]}</td>
      </tr>)}</tbody>
    </table>
  </details>;
}

function Trainer({rows,account}:Props & {account:string}) {
  const formId=useId();
  const results=useTrainingStats(account,'ultimate.showdown','Ультимейт · вскрытие');
  const [round, setRound] = useState(deal);
  const [answers, setAnswers] = useState<Record<string,string>>({});
  const [checked, setChecked] = useState(false);
  const [stats, setStats] = useState({ total:0, correct:0 });
  const { player, dealer, qualifies, result, lines } = solution(round,rows);
  const hands = HANDS.map(h => [h.id, h.ru + ' · ' + h.en]);
  const questions = [
    { label:'Рука дилера', expected:dealer.hand, options:hands },
    { label:'Рука игрока', expected:player.hand, options:hands },
    { label:'Кто выиграл?', expected:result, options:Object.entries(outcomes) },
  ];
  const correct = questions.every(q => answers[q.label] === q.expected)
    && lines.every(l => Number(answers[l.name]?.replace(',','.')) === l.total);
  const update = (name:string, value:string) => setAnswers(old => ({...old, [name]:value}));
  function next(repeat:boolean) {
    results.restart();
    if (!repeat) setRound(deal());
    setChecked(false);
    setAnswers({});
  }
  return <form id={formId} className={css.practice} onSubmit={e => {
    e.preventDefault();
    if (checked) return;
    results.record(handName(player.hand).ru+' · '+(result==='win'?outcomes.win:result==='lose'?outcomes.lose:outcomes.tie),[
      ...questions.filter(q=>answers[q.label]!==q.expected).map(q=>q.label),
      ...lines.filter(l=>Number(answers[l.name]?.replace(',','.'))!==l.total).map(l=>l.name),
    ]);
    setStats({ total:stats.total+1, correct:stats.correct+Number(correct) });
    setChecked(true);
  }}>
    {results.panel}
    <div className={r.lessonTop}><span>Вскрытие · раздача {stats.total + Number(!checked)}</span>
      <span>Без ошибок за сессию {stats.correct}/{stats.total}</span></div>
    <div className={css.felt}>
      <div className={css.holes}>
        <div>Дилер<Cards cards={round.dealer}/></div>
        <div>Игрок<Cards cards={round.player}/></div>
      </div>
      Общие карты<Cards cards={round.board}/>
    </div>
    <fieldset disabled={checked} className={r.panel}>
      {questions.map(({label,expected,options}) =>
        <label key={label}>{label}
          <select required value={answers[label] ?? ''} onChange={e => update(label,e.target.value)}>
            <option value="">Выберите ответ</option>
            {options.map(([id,name]) => <option value={id} key={id}>{name}</option>)}
          </select>
          {checked && answers[label] !== expected && <small className={s.wrong}>Верно — {options.find(o => o[0] === expected)?.[1]}</small>}
        </label>)}
      <h2>Сколько выдать игроку?</h2>
      <p>Укажите выплату вместе с возвращаемой ставкой. Если ставка проиграла, введите 0.</p>
      {lines.map(l => <label key={l.name}>{l.name} · {l.stake}
        <input inputMode="decimal" required pattern="[0-9]+([.,][0-9]{1,2})?" maxLength={12}
          value={answers[l.name] ?? ''} onChange={e => update(l.name,e.target.value)}/>
        {checked && <small className={Number(answers[l.name]?.replace(',','.')) === l.total ? '' : s.wrong}>
          {l.rate < 0 ? 'Проигрыш' : l.rate === 0 ? 'Возврат' : l.stake+' + '+l.stake+' × '+l.rate} = {l.total}
        </small>}
      </label>)}
    </fieldset>
    {checked &&
      <section className={r.panel} role="status">
        <h2>{correct ? 'Всё верно' : 'Есть ошибки'} · Выдать {lines.reduce((sum,l) => sum+l.total,0)}</h2>
        <p>Дилер · {handName(dealer.hand).ru} · {qualifies ? 'есть игра' : 'нет игры'}</p>
        <Cards cards={dealer.best}/>
        <p>Игрок · {handName(player.hand).ru}</p><Cards cards={player.best}/>
      </section>}
    <Guide rows={rows}/>
    <TrainingActions>
      {checked ? <>
        <button type="button" className={s.primary} onClick={() => next(false)}>Следующая раздача</button>
        <button type="button" className={r.secondary} onClick={() => next(true)}>Повторить раздачу</button>
      </> : <button className={s.primary} type="submit" form={formId}>Проверить</button>}
    </TrainingActions>
  </form>;
}

export function UltimatePokerPage({rows}:Props) {
  const { user } = useAuth();
  return <section className={s.page+' '+r.page}>
    <header className={s.header}>
      <div className={s.eyebrow}><Spade size={15}/> DEALER PRACTICE / ULTIMATE TEXAS HOLD’EM</div>
      <h1>Ультимейт покер · дилер</h1>
      <p>Сравните руки и рассчитайте ставки в учебных фишках.</p>
    </header>
    {user ? <Trainer account={String(user.id)} rows={rows} key={user.id}/> : 'Загрузка тренировки…'}
  </section>;
}
