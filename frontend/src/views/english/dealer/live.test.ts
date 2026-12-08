import { describe, expect, it } from 'vitest';
import { blackjackResult, liveStep, newSession, russianCombinations, type Session } from './live';
import { matches, MODES, type Mode } from './model';

function session(mode: Mode, prefix: string, at40?: string): Session {
  const first = prefix.split(' ');
  const rest = newSession(mode).deck.sort().filter((card) => !first.includes(card) && card !== at40);
  const deck = [...first, ...rest];
  if (at40) deck.splice(40, 0, at40);
  return { mode, deck, decisions: [] };
}

function play(session: Session, choose: (actions: string[], prompt: string) => string = (actions) => actions[0]) {
  const questions: string[] = [];
  for (let i = 0; i < 150; i++) {
    const step = liveStep(session);
    if (step.done) return { questions, table: step.value };
    const stop = step.value;
    if ('question' in stop) {
      expect(matches(stop.question.sample, stop.question)).toBe(true);
      expect(matches(stop.question.phrase, stop.question)).toBe(true);
      expect(matches(stop.question.sample + ' or something else', stop.question)).toBe(false);
      questions.push(stop.question.phrase);
      session.decisions.push('correct');
    } else {
      const ids = stop.actions.map((action) => action.id);
      const picked = choose(ids, stop.prompt);
      expect(ids).toContain(picked);
      session.decisions.push(picked);
    }
  }
  throw new Error('The round did not settle');
}

describe('live dealer', () => {
  it('purchases a sixth card for an ante, pays two distinct hands, and does not pay a win on the ante', () => {
    const round = session('russian', '9c 8c 9d 8d Ah 2c Ks 4c 2h 6d 9h', '3h');
    const result = play(round, (actions) => actions.includes('buy') ? 'buy' : 'bet');
    expect(result.table.players[1].cards).toHaveLength(6);
    expect(result.table.wagers).toContainEqual({ label: 'Плата за карту', value: 100 });
    expect(result.questions).toContain('The second hand has ace king');
    expect(result.questions).toContain('Pays four to one');
    expect(result.questions.at(-1)).toBe('The total return is one thousand one hundred dollars');
    expect(russianCombinations(['6c', '6d', '6h', '6s', 'Jh', 'Js'])).toEqual({ multiplier: 27, second: 'full house' });
  });

  it('turns over the dealer’s blackjack after offering and paying insurance', () => {
    const result = play(session('blackjack', '8c As 7d Kh', '2h'), (actions) => actions.includes('yes') ? 'yes' : actions[0]);
    expect(result.questions).toContain('Pays two to one');
    expect(result.questions).toContain('Insurance returns one hundred fifty dollars');
    expect(result.questions).toContain('The player loses');
    expect(result.questions.at(-1)).toBe('The total return is one hundred fifty dollars');
  });

  it('splits equal cards into independent hands and pays 21 after splitting at 1:1', () => {
    const result = play(session('blackjack', 'Ac 9s Ad 8c Kh 5s', '2h'), (actions) => actions.includes('split') ? 'split' : 'stand');
    expect(result.table.players.map((row) => row.cards)).toEqual([['9s', '8c'], ['Ac', 'Kh'], ['Ad', '5s']]);
    expect(result.questions).toContain('Hand one wins');
    expect(result.questions).toContain('Hand two loses');
    expect(result.questions).toContain('Pays one to one');
    expect(result.questions.at(-1)).toBe('The total return is two hundred dollars');
    expect(blackjackResult(['As', 'Kh'], ['Ac', 'Td'], 10, true).total).toBe(0);
  });

  it('plays all Hold’em streets, and separately returns the unmatched big blind on a preflop fold', () => {
    const round = session('holdem', 'Ah Kd Ad Kc 5s Ac 8s 3h 7d 4c 7h 9d');
    const result = play(round, (actions) => actions.includes('call') ? 'call' : 'check');
    expect(result.table.board).toEqual(['Ac', '8s', '3h', '4c', '9d']);
    expect(result.questions).toContain('Player one wins');
    const folded = play(session('holdem', 'Ah Kd Ad Kc'), () => 'fold');
    expect(folded.questions.at(-1)).toBe('The winner gets ten dollars');
    expect(folded.table.board).toHaveLength(0);
  });

  it('settles every mode across shuffled deals while keeping one unique deck and valid decisions', () => {
    for (const mode of MODES) for (let i = 0; i < 24; i++) {
      const round = newSession(mode);
      expect(new Set(round.deck).size).toBe(52);
      const done = play(round, (actions) => actions[(i + actions.length - 1) % actions.length]);
      expect(done.questions.length).toBeGreaterThan(0);
      expect(done.table.wagers.every(({ value }) => value % 5 === 0)).toBe(true);
    }
  });
});
