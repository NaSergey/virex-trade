'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Clock3, Target, X } from 'lucide-react';
import {
  advanceStage, gameName, isCorrectAnswer, loadProgress, makeQuestion, methodSummary, MODES, STAGES, summarize,
  weakestRates, weakestStakes, type Attempt, type MethodId, type Mode, type Progress, type Question, type Stage,
} from './model';
import styles from './mental-math.module.css';

const STORAGE_KEY = 'virex.english.mental-math.dealer.v1';
const EMPTY_PROGRESS: Progress = { attempts: [], stages: {} };

function formatted(value: number, decimals = 1) {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: decimals }).format(value);
}

export function MentalMathPage() {
  const [mode, setMode] = useState<Mode>('mixed');
  const [progress, setProgress] = useState<Progress>(EMPTY_PROGRESS);
  const progressRef = useRef(EMPTY_PROGRESS);
  const [storageWarning, setStorageWarning] = useState(false);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const loaded = loadProgress(localStorage.getItem(STORAGE_KEY));
      progressRef.current = loaded;
      setProgress(loaded);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function record(attempt: Attempt, stage: Stage) {
    const next = {
      attempts: [attempt, ...progressRef.current.attempts].slice(0, 5000),
      stages: { ...progressRef.current.stages, [attempt.mode]: stage },
    };
    progressRef.current = next;
    setProgress(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); }
    catch { setStorageWarning(true); }
  }

  const summary = summarize(progress.attempts);
  const modeStats = summarize(progress.attempts.filter(attempt => attempt.mode === mode));
  const stage = progress.stages[mode] ?? 0;
  const modeAttempts = progress.attempts.filter(attempt => attempt.mode === mode);
  const weak = weakestRates(modeAttempts);
  const weakStakes = weakestStakes(modeAttempts);
  const methods = methodSummary(modeAttempts);

  return (
    <section className={styles.page} aria-labelledby="mental-math-title">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>DEALER ACADEMY / PAYOUT MATH</p>
          <h1 id="mental-math-title">Быстрый счёт дилера</h1>
          <p>Считай реальные выплаты Русского и Ultimate Poker в уме — без калькулятора, как за игровым столом.</p>
        </div>
      </header>

      {active ? (
        <Drill
          key={mode}
          mode={mode}
          history={progress.attempts}
          initialStage={stage}
          onRecord={record}
          onExit={() => setActive(false)}
        />
      ) : (
        <>
          <section className={styles.setup} aria-label="Выбор тренировки">
            <div className={styles.modePanel}>
              <div className={styles.sectionHead}>
                <div><p className={styles.eyebrow}>ВЫБЕРИ СТОЛ</p><h2>Режим тренировки</h2></div>
                <span className={styles.modeCount}>05 РЕЖИМОВ</span>
              </div>
              <div className={styles.modes} role="group" aria-label="Режим тренировки">
                {(Object.keys(MODES) as Mode[]).map((id, index) => (
                  <button key={id} className={styles.mode} aria-pressed={mode === id} onClick={() => setMode(id)}>
                    <span className={styles.modeNum}>0{index + 1}</span>
                    <span className={styles.modeBody}>
                      <strong>{MODES[id].title}</strong>
                      <small>{MODES[id].description}</small>
                    </span>
                    {mode === id && <Check size={17} aria-hidden="true" />}
                  </button>
                ))}
              </div>
              <div className={styles.sourceNote}>
                <span className={styles.sourceMark}>i</span>
                <p><strong>Только реальные коэффициенты.</strong> BET / Otium и Blind / Trips берутся из таблиц тренажёров игр. Возврат исходной ставки в произведение не входит.</p>
              </div>
            </div>

            <aside className={styles.sidePanel}>
              <p className={styles.eyebrow}>ТЕКУЩИЙ УРОВЕНЬ</p>
              <div className={styles.stageDisplay}>
                <span className={styles.stageIndex}>0{stage + 1}</span>
                <div><strong>{STAGES[stage].title}</strong><small>{STAGES[stage].seconds} секунд на пример</small></div>
              </div>
              <div className={styles.stageTrack} aria-label={`Уровень ${stage + 1} из 3`}>
                {STAGES.map((item, index) => <span key={item.title} className={index <= stage ? styles.stageOn : ''} />)}
              </div>
              <p className={styles.progressHint}><Target size={16} /> {stage < 2
                ? 'Пять быстрых правильных ответов подряд — следующий уровень и меньше времени.'
                : 'Высший уровень: держи точность в четырёхсекундном темпе.'}</p>
              <button className={styles.primary} onClick={() => setActive(true)}>К столу <ArrowRight size={18} /></button>
              <div className={styles.modeRecord}>
                <span>Ваш результат · {MODES[mode].title}</span>
                <strong>{modeStats.accuracy}<small>%</small></strong>
                <small>{modeStats.total} заданий · {modeStats.errors} ошибок</small>
              </div>
            </aside>
          </section>

          <section className={styles.dashboard} aria-label="Статистика тренировки">
            <div className={styles.statsHead}>
              <div><p className={styles.eyebrow}>СЕССИИ В ЭТОМ БРАУЗЕРЕ</p><h2>Твоя форма</h2></div>
              <span className={styles.totalCount}>{summary.total.toLocaleString('ru-RU')} ответов</span>
            </div>
            <div className={styles.metrics}>
              <Metric label="Точность" value={`${summary.accuracy}%`} detail={`${summary.correct} верно`} />
              <Metric label="Среднее время" value={`${formatted(summary.average)}с`} detail="на ответ" />
              <Metric label="Лучшее время" value={summary.fastest === null ? '—' : `${formatted(summary.fastest, 2)}с`} detail="верный ответ" />
              <Metric label="Ошибки" value={String(summary.errors)} detail="всего" />
            </div>
            <div className={styles.dashboardBottom}>
              <div className={styles.weaknesses}>
                <strong>Слабые места</strong>
                <small>Коэффициенты</small>
                {weak.length ? weak.slice(0, 4).map(row => (
                  <span key={row.rate}>×{formatted(row.rate, 2)} <small>{row.errors}/{row.total}</small></span>
                )) : <span className={styles.noWeak}>Нет повторяющихся ошибок</span>}
                <small>Суммы ставки</small>
                {weakStakes.length ? weakStakes.slice(0, 3).map(row => (
                  <span key={row.stake}>{row.stake} <small>{row.errors}/{row.total}</small></span>
                )) : <span className={styles.noWeak}>Нет слабых сумм</span>}
              </div>
              <div className={styles.modeProgress}>
                <strong>Прогресс по режимам</strong>
                {(Object.keys(MODES) as Mode[]).map(id => {
                  const rows = progress.attempts.filter(attempt => attempt.mode === id);
                  const stats = summarize(rows);
                  return <div key={id}><span>{MODES[id].title}</span><b>{rows.length ? `${stats.accuracy}%` : '—'}</b></div>;
                })}
              </div>
              <div className={styles.methodProgress}>
                <strong>Способы счёта · точность</strong>
                {methods.length ? methods.map(item => (
                  <div key={item.id}><span>{item.label}</span><b>{Math.round(item.correct * 100 / item.total)}%</b></div>
                )) : <small>Отмечай способ решения в задании.</small>}
              </div>
            </div>
            {storageWarning && <p className={styles.warning} role="status">Браузер не разрешил сохранить историю. Ответы останутся до закрытия страницы.</p>}
          </section>
        </>
      )}
    </section>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className={styles.metric}><small>{label}</small><strong>{value}</strong><span>{detail}</span></div>;
}

type Feedback = { correct: boolean; seconds: number; raw: string; timedOut: boolean };

function Drill({ mode, history, initialStage, onRecord, onExit }: {
  mode: Mode;
  history: Attempt[];
  initialStage: Stage;
  onRecord: (attempt: Attempt, stage: Stage) => void;
  onExit: () => void;
}) {
  const [stage, setStage] = useState<Stage>(initialStage);
  const stageRef = useRef<Stage>(initialStage);
  const streakRef = useRef(0);
  const [question, setQuestion] = useState<Question>(() => makeQuestion(mode, initialStage, history));
  const [questionNo, setQuestionNo] = useState(history.filter(row => row.mode === mode).length + 1);
  const [answer, setAnswer] = useState('');
  const [method, setMethod] = useState<MethodId>('round');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [remaining, setRemaining] = useState<number>(STAGES[initialStage].seconds);
  const [sequence, setSequence] = useState(0);
  const startAt = useRef(0);
  const resolved = useRef(false);
  const answerHandler = useRef<(raw: string, timedOut?: boolean) => void>(() => {});

  useEffect(() => {
    answerHandler.current = (raw, timedOut = false) => {
      if (resolved.current) return;
      resolved.current = true;
      const seconds = Math.min(STAGES[stageRef.current].seconds, (performance.now() - startAt.current) / 1000);
      const correct = !timedOut && isCorrectAnswer(raw, question.answer);
      const result = advanceStage(stageRef.current, streakRef.current, { correct, seconds });
      stageRef.current = result.stage;
      streakRef.current = result.streak;
      setStage(result.stage);
      const attempt: Attempt = {
        date: Date.now(), mode, game: question.game, table: question.table, hand: question.hand,
        rate: question.rate, stake: question.stake, correct, seconds,
        ...(mode === 'exam' ? {} : { method }),
      };
      onRecord(attempt, result.stage);
      setFeedback({ correct, seconds, raw, timedOut });
    };
  }, [method, mode, onRecord, question]);

  useEffect(() => {
    if (feedback) return;
    startAt.current = performance.now();
    resolved.current = false;
    const interval = window.setInterval(() => {
      const elapsed = (performance.now() - startAt.current) / 1000;
      const left = Math.max(0, STAGES[stage].seconds - elapsed);
      setRemaining(left);
      if (left <= 0) answerHandler.current('', true);
    }, 80);
    return () => window.clearInterval(interval);
  }, [sequence, stage, feedback]);

  const nextQuestion = useCallback(() => {
    const next = makeQuestion(mode, stageRef.current, history);
    setQuestion(next);
    setQuestionNo(value => value + 1);
    setAnswer('');
    setFeedback(null);
    setMethod(next.methods[0]?.id ?? 'direct');
    setRemaining(STAGES[stageRef.current].seconds);
    setSequence(value => value + 1);
  }, [history, mode]);

  useEffect(() => {
    if (!feedback) return;
    const delay = feedback.correct ? 3000 : 5000;
    const timeout = window.setTimeout(nextQuestion, delay);
    return () => window.clearTimeout(timeout);
  }, [feedback, nextQuestion]);

  const levelSeconds = STAGES[stage].seconds;
  const solvedInMode = history.filter(row => row.mode === mode).length;
  const exam = mode === 'exam';

  return (
    <div className={styles.drill}>
      <div className={styles.drillTop}>
        <div><p className={styles.eyebrow}>LIVE TABLE / {MODES[mode].title.toUpperCase()}</p><span>Пример {questionNo} · {STAGES[stage].title}</span></div>
        <button className={styles.exit} onClick={onExit}><X size={16} /> Завершить</button>
      </div>
      <div className={styles.liveStats}>
        <div><small>В режиме</small><strong>{solvedInMode}</strong></div>
        <div><small>Уровень</small><strong>{stage + 1}<i>/3</i></strong></div>
        <div className={remaining <= 3 && !feedback ? styles.urgent : ''}><small>Осталось</small><strong>{feedback ? formatted(feedback.seconds, 1) : formatted(remaining, 1)}<i>с</i></strong></div>
      </div>
      <div className={styles.timerTrack} aria-label={`Осталось ${formatted(remaining, 1)} секунд`}>
        <span className={remaining <= 3 ? styles.timerUrgent : ''} style={{ transform: `scaleX(${Math.max(0, remaining / levelSeconds)})` }} />
      </div>

      <section className={styles.problem} aria-label="Пример">
        <div className={styles.payoutSource}>
          <span>{gameName[question.game]}</span>
          <span>{question.table}</span>
          <span>{question.hand}</span>
        </div>
        <p className={styles.promptLabel}>СТАВКА × КОЭФФИЦИЕНТ</p>
        <div className={styles.expression}>
          <span>{question.stake}</span><i>×</i><span>{formatted(question.rate, 2)}</span>
        </div>
        <p className={styles.targetLine}>Посчитай выигрыш по ставке <span>· без возврата её номинала</span></p>
      </section>

      {!feedback ? (
        <form className={styles.answerForm} onSubmit={event => { event.preventDefault(); answerHandler.current(answer); }}>
          <label htmlFor="payout-answer">Твой расчёт</label>
          <div className={styles.answerRow}>
            <input id="payout-answer" autoFocus inputMode="decimal" autoComplete="off" placeholder="Ответ"
              value={answer} onChange={event => setAnswer(event.target.value)} />
            <button type="submit" className={styles.primary} disabled={!answer.trim()}>Проверить <ArrowRight size={17} /></button>
          </div>
          {!exam && <div className={styles.methodPicker} role="group" aria-label="Способ вычисления">
            <span>Как считаешь?</span>
            <div>{question.methods.map((item, index) => (
              <button type="button" key={`${item.id}-${index}`} aria-pressed={method === item.id}
                onClick={() => setMethod(item.id)}>{item.title}</button>
            ))}</div>
          </div>}
        </form>
      ) : (
        <section className={`${styles.review} ${feedback.correct ? styles.reviewGood : styles.reviewBad}`} aria-live="polite">
          <div className={styles.reviewHead}>
            <div className={styles.verdict}>{feedback.correct ? <Check size={18} /> : <X size={18} />}
              <strong>{feedback.correct ? 'Точно.' : feedback.timedOut ? 'Время вышло.' : 'Проверь расчёт.'}</strong>
              <span>{formatted(feedback.seconds, 2)} секунды</span>
            </div>
            <div className={styles.correctAnswer}>{formatted(question.answer, 2)}<small>выплата</small></div>
          </div>
          {feedback.raw && !feedback.correct && <p className={styles.wrongAnswer}>Твой ответ: {feedback.raw}</p>}
          <div className={styles.methods}>
            <div className={styles.methodsHead}><strong>Разбор · от быстрого способа к подробному</strong><small>{exam ? 'Без подсказок до ответа' : 'Твой способ отмечен'}</small></div>
            <div className={styles.methodList}>
              {question.methods.map((item, index) => (
                <article className={`${styles.methodCard} ${!exam && item.id === method && feedback.correct ? styles.methodChosen : ''}`} key={`${item.id}-${index}`}>
                  <span className={styles.methodOrder}>0{index + 1}</span>
                  <div><strong>{item.title}{!exam && item.id === method && feedback.correct && <small> · твой способ</small>}</strong>
                    {item.steps.map((step, stepIndex) => <p key={stepIndex}>{step}</p>)}</div>
                </article>
              ))}
            </div>
          </div>
          <div className={styles.reviewFooter}>
            <span><Clock3 size={15} /> Автоматически дальше через несколько секунд</span>
            <button className={styles.secondary} onClick={nextQuestion}>Следующий пример <ArrowRight size={16} /></button>
          </div>
        </section>
      )}
    </div>
  );
}
