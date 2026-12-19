'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/features/auth';
import { usePokerHistory } from './use-poker-history';
import * as Popover from '@radix-ui/react-popover';
import { BookOpen, Check, ChevronDown, Mic, RotateCcw, Spade } from 'lucide-react';
import { listen } from '../model/speech';
import { explainHand, explainPotMistake, HANDS, handName, rankPlayers, sameWinners, settle, spokenHand, spokenWinners, type Deal, type HandId } from './model';
import { PokerStats } from './PokerStats';
import { focusLabel, formatDuration, isPerfect, recordRound, type RoundRecord, type TrainingFocus } from './stats';
import { createPracticeDeal, type PracticeMode } from './adaptive';
import s from './poker-dealer.module.css';

const suits: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };

function Cards({ cards, small = false }: { cards: readonly string[]; small?: boolean }) {
  return <span className={small ? s.smallCards : s.cards}>
    {cards.map(card => <span key={card} className={s.card} data-red={card[1] === 'h' || card[1] === 'd'} aria-label={(card[0] === 'T' ? '10' : card[0]) + suits[card[1]]}>
      <b>{card[0] === 'T' ? '10' : card[0]}</b><span>{suits[card[1]]}</span>
    </span>)}
  </span>;
}

const handExplanation: Record<HandId, string> = {
  royal: 'Десятка, валет, дама, король и туз одной масти. Сильнейшая комбинация. Если у нескольких игроков роял-флеш, банк делится.',
  straightFlush: 'Пять последовательных карт одной масти. Сравнивается старшая карта. A–2–3–4–5 — самый младший стрит-флеш.',
  quads: 'Четыре одинаковых по рангу карты и одна дополнительная. Сначала сравнивается каре, затем кикер.',
  fullHouse: 'Три карты одного ранга и две другого. Сначала сравнивается тройка, при равенстве — пара.',
  flush: 'Пять карт одной масти, не обязательно подряд. Сравниваются ранги всех пяти карт по убыванию.',
  straight: 'Пять последовательных карт любой масти. Сравнивается старшая карта. В A–2–3–4–5 туз младший.',
  trips: 'Три карты одного ранга. Сначала сравнивается тройка, затем два кикера по убыванию.',
  twoPair: 'Две разные пары и кикер. Сначала сравнивается старшая пара, затем младшая, затем кикер.',
  pair: 'Две карты одного ранга. Сначала сравнивается пара, затем три кикера по убыванию.',
  high: 'Нет ни одной другой комбинации. Сравниваются пять старших карт по убыванию.',
};

function GuideContent() {
  const [selected, setSelected] = useState<HandId | null>(null);
  const id = useId();
  const hands = [...HANDS].reverse();
  return <div className={s.guideGrid} aria-label="Комбинации от сильнейшей к слабейшей">
    {Array.from({ length: Math.ceil(hands.length / 2) }, (_, row) => {
      const pair = hands.slice(row * 2, row * 2 + 2);
      const active = pair.find(hand => hand.id === selected);
      return <div key={row} className={s.guideGroup}>
        {pair.map((hand, i) => <button type="button" key={hand.id}
          className={s.guideTile} aria-expanded={selected === hand.id} aria-controls={id + '-' + row}
          onClick={() => setSelected(previous => previous === hand.id ? null : hand.id)}>
          <Cards cards={hand.example.split(' ')} small/>
          <span className={s.guideCaption}><span className={s.guideRank}>{row * 2 + i + 1}.</span> <span lang="en">{hand.en}</span></span>
        </button>)}
        <div id={id + '-' + row} className={s.guideExplanation} hidden={!active}>
          {active && <><strong>{active.ru}</strong><p>{handExplanation[active.id]}</p></>}
        </div>
      </div>;
    })}
  </div>;
}

function Guide() {
  return <details className={s.guide}>
    <summary><BookOpen size={17} /> Таблица комбинаций <ChevronDown size={16} className={s.chevron}/></summary>
    <GuideContent/>
  </details>;
}

function HandPicker({ playerId, value, disabled, onChange }: {
  playerId: number; value: HandId | undefined; disabled: boolean; onChange: (value: HandId | undefined) => void;
}) {
  const label = 'Комбинация игрока ' + playerId;
  const name = value ? handName(value).en : 'Комбинация?';
  return <>
    <select className={s.nativeHandPicker} aria-label={label} value={value ?? ''} disabled={disabled}
      onChange={event => onChange(event.target.value as HandId || undefined)}>
      <option value="">Комбинация?</option>
      {HANDS.map(hand => <option key={hand.id} value={hand.id}>{hand.en}</option>)}
    </select>
    <div className={s.compactHandPicker}>
      <Popover.Root>
        <Popover.Trigger asChild>
          <button type="button" className={s.handTrigger} disabled={disabled} aria-label={label + ': ' + name}>
            <span data-placeholder={!value}>{name}</span><ChevronDown size={15} aria-hidden="true"/>
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className={s.handMenu} aria-label={label} side="bottom" align="start" sideOffset={5}
            collisionPadding={12} onClick={event => event.stopPropagation()}>
            <div className={s.handOptions}>
              {HANDS.map(hand => <Popover.Close asChild key={hand.id}>
                <button type="button" lang="en" className={s.handOption} aria-pressed={value === hand.id}
                  onClick={() => onChange(hand.id)}>{hand.en}</button>
              </Popover.Close>)}
            </div>
            {value && <Popover.Close asChild>
              <button type="button" className={s.handReset} onClick={() => onChange(undefined)}>Сбросить</button>
            </Popover.Close>}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  </>;
}

const subscribeToBody = () => () => {};

function ActionDock({ label, result, notice, onAction }: {
  label: string; result?: 'success' | 'error'; notice?: string; onAction: () => void;
}) {
  const body = useSyncExternalStore(subscribeToBody, () => document.body, () => null);
  const panel = useRef<HTMLDivElement>(null);
  const spacer = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = panel.current;
    const space = spacer.current;
    if (!el || !space) return;
    const resize = () => { space.style.height = el.getBoundingClientRect().height + 'px'; };
    resize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [body]);

  return <>
    <div ref={spacer} className={s.dockSpace} aria-hidden="true"/>
    {body && createPortal(
      <div ref={panel} className={s.actionDock}>
        <div className={s.dockInner}>
          <button type="button" className={s.primary + ' ' + s.dockButton} onClick={onAction}>
            {result && <strong className={s.dockResult} data-result={result}>{result === 'success' ? 'Без ошибок' : 'Ошибка'}</strong>}
            <span className={result ? s.dockNext : undefined}>{result && <RotateCcw size={13} aria-hidden="true"/>}{label}</span>
            {!result && notice && <small className={s.dockNotice}>{notice}</small>}
          </button>
        </div>
      </div>,
      body,
    )}
  </>;
}

type VoiceTarget = { id: string; apply: (text: string) => boolean };

const TIMER_VISIBILITY_KEY = 'virex.english.poker-dealer.timer-visible';

function RoundClock({ startedAt, finishedAt, enabled, onEnabledChange }: {
  startedAt: number; finishedAt: number | null; enabled: boolean; onEnabledChange: (enabled: boolean) => void;
}) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!enabled || finishedAt !== null) return;
    const timer = window.setInterval(() => setElapsed(Math.max(0, Date.now() - startedAt)), 1000);
    return () => window.clearInterval(timer);
  }, [startedAt, finishedAt, enabled]);
  const seconds = Math.floor((finishedAt === null ? elapsed : Math.max(0, finishedAt - startedAt)) / 1000);
  const clock = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  return <button type="button" className={s.clockControl} role="checkbox" aria-checked={enabled}
    aria-label="Показывать время раздачи" title={enabled ? 'Скрыть таймер' : 'Показать таймер'}
    onClick={() => {
      if (!enabled && finishedAt === null) setElapsed(Math.max(0, Date.now() - startedAt));
      onEnabledChange(!enabled);
    }}>
    <span className={s.clockCheck} aria-hidden="true">{enabled && <Check size={13} strokeWidth={3}/>}</span>
    <span className={s.roundClock} aria-label={enabled ? 'Время раздачи ' + clock : 'Без времени'}>
      {enabled ? clock : 'Выкл.'}
    </span>
  </button>;
}

export function PokerDealerPage() {
  const { user } = useAuth();
  if (!user) return <section className={s.page}><p className={s.muted}>Загрузка тренировок…</p></section>;
  return <PokerDealerTrainer key={user.id} userId={user.id}/>;
}

function PokerDealerTrainer({ userId }: { userId: string }) {
  const [deal, setDeal] = useState<Deal | null>(null);
  const [sidePots, setSidePots] = useState(false);
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('adaptive');
  const adaptive = practiceMode === 'adaptive';
  const boosted = practiceMode === 'boosted';
  const [focus, setFocus] = useState<TrainingFocus | undefined>();
  const [round, setRound] = useState(0);
  const [perfect, setPerfect] = useState(0);
  const [guideOpen, setGuideOpen] = useState(true);
  const [startedAt, setStartedAt] = useState(0);
  const [showTimer, setShowTimer] = useState(true);
  const { history, historyRef, status: syncStatus, pending, storageWarning, addRound, retry } = usePokerHistory(userId);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try { setShowTimer(localStorage.getItem(TIMER_VISIBILITY_KEY) !== 'off'); } catch {}
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function changeTimer(visible: boolean) {
    setShowTimer(visible);
    try { localStorage.setItem(TIMER_VISIBILITY_KEY, visible ? 'on' : 'off'); } catch {}
  }

  function saveRound(record: RoundRecord) {
    addRound(record);
    if (isPerfect(record)) setPerfect(n => n + 1);
  }

  function begin() {
    setStartedAt(Date.now());
    const next = createPracticeDeal(practiceMode, sidePots, historyRef.current);
    setDeal(next.deal);
    setFocus(next.focus);
    setRound(n => n + 1);
  }
  return <section className={s.page}>
    <div className={s.gameLayout} data-guide-open={guideOpen}>
    <div className={s.game}>
    <header className={s.header}>
      <div className={s.eyebrow}><Spade size={15}/> DEALER PRACTICE / TEXAS HOLD’EM</div>
      <h1>Покер · дилер</h1>
      <p>Вскрытие: назови комбинации и найди победителей. Только учебные фишки.</p>
    </header>
    <div className={s.top}>
      <div><span className={s.muted}>Раздача</span> <strong>{round || '—'}</strong></div>
      <div><span className={s.muted}>Без ошибок</span> <strong>{perfect}</strong></div>
      <label className={s.toggle}><input type="checkbox" checked={sidePots} disabled={adaptive} onChange={e => setSidePots(e.target.checked)}/> All-in / side pots</label>
      <label className={s.toggle}><input type="checkbox" checked={adaptive} onChange={e => setPracticeMode(e.target.checked ? 'adaptive' : 'normal')}/> Слабые места</label>
      <label className={s.toggle}><input type="checkbox" checked={boosted} onChange={e => setPracticeMode(e.target.checked ? 'boosted' : 'normal')}/> Повышенные шансы</label>
      {adaptive && <span className={s.adaptiveHint}>Следующие раздачи подстраиваются под твои ошибки; All-in выбирается автоматически.</span>}
      {boosted && <span className={s.adaptiveHint}>Следующие раздачи: повышенные шансы редких комбинаций.</span>}
      <button type="button" className={s.guideToggle} aria-expanded={guideOpen} aria-controls="poker-guide-aside" onClick={() => setGuideOpen(open => !open)}>
        <BookOpen size={15}/> {guideOpen ? 'Скрыть комбинации' : 'Показать комбинации'}
      </button>
    </div>
    <Guide/>
    <PokerStats history={history} storageWarning={storageWarning} syncStatus={syncStatus} pending={pending} onRetry={retry} adaptive={adaptive} onTrain={() => setPracticeMode('adaptive')}/>
    {!deal ? <div className={s.intro}>
      <Spade size={36}/><h2>Готов к вскрытию?</h2>
      <p>За столом случайно от 3 до 7 игроков. Назови комбинации по-английски или выбери их из списка и отметь всех победителей.</p>
      <p className={s.muted}>В режиме All-in вклады могут отличаться. Нужно определить победителей каждого банка отдельно. Рейка нет.</p>
    </div> : <Round key={round} deal={deal} startedAt={startedAt} focus={focus} showTimer={showTimer} onTimerChange={changeTimer} onNext={begin} onComplete={saveRound}/>}
    {!deal && <ActionDock label="Раздать карты" onAction={begin}/>}
    </div>
    <aside id="poker-guide-aside" className={s.guideAside} aria-label="Таблица комбинаций">
      <h2><BookOpen size={17}/> Комбинации</h2>
      <GuideContent/>
    </aside>
    </div>
  </section>;
}

function Round({ deal, startedAt, focus, showTimer, onTimerChange, onNext, onComplete }: {
  deal: Deal; startedAt: number; focus?: TrainingFocus; showTimer: boolean; onTimerChange: (visible: boolean) => void; onNext: () => void; onComplete: (record: RoundRecord) => void;
}) {
  const ranked = rankPlayers(deal);
  const pots = settle(deal, ranked);
  const total = pots.reduce((sum, pot) => sum + pot.amount, 0);
  const [hands, setHands] = useState<Record<number, HandId | undefined>>({});
  const [winners, setWinners] = useState<Record<number, number[]>>({});
  const [bank, setBank] = useState('');
  const [checked, setChecked] = useState(false);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [voice, setVoice] = useState<string | null>(null);
  const [voiceTarget, setVoiceTarget] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const stop = useRef<(() => void) | null>(null);
  const request = useRef(0);
  const recorded = useRef(false);
  const playersRef = useRef<HTMLDivElement>(null);
  const bankRef = useRef<HTMLDivElement>(null);
  const tasksRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const scrollAnchor = useRef<{ element: HTMLElement; top: number } | null>(null);

  // Checking replaces input controls with results. Keep the visible player (or
  // status if scrolled past the players) at the same viewport position.
  useLayoutEffect(() => {
    if (!checked || !scrollAnchor.current) return;
    const { element, top } = scrollAnchor.current;
    scrollAnchor.current = null;
    if (!element.isConnected) return;
    const delta = element.getBoundingClientRect().top - top;
    if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' });
  }, [checked]);
  useEffect(() => () => { request.current++; stop.current?.(); }, []);
  const handCorrect = ranked.filter(player => hands[player.id] === player.hand).length;
  const potCorrect = pots.filter((pot, i) => sameWinners(winners[i] ?? [], pot.winners)).length;
  const bankCorrect = bank.trim() !== '' && Number(bank) === total;
  const selectedCount = ranked.filter(p => !!hands[p.id]).length;
  const missing: string[] = [];
  if (selectedCount !== ranked.length) missing.push('Выбери комбинации у всех игроков.');
  if (!/^\d+$/.test(bank.trim())) missing.push('Введи сумму общего банка.');
  pots.forEach((_, i) => {
    if (!winners[i]?.length) missing.push(i === 0 ? 'Нажми на карточку победителя основного банка.' : 'Выбери победителя побочного банка ' + i + '.');
  });
  const fullScore = bankCorrect && handCorrect === ranked.length && potCorrect === pots.length;

  function submitRound() {
    if (checked) { onNext(); return; }
    if (voice) return;
    if (missing.length) { setSubmitAttempted(true); return; }
    if (recorded.current) return;
    recorded.current = true;
    const visibleTop = Math.max(0, boardRef.current?.getBoundingClientRect().bottom ?? 0);
    const visibleBottom = document.querySelector<HTMLElement>('.' + s.actionDock)?.getBoundingClientRect().top ?? window.innerHeight;
    const candidates = [
      bankRef.current,
      ...Array.from(playersRef.current?.children ?? []),
      tasksRef.current,
    ];
    const anchor = candidates.find((element): element is HTMLElement => {
      if (!(element instanceof HTMLElement)) return false;
      const rect = element.getBoundingClientRect();
      return rect.height > 0 && rect.bottom > visibleTop && rect.top < visibleBottom;
    });
    scrollAnchor.current = window.scrollY > 1 && anchor ? { element: anchor, top: anchor.getBoundingClientRect().top } : null;
    const now = Date.now();
    setFinishedAt(now);
    setChecked(true);
    const id = globalThis.crypto?.randomUUID?.() ?? now + '-' + Math.random().toString(36).slice(2);
    onComplete(recordRound(id, now, now - startedAt, ranked, pots, hands, winners, bankCorrect, focus));
  }

  const selectedMainIds = [...(winners[0] ?? [])].sort((a, b) => a - b);
  const winnerSummary = selectedMainIds.length ? 'Победители: ' + selectedMainIds.join(', ') : 'Победители не выбраны';
  const dockNotice = !checked && (voice ? 'Дождись завершения голосового ввода.' : [submitAttempted ? missing[0] : undefined, winnerSummary].filter(Boolean).join(' · '));

  function toggleWinner(index: number, id: number) {
    setWinners(old => ({
      ...old,
      [index]: (old[index] ?? []).includes(id) ? (old[index] ?? []).filter(value => value !== id) : [...(old[index] ?? []), id],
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
    <div className={s.board} ref={boardRef}>
      <div className={s.boardHead}><span>SHOWDOWN · RIVER</span><span>{deal.players.length} игроков</span><RoundClock startedAt={startedAt} finishedAt={finishedAt} enabled={showTimer} onEnabledChange={onTimerChange}/></div>
      <Cards cards={deal.board}/>
    </div>
    <div className={s.roundBank} ref={bankRef}>
      <label className={s.bankLabel} htmlFor="total-pot">Общий банк (фишки)</label>
      <div className={s.bankRow}>
        <input id="total-pot" className={s.bankInput} inputMode="numeric" pattern="[0-9]*" value={bank} placeholder="Введи сумму" disabled={checked} onChange={e => setBank(e.target.value.replace(/[^0-9]/g, ''))}/>
        <button type="button" className={s.primary + ' ' + s.bankCheck} disabled={checked || !!voice}
          aria-label={checked ? 'Раздача проверена' : 'Проверить банк и всех игроков'} onClick={submitRound}>{checked ? 'Проверено' : 'Проверить'}</button>
      </div>
      {checked && <span className={bankCorrect ? s.answerRight : s.wrong}>{bankCorrect ? 'Верно' : 'Правильная сумма: ' + total + ' (' + deal.players.map(p => p.bet).join(' + ') + ')'}</span>}
    </div>
    <div className={s.players} ref={playersRef}>
      {ranked.map(player => {
        const correct = hands[player.id] === player.hand;
        const selectedMain = (winners[0] ?? []).includes(player.id);
        const payout = checked ? pots.reduce((sum, pot) => sum + (pot.payouts[player.id] ?? 0), 0) : 0;
        const hasWon = payout > 0;
        const canSelect = !checked && !voice && pots[0].eligible.includes(player.id);
        const mainChoiceCorrect = selectedMain === pots[0].winners.includes(player.id);
        return <article key={player.id} className={s.player} data-won={hasWon} data-selected={!checked && selectedMain} data-selectable={canSelect}
          onClick={event => {
            // Portalled menus and answer controls must never change the winner selection.
            const target = event.target;
            if (canSelect && target instanceof Element && event.currentTarget.contains(target) &&
              !target.closest('[data-answer-control], button, select, input, label')) toggleWinner(0, player.id);
          }}>
          <div className={s.playerTop}>
            {checked ? <strong>Игрок {player.id} {player.id === deal.button && <span className={s.dealer} title="Dealer button">D</span>}</strong> :
              <button type="button" className={s.playerSelect} aria-pressed={selectedMain} aria-label={(selectedMain ? 'Снять выбор игрока ' : 'Отметить игрока ') + player.id + ' как победителя основного банка'} disabled={!canSelect} onClick={() => toggleWinner(0, player.id)}>Игрок {player.id} {player.id === deal.button && <span className={s.dealer} title="Dealer button">D</span>}{selectedMain && <span className={s.wonText}> · Выбран</span>}</button>}
            <span className={s.bet} aria-label={'Ставка ' + player.bet}><span aria-hidden>◉</span> {player.bet}</span>
            {checked && <strong className={hasWon ? s.wonBadge : s.lostBadge}>{hasWon ? 'Выиграл · ' + payout : 'Проиграл'}</strong>}
          </div>
          <Cards cards={player.cards}/>
          {!checked && <div className={s.answer} data-answer-control onClick={event => event.stopPropagation()}>
            <HandPicker playerId={player.id} value={hands[player.id]} disabled={checked || !!voice}
              onChange={hand => setHands(old => ({ ...old, [player.id]: hand }))}/>
            {mic({ id: 'hand' + player.id, apply: text => {
              const hand = spokenHand(text);
              if (!hand) return false;
              setHands(old => ({ ...old, [player.id]: hand }));
              return true;
            } }, 'Назвать комбинацию игрока ' + player.id)}
          </div>}
          {pots.length > 1 && (checked || pots.slice(1).some(pot => pot.eligible.includes(player.id))) && <div className={s.playerOutcomes} data-answer-control onClick={event => event.stopPropagation()}>
            {pots.map((pot, i) => {
              if (!pot.eligible.includes(player.id) || (!checked && i === 0)) return null;
              const selected = (winners[i] ?? []).includes(player.id);
              const actual = pot.winners.includes(player.id);
              const label = i === 0 ? 'Основной банк' : 'Побочный банк ' + i;
              if (!checked) return <button key={i} type="button" className={s.winnerCheck} data-selected={selected}
                aria-pressed={selected} disabled={!!voice} onClick={() => toggleWinner(i, player.id)}>{label}</button>;
              return <div key={i} className={s.potOutcome}>
                <span>{label}</span>
                <span className={actual ? s.wonText : s.lostBadge}>{actual ? '+' + pot.payouts[player.id] : '—'}</span>
                {selected !== actual && <small className={s.wrong}>{selected ? 'Лишний выбор. ' : 'Пропущен выигрыш. '}{explainPotMistake(player, pot, ranked)}</small>}
              </div>;
            })}
          </div>}
          {!checked && voiceTarget === 'hand' + player.id && status && <p role="status" className={s.voiceStatus}>{status}</p>}
          {checked && <div className={s.solution}>
            <div className={s.handResult}><div><small className={s.muted}>Комбинация</small><strong lang="en">{handName(player.hand).en}</strong></div>
              <Cards cards={player.best} small/></div>
            {!correct && <p className={s.wrong}>Твой ответ: {hands[player.id] ? handName(hands[player.id]!).en : 'нет ответа'}. {explainHand(player)}</p>}
            {pots.length === 1 && !mainChoiceCorrect && <p className={s.wrong}>{selectedMain ? 'Лишний выбор. ' : 'Ты не выбрал победителя. '}{explainPotMistake(player, pots[0], ranked)}</p>}
          </div>}
        </article>;
      })}
    </div>
    {!checked && <div className={s.winnerHint}>
      <p><strong>Отметь победителя нажатием на карточку игрока.</strong> Можно выбрать нескольких.
        <span className={s.selectionSummary}>{selectedMainIds.length ? 'Выбраны: ' + selectedMainIds.map(id => 'Игрок ' + id).join(', ') : 'Победитель ещё не выбран'}</span>
      </p>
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
    </div>}
    <div className={s.tasks} ref={tasksRef}>
      {checked && <details className={s.announcement}>
        <summary>Объявление результата по-английски</summary>
        {pots.map((pot, i) => <p key={i} lang="en">{pots.length > 1 ? (i === 0 ? 'Main pot: ' : 'Side pot ' + i + ': ') : ''}{pot.winners.length === 1 ? 'Player ' + pot.winners[0] + ' wins with ' + handName(ranked.find(p => p.id === pot.winners[0])!.hand).en.toLowerCase() + '.' : 'Players ' + pot.winners.join(' and ') + ' split the pot.'}</p>)}
      </details>}
      <div className={s.footer}>
        {checked ? <>
          <div className={fullScore ? s.answerRight : s.wrong} role="status">{fullScore ? 'Раздача без ошибок!' : 'Есть ошибки — проверь разбор.'}<small>Комбинации: {handCorrect}/{ranked.length} · выбор победителей: {potCorrect === pots.length ? 'верно' : 'ошибка'} · банк: {bankCorrect ? 'верно' : 'ошибка'}{showTimer && ' · время: ' + formatDuration(finishedAt === null ? null : finishedAt - startedAt)}</small>{focus && <small>Фокус тренировки: {focusLabel(focus)}</small>}</div>
        </> : <>
          <div className={s.submitProgress} aria-live="polite">
            <span>Комбинации: {selectedCount}/{ranked.length}</span>
            <span>Общий банк: {bank.trim() ? 'введён' : 'не введён'}</span>
            <span>Победители: {pots.every((_, i) => winners[i]?.length) ? 'выбраны' : 'не выбраны'}</span>
          </div>
          {missing.length > 0 && <div className={submitAttempted ? s.submitProblems : s.submitHint} role={submitAttempted ? 'alert' : undefined}>
            {missing.map(message => <p key={message}>{message}</p>)}
          </div>}
          {voice && <p className={s.muted}>Дождись завершения голосового ввода.</p>}
        </>}
      </div>
    </div>
    <ActionDock label={checked ? 'Следующая раздача' : 'Проверить раздачу'}
      result={checked ? fullScore ? 'success' : 'error' : undefined}
      notice={dockNotice || undefined} onAction={submitRound}/>
  </>;
}
