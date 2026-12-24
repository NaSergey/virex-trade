'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { isCorrectAnswer, loadProgress, makeQuestion, MODES, parseAnswer, summarize, type Attempt, type Mode, type Progress, type Question } from './model';
import styles from './mental-math.module.css';

const STORAGE_KEY = 'virex.english.mental-math.dealer.v1';
const EMPTY_PROGRESS: Progress = { attempts: [] };
const format = (value: number, maximumFractionDigits = 1) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits }).format(value);

export function MentalMathPage() {
  const [mode, setMode] = useState<Mode>('mixed');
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

  const stats = summarize(progress.attempts.filter(attempt => attempt.mode === mode));

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>ТРЕНАЖЁР СЧЁТА</p>
        <h1>Быстрый счёт</h1>
      </header>

      {!active ? (
        <>
          <section className={styles.modes} aria-label="Режим тренировки">
            {(Object.keys(MODES) as Mode[]).map(id => (
              <button key={id} className={styles.mode} aria-pressed={mode === id} onClick={() => setMode(id)}>
                {MODES[id]}
                {mode === id && <Check size={16} aria-hidden="true" />}
              </button>
            ))}
          </section>
          <section className={styles.startPanel}>
            <p>{stats.total} решено <span>·</span> {stats.mistakes} ошибок <span>·</span> среднее {format(stats.average)} с</p>
            <button className={styles.start} onClick={() => setActive(true)}>Начать</button>
          </section>
          {storageWarning && <p className={styles.warning} role="status">Не удалось сохранить статистику в браузере.</p>}
        </>
      ) : (
        <Drill
          key={mode}
          mode={mode}
          solved={stats.total}
          onRecord={record}
          onExit={() => setActive(false)}
        />
      )}
    </main>
  );
}

function Drill({ mode, solved, onRecord, onExit }: {
  mode: Mode;
  solved: number;
  onRecord: (attempt: Attempt) => void;
  onExit: () => void;
}) {
  const [question, setQuestion] = useState<Question>(() => makeQuestion(mode));
  const [answer, setAnswer] = useState('');
  const [notice, setNotice] = useState('');
  const [questionNo, setQuestionNo] = useState(solved + 1);
  const questionRef = useRef(question);
  const answerRef = useRef('');
  const startAt = useRef(0);
  const mistakes = useRef(0);

  useEffect(() => {
    startAt.current = performance.now();
  }, []);

  function acceptAnswer(raw: string) {
    if (!isCorrectAnswer(raw, questionRef.current.answer)) return;
    const seconds = Math.max(0, (performance.now() - startAt.current) / 1000);
    onRecord({ date: Date.now(), mode, seconds, mistakes: mistakes.current });
    const next = makeQuestion(mode);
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

  function submitWrongAnswer() {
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
        <button className={styles.back} onClick={onExit}><ArrowLeft size={16} /> Режимы</button>
        <span>{MODES[mode]} <i>·</i> {questionNo}</span>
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
            submitWrongAnswer();
          }
        }}
      />
      <p className={styles.hint} aria-live="polite">{notice || 'Верный ответ сразу покажет следующий пример.'}</p>
    </section>
  );
}
