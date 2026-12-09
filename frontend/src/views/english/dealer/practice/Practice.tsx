'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Mic, Square, Volume2 } from 'lucide-react';
import { announcement, calculation, chipColors, createDeck, display, modes, questions } from './model';
import { PracticeRules } from './PracticeRules';
import DealerRules from './rules';
import styles from './practice.module.css';

type Task = ReturnType<ReturnType<typeof createDeck>['next']>;
type Progress = { correct: number; count: number; seconds: number; queue: Task[] };
type Feedback = ReturnType<typeof calculation> & {
  correct: boolean;
  input: number | null;
};
type Recognition = {
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
};

const STORAGE_KEY = 'dealer-practice-v1';
const emptyProgress: Progress = { correct: 0, count: 0, seconds: 0, queue: [] };

function readProgress(): Progress {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved && Array.isArray(saved.queue) && Number.isFinite(saved.count)
      && Number.isFinite(saved.correct) && Number.isFinite(saved.seconds)) return saved;
  } catch {
    // Practice also works with storage disabled.
  }
  return emptyProgress;
}

function speechRecognition() {
  const speechWindow = window as Window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
}

export function DealerPractice() {
  const [task, setTask] = useState<Task | null>(null);
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [notice, setNotice] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [canRecord, setCanRecord] = useState(false);
  const [listening, setListening] = useState(false);
  const deck = useRef<ReturnType<typeof createDeck> | null>(null);
  const started = useRef(0);
  const recognition = useRef<Recognition | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const question = useRef<HTMLHeadingElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const focusQuestion = useRef(false);

  useEffect(() => {
    const newDeck = createDeck();
    const initial = newDeck.next();
    // Defer the random draw and saved state until after hydration.
    const frame = requestAnimationFrame(() => {
      deck.current = newDeck;
      started.current = performance.now();
      setTask(initial);
      setProgress(readProgress());
      setCanRecord(Boolean(speechRecognition()));
    });
    return () => {
      cancelAnimationFrame(frame);
      const active = recognition.current;
      recognition.current = null;
      active?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    if (focusQuestion.current) {
      question.current?.focus();
      focusQuestion.current = false;
    }
  }, [task, feedback]);

  useEffect(() => {
    if (feedback) result.current?.focus();
  }, [feedback]);

  function stopRecording() {
    const active = recognition.current;
    recognition.current = null;
    active?.abort();
    setListening(false);
  }

  function next(queued?: Task) {
    if (!deck.current) return;
    stopRecording();
    window.speechSynthesis?.cancel();
    started.current = performance.now();
    focusQuestion.current = true;
    setTask(queued ? { ...queued } : deck.current.next());
    setFeedback(null);
    setAnswer('');
    setNotice('');
    setInvalid(false);
  }

  function finish(reveal = false) {
    if (!task || feedback) return;
    const entered = reveal ? null : DealerRules.parse(answer);
    if (entered !== null && !Number.isSafeInteger(entered)) {
      setInvalid(true);
      setNotice('Введите сумму цифрами или по-английски.');
      input.current?.focus();
      return;
    }
    const solution = calculation(task);
    const correct = entered === solution.value;
    const elapsed = Math.floor((performance.now() - started.current) / 1000);
    const key = JSON.stringify(task);
    const queue = progress.queue.filter(item => JSON.stringify(item) !== key);
    if (!correct || elapsed > 25) queue.unshift(task);
    const updated = {
      correct: progress.correct + Number(correct),
      count: progress.count + 1,
      seconds: progress.seconds + elapsed,
      queue: queue.slice(0, 50),
    };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(updated)); } catch {}
    stopRecording();
    setNotice('');
    setFeedback({ ...solution, correct, input: entered });
    setProgress(updated);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    finish();
  }

  function toggleRecording() {
    if (recognition.current) {
      stopRecording();
      setNotice('');
      return;
    }
    const Recognition = speechRecognition();
    if (!Recognition) return;
    const active = new Recognition();
    recognition.current = active;
    active.lang = 'en-US';
    setListening(true);
    setInvalid(false);
    setNotice('Включаю микрофон…');
    active.onstart = () => {
      if (recognition.current === active) setNotice('Слушаю…');
    };
    active.onresult = event => {
      if (recognition.current !== active) return;
      const text = event.results[0]?.[0]?.transcript;
      if (!text) return;
      setAnswer(text);
      setNotice('Проверьте распознанную сумму.');
      input.current?.focus();
    };
    active.onerror = () => {
      if (recognition.current === active) setNotice('Микрофон недоступен. Введите сумму вручную.');
    };
    active.onend = () => {
      if (recognition.current !== active) return;
      recognition.current = null;
      setListening(false);
      setNotice(current => current === 'Слушаю…' || current === 'Включаю микрофон…'
        ? 'Сумма не распознана. Повторите или введите её вручную.' : current);
    };
    try {
      active.start();
    } catch {
      recognition.current = null;
      setListening(false);
      setNotice('Микрофон недоступен. Введите сумму вручную.');
    }
  }

  const phrase = task && feedback ? announcement(task, feedback.value) : '';

  function speak() {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setNotice('Озвучка недоступна в этом браузере.');
      return;
    }
    setNotice('');
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(phrase);
    utterance.lang = 'en-US';
    utterance.rate = 0.86;
    utterance.voice = window.speechSynthesis.getVoices().find(voice => voice.lang === 'en-US') ?? null;
    utterance.onerror = event => {
      if (!['canceled', 'interrupted'].includes(event.error)) setNotice('Не удалось запустить английскую озвучку.');
    };
    window.speechSynthesis.speak(utterance);
  }

  return (
    <section className={styles.practice} aria-labelledby="dealer-practice-title">
      <h1 id="dealer-practice-title" className={styles.title}>Дилерская практика</h1>
      {task ? (
        <div className={styles.exercise}>
          <div className={styles.task}>
            <p className={styles.discipline}>{modes[task.kind as keyof typeof modes]}</p>
            <h2 className={styles.question} tabIndex={-1} ref={question}>
              {questions[task.goal as keyof typeof questions]}
            </h2>
            {task.scenario && <p className={styles.scenario}>{task.scenario}</p>}
            {task.chips ? (
              <ul className={styles.chips} aria-label="Фишки">
                {task.chips.map((chip, index) => (
                  <li
                    className={chip === 100 || chip === 100000 ? styles.lightChip : styles.chip}
                    key={index}
                    style={{ backgroundColor: chipColors.get(chip) }}
                  >
                    {display(chip)}
                  </li>
                ))}
              </ul>
            ) : (
              <dl className={styles.stakes}>
                {task.stakes?.map(({ name, stake }) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{display(stake)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div className={styles.response}>
            {feedback ? (
              <section aria-labelledby="dealer-result">
                <h2 className={styles.result} id="dealer-result" ref={result} tabIndex={-1}>
                  <span className={feedback.correct ? styles.correct : styles.resultLabel}>
                    {feedback.correct ? 'Верно' : feedback.input === null ? 'Ответ' : 'Правильный ответ'}
                  </span>
                  {display(feedback.value)}
                </h2>
                {feedback.input !== null && !feedback.correct && (
                  <p className={styles.notice}>Ваш ответ: {display(feedback.input)}</p>
                )}
                <div className={styles.phrase}>
                  <p lang="en">{phrase}</p>
                  <button className={styles.iconButton} type="button" aria-label="Озвучить ответ" onClick={speak}>
                    <Volume2 size={21} aria-hidden="true" />
                  </button>
                </div>
                <ul className={styles.calculation}>
                  {feedback.lines.map((line: string) => <li key={line}>{line}</li>)}
                </ul>
                <button type="button" className={styles.primary} onClick={() => next()}>
                  Следующее задание <ArrowRight size={18} aria-hidden="true" />
                </button>
              </section>
            ) : (
              <form onSubmit={submit}>
                <label className={styles.label} htmlFor="dealer-answer">Ответ по-английски</label>
                <div className={styles.inputRow}>
                  <input
                    id="dealer-answer"
                    ref={input}
                    value={answer}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="45 или forty-five"
                    aria-describedby="dealer-notice"
                    aria-invalid={invalid || undefined}
                    onChange={event => {
                      setAnswer(event.target.value);
                      if (invalid) {
                        setInvalid(false);
                        setNotice('');
                      }
                    }}
                  />
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={listening ? 'Остановить запись' : 'Ответить голосом'}
                    aria-pressed={listening}
                    disabled={!canRecord}
                    onClick={toggleRecording}
                  >
                    {listening ? <Square size={20} aria-hidden="true" /> : <Mic size={22} aria-hidden="true" />}
                  </button>
                </div>
                {!canRecord && <p className={styles.notice}>В этом браузере доступен ввод с клавиатуры.</p>}
                <div className={styles.actions}>
                  <button className={styles.primary} type="submit">Проверить</button>
                  <button className={styles.secondary} type="button" onClick={() => finish(true)}>Показать ответ</button>
                </div>
              </form>
            )}
            <p id="dealer-notice" className={styles.notice} role="status">{notice}</p>
          </div>
        </div>
      ) : <p className={styles.notice}>Подготовка задания…</p>}
      <div className={styles.reference}>
        <PracticeRules />
        {(progress.count > 0 || progress.queue.length > 0) && (
          <details>
            <summary>Повторение и результаты</summary>
            <p>Верно с первой попытки: {progress.correct} из {progress.count}. Среднее время: {Math.round(progress.seconds / Math.max(1, progress.count))} с.</p>
            {progress.queue.length > 0 && (
              <button className={styles.secondary} type="button" onClick={() => next(progress.queue.at(-1))}>
                Повторить сложное ({progress.queue.length})
              </button>
            )}
          </details>
        )}
      </div>
    </section>
  );
}
