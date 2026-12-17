import { BadRequestException } from '@nestjs/common';
import { EnglishService } from './english.service';
import { validateRussianPokerBatch } from './russian-poker-rounds';

const row = { id: 'rp-1', date: 1767225600000, durationMs: 1234, mode: 'advanced', dealerCorrect: true,
  boxes: [{ hand: true, outcome: true, payout: false, double: true }, { outcome: true, payout: true }] };
describe('Russian poker learning history', () => {
  it('loads only the authenticated owner and uses a separate table', async () => {
    const findMany = jest.fn().mockResolvedValue([{ data: row }]);
    const service = new EnglishService({ englishRussianPokerRound: { findMany } } as never);
    expect(await service.russianPokerRounds('owner')).toEqual([row]);
    expect(findMany).toHaveBeenCalledWith({ where: { userId: 'owner' }, orderBy: [{ finishedAt: 'desc' }, { id: 'desc' }], take: 2000, select: { data: true } });
  });
  it('stores idempotently and discards unknown client fields', async () => {
    const createMany = jest.fn().mockResolvedValue({ count: 0 });
    const service = new EnglishService({ englishRussianPokerRound: { createMany } } as never);
    expect(await service.saveRussianPokerRounds('owner', [{...row,userId:'other'}, row])).toEqual({ ids: [row.id] });
    expect(createMany).toHaveBeenCalledWith({ data: [{userId:'owner',id:row.id,finishedAt:new Date(row.date),data:row},{userId:'owner',id:row.id,finishedAt:new Date(row.date),data:row}], skipDuplicates:true });
  });
  it('preserves simulator audit and rejects malformed audit', () => {
    const simulation={errors:[{phase:'deal',kind:'cards',message:'Wrong box',box:2}],errorCount:1,actions:24};
    expect(validateRussianPokerBatch([{...row,mode:'simulation',simulation}])[0]).toMatchObject({mode:'simulation',simulation});
    expect(()=>validateRussianPokerBatch([{...row,mode:'simulation'}])).toThrow(BadRequestException);
  });
  it('preserves optional bonus payout and stake independently of BET', () => {
    const drill={style:'traps',kind:'bet',expected:'royal',answer:'royal',coefficient:100,enteredCoefficient:100,profit:5000,enteredProfit:5000,stake:50,combined:true,bonus:{stake:5,mode:'reduced',coefficient:300,enteredCoefficient:1000,profit:1500,enteredProfit:500}};
    const record={...row,mode:'multiplier',drill};
    expect(validateRussianPokerBatch([record])[0]).toMatchObject({mode:'multiplier',drill});
    expect(()=>validateRussianPokerBatch([{...record,drill:{...drill,bonus:{...drill.bonus,profit:1}}}])).toThrow(BadRequestException);
    expect(()=>validateRussianPokerBatch([{...record,drill:{...drill,bonus:{...drill.bonus,stake:7}}}])).toThrow(BadRequestException);
    const {bonus,stake,combined,...legacy}=drill;
    expect(validateRussianPokerBatch([{...record,drill:legacy}])[0]).toMatchObject({drill:legacy});
  });
  it('preserves skipped combinations as errors without rejecting the record', () => {
    const drill={style:'traps',kind:'bet',expected:'noGame',answer:'unanswered',coefficient:0,enteredCoefficient:0,profit:0,enteredProfit:0};
    const record={...row,mode:'multiplier',boxes:[{hand:false,outcome:true,payout:true}],drill};
    expect(validateRussianPokerBatch([record])[0]).toMatchObject({drill,boxes:record.boxes});
  });
  it('rejects unsupported modes and invalid records', () => {
    expect(() => validateRussianPokerBatch([{...row,mode:'invalid'}])).toThrow(BadRequestException);
    expect(() => validateRussianPokerBatch([{...row,boxes:[{ outcome: false, payout: 100 }]}])).toThrow(BadRequestException);
    expect(() => validateRussianPokerBatch([])).toThrow(BadRequestException);
  });
});
