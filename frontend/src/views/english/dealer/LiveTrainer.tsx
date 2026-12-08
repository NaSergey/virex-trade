'use client';

import { CardTable, ChipStack, TableDefs } from '@/widgets/card-table';
import { Button } from '@/shared/ui/Button';
import { usePersistentValue } from '@/shared/lib/storage/usePersistentValue';
import { CardRow, DealerCall, denominations } from './DealerControls';
import { liveStep, newSession, type Session } from './live';
import type { Mode } from './model';

function readSession(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Session;
    if (!['russian', 'blackjack', 'holdem'].includes(parsed.mode) || !Array.isArray(parsed.deck)
      || parsed.deck.length !== 52 || new Set(parsed.deck).size !== 52
      || parsed.deck.some((card) => typeof card !== 'string' || !/^[2-9TJQKA][cdhs]$/.test(card))
      || !Array.isArray(parsed.decisions) || parsed.decisions.length > 200
      || parsed.decisions.some((decision) => typeof decision !== 'string')) return null;
    return parsed;
  } catch {
    return null;
  }
}
const keep = (raw: string | null) => raw;

export function LiveTrainer({ mode }: { mode: Mode }) {
  const [raw, save] = usePersistentValue('virex.english.dealer.live.' + mode + (mode === 'holdem' ? '.v2' : ''), keep, null, keep);
  const session = readSession(raw);
  if (!session || session.mode !== mode) {
    return <Button variant="solid" onClick={() => save(JSON.stringify(newSession(mode)))}>Сдать живую раздачу</Button>;
  }
  const state = liveStep(session);
  const table = state.done ? state.value : state.value.table;
  const next = (decision: string) => save(JSON.stringify({ ...session, decisions: [...session.decisions, decision] }));
  return (
    <>
      <div className="en-dealer-table en-dealer-live">
        <TableDefs />
        <CardTable maxSeats={0} pointOf={() => ({ x: 50, y: 50 })} renderSeat={() => null} shuffleKey={session.deck.join('')}
          center={
            <div className="en-dealer-hands">
              {table.board.length > 0 ? <CardRow label="Борд" cards={table.board} slots={table.board.length} faceUp={table.board.length} /> : null}
              {table.players.map((row) => <CardRow key={row.label} label={row.label} cards={row.cards} slots={row.cards.length} faceUp={row.visible} />)}
              <div className="en-dealer-wagers">
                {table.wagers.map(({ label, value }) => (
                  <span key={label} className="pk-pot"><ChipStack amount={value} denominations={denominations} /> {label} ${value}</span>
                ))}
              </div>
            </div>
          }
        />
      </div>
      {state.done ? (
        <section className="en-ex">
          <h2>Раздача завершена</h2>
          <Button variant="solid" onClick={() => save(JSON.stringify(newSession(mode)))}>Следующая раздача</Button>
        </section>
      ) : 'question' in state.value ? (
        <DealerCall key={session.decisions.length} question={state.value.question} step={session.decisions.length + 1}
          onContinue={() => next('correct')} />
      ) : (
        <section className="en-ex">
          <p className="en-ex-q">{state.value.prompt}</p>
          <div className="en-ex-actions">
            {state.value.actions.map(({ id, title }) => <Button key={id} onClick={() => next(id)}>{title}</Button>)}
          </div>
        </section>
      )}
    </>
  );
}
