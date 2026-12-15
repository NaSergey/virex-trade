import { BadRequestException } from '@nestjs/common';
import { POKER_BATCH_LIMIT } from './dto/poker-rounds.dto';
type Row = Record<string, unknown>;
const object = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max;
const invalid = (): never => { throw new BadRequestException('Invalid Russian poker statistics'); };
const modes = ['basic', 'advanced', 'weak'];
const focus = ['dealer', 'hand', 'outcome', 'payout', 'double'];
export function validateRussianPokerBatch(value: unknown) {
  if (!Array.isArray(value) || !value.length || value.length > POKER_BATCH_LIMIT) return invalid();
  return value.map((r: unknown) => {
    if (!object(r) || typeof r.id !== 'string' || !/^[a-zA-Z0-9_-]{1,120}$/.test(r.id)
      || !num(r.date, 8640000000000000) || !num(r.durationMs, Number.MAX_SAFE_INTEGER) || typeof r.dealerCorrect !== 'boolean'
      || typeof r.mode !== 'string' || !modes.includes(r.mode) || (r.focus !== undefined && (typeof r.focus !== 'string' || !focus.includes(r.focus)))
      || !Array.isArray(r.boxes) || r.boxes.length < 1 || r.boxes.length > 4) return invalid();
    const boxes = r.boxes.map((b: unknown) => {
      if (!object(b) || (b.hand !== undefined && typeof b.hand !== 'boolean') || typeof b.outcome !== 'boolean' || typeof b.payout !== 'boolean'
        || (b.double !== undefined && typeof b.double !== 'boolean')) return invalid();
      return { ...(b.hand === undefined ? {} : { hand: b.hand }), outcome: b.outcome, payout: b.payout, ...(b.double === undefined ? {} : { double: b.double }) };
    });
    return { id: r.id, date: r.date, durationMs: r.durationMs, mode: r.mode, dealerCorrect: r.dealerCorrect, boxes, ...(r.focus === undefined ? {} : { focus: r.focus }) };
  });
}
