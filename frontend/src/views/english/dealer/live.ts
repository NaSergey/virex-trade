import { amount, blackjackTotal, combination, odds, points, pokerHand, say, RUSSIAN_ODDS, type Mode, type Question } from './model';
import { bestHand, evaluate5, rankOf } from './rank';

export interface TableView {
  players: { label: string; cards: string[]; visible: number }[];
  board: string[];
  wagers: { label: string; value: number }[];
}

type Action = { id: string; title: string };
export type LiveStep = { table: TableView } & (
  { question: Question } | { prompt: string; actions: Action[] }
);
type Flow = Generator<LiveStep, TableView, string>;
export interface Session { mode: Mode; deck: string[]; decisions: string[] }

export function newSession(mode: Mode): Session {
  const deck = [...'23456789TJQKA'].flatMap((rank) => [...'cdhs'].map((suit) => rank + suit));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { mode, deck, decisions: [] };
}

export function liveStep({ mode, deck, decisions }: Session) {
  const flow = ({ russian, holdem, blackjack }[mode])(deck);
  let state = flow.next();
  for (const decision of decisions) {
    if (state.done) break;
    if ('actions' in state.value && !state.value.actions.some(({ id }) => id === decision)) break;
    if ('question' in state.value && decision !== 'correct') break;
    state = flow.next(decision);
  }
  return state;
}

const action = (id: string, title: string): Action => ({ id, title });
const betAction = action('bet', 'Поставить Bet');
const fold = action('fold', 'Пас');
const buy = action('buy', 'Купить шестую карту');
const exchange = action('exchange', 'Обменять одну карту');
const hit = action('hit', 'Добор');
const stand = action('stand', 'Остановиться');
const split = action('split', 'Разделить пару');
const double = action('double', 'Удвоить');

function snapshot(players: TableView['players'], wagers: TableView['wagers'], board: string[] = []): TableView {
  return { players: players.map((hand) => ({ ...hand, cards: [...hand.cards] })), wagers, board: [...board] };
}

function* russian(deck: string[]): Flow {
  const ante = [10, 25, 50, 100][rankOf(deck[40]) % 4];
  const player = [deck[0], deck[2], deck[4], deck[6], deck[8]];
  const dealer = [deck[9], deck[1], deck[3], deck[5], deck[7]];
  let fee = 0;
  let bet = 0;
  let revealed = false;
  const table = () => snapshot([
    { label: 'Рука дилера', cards: dealer, visible: revealed ? dealer.length : 1 },
    { label: 'Игрок', cards: player, visible: player.length },
  ], [{ label: 'Ante', value: ante }, ...fee ? [{ label: 'Плата за карту', value: fee }] : [],
    ...bet ? [{ label: 'Bet', value: bet }] : []]);
  const announce = (question: Question) => ({ table: table(), question });
  let choice = yield { table: table(), prompt: 'Решение игрока после первых пяти карт', actions: [betAction, buy, exchange, fold] };
  if (choice === 'buy' || choice === 'exchange') {
    yield announce(amount('Объяви плату за дополнительную или обменную карту.', 'The fee is', ante));
    fee = ante;
    if (choice === 'buy') {
      player.push(deck[10]);
    } else {
      const index = yield { table: table(), prompt: 'Какую карту игрок отдаёт на обмен?',
        actions: player.map((card, i) => action(String(i), 'Карта ' + (i + 1) + ' · ' + card.toUpperCase())) };
      player[Number(index)] = deck[10];
    }
    choice = yield { table: table(), prompt: 'Решение игрока после получения карты', actions: [betAction, fold] };
  }
  if (choice === 'fold') {
    yield announce(say('Игрок сдаётся. Объяви пас.', 'fold', 'The player folds', ['player folds']));
    yield announce(amount('Сколько возвращается игроку после паса?', 'The total return is', 0));
    return table();
  }
  yield announce(amount('Объяви Bet, равный двум Ante.', 'The bet is', ante * 2));
  bet = ante * 2;
  revealed = true;
  const house = pokerHand(dealer, true);
  const hand = pokerHand(player, true);
  yield announce(combination('The dealer', house.name, 'Вскрой руку дилера и назови комбинацию.'));
  yield announce(combination('The player', hand.name, 'Назови лучшую комбинацию игрока.'));
  let total = 0;
  if (house.name === 'high card') {
    yield announce(say('Дилер без игры. Объяви результат.', 'no qualification', 'The dealer does not qualify', ['no game', "the dealer doesn't qualify"]));
    yield announce(amount('Объяви чистый выигрыш по Ante до вычета платы за карту.', 'The ante wins', ante));
    total = bet + 2 * ante;
  } else if (hand.score > house.score && hand.name !== 'high card') {
    const payable = russianCombinations(player);
    if (payable.second) {
      yield announce(combination('The second hand', payable.second, 'Назови вторую оплачиваемую комбинацию.'));
    }
    const payout = payable.multiplier;
    yield announce(odds(payout, 1));
    yield announce(amount('Объяви выигрыш только по Bet, без возврата ставки.', 'The bet wins', bet * payout));
    yield announce(amount('Объяви возврат только по Bet, включая ставку.', 'The bet returns', bet * (payout + 1)));
    total = bet * (payout + 1) + ante * (fee ? 1 : 2);
  } else if (hand.score === house.score) {
    yield announce(say('Объяви ничью.', 'push', 'The hands tie', ['tie']));
    total = ante + bet;
  } else {
    yield announce(say('Объяви исход.', 'dealer wins', 'The dealer wins'));
  }
  yield announce(amount('Сколько получается всего, включая возвращаемые ставки?', 'The total return is', total));
  return table();
}

type PayName = keyof typeof RUSSIAN_ODDS;

/** A second payable hand must use a card outside the first and vice versa. Kickers do not count. */
export function russianCombinations(cards: string[]) {
  const candidates: { name: PayName; mask: number }[] = [];
  const bestMasks: number[] = [];
  const bestScore = bestHand(cards).score;
  for (let mask = 1; mask < (1 << cards.length); mask++) {
    const used = cards.filter((_, i) => mask & (1 << i));
    const ranks = used.map(rankOf);
    const counts = [...new Set(ranks)].map((rank) => ranks.filter((value) => value === rank).length);
    let name: PayName | undefined;
    if (used.length === 2 && ranks.includes(14) && ranks.includes(13)) name = 'ace king';
    if (used.length === 2 && counts.length === 1) name = 'one pair';
    if (used.length === 3 && counts.length === 1) name = 'three of a kind';
    if (used.length === 4 && counts.length === 1) name = 'four of a kind';
    if (used.length === 4 && counts.length === 2 && counts.every((count) => count === 2)) name = 'two pair';
    if (used.length === 5) {
      if (evaluate5(used) === bestScore) bestMasks.push(mask);
      const ranked = pokerHand(used).name;
      if (ranked === 'straight' || ranked === 'flush' || ranked === 'full house' || ranked === 'straight flush' || ranked === 'royal flush') name = ranked;
    }
    if (name) candidates.push({ name, mask });
  }
  const name = pokerHand(cards, true).name;
  if (name === 'high card') return { multiplier: 0 };
  const first = candidates.filter((candidate) => candidate.name === name &&
    bestMasks.some((mask) => (candidate.mask & mask) === candidate.mask));
  const second = candidates.filter((candidate) => first.some((primary) =>
    (candidate.mask & primary.mask) !== candidate.mask && (candidate.mask & primary.mask) !== primary.mask))
    .sort((a, b) => RUSSIAN_ODDS[b.name] - RUSSIAN_ODDS[a.name])[0];
  return { multiplier: RUSSIAN_ODDS[name] + (second ? RUSSIAN_ODDS[second.name] : 0), second: second?.name };
}

export function blackjackResult(cards: string[], house: string[], stake: number, afterSplit = false) {
  const player = blackjackTotal(cards);
  const dealer = blackjackTotal(house);
  const natural = player.natural && !afterSplit;
  if (player.value > 21 || (dealer.natural && !natural)) return { result: 'loss', profit: 0, total: 0, natural } as const;
  if ((natural && dealer.natural) || (!natural && player.value === dealer.value)) return { result: 'push', profit: 0, total: stake, natural } as const;
  if (natural || dealer.value > 21 || player.value > dealer.value) {
    const profit = stake * (natural ? 1.5 : 1);
    return { result: 'win', profit, total: stake + profit, natural } as const;
  }
  return { result: 'loss', profit: 0, total: 0, natural } as const;
}

function* blackjack(deck: string[]): Flow {
  const stake = [10, 50, 100][rankOf(deck[40]) % 3];
  const hands = [{ cards: [deck[0], deck[2]], stake }];
  const dealer = [deck[1], deck[3]];
  let insurance = 0;
  let visible = 1;
  let drawn = 4;
  const table = () => snapshot([
    { label: 'Дилер', cards: dealer, visible },
    ...hands.map((hand, i) => ({ label: hands.length > 1 ? 'Бокс ' + (i + 1) : 'Игрок', cards: hand.cards, visible: hand.cards.length })),
  ], [
    ...hands.map((hand, i) => ({ label: hands.length > 1 ? 'Ставка ' + (i + 1) : 'Ставка', value: hand.stake })),
    ...insurance ? [{ label: 'Страховка', value: insurance }] : [],
  ]);
  const announce = (question: Question) => ({ table: table(), question });
  yield announce(points('The player', blackjackTotal(hands[0].cards), 'Объяви очки на первых двух картах.'));
  if (rankOf(dealer[0]) === 14) {
    yield announce(say('У дилера открыт туз. Предложи страховку.', 'insurance', 'Insurance is available', ['insurance offered']));
    const choice = yield { table: table(), prompt: 'Решение игрока по страховке', actions: [action('yes', 'Взять страховку'), action('no', 'Отказаться')] };
    if (choice === 'yes') {
      yield announce(amount('Назови размер страховки, половину основной ставки.', 'Insurance is', stake / 2));
      insurance = stake / 2;
    }
  }
  const houseNatural = blackjackTotal(dealer).natural;
  const natural = blackjackTotal(hands[0].cards).natural;
  if (!houseNatural && !natural) {
    const original = hands[0].cards;
    const canSplit = Math.min(10, rankOf(original[0])) === Math.min(10, rankOf(original[1])) &&
      (rankOf(original[0]) === 14) === (rankOf(original[1]) === 14);
    const allowed = [hit, stand, double, ...canSplit ? [split] : []];
    let choice = yield { table: table(), prompt: 'Первое решение игрока', actions: allowed };
    if (choice === 'split') {
      yield announce(say('Объяви сплит и равную вторую ставку.', 'split', 'Split the hand', ['split the pair']));
      const [first, second] = original;
      hands[0].cards = [first, deck[drawn++]];
      hands.push({ cards: [second, deck[drawn++]], stake });
    }
    for (const [i, hand] of hands.entries()) {
      const label = hands.length === 1 ? 'The player' : 'Hand ' + (i === 0 ? 'one' : 'two');
      if (hands.length > 1) {
        yield announce(points(label, blackjackTotal(hand.cards), 'Назови очки бокса ' + (i + 1) + '.'));
        if (rankOf(hand.cards[0]) === 14 || blackjackTotal(hand.cards).value === 21) continue;
        choice = yield { table: table(), prompt: 'Решение игрока для бокса ' + (i + 1), actions: [hit, stand, double] };
      }
      for (;;) {
        if (choice === 'stand') {
          yield announce(say('Объяви остановку игрока.', 'stand', label + ' stands', ['stands']));
          break;
        }
        yield announce(choice === 'double'
          ? say('Объяви удвоение и одну карту.', 'double down', label + ' doubles down', ['double'])
          : say('Объяви добор.', 'hit', 'One card for the player', ['one card']));
        if (choice === 'double') hand.stake *= 2;
        hand.cards.push(deck[drawn++]);
        const score = blackjackTotal(hand.cards);
        yield announce(points(label, score, 'Объяви новые очки игрока.'));
        if (score.value >= 21 || choice === 'double') break;
        choice = yield { table: table(), prompt: 'Следующее решение игрока', actions: [hit, stand] };
      }
    }
  }
  const anyLiveHand = hands.some((hand) => blackjackTotal(hand.cards).value <= 21);
  if (anyLiveHand) {
    visible = dealer.length;
    yield announce(points('The dealer', blackjackTotal(dealer), 'Вскрой руку дилера и объяви очки.'));
  }
  if (!houseNatural && !natural && anyLiveHand) {
    while (blackjackTotal(dealer).value < 17) {
      yield announce(say('Объяви действие дилера по правилам стола.', 'hit', 'The dealer hits', ['dealer hit']));
      dealer.push(deck[drawn++]);
      visible = dealer.length;
      yield announce(points('The dealer', blackjackTotal(dealer), 'Объяви очки дилера после добора.'));
    }
    if (blackjackTotal(dealer).value <= 21) yield announce(say('Объяви остановку дилера.', 'stand', 'The dealer stands', ['dealer stand']));
    else yield announce(say('Объяви перебор дилера.', 'bust', 'The dealer busts', ['dealer busts']));
  }
  let total = 0;
  if (insurance) {
    if (houseNatural) yield announce(odds(2, 1));
    const returned = houseNatural ? 3 * insurance : 0;
    yield announce(amount('Назови возврат по страховке, включая её ставку.', 'Insurance returns', returned));
    total += returned;
  }
  for (const [i, hand] of hands.entries()) {
    const result = blackjackResult(hand.cards, dealer, hand.stake, hands.length > 1);
    const subject = hands.length === 1 ? 'The player' : 'Hand ' + (i === 0 ? 'one' : 'two');
    const wording = result.result === 'push' ? 'push' : result.result === 'win'
      ? result.natural ? 'blackjack' : 'win' : blackjackTotal(hand.cards).value > 21 ? 'bust' : 'loss';
    yield announce(say('Объяви исход ' + (hands.length === 1 ? 'основной руки.' : 'бокса ' + (i + 1) + '.'), wording,
      wording === 'push' ? subject + ' pushes' : wording === 'win' ? subject + ' wins'
        : wording === 'blackjack' ? subject + ' has blackjack' : wording === 'bust' ? subject + ' busts' : subject + ' loses'));
    if (result.result === 'win') {
      yield announce(result.natural ? odds(3, 2) : odds(1, 1));
      yield announce(amount('Объяви чистый выигрыш этой руки.', 'The net win is', result.profit));
    }
    yield announce(amount('Объяви возврат по этой руке вместе со ставкой.', 'The hand returns', result.total));
    total += result.total;
  }
  if (hands.length > 1 || insurance) yield announce(amount('Объяви общий возврат по всем ставкам.', 'The total return is', total));
  return table();
}

function* holdem(deck: string[]): Flow {
  const player = [deck[0], deck[2]], other = [deck[1], deck[3]], board: string[] = [];
  let revealed = false;
  const level = rankOf(deck[40]);
  const small = level === 14 ? 100 : level % 2 ? 5 : 10;
  const big = small * 2;
  const stakes = [0, 0];
  const table = () => snapshot([
    { label: 'Игрок 1 · Баттон', cards: player, visible: revealed ? 2 : 0 },
    { label: 'Игрок 2', cards: other, visible: revealed ? 2 : 0 },
  ], stakes.map((value, i) => ({ label: 'Вклад игрока ' + (i + 1), value })), board);
  const announce = (question: Question) => ({ table: table(), question });
  const call = action('call', 'Колл'), raise = action('raise', 'Рейз'), check = action('check', 'Чек'), bet = action('bet', 'Ставка');
  const streets = [
    { name: 'flop', cards: [deck[5], deck[6], deck[7]] },
    { name: 'turn', cards: [deck[9]] },
    { name: 'river', cards: [deck[11]] },
  ];
  const playerName = (seat: number) => seat === 1 ? 'Player one' : 'Player two';
  function* spokenAction(seat: number, word: string): Flow {
    yield announce(say('Объяви действие игрока ' + seat + '.', word, playerName(seat) + ' ' + word + 's'));
    return table();
  }
  function* accept(seat: number, chips: number, blind?: string): Flow {
    const prior = stakes[seat - 1];
    const label = blind ? ' · ' + blind : '';
    yield announce(amount(
      'Сколько ставит или добавляет игрок ' + seat + ' на этом шаге?' + label,
      playerName(seat) + ' adds', chips,
    ));
    stakes[seat - 1] = prior + chips;
    yield announce(amount('Сколько дилер принял от игрока ' + seat + ' на этом шаге?', 'The dealer takes', stakes[seat - 1] - prior));
    return table();
  }
  function* refund(seat: number): Flow {
    const uncalled = stakes[seat - 1] - stakes[2 - seat];
    if (uncalled > 0) {
      yield announce(amount('Сколько непринятых фишек вернуть игроку ' + seat + '?', playerName(seat) + ' gets back', uncalled));
      stakes[seat - 1] -= uncalled;
    }
    return table();
  }
  const potCall = () => announce(amount('Объяви общий банк.', 'The pot is', stakes[0] + stakes[1]));
  yield* accept(1, small, 'малый блайнд ' + small);
  yield* accept(2, big, 'большой блайнд ' + big);
  yield potCall();
  let winner = 0;
  const preflop = yield { table: table(), prompt: 'Решение игрока 1 на малом блайнде', actions: [call, raise, fold] };
  if (preflop === 'fold') {
    yield* spokenAction(1, 'fold');
    yield* refund(2);
    winner = 2;
  } else {
    yield* spokenAction(1, preflop);
    yield* accept(1, (preflop === 'raise' ? 2 * big : big) - stakes[0]);
    yield* spokenAction(2, preflop === 'raise' ? 'call' : 'check');
    if (preflop === 'raise') yield* accept(2, stakes[0] - stakes[1]);
    yield potCall();
  }
  for (const [index, street] of streets.entries()) {
    if (winner) break;
    board.push(...street.cards);
    yield announce(say('Сдай и объяви улицу.', street.name, 'Here comes the ' + street.name));
    const limit = (index === 0 ? 1 : 2) * big;
    const opponentBets = rankOf(deck[20 + index]) % 2 === 0;
    yield* spokenAction(2, opponentBets ? 'bet' : 'check');
    if (opponentBets) yield* accept(2, limit);
    const choice = yield { table: table(), prompt: 'Решение игрока 1', actions: opponentBets ? [call, raise, fold] : [check, bet] };
    yield* spokenAction(1, choice);
    if (choice === 'fold') {
      yield* refund(2);
      winner = 2;
      break;
    }
    if (choice === 'call') yield* accept(1, stakes[1] - stakes[0]);
    if (choice === 'bet' || choice === 'raise') {
      yield* accept(1, choice === 'raise' ? 2 * limit : limit);
      if (rankOf(deck[30 + index]) < 5) {
        yield* spokenAction(2, 'fold');
        yield* refund(1);
        winner = 1;
        break;
      }
      yield* spokenAction(2, 'call');
      yield* accept(2, stakes[0] - stakes[1]);
    }
    if (index < streets.length - 1) yield potCall();
  }
  if (!winner) {
    revealed = true;
    const first = pokerHand([...player, ...board]), second = pokerHand([...other, ...board]);
    yield announce(combination('Player one', first.name, 'Назови лучшую комбинацию игрока 1.'));
    yield announce(combination('Player two', second.name, 'Назови лучшую комбинацию игрока 2.'));
    winner = first.score === second.score ? 0 : first.score > second.score ? 1 : 2;
  }
  const pot = stakes[0] + stakes[1];
  yield potCall();
  if (winner === 0) {
    yield announce(say('Объяви делёж.', 'split pot', 'The players split the pot'));
    yield announce(amount('Сколько получает каждый?', 'Each player gets', pot / 2));
  } else {
    const name = playerName(winner);
    yield announce(say('Назови победителя.', name, name + ' wins', ['player ' + winner, 'player ' + winner + ' wins']));
    yield announce(amount('Объяви сумму, которую получает победитель.', 'The winner gets', pot));
  }
  return table();
}
