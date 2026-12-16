import { BadRequestException } from '@nestjs/common';
import { POKER_BATCH_LIMIT } from './dto/poker-rounds.dto';
type Row = Record<string, unknown>;
const object = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max;
const invalid = (): never => { throw new BadRequestException('Invalid Russian poker statistics'); };
const modes = ['basic', 'advanced', 'weak', 'simulation', 'multiplier'];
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
    let simulation: unknown;
    if (r.mode === 'simulation') {
      const s = r.simulation;
      if (!object(s) || !num(s.errorCount, Number.MAX_SAFE_INTEGER) || !num(s.actions, Number.MAX_SAFE_INTEGER) || !Array.isArray(s.errors) || s.errors.length > 200 || s.errors.length > s.errorCount) return invalid();
      const errors = s.errors.map((e: unknown) => {
        if (!object(e) || typeof e.phase !== 'string' || e.phase.length > 30 || typeof e.kind !== 'string' || e.kind.length > 30 || typeof e.message !== 'string' || e.message.length > 500 || (e.box !== undefined && (!num(e.box, 3) || e.box < 1))) return invalid();
        return { phase: e.phase, kind: e.kind, message: e.message, ...(e.box === undefined ? {} : { box: e.box }) };
      });
      simulation = { errors, errorCount: s.errorCount, actions: s.actions };
    }
    let drill: unknown;
    if(r.mode==='multiplier'){
      const d=r.drill;
      const key=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,40}$/.test(v);
      if(!object(d)||!['normal','traps'].includes(String(d.style))||!['bet','bonus'].includes(String(d.kind))||!key(d.expected)||!key(d.answer)||(d.trap!==undefined&&!key(d.trap))||![d.coefficient,d.enteredCoefficient,d.profit,d.enteredProfit].every(v=>num(v,9999999)))return invalid();
      drill={style:d.style,kind:d.kind,expected:d.expected,answer:d.answer,coefficient:d.coefficient,enteredCoefficient:d.enteredCoefficient,profit:d.profit,enteredProfit:d.enteredProfit,...(d.trap===undefined?{}:{trap:d.trap})};
    }
    return { ...(drill ? { drill } : {}), ...(simulation ? { simulation } : {}), id: r.id, date: r.date, durationMs: r.durationMs, mode: r.mode, dealerCorrect: r.dealerCorrect, boxes, ...(r.focus === undefined ? {} : { focus: r.focus }) };
  });
}
