import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { PokerRoundsDto } from './dto/poker-rounds.dto';
import { EnglishService } from './english.service';
import { validateRussianPokerBatch } from './russian-poker-rounds';

const row = { id: 'rp-1', date: 1767225600000, durationMs: 1234, mode: 'advanced', dealerCorrect: true,
  boxes: [{ hand: true, outcome: true, payout: false, double: true }, { outcome: true, payout: true }] };
describe('Russian poker learning history', () => {
  it('accepts actual HTTP JSON through the global implicit-conversion ValidationPipe', async () => {
    const pipe = new ValidationPipe({
      whitelist: true, forbidNonWhitelisted: true, transform: true,
      transformOptions: { enableImplicitConversion: true },
    });
    const drill = { style:'traps', kind:'bet', trap:'nearStraight', expected:'straight', answer:'unanswered',
      coefficient:4, enteredCoefficient:0, profit:240, enteredProfit:0, stake:60,
      combined:true, bonus:{stake:5,mode:'full',coefficient:25,profit:125,enteredCoefficient:0,enteredProfit:0} };
    const attempt = {...row,id:'rp-multiplier',mode:'multiplier',drill};
    const payload = JSON.parse(JSON.stringify({ rounds: [attempt,row] }));
    const dto = await pipe.transform(payload, {type:'body',metatype:PokerRoundsDto});
    expect(Array.isArray(dto.rounds[0])).toBe(false);
    expect(validateRussianPokerBatch(dto.rounds)).toEqual([attempt,row]);
    const createMany=jest.fn().mockResolvedValue({count:2});
    const findUnique=jest.fn().mockResolvedValue(null);
    const service=new EnglishService({englishRussianPokerRound:{createMany,findUnique}} as never);
    expect(await service.saveRussianPokerRounds('owner',dto.rounds)).toEqual({ids:[attempt.id,row.id],resetAt:0});
    expect(createMany).toHaveBeenCalledWith(expect.objectContaining({data:expect.arrayContaining([expect.objectContaining({data:attempt})])}));
  });
  it('loads only the authenticated owner and uses a separate table', async () => {
    const findMany = jest.fn().mockResolvedValue([{ data: row }]);
    const service = new EnglishService({ englishRussianPokerRound: { findMany, findUnique: jest.fn().mockResolvedValue(null) } } as never);
    expect(await service.russianPokerRounds('owner')).toEqual([row]);
    expect(findMany).toHaveBeenCalledWith({ where: { userId: 'owner', id: { not: '__russian_history_reset__' } }, orderBy: [{ finishedAt: 'desc' }, { id: 'desc' }], take: 2000, select: { data: true } });
  });
  it('stores idempotently and discards unknown client fields', async () => {
    const createMany = jest.fn().mockResolvedValue({ count: 0 });
    const service = new EnglishService({ englishRussianPokerRound: { createMany, findUnique: jest.fn().mockResolvedValue(null) } } as never);
    expect(await service.saveRussianPokerRounds('owner', [{...row,userId:'other'}, row])).toEqual({ ids: [row.id], resetAt: 0 });
    expect(createMany).toHaveBeenCalledWith({ data: [{userId:'owner',id:row.id,finishedAt:new Date(row.date),data:row},{userId:'owner',id:row.id,finishedAt:new Date(row.date),data:row}], skipDuplicates:true });
  });
  it('does not restore pre-reset records uploaded by an offline device', async () => {
    const createMany = jest.fn().mockResolvedValue({count:1});
    const findUnique = jest.fn().mockResolvedValue({finishedAt:new Date(row.date)});
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new EnglishService({englishRussianPokerRound:{createMany,findUnique,findMany}} as never);
    const fresh={...row,id:'fresh',date:row.date+1000};
    expect(await service.saveRussianPokerRounds('owner',[row,fresh])).toEqual({ids:[row.id,'fresh'],resetAt:row.date});
    expect(createMany).toHaveBeenCalledWith({data:[{userId:'owner',id:'fresh',finishedAt:new Date(fresh.date),data:fresh}],skipDuplicates:true});
    expect(await service.russianPokerState('owner')).toEqual({rounds:[],resetAt:row.date});
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({where:{userId:'owner',id:{not:'__russian_history_reset__'},finishedAt:{gt:new Date(row.date)}}}));
  });
  it('resets only the current account Russian history with a durable marker', async()=>{
    const upsert=jest.fn().mockResolvedValue({}),deleteMany=jest.fn().mockResolvedValue({count:2});
    const transaction=jest.fn().mockResolvedValue([]);
    const service=new EnglishService({englishRussianPokerRound:{upsert,deleteMany},$transaction:transaction} as never);
    const {resetAt}=await service.resetRussianPokerRounds('owner');
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({where:{userId_id:{userId:'owner',id:'__russian_history_reset__'}}}));
    expect(deleteMany).toHaveBeenCalledWith({where:{userId:'owner',id:{not:'__russian_history_reset__'},finishedAt:{lte:new Date(resetAt)}}});
    expect(transaction).toHaveBeenCalledTimes(1);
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
  it('accepts expanded training bonus amounts without changing the payout formula', () => {
    const drill={style:'traps',kind:'bet',expected:'flush',answer:'flush',coefficient:5,enteredCoefficient:5,profit:1850,enteredProfit:1850,stake:370,combined:true,bonus:{stake:35,mode:'full',coefficient:50,profit:1750,enteredProfit:1750,enteredCoefficient:50}};
    expect(validateRussianPokerBatch([{...row,mode:'multiplier',drill}])[0]).toMatchObject({drill});
  });
  it('preserves skipped combinations as errors without rejecting the record', () => {
    const drill={style:'traps',kind:'bet',expected:'noGame',answer:'unanswered',coefficient:0,enteredCoefficient:0,profit:0,enteredProfit:0};
    const record={...row,mode:'multiplier',boxes:[{hand:false,outcome:true,payout:true}],drill};
    expect(validateRussianPokerBatch([record])[0]).toMatchObject({drill,boxes:record.boxes});
  });
  it('replaces a replay only when newer, using the same account and id', async () => {
    const createMany=jest.fn().mockResolvedValue({count:0});
    const updateMany=jest.fn().mockResolvedValue({count:1});
    const service=new EnglishService({englishRussianPokerRound:{createMany,updateMany,findUnique:jest.fn().mockResolvedValue(null)}} as never);
    const drill={style:'normal',kind:'bet',expected:'pair',answer:'pair',coefficient:1,enteredCoefficient:1,profit:60,enteredProfit:60,stake:60,cards:['As','Ah','3d','4c','8s'],replayed:true};
    const attempt={...row,mode:'multiplier',date:row.date+1000,drill};
    expect(validateRussianPokerBatch([attempt])[0]).toMatchObject({drill});
    expect(await service.saveRussianPokerRounds('owner',[attempt])).toEqual({ids:[row.id],resetAt:0});
    expect(updateMany).toHaveBeenCalledWith({where:{userId:'owner',id:row.id,finishedAt:{lt:new Date(attempt.date)}},data:{finishedAt:new Date(attempt.date),data:attempt}});
    expect(()=>validateRussianPokerBatch([{...attempt,drill:{...drill,cards:['As','As','3d','4c','8s']}}])).toThrow(BadRequestException);
  });
  it('rejects unsupported modes and invalid records', () => {
    expect(() => validateRussianPokerBatch([{...row,mode:'invalid'}])).toThrow(BadRequestException);
    expect(() => validateRussianPokerBatch([{...row,boxes:[{ outcome: false, payout: 100 }]}])).toThrow(BadRequestException);
    expect(() => validateRussianPokerBatch([])).toThrow(BadRequestException);
  });
});
