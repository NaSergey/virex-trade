'use client';

import { useState } from 'react';
import { ChartNoAxesColumnIncreasing, ChevronDown } from 'lucide-react';
import { HANDS, handName } from './model';
import { formatDuration, HISTORY_LIMIT, isPerfect, percent, summarizeHistory, type Accuracy, type RoundRecord } from './stats';
import s from './poker-dealer.module.css';

type Period = 'all' | 'today' | 'recent';
const rate = (m: Accuracy) => percent(m) === null ? '—' : percent(m) + '%';
const dateLabel = (date: number) => new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
}).format(date);

function Metric({ label, value, detail }: { label: string; value: string | number; detail?: string }) {
  return <div className={s.statMetric}><small>{label}</small><strong>{value}</strong>{detail && <small>{detail}</small>}</div>;
}

function AccuracyRow({ label, value }: { label: string; value: Accuracy }) {
  const accuracy = percent(value);
  return <div className={s.statAccuracyRow}>
    <span>{label}</span><strong>{rate(value)}</strong>
    <span className={s.statMeter} aria-hidden="true"><i style={{ width: (accuracy ?? 0) + '%' }}/></span>
    <small>{value.total ? value.correct + '/' + value.total : 'Нет попыток'}</small>
  </div>;
}

export function PokerStats({ history, storageWarning }: { history: RoundRecord[]; storageWarning: boolean }) {
  const [period, setPeriod] = useState<Period>('all');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const selected = period === 'recent' ? history.slice(0, 20) : period === 'today'
    ? history.filter(row => row.date >= today.getTime()) : history;
  const stats = summarizeHistory(selected);
  const weakest = [...stats.categories].filter(c => c.total > c.correct)
    .sort((a, b) => (b.total - b.correct) - (a.total - a.correct))[0];
  const confusion = stats.confusions[0];
  const periods: { value: Period; label: string }[] = [
    { value: 'all', label: 'Всё время' }, { value: 'today', label: 'Сегодня' }, { value: 'recent', label: 'Последние 20' },
  ];

  return <details className={s.statistics}>
    <summary><ChartNoAxesColumnIncreasing size={17}/> Статистика <span className={s.statSummary}>{history.length ? history.length + ' раздач' : 'Нет раздач'}</span><ChevronDown className={s.chevron} size={15}/></summary>
    <div className={s.statsContent}>
      <div className={s.statPeriods} aria-label="Период статистики">
        {periods.map(option => <button type="button" key={option.value} aria-pressed={period === option.value}
          onClick={() => setPeriod(option.value)}>{option.label}</button>)}
      </div>
      {storageWarning && <p className={s.wrong}>Не удалось сохранить историю в браузере. Результаты доступны до закрытия страницы.</p>}
      {!selected.length ? <p className={s.muted}>Здесь появится статистика после проверки первой раздачи за выбранный период.</p> : <>
        <div className={s.statGrid}>
          <Metric label="Раздачи" value={stats.rounds.total}/>
          <Metric label="Без ошибок" value={rate(stats.rounds)} detail={stats.rounds.correct + '/' + stats.rounds.total}/>
          <Metric label="Текущая серия" value={stats.streak} detail={'Лучшая: ' + stats.bestStreak}/>
          <Metric label="Типичное время" value={formatDuration(stats.medianMs)} detail="От начала до проверки"/>
        </div>
        <section className={s.statSection}>
          <h3>Точность по навыкам</h3>
          <AccuracyRow label="Комбинации" value={stats.hands}/>
          <AccuracyRow label="Победители банков" value={stats.pots}/>
          <AccuracyRow label="Общий банк" value={stats.bank}/>
          <AccuracyRow label="Основной банк" value={stats.main}/>
          <AccuracyRow label="Побочные банки" value={stats.side}/>
          <AccuracyRow label="Разделение банка" value={stats.split}/>
          <div className={s.statPair}>
            <Metric label="Лишние победители" value={stats.extra}/>
            <Metric label="Пропущенные победители" value={stats.missed}/>
          </div>
        </section>
        <section className={s.statSection}>
          <h3>Что повторить</h3>
          {weakest ? <p>Больше всего ошибок: <strong>{handName(weakest.id).en}</strong> ({weakest.total - weakest.correct} из {weakest.total}).</p> : <p className={s.muted}>Ошибок в комбинациях за этот период нет.</p>}
          {confusion && <p>Часто путаешь <strong>{handName(confusion.actual).en}</strong> с <strong>{handName(confusion.selected).en}</strong> ({confusion.count}).</p>}
          {stats.bank.total > stats.bank.correct && <p>Подсчёт банка: {stats.bank.total - stats.bank.correct} ошибок — повтори устное сложение ставок.</p>}
          {stats.pots.total > stats.pots.correct && <p>Выбор победителей: проверь сравнение пар, кикеров и право на побочный банк.</p>}
          {HANDS.map(hand => <AccuracyRow key={hand.id} label={hand.en} value={stats.categories.find(c => c.id === hand.id)!}/>)}
        </section>
        <section className={s.statSection}>
          <h3>Прогресс</h3>
          <div className={s.statPair}>
            <Metric label="Обычные раздачи без ошибок" value={rate(stats.normalRounds)} detail={stats.normalRounds.correct + '/' + stats.normalRounds.total}/>
            <Metric label="All-in без ошибок" value={rate(stats.sideRounds)} detail={stats.sideRounds.correct + '/' + stats.sideRounds.total}/>
          </div>
          <p className={s.muted}>{stats.progress === null ? 'Для сравнения прогресса нужно 20 раздач.' : 'Доля раздач без ошибок: последние 10 против предыдущих 10 — ' + (stats.progress > 0 ? '+' : '') + stats.progress + ' п. п.'}</p>
          <div className={s.statTimeline} aria-label="Последние раздачи, от старых к новым">
            {selected.slice(0, 20).reverse().map(row => <span key={row.id} data-perfect={isPerfect(row)} title={dateLabel(row.date) + ': ' + (isPerfect(row) ? 'Без ошибок' : 'Ошибка')} aria-label={isPerfect(row) ? 'Без ошибок' : 'Ошибка'} />)}
          </div>
          <p className={s.muted}>Зелёный — без ошибок, красный — есть ошибки. Новые справа.</p>
        </section>
        <section className={s.statSection}>
          <h3>Последние раздачи</h3>
          {selected.slice(0, 10).map(row => <div className={s.statHistoryRow} key={row.id}>
            <div><strong>{dateLabel(row.date)}</strong><small>{row.hands.length} игроков · {row.pots.length > 1 ? 'All-in' : 'Обычная'} · {formatDuration(row.durationMs)}</small></div>
            <div><strong className={isPerfect(row) ? s.wonText : s.wrong}>{isPerfect(row) ? 'Без ошибок' : 'Ошибка'}</strong>
              <small>Карты {row.hands.filter(h => h.actual === h.selected).length}/{row.hands.length} · Победители {row.pots.filter(p => p.correct).length}/{row.pots.length} · Банк {row.bankCorrect ? '✓' : '✗'}</small></div>
          </div>)}
        </section>
      </>}
      <p className={s.muted}>История хранится в этом браузере (до {HISTORY_LIMIT} проверенных раздач). Незавершённые раздачи не учитываются.</p>
    </div>
  </details>;
}
