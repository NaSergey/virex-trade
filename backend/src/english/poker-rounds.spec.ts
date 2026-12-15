import { BadRequestException } from '@nestjs/common';
import { EnglishService } from './english.service';
import { validatePokerBatch, validatePokerRound } from './poker-rounds';

const record = {
  id: 'completed-1', date: 1767225600000, durationMs: 12345, bankCorrect: true,
  hands: [{ actual: 'straight', selected: 'pair' }, { actual: 'pair', selected: 'pair' }, { actual: 'high', selected: 'high' }],
  pots: [{ correct: false, split: false, missed: 1, extra: 1, comparisons: [{ kind: 'straightHigh', correct: false }] }],
  focus: { kind: 'boosted' },
};

describe('English poker training history', () => {
  it('isolates account history, limits the read, and returns saved records', async () => {
    const findMany = jest.fn().mockResolvedValue([{ data: record }]);
    const service = new EnglishService({ englishPokerRound: { findMany } } as never);
    expect(await service.pokerRounds('owner-a')).toEqual([record]);
    expect(findMany).toHaveBeenCalledWith({
      where: { userId: 'owner-a' },
      orderBy: [{ finishedAt: 'desc' }, { id: 'desc' }],
      take: 2000, select: { data: true },
    });
  });

  it('appends with account + round ID and skips duplicates on retry', async () => {
    const createMany = jest.fn().mockResolvedValue({ count: 0 });
    const service = new EnglishService({ englishPokerRound: { createMany } } as never);
    expect(await service.savePokerRounds('owner-a', [record, record])).toEqual({ ids: [record.id] });
    expect(createMany).toHaveBeenCalledWith({
      data: [record, record].map(row => ({
        userId: 'owner-a', id: row.id, finishedAt: new Date(row.date), data: row,
      })),
      skipDuplicates: true,
    });
  });

  it('allows older local records and ignores fields outside the history schema', () => {
    const { focus, ...old } = record;
    expect(validatePokerRound({ ...old, userId: 'not-the-owner' })).toEqual(old);
    expect(validatePokerRound(record)).toEqual(record);
  });

  it('rejects invalid categories, impossible validation results, huge or invalid batches', () => {
    expect(() => validatePokerRound({ ...record, hands: [{ actual: 'wrong', selected: 'high' }, ...record.hands] })).toThrow(BadRequestException);
    expect(() => validatePokerRound({ ...record, pots: [{ correct: true, split: false, missed: 1, extra: 0 }] })).toThrow(BadRequestException);
    expect(() => validatePokerRound({ ...record, date: Infinity })).toThrow(BadRequestException);
    expect(() => validatePokerBatch(Array(26).fill(record))).toThrow(BadRequestException);
    expect(() => validatePokerBatch([])).toThrow(BadRequestException);
  });
});
