import DealerRules from './rules.js';

const hands = {
  russian: [
    ['win', 'flush', 'Пара', 'profit'],
    ['win', 'pair', 'Дама старшая', 'total', false],
    ['tie', 'straight', 'Стрит того же ранга', 'total'],
    ['win', 'quads', 'Две пары', 'profit'],
  ],
  texas: [
    ['win', 'flush', 'Стрит', 'profit'],
    ['lose', 'trips', 'Стрит', 'total'],
    ['tie', 'straight', 'Стрит того же ранга', 'total'],
    ['win', 'full', 'Тройка', 'profit'],
  ],
  blackjack: [
    ['blackjack', 'Игрок A♠ K♥ · Дилер 9♣ 9♦', '3:2', 'profit'],
    ['blackjack', 'Игрок A♦ J♠ · Дилер 10♥ 8♣', '6:5', 'total'],
    ['tie', 'Игрок 10♠ 8♥ · Дилер K♣ 8♦ (по 18)', null, 'total'],
    ['win', 'Игрок 7♠ 5♥ 9♣ (21) · Дилер 10♦ 9♥ (19)', null, 'profit'],
  ],
};

const numberRanges = [
  [0, 10, 7],       // 0–9
  [10, 10, 3],      // 10–19
  [2, 8, 5, 10],   // 20, 30, …, 90
  [21, 72, 29],    // compound two-digit numbers
  [100, 900, 37],  // hundreds
  [1000, 9000, 113], // thousands
];
const stacks = [
  [500, 1000, 2500],
  [2500, 2500, 10000, 100],
  [50000, 10000, 2500, 500],
  [100000, 50000, 10000, 1000, 100],
];
const sumLengths = [2, 3];
const drills = [
  { label:'×3', numerator:3, denominator:null, goal:'product' },
  { label:'3:1', numerator:3, denominator:1, goal:'profit' },
  { label:'×10', numerator:10, denominator:null, goal:'product' },
  { label:'×20', numerator:20, denominator:null, goal:'product' },
  { label:'3:2', numerator:3, denominator:2, goal:'total' },
  { label:'6:5', numerator:6, denominator:5, goal:'profit' },
];

export const course = [
  { kind:'numbers', label:'Числа и суммы ставок', length:numberRanges.length + stacks.length + sumLengths.length },
  { kind:'odds', label:'Коэффициенты и выплаты', length:drills.length * 2 },
  { kind:'russian', label:'Русский покер', length:hands.russian.length },
  { kind:'texas', label:'Ultimate Texas Hold’em', length:hands.texas.length },
  { kind:'blackjack', label:'Блэкджек · 21', length:hands.blackjack.length },
];
const outcomes = { win:'Игрок выиграл', lose:'Игрок проиграл', tie:'Ничья · Push', blackjack:'Натуральный блэкджек' };
export const questions = {
  number:'Назовите число по-английски',
  bet:'Назовите сумму ставки',
  sum:'Сложите суммы',
  coefficient:'Произнесите коэффициент',
  product:'Назовите результат умножения',
  profit:'Объявите выигрыш',
  total:'Объявите общую выплату',
};
const prefixes = { bet:'Total bet', sum:'The total is', product:'The result is', profit:'Winnings', total:'Total return' };
const dollars = new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', minimumFractionDigits:0, maximumFractionDigits:2 });
export const display = cents => dollars.format(cents / 100);
const integer = new Intl.NumberFormat('en-US');
export const displayNumber = value => integer.format(value);
export const displayAnswer = (task, value) => typeof value === 'number'
  ? (task.goal === 'number' ? displayNumber(value) : display(value))
  : value;
const amounts = [500, 700, 1250, 1500, 1750, 2500, 3500, 4500, 6500, 8500];
const sideStakes = [500, 1000, 1500];

export function courseTask(stage, step, variant = 0) {
  const { kind } = course[stage];
  if (kind === 'numbers') {
    if (step < numberRanges.length) {
      const [start, range, stride, scale = 1] = numberRanges[step];
      let number = (start + (variant * stride + step * 7) % range) * scale;
      if (step === 3) {
        // Map 0–71 to the nine compound values in each decade from 21 to 99.
        const offset = number - 21;
        number = 21 + Math.floor(offset / 9) * 10 + offset % 9;
      }
      return { kind, goal:'number', scenario:'', number };
    }
    const stackIndex = step - numberRanges.length;
    if (stackIndex >= stacks.length) {
      const count = sumLengths[stackIndex - stacks.length];
      const terms = Array.from({ length:count }, (_, index) =>
        amounts[(variant * 3 + stackIndex + index * 4) % amounts.length],
      );
      return { kind, goal:'sum', scenario:'', terms };
    }
    const variation = [...chipColors.keys()][(variant + stackIndex) % chipColors.size];
    return { kind, goal:'bet', scenario:'', chips:[...stacks[stackIndex], variation] };
  }

  const amount = amounts[(variant * 3 + step * 7 + stage) % amounts.length];
  if (kind === 'odds') {
    const coefficient = drills[Math.floor(step / 2)];
    const { label, numerator, denominator, goal } = coefficient;
    if (step % 2 === 0) return { kind, goal:'coefficient', coefficient, scenario:'' };
    return {
      kind, goal, coefficient, label, rate:numerator / (denominator ?? 1),
      scenario:goal === 'product' ? '' : goal === 'total' ? 'Включите возврат ставки.' : 'Посчитайте выигрыш без возврата ставки.',
      stakes:[{name:goal === 'product' ? 'Исходная сумма' : 'Ставка', stake:amount}],
    };
  }

  const [result, description, detail, goal, qualifies = true] = hands[kind][step];
  const parameters = {
    ante:amount, bet:kind === 'russian' ? 2 * amount : amount, play:(1 + (variant + step) % 4) * amount,
    side:kind === 'texas' ? sideStakes[(variant + step) % sideStakes.length] : 0,
    hand:description, result, qualifies, odds:detail,
  };
  const scenario = kind === 'blackjack'
    ? description + '. ' + outcomes[result] + (detail ? ' · ' + detail : '') + '.'
    : 'Игрок — ' + DealerRules.names[description] + '. Дилер — ' + detail + '. ' +
      (qualifies ? '' : 'Дилер без квалификации. ') + outcomes[result] + '.';
  return { kind, goal, scenario, stakes:DealerRules.settle(kind, parameters) };
}

function coefficientWords({ numerator, denominator }) {
  if (denominator === null) return DealerRules.words(numerator) + ' times';
  return DealerRules.words(numerator) + ' to ' + DealerRules.words(denominator);
}

export function parseAnswer(task, raw) {
  if (task.goal === 'number') {
    const trimmed = raw.toLowerCase().trim().replace(/[.!?]+$/, '');
    const normalized = /^\d{1,3}(?:,\d{3})+$/.test(trimmed) ? trimmed.replaceAll(',', '') : trimmed;
    const number = DealerRules.integerWords(normalized);
    return Number.isSafeInteger(number) && number >= 0 ? number : null;
  }
  if (task.goal !== 'coefficient') {
    const amount = DealerRules.parse(raw);
    return Number.isSafeInteger(amount) ? amount : null;
  }

  const normalized = raw.toLowerCase().trim().replace(/[.!?]+$/, '');
  const ratio = normalized.split(/\s*(?::|\/|\bto\b)\s*/);
  if (ratio.length === 2) {
    const [left, right] = ratio.map(value => DealerRules.integerWords(value.trim()));
    return left > 0 && right > 0 ? left + ':' + right : null;
  }
  const multiplier = normalized.match(/^(?:times\s+|[x×]\s*)(.+)$|^(.+?)(?:\s+times|\s*[x×])$/);
  if (!multiplier) return null;
  const count = DealerRules.integerWords((multiplier[1] ?? multiplier[2]).trim());
  return count > 0 ? '×' + count : null;
}

// Номиналы в центах. Цвета основаны на палитре игровых фишек Нью-Джерси.
export const chipColors = new Map([
  [100, '#f2f2e9'],
  [500, '#a32835'],
  [1000, '#245293'],
  [2500, '#1f6f39'],
  [10000, '#202024'],
  [50000, '#653889'],
  [100000, '#ef762c']
]);

export function calculation(task) {
  if (task.goal === 'number') {
    const parts = String(task.number).split('').map((digit, index, digits) =>
      Number(digit) * 10 ** (digits.length - index - 1),
    ).filter(Boolean);
    const breakdown = parts.map(displayNumber).join(' + ');
    return { value:task.number, lines:parts.length > 1 ? [displayNumber(task.number) + ' = ' + breakdown] : [] };
  }
  if (task.goal === 'coefficient') {
    const phrase = coefficientWords(task.coefficient);
    return { value:task.coefficient.label, lines:[task.coefficient.label + ' — ' + phrase + '.'] };
  }
  const addends = task.chips ?? task.terms;
  if (addends) {
    const value = addends.reduce((sum, amount) => sum + amount, 0);
    return { value, lines:[addends.map(display).join(' + ') + ' = ' + display(value)] };
  }
  const stakes = task.stakes;
  if (task.kind === 'odds') {
    const { stake } = stakes[0];
    const { numerator, denominator } = task.coefficient;
    const profit = Math.round(stake * task.rate);
    const expression = display(stake) + ' × ' + numerator +
      (denominator > 1 ? ' ÷ ' + denominator : '') + ' = ' + display(profit);
    if (task.goal === 'product') return { value:profit, lines:[expression] };
    const total = profit + stake;
    return {
      value:task.goal === 'total' ? total : profit,
      lines:['Выигрыш: ' + expression, display(profit) + ' + ' + display(stake) + ' возврата = ' + display(total) + ' общей выплаты'],
    };
  }
  const sum = field => stakes.reduce((total, line) => total + line[field], 0);
  const lines = stakes.map(({name, stake, rate, profit, returned}) => {
    if (rate < 0) return name + ' · ' + display(stake) + ' проиграно';
    if (rate === 0) return name + ' · возврат ' + display(returned);
    return name + ' · ' + display(stake) + ' × ' + rate.toLocaleString('ru-RU') + ' = ' + display(profit) + ' выигрыша';
  });
  lines.push('Выигрыш ' + display(sum('profit')) + ' + возврат ' + display(sum('returned')) + ' = общая выплата ' + display(sum('total')));
  return { value:sum(task.goal), lines };
}

export function announcement(task, value) {
  if (task.goal === 'number') return DealerRules.words(value) + '.';
  if (task.goal === 'coefficient') return coefficientWords(task.coefficient) + '.';
  const noPayment = value === 0 && ['profit','total'].includes(task.goal) &&
    !(task.goal === 'profit' && task.stakes.some(line => line.returned > 0));
  const push = task.goal === 'total' && task.stakes.every(line => line.rate === 0);
  return noPayment ? 'No payout.' :
    (push ? 'Push. Return ' : prefixes[task.goal] + ': ') + DealerRules.money(value) + '.';
}