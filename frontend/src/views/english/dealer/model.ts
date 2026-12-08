import { bestHand, rankOf } from './rank';

export const MODES = ['russian', 'holdem', 'blackjack'] as const;
export type Mode = (typeof MODES)[number];
export const LABELS: Record<Mode, string> = {
  russian: 'Русский покер', holdem: 'Техасский холдем', blackjack: 'Двадцать одно',
};

export const RUSSIAN_ODDS = {
  'ace king': 1, 'one pair': 1, 'two pair': 2, 'three of a kind': 3, straight: 4,
  flush: 5, 'full house': 7, 'four of a kind': 20, 'straight flush': 50, 'royal flush': 100,
} as const;

const NAMES = {
  high: 'high card', pair: 'one pair', twoPair: 'two pair', trips: 'three of a kind',
  straight: 'straight', flush: 'flush', fullHouse: 'full house', quads: 'four of a kind',
  straightFlush: 'straight flush',
} as const;

export interface Question {
  prompt: string;
  sample: string;
  phrase: string;
  accepts: string[];
  player?: number;
  dealer?: number;
  board?: number;
}

const ones = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');

function numberWords(value: number): string {
  if (value < 20) return ones[value];
  const join = (head: string, rest: number) => rest ? head + ' ' + numberWords(rest) : head;
  if (value < 100) return join(tens[Math.floor(value / 10)], value % 10);
  if (value < 1000) return join(numberWords(Math.floor(value / 100)) + ' hundred', value % 100);
  return join(numberWords(Math.floor(value / 1000)) + ' thousand', value % 1000);
}

function normalizeSpeech(value: string) {
  return value.toLowerCase().replace(/(?<=\d),(?=\d{3}\b)/g, '')
    .replace(/\b\d+\.\d+\b/g, (decimal) => String(Number(decimal))).replace(/[^a-z0-9.]+/g, ' ')
    .replace(/\.(?=\s|$)/g, '').replace(/\ba (hundred|thousand)\b/g, 'one $1')
    .replace(/\b(?:and|a|the)\b/g, ' ').trim().replace(/\s+/g, ' ');
}

export function matches(answer: string, question: Question) {
  const heard = normalizeSpeech(answer);
  return heard.length > 0 && question.accepts.some((candidate) => normalizeSpeech(candidate) === heard);
}

export function say(prompt: string, sample: string, phrase: string, aliases: string[] = []): Question {
  return { prompt, sample, phrase, accepts: [sample, phrase, ...aliases] };
}

export function amount(prompt: string, lead: string, value: number): Question {
  const dollars = Math.floor(value);
  const cents = Math.round((value - dollars) * 100);
  const words = numberWords(dollars);
  const sample = words + (dollars === 1 ? ' dollar' : ' dollars') + (cents ? ' and ' + numberWords(cents) + ' cents' : '');
  const withPoint = cents ? words + ' point ' + numberWords(cents / 10) : words;
  return say(prompt, sample, lead + ' ' + sample, [
    String(value), withPoint, lead + ' ' + value, lead + ' ' + withPoint,
    value + ' dollars', lead + ' ' + value + ' dollars',
    ...(!cents ? [] : [words + ' ' + numberWords(cents), dollars + ' dollars ' + cents + ' cents']),
  ]);
}

export function odds(top: number, bottom: number): Question {
  const sample = numberWords(top) + ' to ' + numberWords(bottom);
  return say('Объяви коэффициент выплаты по выигравшей ставке.', sample, 'Pays ' + sample, [
    top + ':' + bottom, top + ' to ' + bottom, 'pays ' + top + ':' + bottom, 'pays ' + top + ' to ' + bottom,
  ]);
}

export function points(subject: string, total: ReturnType<typeof blackjackTotal>, prompt: string): Question {
  const value = numberWords(total.value);
  const hand = total.soft ? 'soft ' : 'hard ';
  return say(prompt, value, subject + ' has ' + value, [
    String(total.value), total.value + ' points', value + ' points', subject + ' has ' + total.value,
    subject + ' has ' + total.value + ' points', subject + ' has ' + value + ' points',
    hand + value, hand + total.value, subject + ' has ' + hand + value, subject + ' has ' + hand + total.value,
  ]);
}

export function pokerHand(cards: string[], russian = false): { name: keyof typeof RUSSIAN_ODDS | 'high card'; score: number } {
  const hand = bestHand(cards);
  const ranks = hand.best.map(rankOf).sort((a, b) => b - a);
  const name = hand.category === 'straightFlush' && ranks[0] === 14 && ranks[1] === 13 ? 'royal flush'
    : russian && hand.category === 'high' && ranks[0] === 14 && ranks[1] === 13 ? 'ace king'
    : NAMES[hand.category];
  return { name, score: hand.score };
}

export function combination(subject: string, name: string, prompt: string): Question {
  const aliases: Record<string, string[]> = {
    'one pair': ['pair'], 'two pair': ['two pairs'], 'ace king': ['ace and king', 'ace king high'],
    'three of a kind': ['trips', 'three of kind'], 'four of a kind': ['quads', 'four of kind'],
    'high card': ['high card only'],
  };
  return say(prompt, name, subject + ' has ' + name, (aliases[name] ?? []).flatMap((alias) => [alias, subject + ' has ' + alias]));
}

export function blackjackTotal(cards: string[]) {
  const ranks = cards.map(rankOf);
  const hard = ranks.reduce((sum, rank) => sum + (rank === 14 ? 1 : Math.min(10, rank)), 0);
  const soft = ranks.includes(14) && hard + 10 <= 21;
  return { value: hard + (soft ? 10 : 0), soft, natural: cards.length === 2 && soft && hard === 11 };
}

const cards = (text: string) => text.split(' ');
const RUSSIAN_CASES = [
  { player: '7s 7d 7h 9c 2d', dealer: 'Jd Jh 4s 8c 3d', ante: 50 },
  { player: '5s 6d 7h 8c 9d', dealer: 'As Kd 4s 8h 3d', ante: 25 },
  { player: 'Js Jh 6c 8d 3c', dealer: 'Qs Td 7h 4c 2d', ante: 10 },
  { player: '5s 5d 6c 8d 3c', dealer: 'Qs Qd 7h 4c 2d', ante: 5 },
  { player: 'Qs Qh 7d 4s 2h', dealer: 'Qd Qc 7s 4h 2d', ante: 25 },
  { player: 'Ts Js Qs Ks As', dealer: '8h 8c 7s 4h 2d', ante: 50 },
  { player: '9c 9d 9h 9s 2d', dealer: 'Ah Kh 7s 4h 2s', ante: 100 },
  { player: '2c 5c 7c Tc Qc', dealer: '8h 8c 7s 4h 2d', ante: 25 },
  { player: '9c 9d 9h 4s 4d', dealer: '8h 8c 7s 4h 2d', ante: 25 },
  { player: '4c 5c 6c 7c 8c', dealer: '8h 8s 7s 4h 2d', ante: 25 },
  { player: '9c 9d 4h 4s 2d', dealer: '8h 8s 7s 4c 2s', ante: 25 },
  { player: 'As Kh Js 7s 2c', dealer: 'Ah Kd Ts 6h 3c', ante: 25 },
  { player: '5s 5d Jh 9s 2c', dealer: 'Ah Kd Ts 6h 3c', ante: 25 },
];
const HOLDEM_CASES = [
  { player: 'As Ks', dealer: 'Qd Qh', board: 'Ts Js Qs 4c 2d', stake: 50 },
  { player: 'Ah 2d', dealer: 'As Kh', board: 'Tc Jd Qs Kc Ac', stake: 25 },
  { player: '9d 9h', dealer: '8d 8h', board: '9s 8s 8c 4c 2d', stake: 100 },
  { player: 'Ah Qd', dealer: 'As Jc', board: 'Ac 7d 6s 4c 2d', stake: 25 },
];
const BJ_CASES = [
  { player: 'As 6d 4h', dealer: '9c 7d 2c', stake: 50, hit: true },
  { player: 'As Kd', dealer: '9c 7d', stake: 25 },
  { player: 'Ts 8d', dealer: 'As 7c', stake: 100 },
  { player: 'Ts 6d Kc', dealer: '9c 5d', stake: 10, hit: true },
  { player: 'Ts 8d', dealer: '9c 6d 8s', stake: 5 },
  { player: '9s Kd', dealer: 'Ac Qd', stake: 50 },
  { player: 'As Kh', dealer: 'Ac Qd', stake: 50 },
  { player: 'Ts 8d', dealer: 'As 6c', stake: 25 },
];

export interface Deal {
  player: string[];
  dealer: string[];
  board?: string[];
  wagers: { label: string; value: number }[];
  steps: Question[];
}

function russianDeal(index: number): Deal {
  const row = RUSSIAN_CASES[index];
  const player = cards(row.player), dealer = cards(row.dealer);
  const hand = pokerHand(player, true), house = pokerHand(dealer, true);
  const qualifies = house.name !== 'high card';
  const bet = row.ante * 2;
  const steps = [
    { ...amount('Игрок продолжает. Объяви требуемую ставку Bet (двойное ante).', 'The bet is', bet), dealer: 1 },
    combination('The dealer', house.name, 'Вскрой руку дилера и назови комбинацию.'),
    qualifies ? combination('The player', hand.name, 'Назови комбинацию игрока.') :
      say('Объяви, что дилер не прошёл квалификацию.', 'no qualification', 'The dealer does not qualify', ["dealer doesn't qualify", 'no game']),
  ];
  if (!qualifies) {
    steps.push(amount('Сколько чистого выигрыша приносит ante при отсутствии игры?', 'The ante wins', row.ante));
    steps.push(amount('Сколько вернуть всего, включая исходные ante и Bet?', 'The total return is', bet + 2 * row.ante));
  } else if (hand.score > house.score && hand.name !== 'high card') {
    const multiplier = RUSSIAN_ODDS[hand.name];
    steps.push(odds(multiplier, 1));
    steps.push(amount('Сколько игрок выиграл по Bet без возврата ставки?', 'The net win is', bet * multiplier));
    steps.push(amount('Сколько вернуть по Bet, включая саму ставку?', 'The bet returns', bet * (multiplier + 1)));
    steps.push(amount('Сколько вернуть всего, включая выплату и ставку Ante?', 'The total return is', bet * (multiplier + 1) + 2 * row.ante));
  } else {
    steps.push(hand.score === house.score
      ? say('Объяви ничью.', 'push', 'The hands tie', ['tie', 'it is a push'])
      : say('Объяви исход раздачи.', 'dealer wins', 'The dealer wins'));
    steps.push(amount('Сколько фишек всего возвращается игроку?', 'The total return is', hand.score === house.score ? bet + row.ante : 0));
  }
  return { player, dealer, wagers: [{ label: 'Ante', value: row.ante }, { label: 'Bet', value: bet }], steps };
}

function holdemDeal(index: number): Deal {
  const row = HOLDEM_CASES[index];
  const player = cards(row.player), dealer = cards(row.dealer), board = cards(row.board);
  const first = pokerHand([...player, ...board]), second = pokerHand([...dealer, ...board]);
  const pot = row.stake * 2;
  const steps = [
    { ...say('Сдай флоп и объяви улицу.', 'flop', 'Here comes the flop', ['the flop']), board: 3, player: 0, dealer: 0 },
    { ...say('Сдай тёрн и объяви улицу.', 'turn', 'Here comes the turn', ['the turn']), board: 4, player: 0, dealer: 0 },
    { ...say('Сдай ривер и объяви улицу.', 'river', 'Here comes the river', ['the river']), board: 5, player: 0, dealer: 0 },
    combination('Player one', first.name, 'На вскрытии назови комбинацию игрока 1.'),
    combination('Player two', second.name, 'Назови комбинацию игрока 2.'),
    amount('Объяви размер банка.', 'The pot is', pot),
  ];
  if (first.score === second.score) {
    steps.push(say('Объяви делёж банка.', 'split pot', 'The players split the pot', ['chop the pot', 'the pot is split']));
    steps.push(amount('Сколько получает каждый игрок из банка?', 'Each player gets', pot / 2));
  } else {
    const winner = first.score > second.score ? 'one' : 'two';
    steps.push(say('Кто выигрывает банк?', 'player ' + winner, 'Player ' + winner + ' wins', [
      'player ' + (winner === 'one' ? 1 : 2), 'player ' + (winner === 'one' ? 1 : 2) + ' wins',
    ]));
    steps.push(amount('Сколько получает победитель из банка?', 'The winner gets', pot));
  }
  return { player, dealer, board, wagers: [{ label: 'Вклад игрока 1', value: row.stake }, { label: 'Вклад игрока 2', value: row.stake }], steps };
}

function blackjackDeal(index: number): Deal {
  const row = BJ_CASES[index];
  const player = cards(row.player), dealer = cards(row.dealer);
  const initial = blackjackTotal(player.slice(0, 2)), hand = blackjackTotal(player);
  const house = blackjackTotal(dealer);
  const steps: Question[] = [{ ...points('The player', initial, 'Назови очки игрока на первых двух картах.'), player: 2, dealer: 1 }];
  if (row.hit) {
    steps.push({ ...say('Игрок просит карту. Объяви добор.', 'hit', 'One card for the player', ['one card', 'hit please']), player: 2, dealer: 1 });
    steps.push({ ...points('The player', hand, 'Назови новые очки игрока.'), dealer: 1 });
  }
  if (hand.value <= 21) {
    for (let count = 2; count <= dealer.length; count++) {
      const total = blackjackTotal(dealer.slice(0, count));
      steps.push({ ...points('The dealer', total, 'Назови очки дилера.'), dealer: count });
      if (!hand.natural && !total.natural && total.value <= 21) {
        const action = total.value < 17 ? 'hit' : 'stand';
        steps.push({ ...say('Объяви действие дилера по правилам стола.', action, 'The dealer ' + action + 's', ['dealer ' + action]), dealer: count });
      }
    }
  }
  const loss = hand.value > 21 || (house.natural && !hand.natural) || (!hand.natural && house.value <= 21 && house.value > hand.value);
  const tie = !loss && ((hand.natural && house.natural) || (!hand.natural && !house.natural && hand.value === house.value));
  const visible = { dealer: hand.value > 21 ? 1 : dealer.length };
  if (loss || tie) {
    steps.push({ ...(tie ? say('Объяви ничью.', 'push', 'It is a push', ['tie'])
      : hand.value > 21 ? say('Объяви перебор игрока.', 'bust', 'The player busts', ['player busts', 'busted'])
      : say('Объяви исход раздачи.', 'dealer wins', 'The dealer wins')), ...visible });
    steps.push({ ...amount('Сколько возвращается игроку?', 'The total return is', tie ? row.stake : 0), ...visible });
  } else {
    const profit = row.stake * (hand.natural ? 1.5 : 1);
    steps.push({ ...say('Объяви исход раздачи.', hand.natural ? 'blackjack' : 'player wins',
      hand.natural ? 'The player has blackjack' : 'The player wins', hand.natural ? ['black jack', 'natural blackjack'] : []), ...visible });
    steps.push({ ...(hand.natural ? odds(3, 2) : odds(1, 1)), ...visible });
    steps.push({ ...amount('Сколько составил чистый выигрыш?', 'The net win is', profit), ...visible });
    steps.push({ ...amount('Сколько вернуть со ставкой?', 'The total return is', row.stake + profit), ...visible });
  }
  return { player, dealer, wagers: [{ label: 'Ставка', value: row.stake }], steps };
}

const DEALS = {
  russian: { count: RUSSIAN_CASES.length, create: russianDeal },
  holdem: { count: HOLDEM_CASES.length, create: holdemDeal },
  blackjack: { count: BJ_CASES.length, create: blackjackDeal },
};

export function dealFor(mode: Mode, round: number) {
  const set = DEALS[mode];
  return set.create(round % set.count);
}
