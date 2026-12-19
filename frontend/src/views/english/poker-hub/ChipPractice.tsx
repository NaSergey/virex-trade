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
      {groups.map(({value,count}) => <svg key={value} className={s.stack} data-value={value}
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
      </svg>)}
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

