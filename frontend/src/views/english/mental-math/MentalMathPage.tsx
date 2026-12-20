'use client';

import { TrainingActions } from '../poker-dealer/TrainingActions';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, AudioLines, Check, Clock3, Mic, RotateCcw, Square, Target, Volume2, X } from 'lucide-react';
import { canUseWhisper, WhisperRecognition } from '../dealer/practice/whisper';
import { checkAnswer, englishNumber, LEVELS, makeRound, MODES, summarize, type Difficulty, type Mode, type Result, type RoundSummary, type Task } from './model';
import styles from './mental-math.module.css';

type Settings = { mode: Mode; difficulty: Difficulty; count: number };
type SavedRound = Settings & RoundSummary & { date: number };
type Session = { id: number; settings: Settings; tasks: Task[] };
const KEY = 'virex.english.mental-math.history.v1';
const DEFAULT: Settings = { mode: 'mixed', difficulty: 'easy', count: 10 };

function loadHistory(): SavedRound[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (Array.isArray(raw)) return raw.filter(item => item && Object.hasOwn(MODES, item.mode)
      && Object.hasOwn(LEVELS, item.difficulty) && [item.count, item.correct, item.accuracy, item.average, item.bestStreak, item.date]
        .every(Number.isFinite)).slice(0, 30);
  } catch {}
  return [];
}

function speak(text: string, onError: () => void) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { onError(); return; }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.85;
    utterance.voice = window.speechSynthesis.getVoices().find(voice => voice.lang === 'en-US') ?? null;
    utterance.onerror = event => { if (!['canceled', 'interrupted'].includes(event.error)) onError(); };
    window.speechSynthesis.speak(utterance);
  } catch { onError(); }
}

export function MentalMathPage() {
  const [settings, setSettings] = useState<Settings>(DEFAULT);
  const [history, setHistory] = useState<SavedRound[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const id = useRef(0);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setHistory(loadHistory()));
    return () => cancelAnimationFrame(frame);
  }, []);

  function start(tasks?: Task[]) {
    const selected = { ...settings, count: tasks?.length ?? settings.count };
    setSession({ id: ++id.current, settings: selected, tasks: tasks ?? makeRound(selected.mode, selected.difficulty, selected.count) });
  }

  function save(settings: Settings, results: Result[]) {
    const record = { ...settings, ...summarize(results), date: Date.now() };
    const next = [record, ...history].slice(0, 30);
    setHistory(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  }

  const matching = history.filter(item => item.mode === settings.mode && item.difficulty === settings.difficulty && item.count === settings.count);
  const best = [...matching].sort((a, b) => b.accuracy - a.accuracy || a.average - b.average)[0];

  return (
    <section className={styles.page} aria-labelledby="mental-math-title">
      <header className={styles.header}>
        <div><p className={styles.eyebrow}>DEALER ACADEMY / 01</p><h1 id="mental-math-title">Mental Math</h1>
          <p>Устный счёт и английские числа для дилера. Считай в уме, проводи короткие раунды и следи за прогрессом.</p></div>
        {session && <button className={styles.secondary} onClick={() => setSession(null)}><X size={16} /> В меню</button>}
      </header>
      {session ? <Round key={session.id} session={session} onFinish={save} onExit={() => setSession(null)} onRetry={start} />
        : <>
          <div className={styles.setup}>
            <div className={styles.main}>
              <h2>Что тренируем?</h2>
              <div className={styles.modes} role="group" aria-label="Режим">
                {(Object.keys(MODES) as Mode[]).map(mode => <button key={mode} className={styles.mode} aria-pressed={settings.mode === mode}
                  onClick={() => setSettings(current => ({ ...current, mode }))}>
                  <span className={styles.symbol}>{MODES[mode].symbol}</span>
                  <strong>{MODES[mode].title}</strong><small>{MODES[mode].description}</small>
                </button>)}
              </div>
            </div>
            <aside className={styles.side}>
              <h2>Сложность</h2>
              <div className={styles.levels} role="group" aria-label="Сложность">
                {(Object.keys(LEVELS) as Difficulty[]).map((difficulty, i) =>
                  <button className={styles.level} key={difficulty} aria-pressed={settings.difficulty === difficulty}
                    onClick={() => setSettings(current => ({ ...current, difficulty }))}>
                    <span className={styles.eyebrow}>0{i + 1}</span><span><strong>{LEVELS[difficulty].name}</strong><small>{LEVELS[difficulty].details}</small></span>
                    {settings.difficulty === difficulty && <Check size={16} />}
                  </button>)}
              </div>
              <h2>Длина раунда</h2>
              <div className={styles.segment} role="group" aria-label="Количество заданий">
                {[10, 20, 30].map(count => <button key={count} aria-pressed={settings.count === count} onClick={() => setSettings(current => ({ ...current, count }))}>{count}</button>)}
              </div>
              <p className={styles.tip}><Clock3 size={16} /> Цель — {LEVELS[settings.difficulty].target} сек/ответ. Без ограничения времени: сначала точность.</p>
              <button className={styles.primary} onClick={() => start()}>Начать раунд <ArrowRight size={18} /></button>
              {best && <p className={styles.tip}><Target size={16} /> Рекорд: {best.accuracy}% · {best.average.toFixed(1)} сек/ответ</p>}
            </aside>
          </div>
          <section className={styles.history}>
            <h2>Последние раунды</h2>
            {history.length === 0 ? <p className={styles.tip}>Заверши первый раунд, чтобы начать отслеживать прогресс.</p>
              : <div className={styles.historyList}>{history.slice(0, 8).map((item, i) =>
                <div className={styles.historyRow} key={item.date + '-' + i}>
                  <span><strong>{MODES[item.mode].title}</strong><small>{LEVELS[item.difficulty].name} · {new Date(item.date).toLocaleDateString('ru-RU')}</small></span>
                  <span>{item.correct}/{item.count} · {item.accuracy}%</span><span>{item.average.toFixed(1)} с</span>
                </div>)}</div>}
          </section>
        </>}
    </section>
  );
}

function Round({ session, onFinish, onExit, onRetry }: {
  session: Session;
  onFinish: (settings: Settings, results: Result[]) => void;
  onExit: () => void;
  onRetry: (tasks?: Task[]) => void;
}) {
  const formId = useId();
  const { tasks, settings } = session;
  const [results, setResults] = useState<Result[]>([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [fromVoice, setFromVoice] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [done, setDone] = useState(false);
  const [notice, setNotice] = useState('');
  const [showTranscript, setShowTranscript] = useState(false);
  const [recording, setRecording] = useState<'idle' | 'listening' | 'processing'>('idle');
  const [micAvailable, setMicAvailable] = useState(false);
  const active = useRef<WhisperRecognition | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const started = useRef(0);
  const pausedAt = useRef<number | null>(null);
  const pausedTotal = useRef(0);
  const task = tasks[index];
  const feedback = results[index];
  const summary = summarize(results);
  const streak = results.slice().reverse().findIndex(result => !result.correct);
  const currentStreak = streak === -1 ? results.length : streak;

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMicAvailable(canUseWhisper()));
    return () => {
      cancelAnimationFrame(frame);
      const recognition = active.current;
      active.current = null;
      recognition?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    if (feedback || done) return;
    started.current = performance.now();
    pausedAt.current = null;
    pausedTotal.current = 0;
    const timer = window.setInterval(() => setElapsed(Math.max(0, ((pausedAt.current ?? performance.now()) - started.current - pausedTotal.current) / 1000)), 200);
    return () => clearInterval(timer);
  }, [index, feedback, done]);

  useEffect(() => {
    if (feedback && !done) nextRef.current?.focus();
    else if (!done && window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
  }, [index, feedback, done]);

  function pauseClock() {
    pausedAt.current ??= performance.now();
  }

  function resumeClock() {
    if (pausedAt.current !== null) {
      pausedTotal.current += performance.now() - pausedAt.current;
      pausedAt.current = null;
    }
  }

  function cancelAudio() {
    const recognition = active.current;
    active.current = null;
    recognition?.abort();
    setRecording('idle');
    resumeClock();
    window.speechSynthesis?.cancel();
  }

  function record() {
    if (recording === 'processing') { cancelAudio(); setNotice('Распознавание отменено.'); return; }
    if (active.current) { pauseClock(); setRecording('processing'); active.current.stop(); return; }
    if (!canUseWhisper()) { setNotice('Микрофон недоступен. Введи ответ вручную.'); return; }
    window.speechSynthesis?.cancel();
    const recognition = new WhisperRecognition();
    active.current = recognition;
    setRecording('listening');
    pauseClock();
    setNotice('Включаю микрофон…');
    recognition.onstart = () => { if (active.current === recognition) { resumeClock(); setNotice('Говори по-английски, затем нажми «Стоп».'); } };
    recognition.onprogress = message => {
      if (active.current === recognition) { pauseClock(); setRecording('processing'); setNotice(message); }
    };
    recognition.onresult = event => {
      if (active.current !== recognition) return;
      const text = Array.from(event.results, result => result[0]?.transcript ?? '').join(' ').trim();
      if (text) { setAnswer(text); setFromVoice(true); setNotice('Проверь распознанный ответ перед отправкой.'); }
    };
    recognition.onerror = () => {
      if (active.current === recognition) setNotice('Не удалось распознать речь. Повтори или введи ответ вручную.');
    };
    recognition.onend = () => {
      if (active.current === recognition) { resumeClock(); active.current = null; setRecording('idle'); }
    };
    void recognition.start();
  }

  function play(text: string, listening = false) {
    setNotice('');
    speak(text, () => {
      setNotice('Английская озвучка недоступна в браузере.');
      if (listening) setShowTranscript(true);
    });
  }

  function submit(event?: FormEvent, skip = false) {
    event?.preventDefault();
    if (feedback || done || (!skip && (recording !== 'idle' || !answer.trim()))) return;
    cancelAudio();
    setNotice('');
    const seconds = Math.max(0, (performance.now() - started.current - pausedTotal.current) / 1000);
    setResults([...results, { task, input: skip ? '' : answer.trim(), correct: !skip && checkAnswer(task, answer, fromVoice), seconds }]);
  }

  function next() {
    if (!feedback) return;
    if (index === tasks.length - 1) {
      cancelAudio();
      setDone(true);
      onFinish(settings, results);
    } else {
      cancelAudio();
      setIndex(index + 1); setAnswer(''); setFromVoice(false); setElapsed(0); setNotice(''); setShowTranscript(false);
    }
  }

  if (done) {
    const errors = results.filter(result => !result.correct);
    return <div className={styles.results}>
      <p className={styles.eyebrow}>ROUND COMPLETE</p><h2>Раунд завершён</h2>
      <div className={styles.bigScore}>{summary.correct}<small> / {summary.count}</small></div>
      <div className={styles.stats}>
        <div><small>Точность</small><strong>{summary.accuracy}%</strong></div>
        <div><small>Среднее время</small><strong>{summary.average.toFixed(1)} с</strong></div>
        <div><small>Лучшая серия</small><strong>{summary.bestStreak}</strong></div>
      </div>
      <p className={styles.tip}>Цель скорости: {LEVELS[settings.difficulty].target} сек/ответ. {summary.average <= LEVELS[settings.difficulty].target ? 'Цель скорости достигнута.' : 'Повтори режим, чтобы ускориться.'}</p>
      <div className={styles.actions}>
        <button className={styles.primary} onClick={() => onRetry()}><RotateCcw size={16} /> Новый раунд</button>
        {errors.length > 0 && <button className={styles.secondary} onClick={() => onRetry(errors.map(result => result.task))}>Повторить ошибки ({errors.length})</button>}
        <button className={styles.secondary} onClick={onExit}>В меню</button>
      </div>
      {errors.length > 0 && <section className={styles.history}><h2>Разбор ошибок</h2>
        {errors.map((result, i) => <div key={i} className={styles.errorRow}>
          <div><strong>{result.task.expression}{result.task.mode !== 'read' && result.task.mode !== 'say' && result.task.mode !== 'listen' ? ' = ' + result.task.answer : ''}</strong>
            <small>{englishNumber(result.task.answer)}</small><small>Твой ответ: {result.input || 'Пропуск'}</small></div>
          <button className={styles.secondary} onClick={() => play(englishNumber(result.task.answer))} aria-label={'Послушать ' + result.task.answer}><Volume2 size={18} /></button>
        </div>)}
        <p className={styles.tip} role="status">{notice}</p>
      </section>}
    </div>;
  }

  const isListen = task.mode === 'listen';
  const isSay = task.mode === 'say';
  const englishAnswer = isSay || task.englishAnswer;
  const prompt = isListen ? (showTranscript ? task.spoken : 'Послушай число') : task.prompt;
  return (
    <div className={styles.round}>
      <div className={styles.roundTop}>
        <span className={styles.eyebrow}>{MODES[settings.mode].title} / {LEVELS[settings.difficulty].name}</span>
        <span>Задание {index + 1} / {tasks.length}</span>
      </div>
      <progress className={styles.progress} value={results.length} max={tasks.length} aria-label="Прогресс раунда" />
      <div className={styles.stats}>
        <div><small>Верно</small><strong>{summary.correct}/{results.length}</strong></div>
        <div><small>Серия</small><strong>{currentStreak}</strong></div>
        <div><small>Время</small><strong>{(feedback?.seconds ?? elapsed).toFixed(1)} с</strong></div>
      </div>
      <div className={styles.task}>
        <p className={styles.eyebrow}>{MODES[task.mode].title}</p>
        <h2 className={styles.question}>{prompt}</h2>
        <p>{isSay ? 'Назови число по-английски.' : isListen ? 'Введи услышанное число цифрами.' : task.mode === 'read' ? 'Введи число цифрами.' : task.englishAnswer ? 'Реши пример в уме и назови результат по-английски.' : 'Реши пример в уме. Можно отвечать по-английски.'}</p>
        {isListen && !feedback && <button className={styles.secondary} onClick={() => play(task.spoken, true)} disabled={recording !== 'idle'}><AudioLines size={18} /> Прослушать / повторить</button>}
        {task.englishPrompt && !feedback && <button className={styles.secondary} onClick={() => play(task.spoken)} disabled={recording !== 'idle'}><Volume2 size={18} /> Послушать пример</button>}
      </div>
      {feedback ? <div className={styles.feedback}>
        <p className={feedback.correct ? 'pos' : 'neg'}>{feedback.correct ? 'Верно!' : feedback.input ? 'Неверно' : 'Пропуск'}</p>
        <div className={styles.solution}>{task.answer} <span>· {englishNumber(task.answer)}</span></div>
        {task.expression !== String(task.answer) && <p>{task.expression} = {task.answer}</p>}
        {!feedback.correct && feedback.input && <p>Твой ответ: {feedback.input}</p>}
        <TrainingActions><button className={styles.secondary} onClick={() => play(englishNumber(task.answer))}><Volume2 size={18} /> Озвучить ответ</button>
          <button ref={nextRef} className={styles.primary} onClick={next}>{index + 1 === tasks.length ? 'Результат' : 'Далее'} <ArrowRight size={18} /></button></TrainingActions>
      </div> : <form id={formId} className={styles.response} onSubmit={submit}>
        <label htmlFor="mental-answer">Твой ответ {englishAnswer ? 'на английском' : ''}</label>
        <div className={styles.answerRow}>
          <input id="mental-answer" ref={inputRef} value={answer} autoComplete="off" autoCapitalize="off" spellCheck={false}
            inputMode={englishAnswer || fromVoice ? 'text' : 'numeric'} placeholder={englishAnswer ? 'e.g. twenty five' : '0'}
            disabled={recording !== 'idle'} onChange={event => { setAnswer(event.target.value); setFromVoice(false); }} />
          {micAvailable && <button className={styles.secondary} type="button" onClick={record} aria-label={recording === 'idle' ? 'Ответить голосом' : 'Остановить запись'}
            aria-pressed={recording !== 'idle'}>{recording === 'idle' ? <Mic size={20} /> : <Square size={18} />} {recording === 'idle' ? 'Голос' : recording === 'processing' ? 'Отмена' : 'Стоп'}</button>}
        </div>
        <TrainingActions>
          <button className={styles.secondary} type="button" onClick={() => submit(undefined, true)}>Пропустить</button>
          <button className={styles.primary} type="submit" form={formId} disabled={!answer.trim() || recording !== 'idle'}>Проверить <ArrowRight size={18} /></button>
        </TrainingActions>
      </form>}
      <p className={styles.notice} role="status">{notice}</p>
    </div>
  );
}
