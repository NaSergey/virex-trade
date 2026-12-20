'use client';

import { TrainingActions } from '../../poker-dealer/TrainingActions';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Mic, Square, Volume2 } from 'lucide-react';
import { announcement, calculation, chipColors, course, courseTask, display, displayAnswer, displayNumber, parseAnswer, questions } from './model';
import { canUseWhisper, WhisperRecognition } from './whisper';
import { speechCandidates, type SpeechResult } from './speech';
import { PracticeRules } from './PracticeRules';
import styles from './practice.module.css';

type Task = ReturnType<typeof courseTask>;
type Position = { stage: number; step: number; variant: number };
type Progress = { correct: number; count: number; seconds: number; queue: unknown[] };
type Feedback = ReturnType<typeof calculation> & {
  correct: boolean;
  input: number | string | null;
};
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onprogress?: ((message: string) => void) | null;
  onstart: (() => void) | null;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
  stop(): void;
};

const STORAGE_KEY = 'dealer-practice-v1';
const COURSE_KEY = 'dealer-practice-course-v1';
const firstPosition: Position = { stage: 0, step: 0, variant: 0 };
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

function readPosition(): Position {
  try {
    const saved = JSON.parse(localStorage.getItem(COURSE_KEY) ?? 'null');
    if (saved && Number.isInteger(saved.stage) && saved.stage >= 0 && saved.stage < course.length
      && Number.isInteger(saved.step) && saved.step >= 0 && saved.step < course[saved.stage].length) {
      return {
        stage: saved.stage,
        step: saved.step,
        variant: Number.isInteger(saved.variant) && saved.variant >= 0 && saved.variant <= 999999 ? saved.variant : 0,
      };
    }
  } catch {
    // Start from the first block if storage is unavailable.
  }
  return firstPosition;
}

function speechRecognition() {
  if (canUseWhisper()) return WhisperRecognition;
  const speechWindow = window as Window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
}

export function DealerPractice() {
  const formId = useId();
  const [task, setTask] = useState<Task | null>(null);
  const [position, setPosition] = useState<Position>(firstPosition);
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [answer, setAnswer] = useState('');
  const [alternatives, setAlternatives] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [notice, setNotice] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [canRecord, setCanRecord] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const started = useRef(0);
  const recognition = useRef<Recognition | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const question = useRef<HTMLHeadingElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const focusQuestion = useRef(false);

  useEffect(() => {
    // Restore the last open exercise after hydration.
    const frame = requestAnimationFrame(() => {
      const initial = readPosition();
      started.current = performance.now();
      setPosition(initial);
      setTask(courseTask(initial.stage, initial.step, initial.variant));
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
    setTranscribing(false);
  }

  function goTo(stage: number, step = 0) {
    stopRecording();
    window.speechSynthesis?.cancel();
    started.current = performance.now();
    focusQuestion.current = true;
    const variant = step === 0 ? (position.variant + 1) % 1000000 : position.variant;
    const target = { stage, step, variant };
    setPosition(target);
    setTask(courseTask(stage, step, variant));
    try { localStorage.setItem(COURSE_KEY, JSON.stringify(target)); } catch {}
    setFeedback(null);
    setAnswer('');
    setAlternatives([]);
    setNotice('');
    setInvalid(false);
  }

  function finish(reveal = false) {
    if (!task || feedback || (listening && !reveal)) return;
    const entered = reveal ? null : parseAnswer(task, answer);
    if (!reveal && entered === null) {
      setInvalid(true);
      setNotice(task.goal === 'coefficient' ? 'Введите коэффициент по-английски или в виде, показанном в задании.' : 'Введите сумму цифрами или по-английски.');
      input.current?.focus();
      return;
    }
    const solution = calculation(task);
    const correct = entered === solution.value;
    const elapsed = Math.floor((performance.now() - started.current) / 1000);
    const updated = {
      ...progress,
      correct: progress.correct + Number(correct),
      count: progress.count + 1,
      seconds: progress.seconds + elapsed,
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
    if (transcribing) {
      stopRecording();
      setNotice('Распознавание отменено.');
      return;
    }
    if (recognition.current) {
      setNotice('Обрабатываю ответ…');
      setTranscribing(true);
      recognition.current.stop();
      return;
    }
    const Recognition = speechRecognition();
    if (!Recognition || !task) return;
    const active = new Recognition();
    recognition.current = active;
    window.speechSynthesis?.cancel();
    active.lang = 'en-US';
    active.continuous = true;
    active.interimResults = true;
    active.maxAlternatives = 5;
    setAnswer('');
    setAlternatives([]);
    setListening(true);
    setInvalid(false);
    setNotice('Включаю микрофон…');
    (active as Recognition).onprogress = message => {
      if (recognition.current === active) { setTranscribing(true); setNotice(message); }
    };
    active.onstart = () => {
      if (recognition.current === active) setNotice('Слушаю…');
    };
    active.onresult = event => {
      if (recognition.current !== active) return;
      const text = Array.from(event.results, result => result[0]?.transcript.trim()).filter(Boolean).join(' ');
      if (!text) return;
      const candidates = speechCandidates(task, event.results);
      const allFinal = Array.from(event.results).every(result => result.isFinal !== false);
      setAnswer(allFinal ? candidates[0] ?? text : text);
      setAlternatives(allFinal ? candidates.slice(1) : []);
      setNotice(allFinal ? 'Проверьте распознанный ответ.' : 'Когда закончите говорить, нажмите на квадрат.');
    };
    active.onerror = event => {
      if (recognition.current !== active) return;
      setNotice(event.error === 'no-speech' ? 'Речь не услышана. Попробуйте ещё раз.'
        : event.error === 'model-error' ? 'Не удалось загрузить или запустить Whisper. Повторите попытку или введите ответ вручную.'
        : event.error === 'network' ? 'Ошибка сервиса распознавания. Повторите попытку.'
        : 'Микрофон недоступен. Проверьте разрешения или введите ответ вручную.');
    };
    active.onend = () => {
      if (recognition.current !== active) return;
      recognition.current = null;
      setListening(false);
      setTranscribing(false);
      setNotice(current => current === 'Слушаю…' || current === 'Включаю микрофон…'
        ? 'Ответ не распознан. Повторите или введите его вручную.'
        : current === 'Обрабатываю ответ…' || current.startsWith('Когда закончите')
          ? 'Проверьте распознанный ответ.' : current);
    };
    try {
      void active.start();
    } catch {
      recognition.current = null;
      setListening(false);
      setTranscribing(false);
      setNotice('Микрофон недоступен. Введите сумму вручную.');
    }
  }

  const phrase = task && feedback ? announcement(task, feedback.value) : '';
  const stage = course[position.stage];
  const blockFinished = position.step + 1 === stage.length;
  const nextStage = course[position.stage + 1];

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
      {task && (
        <div className={styles.courseBar}>
          <label htmlFor="dealer-stage">Этап курса</label>
          <select
            id="dealer-stage"
            value={position.stage}
            onChange={event => goTo(Number(event.target.value))}
          >
            {course.map((block, index) => (
              <option value={index} key={block.kind}>{index + 1}. {block.label}</option>
            ))}
          </select>
          <span className={styles.step}>Задание {position.step + 1} из {stage.length}</span>
        </div>
      )}
      {task ? (
        <div className={styles.exercise}>
          <div className={styles.task}>
            {task.kind === 'texas' && <p className={styles.discipline}>Учебный стол · Trips UTH-01</p>}
            <h2 className={styles.question} tabIndex={-1} ref={question}>
              {questions[task.goal as keyof typeof questions]}
            </h2>
            {task.scenario && <p className={styles.scenario}>{task.scenario}</p>}
            {task.number !== undefined ? (
              <p className={styles.coefficient}>{displayNumber(task.number)}</p>
            ) : task.goal === 'coefficient' ? (
              <p className={styles.coefficient}>{task.coefficient?.label}</p>
            ) : task.terms ? (
              <p className={styles.coefficient}>{task.terms.map(display).join(' + ')}</p>
            ) : task.chips ? (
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
                {task.coefficient && <div><dt>Коэффициент</dt><dd>{task.coefficient.label}</dd></div>}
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
                  {displayAnswer(task, feedback.value)}
                </h2>
                {feedback.input !== null && !feedback.correct && (
                  <p className={styles.notice}>Ваш ответ: {displayAnswer(task, feedback.input)}</p>
                )}
                <div className={styles.phrase}>
                  <p lang="en">{phrase}</p>
                  <button className={styles.iconButton} type="button" aria-label="Озвучить ответ" onClick={speak}>
                    <Volume2 size={21} aria-hidden="true" />
                  </button>
                </div>
                {feedback.lines.length > 0 && <ul className={styles.calculation}>
                  {feedback.lines.map((line: string) => <li key={line}>{line}</li>)}
                </ul>}
                {blockFinished && <p className={styles.blockDone}>Блок завершён</p>}
                <TrainingActions>
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={() => blockFinished
                      ? goTo(nextStage ? position.stage + 1 : 0)
                      : goTo(position.stage, position.step + 1)}
                  >
                    {blockFinished ? (nextStage ? 'Следующий блок' : 'К началу курса') : 'Следующее задание'}
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>
                  {blockFinished && (
                    <button className={styles.secondary} type="button" onClick={() => goTo(position.stage)}>
                      Повторить блок
                    </button>
                  )}
                </TrainingActions>
              </section>
            ) : (
              <form id={formId} onSubmit={submit}>
                <label className={styles.label} htmlFor="dealer-answer">Ответ по-английски</label>
                <div className={styles.inputRow}>
                  <input
                    id="dealer-answer"
                    ref={input}
                    value={answer}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={task.goal === 'coefficient' || task.goal === 'number' ? 'По-английски' : '45 или forty-five'}
                    aria-describedby="dealer-notice"
                    aria-invalid={invalid || undefined}
                    onChange={event => {
                      setAnswer(event.target.value);
                      setAlternatives([]);
                      if (invalid) {
                        setInvalid(false);
                        setNotice('');
                      }
                    }}
                  />
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={transcribing ? 'Отменить распознавание' : listening ? 'Остановить запись' : 'Ответить голосом'}
                    aria-pressed={listening}
                    disabled={!canRecord}
                    onClick={toggleRecording}
                  >
                    {listening ? <Square size={20} aria-hidden="true" /> : <Mic size={22} aria-hidden="true" />}
                  </button>
                </div>
                {alternatives.length > 0 && !listening && (
                  <div className={styles.actions} aria-label="Другие варианты распознавания">
                    {alternatives.map(text => (
                      <button key={text} type="button" className={styles.secondary} onClick={() => {
                        setAnswer(text);
                        setAlternatives([]);
                      }}>{text}</button>
                    ))}
                  </div>
                )}
                {!canRecord && <p className={styles.notice}>В этом браузере доступен ввод с клавиатуры.</p>}
                <TrainingActions>
                  <button className={styles.primary} form={formId} type="submit" disabled={listening}>Проверить</button>
                  <button className={styles.secondary} type="button" onClick={() => finish(true)}>Показать ответ</button>
                </TrainingActions>
              </form>
            )}
            <p id="dealer-notice" className={styles.notice} role="status">{notice}</p>
          </div>
        </div>
      ) : <p className={styles.notice}>Подготовка задания…</p>}
      <div className={styles.reference}>
        <PracticeRules />
        {progress.count > 0 && (
          <details>
            <summary>Результаты</summary>
            <p>Верно с первой попытки: {progress.correct} из {progress.count}. Среднее время: {Math.round(progress.seconds / Math.max(1, progress.count))} с.</p>
          </details>
        )}
      </div>
    </section>
  );
}
