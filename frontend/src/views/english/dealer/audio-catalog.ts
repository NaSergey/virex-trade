import { audioId } from '../model/audio';
import { amount, combination, dealFor, MODES, odds, points, RUSSIAN_ODDS, type Question } from './model';

const range = (count: number, start = 0, step = 1) => Array.from({ length: count }, (_, i) => start + i * step);

/** All dealer texts, including the numeric domains of the live tables. */
export function dealerVoiceCatalog() {
  const texts = new Set<string>();
  const add = (...values: string[]) => { values.forEach((text) => texts.add(text)); };
  const question = ({ sample, phrase }: Question) => add(sample, phrase);
  const money = (lead: string, values: readonly number[]) => {
    for (const value of new Set(values)) question(amount('', lead, value));
  };

  // Scenario fixtures are fixed. Live domains below also include folds, exchanges and splits.
  for (const mode of MODES) {
    for (let round = 0; round < 32; round++) dealFor(mode, round).steps.forEach(question);
  }

  const hands = ['high card', ...Object.keys(RUSSIAN_ODDS)];
  for (const subject of ['The dealer', 'The player', 'The second hand', 'Player one', 'Player two']) {
    for (const hand of hands) question(combination(subject, hand, ''));
  }
  for (const subject of ['The dealer', 'The player', 'Hand one', 'Hand two']) {
    for (const value of range(30, 2)) question(points(subject, { value, natural: false, soft: false }, ''));
  }

  const oddsTable = [...new Set(Object.values(RUSSIAN_ODDS))];
  const factors = [...new Set([...oddsTable, ...oddsTable.flatMap((a) => oddsTable.map((b) => a + b))])];
  for (const factor of factors) question(odds(factor, 1));
  question(odds(3, 2));

  const antes = [5, 10, 25, 50, 100];
  money('The ante wins', antes);
  money('The fee is', antes);
  money('The bet is', antes.map((a) => a * 2));
  money('The bet wins', antes.flatMap((a) => factors.map((k) => a * 2 * k)));
  money('The bet returns', antes.flatMap((a) => factors.map((k) => a * 2 * (k + 1))));
  const russianTotals = antes.flatMap((ante) => [
    3 * ante, 4 * ante,
    ...factors.flatMap((k) => [ante * (2 * k + 3), ante * (2 * k + 4)]),
  ]);

  const blackjackStakes = [10, 50, 100];
  const sideBets = blackjackStakes.map((stake) => stake / 2);
  money('Insurance is', sideBets);
  money('Insurance returns', [0, ...sideBets.map((value) => value * 3)]);
  const oneBox = blackjackStakes.flatMap((stake) => [0, stake, 2 * stake, 2.5 * stake, 4 * stake]);
  money('The hand returns', oneBox);
  money('The net win is', blackjackStakes.flatMap((stake) => [stake, 1.5 * stake, 2 * stake]));
  const blackjackTotals = blackjackStakes.flatMap((stake) => [
    stake * 1.5, stake * 2.5, stake * 4,
    ...[0, stake, 2 * stake, 4 * stake].flatMap((first) =>
      [0, stake, 2 * stake, 4 * stake].map((second) => first + second)),
  ]);
  money('The total return is', [0, ...russianTotals, ...blackjackTotals]);

  const banks = [...range(97, 0, 5), 300, ...range(24, 200, 200)];
  money('The pot is', banks);
  money('The winner gets', banks);
  money('Each player gets', [...range(49, 0, 5), ...range(24, 100, 100)]);
  const holdemAdds = [5, 10, 15, 20, 30, 40, 80, 100, 200, 300, 400, 800];
  money('The dealer takes', holdemAdds);
  for (const player of ['Player one', 'Player two']) {
    money(player + ' adds', holdemAdds);
    money(player + ' gets back', holdemAdds);
  }

  add('fold', 'The player folds', 'no qualification', 'The dealer does not qualify', 'push', 'The hands tie', 'dealer wins',
    'The dealer wins', 'insurance', 'Insurance is available', 'split', 'Split the hand', 'stand', 'double down',
    'hit', 'One card for the player', 'The dealer hits', 'The dealer stands', 'bust', 'The dealer busts',
    'win', 'loss', 'blackjack', 'split pot', 'The players split the pot');
  for (const subject of ['The player', 'Hand one', 'Hand two']) {
    for (const result of ['stands', 'doubles down', 'pushes', 'wins', 'has blackjack', 'busts', 'loses']) {
      add(subject + ' ' + result);
    }
  }
  for (const subject of ['Player one', 'Player two']) {
    add(subject, subject + ' wins');
    for (const action of ['bet', 'check', 'call', 'raise', 'fold']) add(action, subject + ' ' + action + 's');
  }
  for (const street of ['flop', 'turn', 'river']) add(street, 'Here comes the ' + street);

  const catalog = [...texts].sort().map((text) => ({ id: audioId(text), text }));
  if (new Set(catalog.map(({ id }) => id)).size !== catalog.length) throw new Error('Dealer audio ID collision');
  return catalog;
}
