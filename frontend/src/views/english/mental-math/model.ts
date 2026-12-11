export const MODES = {
  add: { title: 'Сложение', description: 'Быстро складывай номиналы и суммы.', symbol: '+' },
  subtract: { title: 'Вычитание', description: 'Считай разницу и сдачу.', symbol: '−' },
  multiply: { title: 'Умножение', description: 'Тренируй иксы и группы фишек.', symbol: '×' },
  divide: { title: 'Деление', description: 'Разделяй суммы на равные части.', symbol: '÷' },
  read: { title: 'English → число', description: 'Прочитай английское число и введи цифры.', symbol: 'EN → 123' },
  say: { title: 'Число → English', description: 'Назови число по-английски или напиши словами.', symbol: '123 → EN' },
  listen: { title: 'На слух', description: 'Услышь английское число и введи цифры.', symbol: 'Listen' },
  mixed: { title: 'Микс дилера', description: 'Все операции, числа и примеры на английском.', symbol: 'Mix' },
} as const;

export type Mode = keyof typeof MODES;
export type Difficulty = 'easy' | 'medium' | 'hard';
export const LEVELS = {
  easy: { name: 'Новичок', details: 'Числа до 100 · множители 2–5', numberMax: 100, target: 12 },
  medium: { name: 'Практика', details: 'Числа до 500 · множители до 12', numberMax: 500, target: 9 },
  hard: { name: 'Эксперт', details: 'Числа до 9 999 · множители до 100', numberMax: 9999, target: 6 },
} as const;

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');

export function englishNumber(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999999) throw new RangeError('Unsupported number');
  if (n < 20) return ONES[n];
  const join = (head: string, remainder: number) => remainder ? head + ' ' + englishNumber(remainder) : head;
  if (n < 100) return join(TENS[Math.floor(n / 10)], n % 10);
  if (n < 1000) return join(englishNumber(Math.floor(n / 100)) + ' hundred', n % 100);
  return join(englishNumber(Math.floor(n / 1000)) + ' thousand', n % 1000);
}

export type Task = {
  mode: Exclude<Mode, 'mixed'>;
  prompt: string;
  answer: number;
  spoken: string;
  expression: string;
  englishPrompt?: boolean;
  englishAnswer?: boolean;
};

type Random = () => number;
const int = (min: number, max: number, rng: Random) => min + Math.floor(rng() * (max - min + 1));
const pick = <T>(items: readonly T[], rng: Random): T => items[int(0, items.length - 1, rng)];
const operations = ['add', 'subtract', 'multiply', 'divide'] as const;

export function makeTask(mode: Mode, difficulty: Difficulty, rng: Random = Math.random): Task {
  const selected = mode === 'mixed' ? pick([...operations, 'read', 'say', 'listen'] as const, rng) : mode;
  const level = LEVELS[difficulty];
  if (selected === 'read' || selected === 'say' || selected === 'listen') {
    // Revisit easily confused teens/tens even on harder levels.
    const answer = rng() < 0.25 ? pick([13, 14, 15, 16, 17, 18, 19, 30, 40, 50, 60, 70, 80, 90], rng)
      : int(0, level.numberMax, rng);
    const spoken = englishNumber(answer);
    return { mode: selected, prompt: selected === 'read' ? spoken : selected === 'say' ? String(answer) : '', answer, spoken, expression: String(answer) };
  }
  let a: number, b: number, answer: number;
  const max = difficulty === 'easy' ? 50 : difficulty === 'medium' ? 250 : 2500;
  if (selected === 'add' || selected === 'subtract') {
    a = int(1, max, rng);
    b = int(1, selected === 'subtract' ? a : max, rng);
    if (rng() < 0.35) {
      a = pick([5, 10, 25, 50], rng) * int(1, difficulty === 'easy' ? 1 : difficulty === 'medium' ? 5 : 40, rng);
      b = pick([1, 2, 5], rng) * int(1, Math.max(1, Math.floor(a / 5)), rng);
    }
    answer = selected === 'add' ? a + b : a - b;
  } else {
    const factors = difficulty === 'easy' ? [2, 3, 4, 5] : difficulty === 'medium'
      ? [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [7, 8, 9, 12, 15, 20, 25, 35, 50, 100];
    b = pick(factors, rng);
    a = difficulty === 'easy' ? int(1, 20, rng) : difficulty === 'medium'
      ? pick([5, 10, 15, 20, 25, 30, 40, 50].filter(value => value * b <= level.numberMax), rng) : int(10, 99, rng);
    if (selected === 'divide') {
      answer = a;
      a *= b;
    } else answer = a * b;
  }
  const expression = a + ' ' + MODES[selected].symbol + ' ' + b;
  const operator = { add: 'plus', subtract: 'minus', multiply: 'times', divide: 'divided by' }[selected];
  const spoken = englishNumber(a) + ' ' + operator + ' ' + englishNumber(b);
  const englishPrompt = mode === 'mixed' && rng() < 0.45;
  const englishAnswer = mode === 'mixed' && rng() < 0.4;
  return { mode: selected, prompt: englishPrompt ? spoken : expression, answer, spoken, expression, englishPrompt, englishAnswer };
}

export function makeRound(mode: Mode, difficulty: Difficulty, count: number, rng: Random = Math.random): Task[] {
  const tasks: Task[] = [];
  for (let i = 0; i < count; i++) {
    let task = makeTask(mode, difficulty, rng);
    for (let attempt = 0; attempt < 8 && tasks.some(t => t.mode === task.mode && t.expression === task.expression); attempt++) {
      task = makeTask(mode, difficulty, rng);
    }
    tasks.push(task);
  }
  return tasks;
}

function normalizeWords(raw: string) {
  return raw.toLowerCase().trim().replace(/[.!?]+$/, '').replace(/-/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

export function checkAnswer(task: Task, raw: string, fromVoice = false): boolean {
  const cleaned = normalizeWords(raw);
  const words = englishNumber(task.answer);
  // Accept standard British "and" only at the appropriate scale boundary.
  const british = words.replace(/\b(hundred|thousand) (?=(?!.*hundred)\w)/, '$1 and ');
  const digitsOnly = task.mode === 'read' || task.mode === 'listen';
  if ((!digitsOnly || fromVoice) && (cleaned === words || cleaned === british)) return true;
  if ((task.mode === 'say' || task.englishAnswer) && !fromVoice) return false;
  const digits = cleaned.replace(/^(\d{1,3})(,\d{3})+$/, match => match.replace(/,/g, ''));
  return /^\d+$/.test(digits) && Number(digits) === task.answer;
}

export type Result = { task: Task; input: string; correct: boolean; seconds: number };
export type RoundSummary = { count: number; correct: number; accuracy: number; average: number; bestStreak: number };
export function summarize(results: Result[]): RoundSummary {
  let correct = 0, bestStreak = 0, streak = 0, seconds = 0;
  for (const result of results) {
    seconds += result.seconds;
    if (result.correct) { correct++; bestStreak = Math.max(bestStreak, ++streak); }
    else streak = 0;
  }
  return { count: results.length, correct, accuracy: results.length ? Math.round(correct / results.length * 100) : 0,
    average: results.length ? seconds / results.length : 0, bestStreak };
}
