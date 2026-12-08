'use client';

import { useState } from 'react';
import { CardTable, ChipStack, TableDefs } from '@/widgets/card-table';
import { Button } from '@/shared/ui/Button';
import { PageHead } from '@/shared/ui/PageHead';
import { usePersistentValue } from '@/shared/lib/storage/usePersistentValue';
import { CardRow, DealerCall, denominations } from './DealerControls';
import { LiveTrainer } from './LiveTrainer';
import { dealFor, LABELS, RUSSIAN_ODDS, type Mode } from './model';
import './dealer.css';

const readProgress = (raw: string | null) => /^\d{1,8}:\d{1,3}$/.test(raw ?? '') ? raw! : '0:0';
const writeProgress = (raw: string) => raw;

export function DealerTrainer({ mode }: { mode: Mode }) {
  const [live, setLive] = useState(false);
  const [progress, setProgress] = usePersistentValue(
    'virex.english.dealer.' + mode, readProgress, '0:0', writeProgress,
  );
  const [round, previousStep] = progress.split(':').map(Number);
  const deal = dealFor(mode, round);
  const handStarted = previousStep > 0;
  const step = Math.max(0, Math.min(previousStep - 1, deal.steps.length));
  const question = deal.steps[step];
  const visible = question ?? deal.steps.at(-1);
  const playerLabel = mode === 'holdem' ? 'Игрок 1' : 'Игрок';
  const dealerLabel = mode === 'holdem' ? 'Игрок 2' : 'Рука дилера';

  return (
    <section className="en-dealer">
      <PageHead title={LABELS[mode]} lede="Веди стол по-английски. Ставки и фишки учебные." />
      <div className="en-ex-actions" role="group" aria-label="Формат раздачи">
        <Button aria-pressed={!live} variant={!live ? 'solid' : 'default'} onClick={() => setLive(false)}>Учебные сценарии</Button>
        <Button aria-pressed={live} variant={live ? 'solid' : 'default'} onClick={() => setLive(true)}>Живая раздача</Button>
      </div>
      <details>
        <summary>Правила этого стола</summary>
        {mode === 'russian' ? (
          <>
            <p>Один бокс, пять карт, Bet равен двум Ante. Для игры дилера нужен туз-король или старше.
              При выигрыше Bet оплачивается по таблице. Ante платит 1:1 на исходной руке; после покупки или обмена возвращается только само Ante.
              Когда у дилера нет игры, Ante платится один к одному, Bet возвращается.
              При равных руках обе ставки возвращаются. При проигрыше обе ставки забирает стол.</p>
            <p>В живой раздаче можно купить шестую карту или обменять одну за сумму Ante. Плата за карту удерживается отдельно. Если есть две подходящие комбинации, выплата по Bet складывается.</p>
            <dl className="en-dealer-odds">
              {Object.entries(RUSSIAN_ODDS).map(([name, value]) => (
                <div key={name}><dt lang="en">{name}</dt><dd>{value}:1</dd></div>
              ))}
            </dl>
          </>
        ) : mode === 'holdem' ? (
          <p>Два игрока с равными вкладами, флоп — три карты, затем тёрн и ривер.
            На вскрытии сравниваются лучшие пять из семи карт. Равные руки делят банк поровну.
            В сценарии банк задан заранее. В живой раздаче блайнды 5/10, 10/20 или 100/200. Лимит на префлопе и флопе равен большому блайнду, на тёрне и ривере — двум большим блайндам. Рейка и побочных банков нет.</p>
        ) : (
          <p>Туз стоит 11, пока рука не перебирает, иначе 1. Картинки стоят 10.
            Дилер берёт до 16 включительно и стоит на всех 17, в том числе мягких.
            Натуральный блэкджек платит 3:2, обычная победа — 1:1, ничья возвращает ставку.
            В живой раздаче страховка доступна при открытом тузе, стоит половину ставки и платит 2:1 при блэкджеке дилера. Сплит доступен один раз для карт одной стоимости. После сплита тузов выдаётся по одной карте, а 21 после сплита оплачивается как обычная победа.</p>
        )}
        <p>Номиналы фишек: 5, 10, 25, 50 и 100. Суммы выплат и очки считаются точно.</p>
      </details>
      {live ? <LiveTrainer mode={mode} /> : (<>
      <div className="en-dealer-table">
        <TableDefs />
        <CardTable
          maxSeats={0}
          pointOf={() => ({ x: 50, y: 50 })}
          renderSeat={() => null}
          shuffleKey={handStarted ? String(round) : null}
          center={handStarted ? (
            <div className="en-dealer-hands">
              <CardRow label={dealerLabel} cards={deal.dealer}
                faceUp={visible?.dealer ?? deal.dealer.length}
                slots={mode === 'blackjack' ? Math.max(2, visible?.dealer ?? deal.dealer.length) : deal.dealer.length} />
              {deal.board ? <CardRow label="Борд" cards={deal.board} faceUp={visible?.board ?? 5} slots={5} /> : null}
              <CardRow label={playerLabel} cards={deal.player} faceUp={visible?.player ?? deal.player.length}
                slots={mode === 'blackjack' ? visible?.player ?? deal.player.length : deal.player.length} />
              <div className="en-dealer-wagers">
                {deal.wagers.filter(({ label }) => mode !== 'russian' || step > 0 || label === 'Ante').map(({ label, value }) => (
                  <span key={label} className="pk-pot">
                    <ChipStack amount={value} denominations={denominations} width={22} /> {label} ${value}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        />
      </div>
      {!handStarted ? (
        <Button variant="solid" onClick={() => setProgress(round + ':1')}>Начать раздачу</Button>
      ) : question ? (
        <DealerCall key={progress} question={question} step={step + 1} total={deal.steps.length}
          onContinue={() => setProgress(round + ':' + (step + 2))} />
      ) : (
        <div className="en-ex">
          <h2>Раздача завершена</h2>
          <Button variant="solid" onClick={() => setProgress((round + 1) + ':0')}>
            Следующая раздача
          </Button>
        </div>
      )}
      </>)}
    </section>
  );
}
