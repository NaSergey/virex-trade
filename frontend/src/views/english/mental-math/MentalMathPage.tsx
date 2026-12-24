'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import {
  difficultPairs, DIFFICULTIES, isCorrectAnswer, loadProgress, makeQuestion, MODES, parseAnswer, summarize,
  type Attempt, type Difficulty, type Mode, type Progress, type Question,
} from './model';
import styles from './mental-math.module.css';

const STORAGE_KEY = 'virex.english.mental-math.dealer.v1';
const EMPTY_PROGRESS: Progress = { attempts: [] };
const format = (value: number, maximumFractionDigits = 1) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits }).format(value);

export function MentalMathPage() {
  const [mode, setMode] = useState<Mode>('mixed');
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [progress, setProgress] = useState(EMPTY_PROGRESS);
  const [active, setActive] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);
  const progressRef = useRef(EMPTY_PROGRESS);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const loaded = loadProgress(localStorage.getItem(STORAGE_KEY));
      progressRef.current = loaded;
      setProgress(loaded);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function record(attempt: Attempt) {
    const next = { attempts: [...progressRef.current.attempts, attempt].slice(-5000) };
    progressRef.current = next;
    setProgress(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      setStorageWarning(true);
    }
  }

  const selectedAttempts = progress.attempts.filter(
    attempt => attempt.mode === mode && attempt.difficulty === difficulty,
  );
  const stats = summarize(selectedAttempts);
  const troubleSpots = difficultPairs(selectedAttempts);
  const level = DIFFICULTIES[difficulty];

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>ТРЕНАЖЁР СЧЁТА</p>
        <h1>Быстрый счёт</h1>
      </header>

      {!active ? (
        <>
          <section className={styles.selectors} aria-label="Настройки тренировки">
            <div className={styles.selectorGroup}>
              <p className={styles.selectorTitle}>Режим</p>
              <div className={styles.modes}>
                {(Object.keys(MODES) as Mode[]).map(id => (
                  <button key={id} className={styles.option} aria-pressed={mode === id} onClick={() => setMode(id)}>
                    {MODES[id]}
                    {mode === id && <Check size={16} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.selectorGroup}>
              <p className={styles.selectorTitle}>Уровень · ставка</p>
              <div className={styles.levels}>
                {(Object.keys(DIFFICULTIES) as Difficulty[]).map(id => {
                  const item = DIFFICULTIES[id];
                  return (
                    <button key={id} className={styles.option} aria-pressed={difficulty === id} onClick={() => setDifficulty(id)}>
                      <span>{item.title}<small>{item.minBet}–{item.maxBet}</small></span>
                      {difficulty === id && <Check size={16} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className={styles.analytics} aria-label="Статистика счёта">
            <div className={styles.analyticsHead}>
              <h2>Статистика</h2>
              <span>{MODES[mode]} · {level.title}</span>
            </div>
            <div className={styles.metrics}>
              <Metric label="Решено" value={String(stats.total)} />
              <Metric label="Точность" value={`${stats.accuracy}%`} />
              <Metric label="Среднее время" value={`${format(stats.average, 2)} с`} />
              <Metric label="Ошибки" value={String(stats.mistakes)} />
              <Metric label="Лучшее время" value={stats.fastest === null ? '—' : `${format(stats.fastest, 2)} с`} />
            </div>
            <div className={styles.focus}>
              <strong>Нужна практика</strong>
              {troubleSpots.length ? troubleSpots.map(pair => (
                <div key={`${pair.stake}:${pair.rate}`}>
                  <span>{format(pair.stake, 0)} × {format(pair.rate, 2)}</span>
                  <small>{pair.mistakes ? `${pair.mistakes} ошибок` : 'медленно'} · {format(pair.average, 2)} с</small>
                </div>
              )) : <p>Пока нет ошибок или повторяющихся медленных примеров.</p>}
            </div>
            <p className={styles.adaptation}>
              Слабые пары выбираются отдельно в 30% случаев и не повторяются 8 заданий. Чем быстрее решается коэффициент, тем реже он выпадает; ×2 и ×3 изначально реже.
            </p>
            <p className={styles.timeNote}>В среднем время свыше 10 секунд учитывается как 10 — один долгий ответ не раздувает статистику.</p>
          </section>

          <div className={styles.startPanel}>
            {storageWarning && <p className={styles.warning} role="status">Не удалось сохранить статистику в браузере.</p>}
            <button className={styles.start} onClick={() => setActive(true)}>Начать</button>
          </div>
        </>
      ) : (
        <Drill
          key={`${mode}:${difficulty}`}
          mode={mode}
          difficulty={difficulty}
          history={progress.attempts}
          solved={stats.total}
          onRecord={record}
          onExit={() => setActive(false)}
        />
      )}
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className={styles.metric}><small>{label}</small><strong>{value}</strong></div>;
}

function Drill({ mode, difficulty, history, solved, onRecord, onExit }: {
  mode: Mode;
  difficulty: Difficulty;
  history: Attempt[];
  solved: number;
  onRecord: (attempt: Attempt) => void;
  onExit: () => void;
}) {
  const [question, setQuestion] = useState<Question>(() => makeQuestion(mode, difficulty, history));
  const [answer, setAnswer] = useState('');
  const [notice, setNotice] = useState('');
  const [questionNo, setQuestionNo] = useState(solved + 1);
  const questionRef = useRef(question);
  const attemptsRef = useRef(history);
  const answerRef = useRef('');
  const startAt = useRef(0);
  const mistakes = useRef(0);

  useEffect(() => {
    startAt.current = performance.now();
  }, []);

  function acceptAnswer(raw: string) {
    if (!isCorrectAnswer(raw, questionRef.current.answer)) return;
    const seconds = Math.max(0, (performance.now() - startAt.current) / 1000);
    const attempt: Attempt = {
      date: Date.now(), mode, difficulty, stake: questionRef.current.stake, rate: questionRef.current.rate,
      seconds, mistakes: mistakes.current,
    };
    attemptsRef.current = [...attemptsRef.current, attempt].slice(-5000);
    onRecord(attempt);
    const next = makeQuestion(mode, difficulty, attemptsRef.current);
    questionRef.current = next;
    startAt.current = performance.now();
    mistakes.current = 0;
    answerRef.current = '';
    setQuestion(next);
    setAnswer('');
    setQuestionNo(value => value + 1);
    setNotice('');
  }

  function changeAnswer(raw: string) {
    answerRef.current = raw;
    setAnswer(raw);
    setNotice('');
    if (parseAnswer(raw) !== null) acceptAnswer(raw);
  }

  function submitAnswer() {
    if (!answerRef.current.trim()) return;
    if (isCorrectAnswer(answerRef.current, questionRef.current.answer)) {
      acceptAnswer(answerRef.current);
      return;
    }
    mistakes.current += 1;
    answerRef.current = '';
    setAnswer('');
    setNotice('Не совпало — попробуй ещё раз.');
  }

  return (
    <section className={styles.drill} aria-label="Пример на умножение">
      <div className={styles.drillHead}>
        <button className={styles.back} onClick={onExit}><ArrowLeft size={16} /> Настройки</button>
        <span>{MODES[mode]} · {DIFFICULTIES[difficulty].title} · {questionNo}</span>
      </div>
      <div className={styles.problem}>
        <p>{format(question.stake, 0)} <span>×</span> {format(question.rate, 2)}</p>
      </div>
      <label className={styles.answerLabel} htmlFor="mental-math-answer">Ответ</label>
      <input
        id="mental-math-answer"
        className={styles.answer}
        autoFocus
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        value={answer}
        onChange={event => changeAnswer(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault();
            submitAnswer();
          }
        }}
      />
      <p className={styles.hint} aria-live="polite">{notice || 'Верный ответ — следующий пример сразу. Enter фиксирует ошибку.'}</p>
    </section>
  );
}
