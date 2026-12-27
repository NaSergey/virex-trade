'use client';

import { useState } from 'react';
import { PokerChipPile, chipPilesFor } from '@/shared/ui/PokerChipPile';
import { HANDS as RUSSIAN_HANDS } from '../russian-poker/model';
import { MULTIPLIER_ITEMS } from '../russian-poker/multiplier-model';
import { HANDS as ULTIMATE_HANDS } from '../poker-dealer/model';
import {
  addRandomCard,
  chipAmount,
  checkPlayerAnswer,
  dealRound,
  exchangeRandomCards,
  newRound,
  shuffledDeck,
  type AnswerCheck,
  type Game,
  type PlayerRound,
  type Round,
} from './model';
import css from './dealer-simulator.module.css';

const INITIAL_ROUND = newRound(() => 0.5);
const SUITS: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const gameHands = (game: Game) => game === 'russian'
  ? [
    { id: 'noGame', label: 'Нет комбинации' },
    ...MULTIPLIER_ITEMS.map(item => ({
      id: item.id,
      label: [
        RUSSIAN_HANDS.find(hand => hand.id === item.first)?.ru ?? item.first,
        item.second ? RUSSIAN_HANDS.find(hand => hand.id === item.second)?.ru ?? item.second : '',
      ].filter(Boolean).join(' + '),
    })),
  ]
  : ULTIMATE_HANDS.map(hand => ({ id: hand.id, label: hand.ru }));
const handLabel = (game: Game, id: string) => gameHands(game).find(hand => hand.id === id)?.label ?? id;

export function DealerSimulatorPage() {
  const [game, setGame] = useState<Game>('russian');
  const [round, setRound] = useState<Round>(INITIAL_ROUND);
  const [checks, setChecks] = useState<Record<number, AnswerCheck> | null>(null);

  function updatePlayer(id: number, patch: Partial<PlayerRound>) {
    setChecks(null);
    setRound(current => ({
      ...current,
      players: current.players.map(player => player.id === id ? { ...player, ...patch } : player),
    }));
  }

  function startNewRound() {
    setChecks(null);
    setRound(newRound());
  }

  function selectGame(next: Game) {
    setChecks(null);
    setGame(next);
    setRound(newRound());
  }

  function checkAnswers() {
    setChecks(Object.fromEntries(round.players.map(player => [
      player.id,
      checkPlayerAnswer(game, player),
    ])));
  }

  function chipPiles(amount: string, label: string) {
    const piles = chipPilesFor(chipAmount(amount));
    return (
      <div className={css.chipPiles} role="list" aria-label={label}>
        {piles.map(({ value, count }, index) => (
          <span className={css.chipPile} role="listitem" key={`${value}-${index}`}>
            <PokerChipPile value={value} count={count} showValue={false} label={`${count} фишек`} />
          </span>
        ))}
      </div>
    );
  }

  function playerActions(player: PlayerRound) {
    if (!round.dealt || game !== 'russian') return null;
    return (
      <div className={css.actions}>
        <button
          type="button"
          className={css.action}
          data-color="red"
          disabled={player.action !== null}
          onClick={() => {
            setChecks(null);
            setRound(current => addRandomCard(current, player.id, game));
          }}
        >
          <span className={css.actionChip}>
            <PokerChipPile value={5} count={1} showValue={false} label="Красная фишка" />
          </span>
          <span>Добавить карту</span>
        </button>
        <button
          type="button"
          className={css.action}
          data-color="yellow"
          disabled={player.action !== null}
          onClick={() => {
            setChecks(null);
            setRound(current => exchangeRandomCards(current, player.id));
          }}
        >
          <span className={css.actionChip}>
            <PokerChipPile value={1000} count={1} showValue={false} label="Жёлтая фишка" />
          </span>
          <span>Поменять карты</span>
        </button>
        {player.action && (
          <span className={css.actionResult} role="status">
            {player.action === 'add' ? 'Добавлена 1 карта' : `Заменено карт: ${player.actionCount}`}
          </span>
        )}
      </div>
    );
  }

  return (
    <main className={css.page}>
      <header className={css.heading}>
        <div>
          <span className={css.kicker}>DEALER SIMULATOR</span>
          <h1>Симулятор дилера</h1>
        </div>
        <button type="button" className={css.secondaryButton} onClick={startNewRound}>
          {round.dealt ? 'Новая раздача' : 'Новые ставки'}
        </button>
      </header>

      <nav className={css.gameTabs} aria-label="Выбрать игру">
        <button type="button" aria-pressed={game === 'russian'} onClick={() => selectGame('russian')}>
          Русский покер
        </button>
        <button type="button" aria-pressed={game === 'ultimate'} onClick={() => selectGame('ultimate')}>
          Ultimate Poker
        </button>
      </nav>

      <section className={css.table}>
        <header className={css.tableHeader}>
          <div>
            <strong>{game === 'russian' ? 'Русский покер' : 'Ultimate Poker'}</strong>
            <span>{round.dealt ? 'Комбинации и выплаты' : 'Ставки перед раздачей'}</span>
          </div>
          {!round.dealt && (
            <button type="button" className={css.primaryButton} onClick={() => {
              setChecks(null);
              setRound(current => dealRound({ ...current, deck: shuffledDeck() }, game));
            }}>
              Раздать карты
            </button>
          )}
        </header>

        {round.dealt && game === 'ultimate' && (
          <div className={css.community} aria-label="Общие карты">
            <span>Общие карты</span>
            <div className={css.cards}>
              {round.community.map((card, index) => <PlayingCard key={`${card}-${index}`} card={card} />)}
            </div>
          </div>
        )}

        <div className={css.players}>
          {round.players.map(player => {
            const payoutAmount = chipAmount(player.winnings) + chipAmount(player.bonusWin);
            return (
              <article className={css.player} key={player.id}>
                <header className={css.playerHeader}>
                  <span className={css.playerNumber}>{player.id}</span>
                  <div>
                    <strong>Игрок {player.id}</strong>
                    <span>{round.dealt ? 'Ставки' : 'Ставка'}</span>
                  </div>
                </header>

                <div className={css.wagers}>
                  <div className={css.wager}>
                    <span>ANTE</span>
                    {chipPiles(player.ante, `Ставка игрока ${player.id}`)}
                  </div>
                  <div className={css.wager}>
                    <span>{game === 'russian' ? 'BONUS' : 'TRIPS'}</span>
                    {chipPiles(player.sideBet, `Бонусная ставка игрока ${player.id}`)}
                  </div>
                </div>

                {round.dealt && (
                  <>
                    <div className={css.cards} aria-label={`Карты игрока ${player.id}`}>
                      {player.cards.map((card, index) => <PlayingCard key={`${card}-${index}`} card={card} />)}
                    </div>

                    {playerActions(player)}

                    <div className={css.fields}>
                      <label className={css.field}>
                        Комбинация
                        <select value={player.hand} onChange={event => updatePlayer(player.id, { hand: event.target.value })}>
                          <option value="">Выбрать</option>
                          {gameHands(game).map(hand => (
                            <option key={hand.id} value={hand.id}>{hand.label}</option>
                          ))}
                        </select>
                      </label>
                      <label className={css.field}>
                        Коэффициент
                        <input
                          type="number"
                          min="0"
                          step="0.1"
                          inputMode="decimal"
                          placeholder="0"
                          value={player.multiplier}
                          onChange={event => updatePlayer(player.id, { multiplier: event.target.value })}
                        />
                      </label>
                      <label className={css.field}>
                        Выигрыш
                        <input
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          placeholder="0"
                          value={player.winnings}
                          onChange={event => updatePlayer(player.id, { winnings: event.target.value })}
                        />
                      </label>
                      <label className={css.field}>
                        Выплата бонуса
                        <input
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          placeholder="0"
                          value={player.bonusWin}
                          onChange={event => updatePlayer(player.id, { bonusWin: event.target.value })}
                        />
                      </label>
                    </div>

                    <div className={css.payout}>
                      <span>К выдаче</span>
                      {payoutAmount > 0
                        ? <div className={css.payoutChips} role="list" aria-label={`Выплата игрока ${player.id}`}>
                            {chipPilesFor(payoutAmount, 40).map(({ value, count }, index) => (
                              <span className={css.chipPile} role="listitem" key={`${value}-${index}`}>
                                <PokerChipPile value={value} count={count} showValue={false} label={`${count} фишек`} />
                              </span>
                            ))}
                          </div>
                        : <span className={css.emptyPayout}>—</span>}
                    </div>
                    {checks?.[player.id] && (
                      <div className={css.answerResult} data-correct={checks[player.id].correct}>
                        <strong>
                          {checks[player.id].correct
                            ? 'Верно'
                            : `Ошибка: ${checks[player.id].errors.join(', ')}`}
                        </strong>
                        {!checks[player.id].correct && (
                          <span>
                            Правильно: {handLabel(game, checks[player.id].expected.hand)} · коэффициент {checks[player.id].expected.multiplier} · выигрыш {checks[player.id].expected.winnings} · бонус {checks[player.id].expected.bonusWin}
                          </span>
                        )}
                      </div>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
        {round.dealt && (
          <footer className={css.checkPanel}>
            <button type="button" className={css.primaryButton} onClick={checkAnswers}>
              Проверить расчёты
            </button>
            {checks && (
              <strong data-all-correct={Object.values(checks).every(result => result.correct)}>
                {Object.values(checks).filter(result => result.correct).length} из {round.players.length} верно
              </strong>
            )}
          </footer>
        )}
      </section>
    </main>
  );
}

function PlayingCard({ card }: { card: string }) {
  const red = card[1] === 'h' || card[1] === 'd';
  return (
    <span className={css.playingCard} data-red={red} aria-label={`${card[0] === 'T' ? '10' : card[0]} ${SUITS[card[1]]}`}>
      <b>{card[0] === 'T' ? '10' : card[0]}</b>
      <span>{SUITS[card[1]]}</span>
    </span>
  );
}
