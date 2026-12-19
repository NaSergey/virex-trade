'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiJson } from '@/shared/api/http';
import s from './dealer-report.module.css';

type Visit = {
  visitor: string;
  started: string;
  seen: string;
  seconds: number;
  holdem: number;
  holdemOk: number;
  russian: number;
  russianOk: number;
};
const stamp = (iso: string) => new Date(iso).toLocaleString('ru-RU');
const duration = (n: number) => Math.floor(n / 60) + ' мин ' + (n % 60) + ' с';
const score = (ok: number, n: number) =>
  n ? ok + ' / ' + n + ' (' + Math.round((ok * 100) / n) + '%)' : '—';
function totals(rows: Visit[]) {
  const sum = (
    key: 'seconds' | 'holdem' | 'holdemOk' | 'russian' | 'russianOk',
  ) => rows.reduce((n, r) => n + r[key], 0);
  return {
    time: duration(sum('seconds')),
    holdem: score(sum('holdemOk'), sum('holdem')),
    russian: score(sum('russianOk'), sum('russian')),
  };
}
export function DealerReport({ days, standalone=false }: { days: number; standalone?:boolean }) {
  const [open, setOpen] = useState(false);
  if(standalone)return <section className={s.box}><Report key={days} days={days}/></section>;
  return (
    <details className={s.box} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>♠ Poker Dealer · Посещения за {days} дн.</summary>
      {open && <Report key={days} days={days} />}
    </details>
  );
}
function Report({ days }: { days: number }) {
  const client = useQueryClient();
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  async function change(id:string, action:'grant'|'clear') {
    const label = '#'+id.slice(0,8);
    if (action==='clear' && !confirm('Удалить все посещения и результаты '+label+' на сервере за всё время? Доступ к фишкам сохранится. Отменить удаление нельзя.')) return;
    setBusy(true);
    setMessage('');
    try {
      const url = '/api/admin/analytics/dealer-visits/'+id;
      if (action==='clear') await apiJson(url,{method:'DELETE'});
      else await apiJson(url+'/chips',{method:'POST'});
      await client.invalidateQueries({queryKey:['admin','dealer-visits']});
      setMessage(label+' · '+(action==='clear'?'История удалена':'Доступ к фишкам выдан'));
    } catch { setMessage('Не удалось изменить данные. Обновите отчёт и повторите попытку.'); }
    finally { setBusy(false); }
  }
  const [limit, setLimit] = useState(25);
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['admin', 'dealer-visits', days],
    queryFn: () =>
      apiJson<{ rows: Visit[]; limited: boolean; chips?: string[] }>(
        '/api/admin/analytics/dealer-visits?days=' + days,
      ),
    refetchInterval: 60000,
  });
  if (error)
    return (
      <button onClick={() => void refetch()}>
        Ошибка загрузки · Повторить
      </button>
    );
  if (!data) return <p>Загрузка…</p>;
  const groups = new Map<string, Visit[]>(),
    hours = Array<number>(24).fill(0);
  for (const r of data.rows) {
    const list = groups.get(r.visitor) ?? [];
    list.push(r);
    groups.set(r.visitor, list);
    hours[new Date(r.started).getHours()]++;
  }
  const entries = Array.from(groups),
    total = totals(data.rows);
  return (
    <>
      <button disabled={isFetching} onClick={() => void refetch()}>
        Обновить
      </button>
      <p>
        Визит — открытие страницы или возврат после 30 минут
        отсутствия. Время — видимость вкладки, включая простой. Часовой пояс —{' '}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}.
      </p>
      <div role="status">{message}</div>
      {data.limited && (
        <strong>
          Показатели рассчитаны только по последним 10 000 визитов.
        </strong>
      )}
      {!entries.length ? (
        <p>За период нет зарегистрированных посещений.</p>
      ) : (
        <>
          <div className={s.cards}>
            {[
              ['Визиты', data.rows.length],
              ['Браузеры', groups.size],
              [
                'Заходили повторно',
                entries.filter(([, v]) => v.length > 1).length,
              ],
              ['Время на странице', total.time],
              ['Холдем · верно', total.holdem],
              ['Русский · верно', total.russian],
            ].map(([label, value]) => (
              <div key={label}>
                {label}
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <h4>Начало визитов по часам</h4>
          <div className={s.hours}>
            {hours.map((n, i) => (
              <div key={i}>
                {n || '–'}
                <i
                  style={{ height: Math.round((52 * n) / Math.max(...hours)) }}
                />
                {String(i).padStart(2, '0')}
              </div>
            ))}
          </div>
          <h4>История по браузерам</h4>
          <p>
            Код меняется при очистке данных. Один человек может пользоваться
            несколькими браузерами. Результаты — безошибочные раздачи / всего.
          </p>
          {entries.slice(0, limit).map(([id, visits]) => {
            const t = totals(visits);
            const allowed = data.chips?.includes(id) ?? false;
            return (
              <details key={id}>
                <summary>
                  #{id.slice(0, 8)} · {visits.length} виз. · {t.time} ·
                  последний вход {stamp(visits[0].started)}{allowed && ' · Фишки доступны'}
                </summary>
                <p>
                  Первый вход за период{' '}
                  {stamp(visits[visits.length - 1].started)} · Холдем {t.holdem}{' '}
                  · Русский {t.russian}
                </p>
                <div className={s.actions}>
                  {!allowed && <button disabled={busy} onClick={()=>void change(id,'grant')}>Дать доступ к фишкам</button>}
                  <button disabled={busy} onClick={()=>void change(id,'clear')}>Удалить статистику за всё время</button>
                </div>
                <div className={s.scroll}>
                  <table>
                    <thead>
                      <tr>
                        {[
                          'Вход',
                          'Последний сигнал',
                          'На странице',
                          'Холдем',
                          'Русский',
                        ].map((x) => (
                          <th key={x}>{x}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visits.map((v, i) => (
                        <tr key={v.started + i}>
                          <td>{stamp(v.started)}</td>
                          <td>{stamp(v.seen)}</td>
                          <td>{duration(v.seconds)}</td>
                          <td>{score(v.holdemOk, v.holdem)}</td>
                          <td>{score(v.russianOk, v.russian)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            );
          })}
          {entries.length > limit && (
            <button onClick={() => setLimit(limit + 25)}>Показать ещё</button>
          )}
        </>
      )}
    </>
  );
}
