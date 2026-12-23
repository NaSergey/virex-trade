'use client';

import { useId, useRef, useState } from 'react';
import { TrainingActions } from '../poker-dealer/TrainingActions';
import rules from '../dealer/practice/rules.js';
import { HANDS, type HandId } from '../poker-dealer/model';
import { rateKey } from './model';
import s from '../poker-dealer/poker-dealer.module.css';
import r from '../russian-poker/russian-poker.module.css';
import css from './table.module.css';

type Props = { rows?: { id: string; rates: number[] }[] };

const parseRate = (value: string) => {
  if (!value.trim()) return 0;
  const num = Number(value.replace(',', '.'));
  return Number.isFinite(num) ? num : NaN;
};

function expectedRates(handId: HandId, rows?: { id: string; rates: number[] }[]) {
  if (rows) {
    const row = rows.find((item) => item.id === handId);
    return {
      blind: row?.rates[0] ?? 0,
      trips: row?.rates[1] ?? 0,
    };
  }
  const key = rateKey(handId);
  return {
    blind: (rules.blind as Record<string, number>)[key] ?? 0,
    trips: (rules.trips as Record<string, number>)[key] ?? 0,
  };
}

function pickRandomHand(prevId?: HandId): typeof HANDS[number] {
  const pool = prevId ? HANDS.filter((h) => h.id !== prevId) : HANDS;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function RatesDrill({ rows }: Props) {
  const formId = useId();
  const checkedAt = useRef(0);
  const [hand, setHand] = useState<typeof HANDS[number]>(() => pickRandomHand());
  const [blindInput, setBlindInput] = useState('');
  const [tripsInput, setTripsInput] = useState('');
  const [checked, setChecked] = useState(false);
  const [stats, setStats] = useState({ total: 0, correct: 0 });

  const expected = expectedRates(hand.id, rows);
  const blindOk = parseRate(blindInput) === expected.blind;
  const tripsOk = parseRate(tripsInput) === expected.trips;
  const allOk = blindOk && tripsOk;

  function check() {
    if (checked) return;
    checkedAt.current = Date.now();
    setStats((old) => ({ total: old.total + 1, correct: old.correct + Number(allOk) }));
    setChecked(true);
  }

  function nextHand() {
    if (Date.now() - checkedAt.current < 250) return;
    setHand((prev) => pickRandomHand(prev.id));
    setBlindInput('');
    setTripsInput('');
    setChecked(false);
  }

  return (
    <form
      id={formId}
      className={css.practice}
      onSubmit={(e) => {
        e.preventDefault();
        if (!checked) check();
      }}
    >
      <div className={r.lessonTop + ' ' + css.extraBlock}>
        <span>Коэффициенты Blind / Trips · вопрос {stats.total + Number(!checked)}</span>
        <span>Верно {stats.correct}/{stats.total}</span>
      </div>

      <div className={css.rateCard}>
        <span className={css.seatLabel}>КОМБИНАЦИЯ ИГРОКА</span>
        <h2>{hand.ru}</h2>
        <p>{hand.en}</p>
      </div>

      <fieldset disabled={checked} className={r.panel}>
        <p className={css.payoutHint}>
          Введите коэффициент выплаты (на 1 фишку). Для Blind при возврате введите 0. Для Trips при проигрыше введите 0.
        </p>

        <div className={css.rateGrid}>
          <div className={css.rateField}>
            <div className={css.rateFieldHead}>
              <label htmlFor={`${formId}-blind`}>Blind</label>
              <button type="button" className={css.quickBtn} onClick={() => setBlindInput('0')}>
                Возврат (0)
              </button>
            </div>
            <input
              id={`${formId}-blind`}
              inputMode="decimal"
              placeholder="0"
              value={blindInput}
              onChange={(e) => setBlindInput(e.target.value)}
            />
            {checked && (
              <small className={blindOk ? css.goodText : s.wrong}>
                {blindOk ? 'Верно · ' : 'Ошибка · '}
                {expected.blind === 0 ? 'Возврат (0)' : `${expected.blind} к 1`}
              </small>
            )}
          </div>

          <div className={css.rateField}>
            <div className={css.rateFieldHead}>
              <label htmlFor={`${formId}-trips`}>Trips</label>
              <button type="button" className={css.quickBtn} onClick={() => setTripsInput('0')}>
                Нет выплаты (0)
              </button>
            </div>
            <input
              id={`${formId}-trips`}
              inputMode="decimal"
              placeholder="0"
              value={tripsInput}
              onChange={(e) => setTripsInput(e.target.value)}
            />
            {checked && (
              <small className={tripsOk ? css.goodText : s.wrong}>
                {tripsOk ? 'Верно · ' : 'Ошибка · '}
                {expected.trips === 0 ? 'Проигрыш (0)' : `${expected.trips} к 1`}
              </small>
            )}
          </div>
        </div>
      </fieldset>

      {checked && (
        <section className={r.panel} role="status">
          <h2>{allOk ? 'Верно' : 'Есть ошибки'} · {hand.ru}</h2>
          <p>
            Blind: <strong>{expected.blind === 0 ? 'Возврат' : `${expected.blind} : 1`}</strong>
            {' · '}
            Trips: <strong>{expected.trips === 0 ? 'Проигрыш' : `${expected.trips} : 1`}</strong>
          </p>
        </section>
      )}

      <TrainingActions>
        {checked ? (
          <button key="rate-next" type="button" className={s.primary} onClick={nextHand}>
            Следующая комбинация
          </button>
        ) : (
          <button key="rate-check" type="submit" form={formId} className={s.primary}>
            Проверить
          </button>
        )}
      </TrainingActions>
    </form>
  );
}
