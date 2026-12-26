'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import {
  chipsFor, ChipStack, TableDefs, type Denom,
} from '@/widgets/card-table';
import { ProfitChips } from '../russian-poker/ProfitChips';
import { summary as chipSummary, type Stack } from '../russian-poker/profit-chips';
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
  const [blackjackPriority, setBlackjackPriority] = useState(false);
  const [chipAnswer, setChipAnswer] = useState(false);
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
                    <label key={id} className={styles.option}>
                      <span>{item.title}<small>{item.minBet}–{item.maxBet}</small></span>
                      <input type="checkbox" checked={difficulty === id} onChange={event => {
                        if (event.target.checked) setDifficulty(id);
                      }} />
                    </label>
                  );
                })}
              </div>
            </div>
            <div className={styles.trainingOptions}>
              <label>
                <input type="checkbox" checked={blackjackPriority} onChange={event => setBlackjackPriority(event.target.checked)} />
                <span>Блэкджек · 70% заданий с коэффициентом ×1,5</span>
              </label>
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
          blackjackPriority={blackjackPriority}
          chipAnswer={chipAnswer}
          onChipAnswerChange={setChipAnswer}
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

function Drill({ mode, difficulty, blackjackPriority, chipAnswer, onChipAnswerChange, history, solved, onRecord, onExit }: {
  mode: Mode;
  difficulty: Difficulty;
  blackjackPriority: boolean;
  chipAnswer: boolean;
  onChipAnswerChange: (enabled: boolean) => void;
  history: Attempt[];
  solved: number;
  onRecord: (attempt: Attempt) => void;
  onExit: () => void;
}) {
  const [question, setQuestion] = useState<Question>(() => makeQuestion(mode, difficulty, history, Math.random, blackjackPriority));
  const [answer, setAnswer] = useState('');
  const [chipStack, setChipStack] = useState<Stack>({});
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

  function acceptAnswer(value: number) {
    if (Math.abs(value - questionRef.current.answer) >= 0.005) return;
    const seconds = Math.max(0, (performance.now() - startAt.current) / 1000);
    const attempt: Attempt = {
      date: Date.now(), mode, difficulty, stake: questionRef.current.stake, rate: questionRef.current.rate,
      seconds, mistakes: mistakes.current,
    };
    attemptsRef.current = [...attemptsRef.current, attempt].slice(-5000);
    onRecord(attempt);
    const next = makeQuestion(mode, difficulty, attemptsRef.current, Math.random, blackjackPriority);
    questionRef.current = next;
    startAt.current = performance.now();
    mistakes.current = 0;
    answerRef.current = '';
    setQuestion(next);
    setChipStack({});
    setAnswer('');
    setQuestionNo(value => value + 1);
    setNotice('');
  }

  function changeAnswer(raw: string) {
    answerRef.current = raw;
    setAnswer(raw);
    setNotice('');
    const parsed = parseAnswer(raw);
    if (parsed !== null) acceptAnswer(parsed);
  }

  function submitAnswer() {
    if (mode === 'chips' && chipAnswer) {
      const total = chipSummary(chipStack).dollars;
      if (Math.abs(total - questionRef.current.answer) < 0.005) {
        acceptAnswer(total);
        return;
      }
      mistakes.current += 1;
      setChipStack({});
      setNotice('Не совпало — попробуй ещё раз.');
      return;
    }
    if (!answerRef.current.trim()) return;
    const parsed = parseAnswer(answerRef.current);
    if (parsed !== null && isCorrectAnswer(answerRef.current, questionRef.current.answer)) {
      acceptAnswer(parsed);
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
        {mode === 'chips' ? (
          <div className={styles.chipProblem}>
            <ChipBet amount={question.stake} />
            <span>× {format(question.rate, 2)}</span>
          </div>
        ) : (
          <p>{format(question.stake, 0)} <span>×</span> {format(question.rate, 2)}</p>
        )}
      </div>
      {mode === 'chips' && (
        <label className={styles.chipAnswerToggle}>
          <input type="checkbox" checked={chipAnswer} onChange={event => onChipAnswerChange(event.target.checked)} />
          <span>Отвечать фишками</span>
        </label>
      )}
      {mode === 'chips' && chipAnswer ? (
        <div className={styles.chipResponse}>
          <ProfitChips locale="ru" stack={chipStack} onChange={setChipStack} showTotal={false} />
          <button type="button" className={styles.checkAnswer} onClick={submitAnswer}>Проверить фишки</button>
        </div>
      ) : (
        <>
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
        </>
      )}
      <p className={styles.hint} aria-live="polite">{notice || (mode === 'chips' && chipAnswer
        ? 'Собери сумму выплаты фишками и проверь.'
        : 'Верный ответ — следующий пример сразу. Enter фиксирует ошибку.')}</p>
    </section>
  );
}

function ChipBet({ amount }: { amount: number }) {
  const piles = new Map<Denom, number>();
  for (const denomination of chipsFor(amount, 20)) {
    piles.set(denomination, (piles.get(denomination) ?? 0) + 1);
  }
  return (
    <div className={styles.chipBet} role="list" aria-label="Фишки ставки">
      <TableDefs />
      {[...piles.entries()].map(([denomination, count]) => (
        <div key={denomination} className={styles.chipPile} role="listitem" aria-label={`${count} фишек`}>
          <ChipStack
            amount={denomination * count}
            denominations={[denomination]}
            max={count}
            width={56}
          />
          <strong aria-hidden="true">× {count}</strong>
        </div>
      ))}
    </div>
  );
}
