import DealerRules from './rules.js';

export const modes = {
  numbers: 'Числа и ставки', odds: 'Множители и коэффициенты', russian: 'Русский покер',
  texas: 'Ultimate Texas Hold’em', blackjack: 'Блэкджек · 21'
};
const cases = {
  russian: [
    ['win', 'flush', 'Пара'], ['win', 'quads', 'Две пары'], ['win', 'trips', 'Пара'],
    ['win', 'full', 'Флеш'], ['tie', 'straight', 'Стрит того же ранга'],
    ['lose', 'twoPair', 'Тройка'], ['win', 'pair', 'Дама старшая', false]
  ],
  texas: [
    ['win', 'straight', 'Две пары'], ['win', 'flush', 'Стрит'],
    ['win', 'quads', 'Фулл-хаус'], ['win', 'full', 'Тройка'],
    ['win', 'pair', 'Туз старший', false], ['lose', 'high', 'Туз старший', false],
    ['tie', 'straight', 'Стрит того же ранга'], ['lose', 'trips', 'Стрит'],
    ['win', 'trips', 'Пара']
  ],
  blackjack: [
    ['blackjack', 'Игрок A♠ K♥ · Дилер 9♣ 9♦', '3:2'],
    ['blackjack', 'Игрок A♦ J♠ · Дилер 10♥ 8♣', '6:5'],
    ['win', 'Игрок 7♠ 5♥ 9♣ (21) · Дилер 10♦ 9♥ (19)'],
    ['win', 'Игрок 10♠ 8♣ (18) · Дилер 9♦ 6♣ 8♥ (перебор)'],
    ['tie', 'Игрок 10♠ 8♥ · Дилер K♣ 8♦ (по 18)'],
    ['tie', 'Игрок A♠ K♥ · Дилер A♣ Q♦ (два блэкджека)'],
    ['lose', 'Игрок 10♠ 7♥ (17) · Дилер Q♣ K♦ (20)']
  ]
};
const drills = [
  { label:'×3', rate:3 }, { label:'×10', rate:10 }, { label:'×20', rate:20 },
  { label:'×1,5', rate:1.5 }, { label:'3:2', rate:1.5 }, { label:'6:5', rate:1.2 },
  { label:'5:2', rate:2.5 }, { label:'10:1', rate:10 }, { label:'20:1', rate:20 }
];
const outcomes = { win:'Игрок выиграл', lose:'Игрок проиграл', tie:'Ничья · Push', blackjack:'Натуральный блэкджек' };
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
const chipDenominations = [...chipColors.keys()];
export const questions = { bet:'Сумма ставки', product:'Результат умножения',
  profit:'Сумма выигрыша', total:'Общая выплата' };
const prefixes = { bet:'Total bet', product:'The result is', profit:'Winnings', total:'Total return' };
const dollars = new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', minimumFractionDigits:0, maximumFractionDigits:2 });
export const display = cents => dollars.format(cents / 100);
const oneOf = items => items[Math.floor(Math.random() * items.length)];
export function createDeck() {
  const bags = {};
  function draw(key, items) {
    if (!bags[key]?.length) bags[key] = [...items];
    const index = Math.floor(Math.random() * bags[key].length);
    return bags[key].splice(index, 1)[0];
  }
  function next() {
    const kind = draw('mixed', Object.keys(modes));
    if (kind === 'numbers') {
      const chips = Array.from({length:oneOf([2,3,4,5,6])}, () => draw('chips', chipDenominations));
      return { kind, goal:'bet', scenario:'', chips };
    }
    const amount = oneOf([500, 700, 1250, 1500, 1750, 2500, 3500, 4500, 6500, 8500]);
    if (kind === 'odds') {
      const { label, rate } = draw(kind, drills);
      const multiplier = label.startsWith('×');
      const goal = multiplier ? 'product' : oneOf(['profit','total']);
      return { kind, goal, rate, label, scenario:multiplier ? 'Умножьте сумму на ' + label.slice(1) + '.' :
        'Ставка выиграла. Коэффициент ' + label + '.', stakes:[{name:multiplier ? 'Исходная сумма' : 'Ставка', stake:amount}] };
    }
    const [result, description, detail, qualifies = true] = draw(kind, cases[kind]);
    const goal = result === 'tie' ? 'total' : oneOf(['total','profit']);
    const playMultiple = oneOf([1,2,3,4]);
    const parameters = {
      ante:amount, bet:kind === 'russian' ? 2 * amount : amount, play:playMultiple * amount,
      side:kind === 'texas' && (description === 'trips' || oneOf([true,false])) ? oneOf([500,1000,1500]) : 0,
      hand:description, result, qualifies, odds:detail
    };
    const scenario = kind === 'blackjack'
      ? description + '. ' + outcomes[result] + (detail ? ' · ' + detail : '') + '.'
      : 'Игрок — ' + DealerRules.names[description] + '. Дилер — ' + detail + '. ' +
        (qualifies ? '' : 'Дилер без квалификации. ') + outcomes[result] + '.';
    return { kind, goal, scenario, stakes:DealerRules.settle(kind, parameters) };
  }

  return { next };
}

export function calculation(task) {
  if (task.chips) {
    const value = task.chips.reduce((sum, chip) => sum + chip, 0);
    return { value, lines:[task.chips.map(display).join(' + ') + ' = ' + display(value)] };
  }
  let stakes = task.stakes;
  if (task.kind === 'odds') {
    const { name, stake } = stakes[0];
    const profit = Math.round(stake * task.rate);
    if (task.goal === 'product') {
      return { value:profit, lines:[display(stake) + ' ' + task.label + ' = ' + display(profit)] };
    }
    stakes = [{ name, stake, rate:task.rate, profit, returned:stake, total:profit + stake }];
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
  const noPayment = value === 0 && ['profit','total'].includes(task.goal) &&
    !(task.goal === 'profit' && task.stakes.some(line => line.returned > 0));
  const push = task.goal === 'total' && task.stakes.every(line => line.rate === 0);
  return noPayment ? 'No payout.' :
    (push ? 'Push. Return ' : prefixes[task.goal] + ': ') + DealerRules.money(value) + '.';
}