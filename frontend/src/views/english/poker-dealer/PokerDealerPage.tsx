'use client';

import { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, ChevronDown, Mic, RotateCcw, Spade, X } from 'lucide-react';
import { listen } from '../model/speech';
import { dealRound, HANDS, handName, rankPlayers, sameWinners, settle, spokenHand, spokenWinners, type Deal, type HandId } from './model';
import s from './poker-dealer.module.css';

const suits: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };

function Cards({ cards, small = false }: { cards: readonly string[]; small?: boolean }) {
  return <div className={small ? s.smallCards : s.cards}>
    {cards.map(card => <span key={card} className={s.card} data-red={card[1] === 'h' || card[1] === 'd'} aria-label={(card[0] === 'T' ? '10' : card[0]) + suits[card[1]]}>
      <b>{card[0] === 'T' ? '10' : card[0]}</b><span>{suits[card[1]]}</span>
    </span>)}
  </div>;
}

function Guide() {
  return <details className={s.guide}>
    <summary><BookOpen size={17} /> Таблица комбинаций <ChevronDown size={16} className={s.chevron}/></summary>
    <div className={s.guideList}>
      {[...HANDS].reverse().map((hand, i) => <div className={s.guideRow} key={hand.id}>
        <div><span className={s.muted}>{10 - i}.</span> <strong>{hand.ru}</strong><small lang="en">{hand.en}</small><small>{hand.rule}</small></div>
        <Cards cards={hand.example.split(' ')} small/>
      </div>)}
      <p className={s.muted}>При одинаковом типе комбинации сравнивай её старшие карты, затем кикеры. Масти равны по силе. В холдеме можно использовать обе, одну или ни одной карманной карты.</p>
    </div>
  </details>;
}

type VoiceTarget = { id: string; apply: (text: string) => boolean };

export function PokerDealerPage() {
  const [deal, setDeal] = useState<Deal | null>(null);
  const [sidePots, setSidePots] = useState(false);
  const [round, setRound] = useState(0);
  const [perfect, setPerfect] = useState(0);
  function begin() {
    setDeal(dealRound(sidePots));
    setRound(n => n + 1);
  }
  return <section className={s.page}>
    <header className={s.header}>
      <div className={s.eyebrow}><Spade size={15}/> DEALER PRACTICE / TEXAS HOLD’EM</div>
      <h1>Покер · дилер</h1>
      <p>Вскрытие: назови комбинации, найди победителей и рассчитай банк. Только учебные фишки.</p>
    </header>
    <div className={s.top}>
      <div><span className={s.muted}>Раздача</span> <strong>{round || '—'}</strong></div>
      <div><span className={s.muted}>Без ошибок</span> <strong>{perfect}</strong></div>
      <label className={s.toggle}><input type="checkbox" checked={sidePots} onChange={e => setSidePots(e.target.checked)}/> All-in / side pots</label>
    </div>
    <Guide/>
    {!deal ? <div className={s.intro}>
      <Spade size={36}/><h2>Готов к вскрытию?</h2>
      <p>За столом случайно от 3 до 7 игроков. Назови комбинации по-английски или выбери их из списка, объяви банк и отметь всех победителей.</p>
      <p className={s.muted}>В режиме All-in вклады могут отличаться. Нужно определить победителей каждого банка отдельно. Рейка нет.</p>
      <button className={s.primary} onClick={begin}>Раздать карты</button>
    </div> : <Round key={round} deal={deal} onNext={begin} onPerfect={() => setPerfect(n => n + 1)}/>}
  </section>;
}

function Round({ deal, onNext, onPerfect }: { deal: Deal; onNext: () => void; onPerfect: () => void }) {
  const ranked = rankPlayers(deal);
  const pots = settle(deal, ranked);
  const total = pots.reduce((sum, pot) => sum + pot.amount, 0);
  const [hands, setHands] = useState<Record<number, HandId | undefined>>({});
  const [winners, setWinners] = useState<Record<number, number[]>>({});
  const [amount, setAmount] = useState('');
  const [checked, setChecked] = useState(false);
  const [voice, setVoice] = useState<string | null>(null);
  const [voiceTarget, setVoiceTarget] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const stop = useRef<(() => void) | null>(null);
  const request = useRef(0);
  useEffect(() => () => { request.current++; stop.current?.(); }, []);
  const handCorrect = ranked.filter(player => hands[player.id] === player.hand).length;
  const potCorrect = pots.filter((pot, i) => sameWinners(winners[i] ?? [], pot.winners)).length;
  const amountCorrect = amount.trim() !== '' && Number(amount) === total;
  const complete = ranked.every(p => !!hands[p.id]) && pots.every((_, i) => !!winners[i]?.length) && amount.trim() !== '';
  const fullScore = handCorrect === ranked.length && potCorrect === pots.length && amountCorrect;

  function toggleWinner(index: number, id: number, selected: boolean) {
    setWinners(old => ({
      ...old,
      [index]: selected ? [...new Set([...(old[index] ?? []), id])] : (old[index] ?? []).filter(value => value !== id),
    }));
  }

  function record(target: VoiceTarget) {
    if (voice === target.id) { stop.current?.(); return; }
    if (voice || checked) return;
    const token = ++request.current;
    let heard = '', failed = false;
    setVoice(target.id);
    setVoiceTarget(target.id);
    setStatus('Слушаю…');
    try {
      stop.current = listen({
        onText(text) { if (token === request.current) { heard = text; setStatus('Распознано: ' + text); } },
        onError() { if (token === request.current) { failed = true; setStatus('Микрофон недоступен. Выбери ответ вручную.'); } },
        onEnd() {
          if (token !== request.current) return;
          setVoice(null);
          stop.current = null;
          if (!failed) setStatus(heard && target.apply(heard) ? 'Распознано: ' + heard : 'Не удалось разобрать ответ. Попробуй ещё раз или выбери вручную.');
        },
      });
    } catch {
      setVoice(null);
      setStatus('Не удалось запустить микрофон. Выбери ответ вручную.');
    }
  }

  function mic(target: VoiceTarget, label: string) {
    return <button type="button" className={s.mic} aria-label={voice === target.id ? 'Остановить запись' : label} aria-pressed={voice === target.id}
      disabled={checked || !!voice && voice !== target.id} onClick={() => record(target)}>
      <Mic size={18}/></button>;
  }

  return <>
    <div className={s.board}>
      <div className={s.boardHead}><span>SHOWDOWN · RIVER</span><span>{deal.players.length} игроков</span></div>
      <Cards cards={deal.board}/>
      <span className={s.boardNote}>Общие карты · лучшие 5 из 7</span>
    </div>
    <div className={s.winnerHint}>
      <p>Отметь галочкой победителей. Без галочки — проиграл.</p>
      <details>
        <summary>Голосом</summary>
        {pots.map((pot, i) => <div key={i} className={s.voicePot}>
          <span>{i === 0 ? 'Основной банк' : 'Побочный банк ' + i}</span>
          {mic({ id: 'pot' + i, apply: text => {
            const ids = spokenWinners(text, pot.eligible);
            if (!ids.length) return false;
            setWinners(old => ({ ...old, [i]: ids }));
            return true;
          } }, 'Объявить победителей банка ' + (i + 1))}
          {voiceTarget === 'pot' + i && status && <p role="status" className={s.voiceStatus}>{status}</p>}
        </div>)}
      </details>
    </div>
    <div className={s.players}>
      {ranked.map(player => {
        const correct = hands[player.id] === player.hand;
        const hasWon = checked && pots.some(pot => pot.winners.includes(player.id));
        return <article key={player.id} className={s.player} data-won={hasWon}>
          <div className={s.playerTop}><b>Игрок {player.id} {player.id === deal.button && <span className={s.dealer} title="Dealer button">D</span>}</b>
            <span className={s.bet}><span aria-hidden>◉</span> {player.bet}</span></div>
          <Cards cards={player.cards}/>
          <div className={s.answer}>
            <select aria-label={'Комбинация игрока ' + player.id} value={hands[player.id] ?? ''} disabled={checked || !!voice}
              onChange={e => setHands(old => ({ ...old, [player.id]: e.target.value as HandId || undefined }))}>
              <option value="">Комбинация?</option>
              {HANDS.map(hand => <option key={hand.id} value={hand.id}>{hand.en}</option>)}
            </select>
            {mic({ id: 'hand' + player.id, apply: text => {
              const hand = spokenHand(text);
              if (!hand) return false;
              setHands(old => ({ ...old, [player.id]: hand }));
              return true;
            } }, 'Назвать комбинацию игрока ' + player.id)}
          </div>
          <div className={s.playerOutcomes}>
            {pots.map((pot, i) => {
              if (!pot.eligible.includes(player.id)) return null;
              const selected = (winners[i] ?? []).includes(player.id);
              const actual = pot.winners.includes(player.id);
              const outcomeCorrect = selected === actual;
              const label = pots.length === 1 ? 'Победитель' : i === 0 ? 'Основной банк' : 'Побочный банк ' + i;
              return <label key={i} className={s.winnerCheck} data-selected={selected}>
                <input type="checkbox" aria-label={'Игрок ' + player.id + ': ' + label} checked={selected}
                  disabled={checked || !!voice} onChange={event => toggleWinner(i, player.id, event.target.checked)}/>
                <span>{label}</span>
                {checked && <span className={outcomeCorrect ? s.correct : s.wrong}>
                  {outcomeCorrect ? <Check size={15}/> : <X size={15}/>}
                  {actual ? 'Выиграл · ' + pot.payouts[player.id] : 'Проиграл'}
                </span>}
              </label>;
            })}
          </div>
          {voiceTarget === 'hand' + player.id && status && <p role="status" className={s.voiceStatus}>{status}</p>}
          {checked && <div className={s.solution}>
            <span className={correct ? s.correct : s.wrong}>{correct ? <Check size={15}/> : <X size={15}/>} {handName(player.hand).en}</span>
            <Cards cards={player.best} small/>
          </div>}
        </article>;
      })}
    </div>
    <div className={s.tasks}>
      <div className={s.task}>
        <label htmlFor="dealer-pot">Размер общего банка (фишки)</label>
        <input id="dealer-pot" inputMode="numeric" pattern="[0-9]*" placeholder="Введи сумму" value={amount} disabled={checked} onChange={e => setAmount(e.target.value.replace(/[^0-9]/g, ''))}/>
        {checked && <p className={amountCorrect ? s.correct : s.wrong}>Правильный банк: {total}</p>}
      </div>
      {checked && pots.map((pot, i) => <div key={i} className={s.task}>
        <h2>{i === 0 ? 'Основной банк' : 'Побочный банк ' + i}</h2>
        <div className={s.solution}>
          <p className={sameWinners(winners[i] ?? [], pot.winners) ? s.correct : s.wrong}>{pot.winners.length > 1 ? 'Split pot' : 'Winner'}: {pot.winners.join(', ')} · {pot.amount}</p>
          <p>{pot.winners.map(id => 'Игрок ' + id + ': ' + pot.payouts[id]).join(' · ')}</p>
          <p lang="en" className={s.muted}>{pot.winners.length === 1 ? 'Player ' + pot.winners[0] + ' wins with ' + handName(ranked.find(p => p.id === pot.winners[0])!.hand).en.toLowerCase() + '.' : 'Players ' + pot.winners.join(' and ') + ' split the pot.'}</p>
        </div>
      </div>)}
      <div className={s.footer}>
        {checked ? <>
          <div className={fullScore ? s.correct : s.wrong} role="status">{fullScore ? 'Раздача без ошибок!' : 'Есть ошибки — проверь разбор.'}<small>Комбинации {handCorrect}/{ranked.length} · банки {potCorrect}/{pots.length} · сумма {amountCorrect ? '✓' : '✕'}</small></div>
          <button className={s.primary} onClick={onNext}><RotateCcw size={17}/> Следующая раздача</button>
        </> : <><small className={s.muted}>{Object.values(hands).filter(Boolean).length}/{ranked.length} комбинаций выбрано</small>
          <button className={s.primary} disabled={!complete || !!voice} onClick={() => { setChecked(true); if (fullScore) onPerfect(); }}>Проверить раздачу</button></>}
      </div>
    </div>
  </>;
}
