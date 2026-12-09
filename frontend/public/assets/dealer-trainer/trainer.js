const modes = {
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
const chipColors = new Map([
  [100, '#f2f2e9'],
  [500, '#a32835'],
  [1000, '#245293'],
  [2500, '#1f6f39'],
  [10000, '#202024'],
  [50000, '#653889'],
  [100000, '#ef762c']
]);
const chipDenominations = [...chipColors.keys()];
const questions = { bet:'Объявите сумму ставки', product:'Объявите результат умножения',
  profit:'Объявите сумму выигрыша', total:'Объявите общую выплату' };
const prefixes = { bet:'Total bet', product:'The result is', profit:'Winnings', total:'Total return' };
const dollars = new Intl.NumberFormat('en-US', { style:'currency', currency:'USD', minimumFractionDigits:0, maximumFractionDigits:2 });
const display = cents => dollars.format(cents / 100);
const oneOf = items => items[Math.floor(Math.random() * items.length)];
const byId = id => document.getElementById(id);
const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]));
const modeButtons = [...document.querySelectorAll('[data-mode]')];
let mode = 'mixed';
let task, started, completed, recognition;
let bags = {};
let progress = { correct:0, count:0, seconds:0, queue:[] };
try {
  const saved = JSON.parse(localStorage.getItem('dealer-practice-v1'));
  if (saved && Array.isArray(saved.queue)) progress = saved;
} catch {}

function draw(key, items) {
  if (!bags[key]?.length) bags[key] = [...items];
  const index = Math.floor(Math.random() * bags[key].length);
  return bags[key].splice(index, 1)[0];
}

function makeTask(selected) {
  const kind = selected === 'mixed' ? draw('mixed', Object.keys(modes)) : selected;
  if (kind === 'numbers') {
    const chips = Array.from({length:oneOf([2,3,4,5,6])}, () => draw('chips', chipDenominations));
    return { kind, goal:'bet', scenario:'Сложите номиналы фишек.', chips };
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

function renderStats() {
  ui.accuracy.textContent = progress.correct + ' / ' + progress.count;
  ui.average.textContent = progress.count ? Math.round(progress.seconds / progress.count) + ' с' : '—';
  ui['review-count'].textContent = progress.queue.length;
  ui.review.disabled = !progress.queue.length;
}

function stopVoice() {
  const active = recognition;
  recognition = undefined;
  if (active) active.abort();
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const voiceNote = SpeechRecognition
  ? ''
  : 'Микрофон недоступен в этом браузере. Введите сумму вручную.';
function showTask(next, focus = true) {
  stopVoice();
  window.speechSynthesis?.cancel();
  task = next;
  completed = false;
  started = performance.now();
  ui.timer.textContent = '0 с';
  ui.discipline.textContent = modes[task.kind] + (task.kind === 'texas' && task.stakes.length === 4 ? ' · Trips UTH-01' : '');
  ui.question.textContent = questions[task.goal];
  ui.scenario.textContent = task.scenario;
  ui.stakes.replaceChildren();
  ui['voice-note'].textContent = voiceNote;
  if (task.chips) {
    for (const chip of task.chips) {
      const el = document.createElement('span');
      el.className = 'chip';
      el.textContent = display(chip);
      el.style.backgroundColor = chipColors.get(chip);
      el.classList.toggle('chip-light', chip === chipDenominations[0] || chip === chipDenominations.at(-1));
      ui.stakes.append(el);
    }
  } else {
    for (const { name, stake } of task.stakes) {
      const el = document.createElement('div');
      const value = document.createElement('strong');
      el.className = 'stake';
      value.textContent = display(stake);
      el.append(name, value);
      ui.stakes.append(el);
    }
  }
  ui.amount.value = '';
  ui.amount.disabled = false;
  ui.voice.disabled = !SpeechRecognition;
  ui.feedback.hidden = true;
  ui.check.hidden = ui.reveal.hidden = false;
  ui.next.hidden = true;
  if (focus) ui.amount.focus({preventScroll:true});
}

function seconds() { return Math.floor((performance.now() - started) / 1000); }
function calculation() {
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

function finish(revealed = false) {
  if (completed) return;
  const input = DealerRules.parse(ui.amount.value);
  if (!revealed && !Number.isSafeInteger(input)) {
    ui['voice-note'].textContent = 'Введите одну сумму, например 12,50 или twelve dollars and fifty cents.';
    ui.amount.focus();
    return;
  }
  const elapsed = seconds();
  const { value, lines } = calculation();
  const correct = !revealed && input === value;
  completed = true;
  stopVoice();
  progress.count++;
  progress.correct += Number(correct);
  progress.seconds += elapsed;
  const key = JSON.stringify(task);
  progress.queue = progress.queue.filter(queued => JSON.stringify(queued) !== key);
  if (!correct || elapsed > 25) progress.queue.unshift(task);
  progress.queue = progress.queue.slice(0, 50);
  try { localStorage.setItem('dealer-practice-v1', JSON.stringify(progress)); } catch {}
  renderStats();
  ui.timer.textContent = elapsed + ' с';
  ui.verdict.textContent = revealed ? 'Ответ · ' + display(value) :
    correct ? 'Верно · ' + display(value) : 'Вы ответили ' + display(input) + '. Правильно — ' + display(value);
  const noPayment = value === 0 && ['profit','total'].includes(task.goal) &&
    !(task.goal === 'profit' && task.stakes.some(line => line.returned > 0));
  const push = task.goal === 'total' && task.stakes.every(line => line.rate === 0);
  ui.phrase.textContent = noPayment ? 'No payout.' :
    (push ? 'Push. Return ' : prefixes[task.goal] + ': ') + DealerRules.money(value) + '.';
  const list = document.createElement('ul');
  for (const line of lines) {
    const item = document.createElement('li');
    item.textContent = line;
    list.append(item);
  }
  ui.calculation.replaceChildren(list);
  ui.feedback.hidden = ui.next.hidden = false;
  ui.check.hidden = ui.reveal.hidden = true;
  ui.amount.disabled = ui.voice.disabled = true;
  ui.next.focus({preventScroll:true});
}

ui.voice.addEventListener('click', () => {
  if (!SpeechRecognition || recognition || completed) return;
  const attempt = new SpeechRecognition();
  recognition = attempt;
  attempt.lang = 'en-US';
  attempt.onstart = () => {
    if (recognition === attempt) ui['voice-note'].textContent = 'Слушаю…';
  };
  attempt.onresult = event => {
    if (recognition !== attempt) return;
    ui.amount.value = event.results[0][0].transcript;
    ui['voice-note'].textContent = 'Проверьте расшифровку в поле и нажмите «Проверить».';
    ui.amount.focus();
  };
  attempt.onerror = () => {
    if (recognition === attempt) ui['voice-note'].textContent = 'Микрофон или распознавание недоступны. Введите сумму вручную.';
  };
  attempt.onend = () => {
    if (recognition !== attempt) return;
    recognition = undefined;
    if (ui['voice-note'].textContent === 'Слушаю…') ui['voice-note'].textContent = 'Сумма не распознана. Повторите или введите её вручную.';
  };
  try { attempt.start(); } catch {
    recognition = undefined;
    ui['voice-note'].textContent = 'Не удалось запустить микрофон. Введите сумму вручную.';
  }
});

ui.speak.addEventListener('click', () => {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    ui['voice-note'].textContent = 'Озвучка недоступна в этом браузере.';
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(ui.phrase.textContent);
  utterance.lang = 'en-US';
  utterance.rate = 0.86;
  const voices = window.speechSynthesis.getVoices();
  utterance.voice = voices.find(voice => voice.lang === 'en-US') ?? voices.find(voice => /^en\b/.test(voice.lang)) ?? null;
  utterance.onerror = event => {
    if (completed && !['canceled','interrupted'].includes(event.error)) {
      ui['voice-note'].textContent = 'Озвучка не запустилась. Проверьте, доступен ли английский голос в браузере.';
    }
  };
  window.speechSynthesis.speak(utterance);
});

ui['answer-form'].addEventListener('submit', event => { event.preventDefault(); finish(); });
ui.reveal.addEventListener('click', () => finish(true));
ui.next.addEventListener('click', () => showTask(makeTask(mode)));
ui.review.addEventListener('click', () => {
  if (!progress.queue.length) return;
  showTask(progress.queue[progress.queue.length - 1]);
  byId('question').scrollIntoView({block:'nearest'});
});
for (const button of modeButtons) {
  button.addEventListener('click', () => {
    mode = button.dataset.mode;
    for (const control of modeButtons) control.setAttribute('aria-pressed', String(control === button));
    showTask(makeTask(mode));
  });
  button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
}
for (const [title, rates] of Object.entries({ 'Bet · русский покер':DealerRules.russian,
  'Blind · Ultimate Texas Hold’em':DealerRules.blind, 'Trips · UTH-01':DealerRules.trips })) {
  const p = document.createElement('p');
  const heading = document.createElement('strong');
  heading.textContent = title;
  const ratesText = Object.entries(rates).map(([hand, rate]) =>
    DealerRules.names[hand] + ' ' + (rate === 1.5 ? '3:2' : rate + ':1')).join(' · ');
  p.append(heading, document.createElement('br'), ratesText);
  ui.paytables.append(p);
}
setInterval(() => { if (!completed) ui.timer.textContent = seconds() + ' с'; }, 250);
renderStats();
showTask(makeTask(mode), false);
