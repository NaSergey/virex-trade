import { describe, expect, it } from 'vitest';
import { dealAdaptive, weaknessSummary, type AdaptiveSample } from './adaptive';
import { solution } from './model';

const sample = (overrides: Partial<AdaptiveSample> = {}): AdaptiveSample => ({
  date: Date.now(),
  ante: 20,
  play: 40,
  trips: 10,
  playerHand: 'pair',
  dealerHand: 'high',
  result: 'win',
  qualifies: false,
  errors: [],
  ...overrides,
});

describe('ultimate-poker adaptive mode', () => {
  it('returns empty weakness summary when there are no errors', () => {
    expect(weaknessSummary([])).toEqual([]);
    expect(weaknessSummary([sample({ errors: [] })])).toEqual([]);
  });

  it('ranks weaknesses by recent error pressure', () => {
    const history: AdaptiveSample[] = [
      sample({ errors: ['Blind'] }),
      sample({ errors: ['Blind', 'Trips'] }),
      sample({ errors: ['Ante'] }),
    ];
    const summary = weaknessSummary(history);
    expect(summary[0].focus).toBe('blind');
    expect(summary[0].errors).toBe(2);
    expect(summary.map((s) => s.focus)).toEqual(['blind', 'trips', 'ante']);
  });

  it('deals valid adaptive rounds without focus when history is empty', () => {
    const round = dealAdaptive('easy', [], () => 0.5);
    expect(round.focus).toBeUndefined();
    expect(round.board).toHaveLength(5);
    expect(round.player).toHaveLength(2);
    expect(round.dealer).toHaveLength(2);
    expect(round.ante).toBeGreaterThanOrEqual(15);
    expect(round.play).toBeGreaterThanOrEqual(round.ante);
  });

  it('targets a recorded weakness when exploration roll passes', () => {
    const history = [sample({ errors: ['Trips'] })];
    // rng = 0.9 skips 30% random exploration (0.9 >= 0.3) and picks Trips
    const round = dealAdaptive('easy', history, () => 0.9);
    expect(round.focus).toBe('trips');
    expect(round.side).toBeGreaterThan(0);
    const res = solution(round);
    expect(res.lines.length).toBeGreaterThanOrEqual(4);
  });

  it('uses random exploration when roll is below 0.3', () => {
    const history = [sample({ errors: ['Blind'] })];
    const round = dealAdaptive('easy', history, () => 0.1);
    expect(round.focus).toBeUndefined();
  });
});
