'use client';

import { useState } from 'react';
import { ChipStack } from '@/widgets/card-table/components/ChipStack';
import { TableDefs } from '@/widgets/card-table/components/TableDefs';
import { HANDS as RUSSIAN_HANDS, type HandId as RussianHand } from '../russian-poker/model';
import { HANDS as ULTIMATE_HANDS, type HandId as UltimateHand } from '../poker-dealer/model';
import { dealFrom, russianPayout, shuffledDeck, ultimatePayout, type Outcome, type Payout } from './model';
import css from './dealer-simulator.module.css';

type Game = 'russian' | 'ultimate';
type Phase = 'deal' | 'requests' | 'bet' | 'preflop' | 'flop-deal' | 'flop' | 'turn-deal' | 'river-deal' | 'river' | 'settlement';
type Player = {
  id: number;
  ante: number;
  sideBet: number;
  cards: string[];
  request: 'stand' | 'exchange' | 'sixth' | null;
  exchangeCount: number;
  exchangeCards: number[];
  requestDone: boolean;
  folded: boolean | null;
  playMultiplier: 0 | 1 | 2 | 3 | 4;
  preflopChoice: 'check' | 3 | 4 | null;
  flopChoice: 'check' | 2 | null;
  riverChoice: 'fold' | 1 | null;
  hand: string;
  outcome: Outcome | '';
};
type Table = {
  deck: string[];
  players: Player[];
  dealer: string[];
  community: string[];
  phase: Phase;
  dealerHand: string;
  revealed: boolean;
};

const suits: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const outcomes: { id: Outcome; label: string }[] = [
  { id: 'win', label: 'Игрок выиграл' },
  { id: 'tie', label: 'Ничья' },
  { id: 'lose', label: 'Дилер выиграл' },
];

const handsFor = (game: Game) => game === 'russian' ? RUSSIAN_HANDS : ULTIMATE_HANDS;
const handLabel = (game: Game, id: string) => handsFor(game).find(hand => hand.id === id)?.ru ?? id;
const maxPrivateCards = (game: Game) => game === 'russian' ? 5 : 2;
const actionMultiplier = (choice: 'check' | 1 | 2 | 3 | 4 | null): Player['playMultiplier'] =>
  typeof choice === 'number' ? choice : 0;
const newPlayer = (id: number): Player => ({
  id,
  ante: 25,
  sideBet: 5,
  cards: [],
  request: null,
  exchangeCount: 1,
  exchangeCards: [],
  requestDone: false,
  folded: null,
  playMultiplier: 0,
  preflopChoice: null,
  flopChoice: null,
  riverChoice: null,
  hand: '',
  outcome: '',
});

function newTable(): Table {
  return {
    deck: shuffledDeck(),
    players: [newPlayer(1), newPlayer(2), newPlayer(3)],
    dealer: [],
    community: [],
    phase: 'deal',
    dealerHand: '',
    revealed: false,
  };
}

function rankOptions(game: Game) {
  return handsFor(game).map(hand => ({ id: hand.id, label: hand.ru }));
}

function cardRank(card: string) {
  return card[0] === 'T' ? '10' : card[0];
}

export function DealerSimulatorPage() {
  const [game, setGame] = useState<Game>('russian');
  const [table, setTable] = useState<Table>(newTable);
  const [message, setMessage] = useState('');
  const russian = game === 'russian';

  function updatePlayer(id: number, patch: Partial<Player>) {
    setTable(old => ({
      ...old,
      revealed: false,
      players: old.players.map(player => player.id === id ? { ...player, ...patch } : player),
    }));
  }

  function dealPrivate(target: number) {
    const limit = maxPrivateCards(game);
    const player = table.players.find(item => item.id === target);
    const current = target === 0 ? table.dealer : player?.cards;
    if (!current || current.length >= limit || table.phase !== 'deal') return;
    const next = dealFrom(table.deck, 1);
    const dealer = target === 0 ? [...table.dealer, ...next.cards] : table.dealer;
    const players = target === 0 ? table.players : table.players.map(item =>
      item.id === target ? { ...item, cards: [...item.cards, ...next.cards] } : item,
    );
    const complete = dealer.length === limit && players.every(item => item.cards.length === limit);
    setTable(old => ({
      ...old,
      deck: next.deck,
      dealer,
      players,
      phase: complete ? (russian ? 'requests' : 'preflop') : 'deal',
      revealed: false,
    }));
    setMessage('');
  }

  function shuffle() {
    if (table.phase !== 'deal' || table.dealer.length || table.players.some(player => player.cards.length)) return;
    setTable(old => ({ ...old, deck: shuffledDeck(), revealed: false }));
    setMessage('Колода перетасована.');
  }

  function selectGame(next: Game) {
    setGame(next);
    setTable(newTable());
    setMessage('');
  }

  function finishRequest(id: number) {
    const player = table.players.find(item => item.id === id);
    if (!player || player.requestDone || !player.request) return;
    if (player.request === 'exchange') {
      if (player.exchangeCards.length !== player.exchangeCount) {
        setMessage(`Игрок ${id}: выбери ровно ${player.exchangeCount} карты для обмена.`);
        return;
      }
      const draw = dealFrom(table.deck, player.exchangeCount);
      let index = 0;
      const replacement = player.cards.map((card, cardIndex) =>
        player.exchangeCards.includes(cardIndex) ? draw.cards[index++] : card,
      );
      const players = table.players.map(item => item.id === id
        ? { ...item, cards: replacement, requestDone: true, exchangeCards: [] }
        : item,
      );
      const complete = players.every(item => item.requestDone);
      setTable(old => ({
        ...old,
        deck: draw.deck,
        players,
        phase: complete ? 'bet' : 'requests',
        revealed: false,
      }));
      setMessage('');
      return;
    }
    if (player.request === 'sixth') {
      const draw = dealFrom(table.deck, 1);
      const players = table.players.map(item => item.id === id
        ? { ...item, cards: [...item.cards, ...draw.cards], requestDone: true }
        : item,
      );
      setTable(old => ({
        ...old,
        deck: draw.deck,
        players,
        phase: players.every(item => item.requestDone) ? 'bet' : 'requests',
        revealed: false,
      }));
      setMessage('');
      return;
    }
    const players = table.players.map(item => item.id === id ? { ...item, requestDone: true } : item);
    setTable(old => ({
      ...old,
      players,
      phase: players.every(item => item.requestDone) ? 'bet' : 'requests',
      revealed: false,
    }));
    setMessage('');
  }

  function applyBetDecisions() {
    if (table.players.some(player => player.folded === null)) {
      setMessage('Выбери BET или Fold для каждого игрока.');
      return;
    }
    setTable(old => ({ ...old, phase: 'settlement', revealed: false }));
    setMessage('');
  }

  function drawCommunity(count: number, phase: Phase) {
    const draw = dealFrom(table.deck, count);
    setTable(old => ({
      ...old,
      deck: draw.deck,
      community: [...old.community, ...draw.cards],
      phase,
      revealed: false,
    }));
    setMessage('');
  }

  function applyUltimateChoices() {
    const eligible = table.players.filter(player => !player.playMultiplier && player.riverChoice !== 'fold');
    if (table.phase === 'preflop' && eligible.some(player => player.preflopChoice === null)) {
      setMessage('Укажи решение каждого игрока до флопа.');
      return;
    }
    if (table.phase === 'flop' && eligible.some(player => player.flopChoice === null)) {
      setMessage('Укажи решение каждого игрока после флопа.');
      return;
    }
    if (table.phase === 'river' && eligible.some(player => player.riverChoice === null)) {
      setMessage('Укажи ставку ×1 или Fold для каждого игрока.');
      return;
    }

    const players = table.players.map(player => {
      if (player.playMultiplier) return player;
      if (table.phase === 'preflop') {
        return { ...player, playMultiplier: actionMultiplier(player.preflopChoice) };
      }
      if (table.phase === 'flop') {
        return { ...player, playMultiplier: actionMultiplier(player.flopChoice) };
      }
      return {
        ...player,
        playMultiplier: actionMultiplier(player.riverChoice === 'fold' ? null : player.riverChoice),
        folded: player.riverChoice === 'fold',
      };
    });

    const nextPhase: Record<string, Phase> = {
      preflop: 'flop-deal',
      flop: 'turn-deal',
      river: 'settlement',
    };
    setTable(old => ({
      ...old,
      players,
      phase: nextPhase[old.phase] ?? old.phase,
      revealed: false,
    }));
    setMessage('');
  }

  function calculate() {
    if (!table.dealerHand || table.players.some(player => !player.hand || !player.outcome)) {
      setMessage('Выбери комбинацию дилера и каждого игрока, а также исход.');
      return;
    }
    setTable(old => ({ ...old, revealed: true }));
    setMessage('');
  }

  function resultFor(player: Player): Payout {
    if (russian) {
      return russianPayout({
        ante: player.ante,
        bonus: player.sideBet,
        hand: player.hand as RussianHand,
        dealerHand: table.dealerHand as RussianHand,
        outcome: player.outcome as Outcome,
        request: player.request ?? 'stand',
        folded: !!player.folded,
      });
    }
    return ultimatePayout({
      ante: player.ante,
      trips: player.sideBet,
      playMultiplier: player.playMultiplier,
      hand: player.hand as UltimateHand,
      dealerHand: table.dealerHand as UltimateHand,
      outcome: player.outcome as Outcome,
      folded: !!player.folded,
    });
  }

  function setStake(id: number, field: 'ante' | 'sideBet', value: string) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) return;
    updatePlayer(id, { [field]: Math.floor(amount / 5) * 5 });
  }

  const privateCardsPerPlayer = maxPrivateCards(game);
  const allPrivateDealt = table.dealer.length === privateCardsPerPlayer
    && table.players.every(player => player.cards.length === privateCardsPerPlayer);
  const readyToCalculate = !!table.dealerHand && table.players.every(player => player.hand && player.outcome);
  const title = russian ? 'Русский покер' : 'Ultimate Poker';

  function phaseLabel() {
    const labels: Partial<Record<Phase, string>> = {
      deal: 'Раздача закрытых карт',
      requests: 'Решения игроков',
      bet: 'BET или Fold',
      preflop: 'Решение до флопа',
      'flop-deal': 'Раздать флоп',
      flop: 'Решение после флопа',
      'turn-deal': 'Раздать тёрн',
      'river-deal': 'Раздать ривер',
      river: 'Решение после ривера',
      settlement: 'Комбинации и расчёт',
    };
    return labels[table.phase] ?? '';
  }

  return (
    <main className={css.page}>
      <TableDefs />
      <header className={css.heading}>
        <div className={css.eyebrow}>DEALER PRACTICE · LIVE TABLE</div>
        <h1>Симулятор дилера</h1>
        <p>Три игрока за одним столом. Ты тасуешь, раздаёшь и рассчитываешь выплаты.</p>
      </header>

      <div className={css.gameTabs} role="group" aria-label="Выбрать игру">
        <button type="button" aria-pressed={russian} onClick={() => selectGame('russian')}>Русский покер</button>
        <button type="button" aria-pressed={!russian} onClick={() => selectGame('ultimate')}>Ultimate Poker</button>
      </div>

      <section className={css.console} aria-label={title}>
        <header className={css.consoleHead}>
          <div>
            <span className={css.liveDot} />
            <strong>{title}</strong>
          </div>
          <span className={css.phase}>{phaseLabel()}</span>
          <button type="button" className={css.newHand} onClick={() => { setTable(newTable()); setMessage(''); }}>Новая раздача</button>
        </header>

        <div className={css.felt}>
          <div className={css.feltMark} aria-hidden="true">{russian ? 'RUSSIAN POKER' : 'ULTIMATE TEXAS HOLD’EM'}</div>
          <div className={css.players}>
            {table.players.map(player => {
              const actionPending = table.phase === 'deal';
              const selectedForExchange = (index: number) => player.exchangeCards.includes(index);
              const result = table.revealed ? resultFor(player) : null;
              return (
                <article className={css.seat} key={player.id}>
                  <header className={css.seatHead}>
                    <span className={css.playerMark}>{player.id}</span>
                    <div><strong>Игрок {player.id}</strong><small>{player.cards.length}/{privateCardsPerPlayer} карт</small></div>
                  </header>
                  <div className={css.cards} aria-label={`Карты игрока ${player.id}`}>
                    {player.cards.map((card, index) => (
                      <button
                        type="button"
                        key={`${card}-${index}`}
                        className={css.card}
                        data-red={card[1] === 'h' || card[1] === 'd'}
                        data-picked={selectedForExchange(index)}
                        disabled={table.phase !== 'requests' || player.request !== 'exchange' || player.requestDone}
                        onClick={() => {
                          const selected = player.exchangeCards;
                          const next = selected.includes(index)
                            ? selected.filter(item => item !== index)
                            : selected.length < player.exchangeCount ? [...selected, index] : selected;
                          updatePlayer(player.id, { exchangeCards: next });
                        }}
                        aria-label={`${cardRank(card)} ${suits[card[1]]}`}
                      >
                        <b>{cardRank(card)}</b><span>{suits[card[1]]}</span>
                      </button>
                    ))}
                  </div>

                  {actionPending && (
                    <button type="button" className={css.dealButton} onClick={() => dealPrivate(player.id)} disabled={player.cards.length >= privateCardsPerPlayer}>
                      Раздать карту
                    </button>
                  )}

                  <div className={css.wagers}>
                    <label>
                      <span>{russian ? 'ANTE' : 'ANTE'}</span>
                      <input aria-label={`Ante игрока ${player.id}`} type="number" min="0" step="5" value={player.ante} disabled={table.phase !== 'deal' || !!player.cards.length} onChange={event => setStake(player.id, 'ante', event.target.value)} />
                      <ChipStack amount={player.ante} width={48} max={4} />
                    </label>
                    <label>
                      <span>{russian ? 'BONUS' : 'TRIPS'}</span>
                      <input aria-label={`${russian ? 'Bonus' : 'Trips'} игрока ${player.id}`} type="number" min="0" step="5" value={player.sideBet} disabled={table.phase !== 'deal' || !!player.cards.length} onChange={event => setStake(player.id, 'sideBet', event.target.value)} />
                      <ChipStack amount={player.sideBet} width={48} max={4} />
                    </label>
                    {!russian && <div className={css.playBet}>PLAY <b>{player.playMultiplier ? `${player.ante * player.playMultiplier} · ×${player.playMultiplier}` : '—'}</b></div>}
                  </div>

                  {table.phase === 'requests' && !player.requestDone && (
                    <div className={css.playerAction}>
                      <label>Решение игрока
                        <select value={player.request ?? ''} onChange={event => updatePlayer(player.id, {
                          request: event.target.value as Player['request'],
                          exchangeCards: [],
                          requestDone: false,
                        })}>
                          <option value="">Выбрать</option>
                          <option value="stand">Оставить карты</option>
                          <option value="exchange">Обменять карты</option>
                          <option value="sixth">Добавить одну карту</option>
                        </select>
                      </label>
                      {player.request === 'exchange' && <>
                        <label>Сколько меняет
                          <select value={player.exchangeCount} onChange={event => updatePlayer(player.id, {
                            exchangeCount: Number(event.target.value),
                            exchangeCards: player.exchangeCards.slice(0, Number(event.target.value)),
                          })}>
                            {[1, 2, 3, 4, 5].map(count => <option key={count} value={count}>{count}</option>)}
                          </select>
                        </label>
                        <small>Выбери {player.exchangeCount} карт на столе для обмена.</small>
                      </>}
                      {player.request && <button type="button" className={css.actionButton} onClick={() => finishRequest(player.id)}>
                        {player.request === 'exchange' ? `Раздать замену · ${player.exchangeCount}` : player.request === 'sixth' ? 'Добавить карту' : 'Подтвердить'}
                      </button>}
                    </div>
                  )}

                  {table.phase === 'requests' && player.requestDone && <p className={css.done}>Решение выполнено</p>}

                  {table.phase === 'bet' && (
                    <div className={css.choiceButtons}>
                      <button type="button" aria-pressed={player.folded === false} onClick={() => updatePlayer(player.id, { folded: false })}>BET · {player.ante * 2}</button>
                      <button type="button" aria-pressed={player.folded === true} onClick={() => updatePlayer(player.id, { folded: true })}>Fold</button>
                    </div>
                  )}

                  {!russian && ['preflop', 'flop', 'river'].includes(table.phase) && !player.playMultiplier && !player.folded && (
                    <div className={css.choiceButtons}>
                      {table.phase === 'preflop' && <>
                        <button type="button" aria-pressed={player.preflopChoice === 4} onClick={() => updatePlayer(player.id, { preflopChoice: 4 })}>×4</button>
                        <button type="button" aria-pressed={player.preflopChoice === 3} onClick={() => updatePlayer(player.id, { preflopChoice: 3 })}>×3</button>
                        <button type="button" aria-pressed={player.preflopChoice === 'check'} onClick={() => updatePlayer(player.id, { preflopChoice: 'check' })}>Check</button>
                      </>}
                      {table.phase === 'flop' && <>
                        <button type="button" aria-pressed={player.flopChoice === 2} onClick={() => updatePlayer(player.id, { flopChoice: 2 })}>×2</button>
                        <button type="button" aria-pressed={player.flopChoice === 'check'} onClick={() => updatePlayer(player.id, { flopChoice: 'check' })}>Check</button>
                      </>}
                      {table.phase === 'river' && <>
                        <button type="button" aria-pressed={player.riverChoice === 1} onClick={() => updatePlayer(player.id, { riverChoice: 1 })}>×1</button>
                        <button type="button" aria-pressed={player.riverChoice === 'fold'} onClick={() => updatePlayer(player.id, { riverChoice: 'fold' })}>Fold</button>
                      </>}
                    </div>
                  )}
                  {!russian && table.phase !== 'deal' && player.playMultiplier > 0 && <p className={css.done}>PLAY уже поставлен · ×{player.playMultiplier}</p>}

                  {table.phase === 'settlement' && (
                    <div className={css.playerAction}>
                      <label>Комбинация игрока
                        <select value={player.hand} onChange={event => updatePlayer(player.id, { hand: event.target.value })}>
                          <option value="">Выбрать комбинацию</option>
                          {rankOptions(game).map(hand => <option key={hand.id} value={hand.id}>{hand.label}</option>)}
                        </select>
                      </label>
                      <label>Исход
                        <select value={player.outcome} onChange={event => updatePlayer(player.id, { outcome: event.target.value as Outcome })}>
                          <option value="">Выбрать исход</option>
                          {outcomes.map(outcome => <option key={outcome.id} value={outcome.id}>{outcome.label}</option>)}
                        </select>
                      </label>
                      {result && <PayoutResult game={game} player={player} payout={result}/>}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <section className={css.center}>
            <div className={css.centerGroup}>
              <span className={css.label}>{russian ? 'ДИЛЕР' : 'ДИЛЕР'}</span>
              <div className={css.cards}>
                {table.dealer.map((card, index) => <Card key={card + index} card={card}/>)}
                {table.phase === 'deal' && table.dealer.length < privateCardsPerPlayer && (
                  <button type="button" className={css.emptyCard} onClick={() => dealPrivate(0)}>+ Карта дилеру</button>
                )}
              </div>
              {table.phase === 'settlement' && <label className={css.handSelect}>Комбинация дилера
                <select value={table.dealerHand} onChange={event => setTable(old => ({ ...old, dealerHand: event.target.value, revealed: false }))}>
                  <option value="">Выбрать комбинацию</option>
                  {rankOptions(game).map(hand => <option key={hand.id} value={hand.id}>{hand.label}</option>)}
                </select>
              </label>}
            </div>

            {!russian && (
              <div className={css.centerGroup}>
                <span className={css.label}>ОБЩИЕ КАРТЫ · {table.community.length}/5</span>
                <div className={css.cards}>
                  {table.community.map((card, index) => <Card key={card + index} card={card}/>)}
                  {table.phase === 'flop-deal' && <button type="button" className={css.actionButton} onClick={() => drawCommunity(3, 'flop')}>Раздать флоп</button>}
                  {table.phase === 'turn-deal' && <button type="button" className={css.actionButton} onClick={() => drawCommunity(1, 'river-deal')}>Раздать тёрн</button>}
                  {table.phase === 'river-deal' && <button type="button" className={css.actionButton} onClick={() => drawCommunity(1, 'river')}>Раздать ривер</button>}
                </div>
              </div>
            )}
          </section>
        </div>

        <footer className={css.rail}>
          <div className={css.status} role="status">{message || (allPrivateDealt ? 'Закрытые карты розданы.' : `Колода · ${table.deck.length} карт`)}</div>
          <div className={css.railActions}>
            <button type="button" className={css.secondaryButton} onClick={shuffle} disabled={table.phase !== 'deal' || allPrivateDealt || !!table.dealer.length || table.players.some(player => player.cards.length)}>Перетасовать</button>
            {table.phase === 'bet' && <button type="button" className={css.primaryButton} onClick={applyBetDecisions}>К расчёту →</button>}
            {!russian && ['preflop', 'flop', 'river'].includes(table.phase) && <button type="button" className={css.primaryButton} onClick={applyUltimateChoices}>
              {table.phase === 'preflop' ? 'К флопу →' : table.phase === 'flop' ? 'К тёрну →' : 'Вскрытие →'}
            </button>}
            {table.phase === 'settlement' && <>
              <button type="button" className={css.primaryButton} disabled={!readyToCalculate} onClick={calculate}>Рассчитать выплаты</button>
              {table.revealed && <span className={css.calculated}>Расчёт готов</span>}
            </>}
          </div>
        </footer>
      </section>
    </main>
  );
}

function Card({ card }: { card: string }) {
  return <span className={css.card} data-red={card[1] === 'h' || card[1] === 'd'}>
    <b>{cardRank(card)}</b><span>{suits[card[1]]}</span>
  </span>;
}

function PayoutResult({ game, player, payout }: { game: Game; player: Player; payout: Payout }) {
  return <div className={css.result}>
    <div className={css.resultTitle}>
      <span>{handLabel(game, player.hand)} · {outcomes.find(item => item.id === player.outcome)?.label}</span>
      <strong data-positive={payout.net >= 0}>{payout.net > 0 ? '+' : ''}{payout.net}</strong>
    </div>
    <div className={css.lines}>
      {payout.lines.map(line => (
        <div key={line.name}>
          <span>{line.name}</span>
          <small>ставка {line.stake} · выплата {line.total}</small>
        </div>
      ))}
    </div>
    <div className={css.total}>
      <span>К выдаче <b>{payout.totalReturn}</b></span>
      <ChipStack amount={payout.totalReturn} width={54} max={4}/>
      <small>Всего поставлено {payout.totalStake}</small>
    </div>
  </div>;
}
