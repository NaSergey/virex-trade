import { useRef, useState } from 'react';
import { CHIP_VALUES } from '../russian-poker/simulator-model';
import s from './chips.module.css';

function deal() {
  const pool = [...CHIP_VALUES];
  const size = 2 + Math.floor(Math.random() * 3);
  return Array.from({ length: size }, () => ({
    value: pool.splice(Math.floor(Math.random() * pool.length), 1)[0],
    count: 1 + Math.floor(Math.random() * 10),
  })).sort((a,b) => b.value - a.value);
}

export function ChipPractice() {
  const [groups, setGroups] = useState(deal);
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const total = groups.reduce((sum, group) => sum + group.value * group.count, 0);
  return <section className={s.practice}>
    <h1>Сколько всего на столе?</h1>
    <div className={s.felt}>
      {groups.map(({value,count}) => <div className={s.group} key={value}>
        {Array.from({length:count}, (_, i) =>
          <span key={i} data-value={value} className={s.chip}>{value}</span>)}
      </div>)}
    </div>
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
