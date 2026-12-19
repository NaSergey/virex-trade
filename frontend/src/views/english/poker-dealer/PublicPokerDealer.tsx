'use client';

import { GameScreen } from '../poker-hub/GameScreen';
import { useDealerVisits, countRound } from './useDealerVisits';
import { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, ChevronDown, Mic, Spade } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { listen } from '../model/speech';
import { createPracticeDeal, type PracticeMode } from './adaptive';
import { HANDS, rankPlayers, sameWinners, settle, spokenHand, spokenWinners, type Deal, type HandId } from './model';
import { COMPARISONS, comparisonKind, isPerfect, mergeHistory, percent, recordRound, summarizeHistory, weakPoints, type Accuracy, type RoundRecord, type TrainingFocus } from './stats';
import { publicCopy, type PublicLocale } from './public-copy';
import { PublicRussianDealer } from './PublicRussianDealer';
import { PUBLIC_HISTORY_KEY, PUBLIC_LANGUAGE_KEY, PUBLIC_TIMER_KEY, readPublicHistory, savePublicRound } from './public-history';
import s from './poker-dealer.module.css';
import p from './public-dealer.module.css';

type Copy = ReturnType<typeof publicCopy>;
type PublicGame = 'holdem' | 'russian';
const gameCopy = {
 en: { russian:'Russian poker', title:'Russian poker · Dealer', intro:'Identify the hand, choose its multiplier and calculate BET or BONUS profit. Training chips only.', label:'Game' },
 ru: { russian:'Русский покер', title:'Русский покер · дилер', intro:'Определи комбинацию, её коэффициент и посчитай выплату BET или BONUS. Только учебные фишки.', label:'Игра' },
 ka: { russian:'რუსული პოკერი', title:'რუსული პოკერი · დილერი', intro:'განსაზღვრე კომბინაცია, მისი კოეფიციენტი და გამოთვალე BET ან BONUS მოგება. მხოლოდ სავარჯიშო ფიშკები.', label:'თამაში' },
} as const;
const suits: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const clock = (ms: number | null) => ms === null ? '—' : Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');

function Cards({ cards, small = false }: { cards: readonly string[]; small?: boolean }) {
  return <span className={small ? s.smallCards : s.cards}>{cards.map(card => <span key={card} className={s.card} data-red={card[1] === 'h' || card[1] === 'd'}>
    <b>{card[0] === 'T' ? '10' : card[0]}</b><span>{suits[card[1]]}</span>
  </span>)}</span>;
}

function Guide({ c }: { c: Copy }) {
  const [active, setActive] = useState<HandId | null>(null);
  const hands = [...HANDS].reverse();
  return <div className={s.guideGrid}>{Array.from({ length: 5 }, (_, index) => {
    const pair = hands.slice(index * 2, index * 2 + 2);
    const selected = pair.find(h => h.id === active);
    return <div key={index} className={s.guideGroup}>{pair.map((h, i) => <button type="button" key={h.id} className={s.guideTile} aria-expanded={active === h.id}
      onClick={() => setActive(active === h.id ? null : h.id)}><Cards small cards={h.example.split(' ')}/><span className={s.guideCaption}>{index * 2 + i + 1}. {c.name(h.id)}</span></button>)}
      {selected && <div className={s.guideExplanation}><strong>{c.name(selected.id)}</strong><p>{c.explanation(selected.id)}</p></div>}
    </div>;
  })}</div>;
}

function HandPicker({ value, onChange, disabled, c, label }: { value: HandId | undefined; onChange: (hand: HandId | undefined) => void; disabled: boolean; c: Copy; label: string }) {
  return <Popover.Root>
    <Popover.Trigger asChild><button type="button" className={s.handTrigger + ' ' + p.handTrigger} disabled={disabled} aria-label={label + ': ' + (value ? c.name(value) : c.t('pickHand'))}>
      <span data-placeholder={!value}>{value ? c.name(value) : c.t('pickHand')}</span><ChevronDown size={15}/>
    </button></Popover.Trigger>
    <Popover.Portal><Popover.Content className={s.handMenu} side="bottom" align="start" sideOffset={5} collisionPadding={12} onClick={event => event.stopPropagation()}>
      <div className={s.handOptions}>{HANDS.map(h => <Popover.Close asChild key={h.id}><button type="button" className={s.handOption} aria-pressed={h.id === value} onClick={() => onChange(h.id)}>{c.name(h.id)}</button></Popover.Close>)}</div>
      {value && <Popover.Close asChild><button className={s.handReset} type="button" onClick={() => onChange(undefined)}>{c.t('reset')}</button></Popover.Close>}
    </Popover.Content></Popover.Portal>
  </Popover.Root>;
}

function Stats({ c, locale, history, warning, onTrain }: { c: Copy; locale: PublicLocale; history: RoundRecord[]; warning: boolean; onTrain: () => void }) {
  const [period, setPeriod] = useState<'all' | 'today' | 'recent'>('all');
  const [mode, setMode] = useState<'allModes' | PracticeMode>('allModes');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const filtered = history.filter(r => mode === 'allModes' || (mode === 'normal' ? !r.focus : mode === 'boosted' ? r.focus?.kind === 'boosted' : !!r.focus && r.focus.kind !== 'boosted'));
  const rows = period === 'today' ? filtered.filter(r => r.date >= today.getTime()) : period === 'recent' ? filtered.slice(0, 20) : filtered;
  const stats = summarizeHistory(rows);
  const metric = (label: string, value: string | number) => <div className={s.statMetric} key={label}><small>{label}</small><strong>{value}</strong></div>;
  const accuracy = (label: string, value: Accuracy) => <div className={s.statAccuracyRow} key={label}><span>{label}</span><strong>{percent(value) === null ? '—' : percent(value) + '%'}</strong><span className={s.statMeter}><i style={{width: (percent(value) ?? 0) + '%'}}/></span><small>{value.correct}/{value.total}</small></div>;
  return <details className={s.statistics}>
    <summary>{c.t('stats')} <span className={s.statSummary}>{history.length}</span><ChevronDown className={s.chevron} size={15}/></summary>
    <div className={s.statsContent}>
      <p className={warning ? s.wrong : s.muted}>{c.t(warning ? 'storageError' : 'local')}</p>
      <div className={s.statPeriods}>{(['all','today','recent'] as const).map(v => <button key={v} type="button" aria-pressed={period === v} onClick={() => setPeriod(v)}>{c.t(v)}</button>)}</div>
      <div className={s.statPeriods + ' ' + s.statModes}>{(['allModes','normal','adaptive','boosted'] as const).map(v => <button key={v} type="button" aria-pressed={mode === v} onClick={() => setMode(v)}>{c.t(v)}</button>)}</div>
      {!rows.length ? <p className={s.muted}>{c.t('noHistory')}</p> : <>
        <div className={s.statGrid}>{metric(c.t('deals'), stats.rounds.total)}{metric(c.t('perfect'), percent(stats.rounds) + '%')}{metric(c.t('streak'), stats.streak)}{metric(c.t('best'), stats.bestStreak)}{metric(c.t('duration'), clock(stats.medianMs))}</div>
        <section className={s.statSection}><h3>{c.t('skills')}</h3>
          {accuracy(c.t('guide'), stats.hands)}{accuracy(c.t('winners'), stats.pots)}{accuracy(c.t('bank'), stats.bank)}{accuracy(c.t('main'), stats.main)}{accuracy(c.t('side'), stats.side)}{accuracy(c.t('split'), stats.split)}
          <div className={s.statPair}>{metric(c.t('extra'), stats.extra)}{metric(c.t('missed'), stats.missed)}</div>
        </section>
        <section className={s.statSection}><h3>{c.t('adaptive')}</h3>
          {weakPoints(rows).slice(0, 4).map(w => <div key={JSON.stringify(w.focus)} className={s.weakPoint}><strong>{c.focus(w.focus)}</strong><span>{w.errors}/{w.total}</span></div>)}
          <button type="button" className={s.statTrain} onClick={onTrain}>{c.t('train')}</button>
          {stats.categories.map(h => accuracy(c.name(h.id), h))}
        </section>
        <section className={s.statSection}><h3>{c.t('comparisons')}</h3>{COMPARISONS.map(v => accuracy(c.comparison(v.id), stats.comparisons.find(row => row.id === v.id)!))}</section>
        <section className={s.statSection}><h3>{c.t('progress')}</h3><p>{stats.progress === null ? '—' : (stats.progress > 0 ? '+' : '') + stats.progress + '%'}</p>
          <div className={s.statTimeline}>{rows.slice(0,20).reverse().map(r => <span key={r.id} data-perfect={isPerfect(r)} title={c.t(isPerfect(r) ? 'perfect' : 'wrong')}/>)}</div>
        </section>
        <section className={s.statSection}><h3>{c.t('history')}</h3>{rows.slice(0,10).map(r => <div className={s.statHistoryRow} key={r.id}><div><strong>{new Intl.DateTimeFormat(locale, {dateStyle:'short',timeStyle:'short'}).format(r.date)}</strong><small>{clock(r.durationMs)} · {r.hands.length} {c.t('players')}</small>{r.focus && <small>{c.focus(r.focus)}</small>}</div><strong className={isPerfect(r) ? s.wonText : s.wrong}>{c.t(isPerfect(r) ? 'perfect' : 'wrong')}</strong></div>)}</section>
      </>}
    </div>
  </details>;
}

export function PublicPokerDealer() {
  const allowChips = useDealerVisits();
  const [loaded, setLoaded] = useState(false);
  const [game, setGame] = useState<PublicGame>('holdem');
  const [locale, setLocale] = useState<PublicLocale>('en');
  const [history, setHistory] = useState<RoundRecord[]>([]);
  const historyRef = useRef<RoundRecord[]>([]);
  const [warning, setWarning] = useState(false);
  const [guide, setGuide] = useState(true);
  const [side, setSide] = useState(false);
  const [mode, setMode] = useState<PracticeMode>('normal');
  const [showTimer, setShowTimer] = useState(true);
  const [round, setRound] = useState<{ deal: Deal; startedAt: number; focus?: TrainingFocus; id: number } | null>(null);
  const c = publicCopy(locale);
  useEffect(() => {
    function refresh() {
      try { historyRef.current = mergeHistory(historyRef.current, readPublicHistory(localStorage)); setHistory(historyRef.current); }
      catch { setWarning(true); }
    }
    const frame = requestAnimationFrame(() => {
      refresh();
      try {
        const lang = localStorage.getItem(PUBLIC_LANGUAGE_KEY);
        if (lang === 'en' || lang === 'ru' || lang === 'ka') setLocale(lang);
        setShowTimer(localStorage.getItem(PUBLIC_TIMER_KEY) !== 'off');
      } catch { setWarning(true); }
      setLoaded(true);
    });
    const storage = (event: StorageEvent) => { if (event.key === PUBLIC_HISTORY_KEY) refresh(); };
    window.addEventListener('storage', storage);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('storage', storage); };
  }, []);
  function chooseLanguage(lang: PublicLocale) { setLocale(lang); try { localStorage.setItem(PUBLIC_LANGUAGE_KEY, lang); } catch {} }
  function toggleTimer() { const next = !showTimer; setShowTimer(next); try { localStorage.setItem(PUBLIC_TIMER_KEY, next ? 'on' : 'off'); } catch {} }
  function save(record: RoundRecord) {
    countRound("holdem", isPerfect(record));
    let next = mergeHistory(historyRef.current, [record]);
    try { next = savePublicRound(localStorage, historyRef.current, record); setWarning(false); } catch { setWarning(true); }
    historyRef.current = next; setHistory(next);
  }
  function begin() {
    const next = createPracticeDeal(mode, side, historyRef.current);
    setRound(old => ({ ...next, startedAt: Date.now(), id: (old?.id ?? 0) + 1 }));
  }
  const gameText=gameCopy[locale];
  function chooseGame(next:PublicGame) {
    if(next===game)return;
    setGame(next);
    setRound(null);
  }
  return <main className={p.shell} lang={locale}>
    <header data-public-dealer-header="" className={s.header}>
      <div className={p.headerLine}><div className={s.eyebrow}><Spade size={15}/> {({en:'DEALER PRACTICE',ru:'ТРЕНИРОВКА ДИЛЕРА',ka:'დილერის ვარჯიში'})[locale]} / {game==='holdem'?'TEXAS HOLD’EM':gameText.russian}</div>
        <div className={p.languages} aria-label={c.t('language')}>{(['en','ru','ka'] as const).map(lang => <button key={lang} lang={lang} type="button" aria-pressed={locale === lang} onClick={() => chooseLanguage(lang)}>{({en:'EN',ru:'RU',ka:'ქართული'})[lang]}</button>)}</div>
      </div>
      <nav className={p.gameTabs} aria-label={gameText.label}>
        <button type="button" aria-pressed={game==='holdem'} onClick={()=>chooseGame('holdem')}>Texas Hold’em</button>
        <button type="button" aria-pressed={game==='russian'} onClick={()=>chooseGame('russian')}>{gameText.russian}</button>
      </nav>
      <h1>{game==='holdem'?c.t('title'):gameText.title}</h1><p>{game==='holdem'?c.t('intro'):gameText.intro}</p>
    </header>
    {game==='russian'?<PublicRussianDealer locale={locale} allowChips={allowChips}/>:<GameScreen locale={locale}><section className={s.page}>
      <div className={s.gameLayout} data-guide-open={guide}>
        <div className={s.game}>
          <div className={s.top}>
            <span>{c.t('round')} <strong>{round?.id ?? '—'}</strong></span><span>{c.t('perfect')} <strong>{history.filter(isPerfect).length}</strong></span>
            <label className={s.toggle}><input type="checkbox" checked={side} disabled={mode === 'adaptive'} onChange={e => setSide(e.target.checked)}/>{c.t('allin')}</label>
            <label className={s.toggle}><input type="checkbox" checked={mode === 'adaptive'} onChange={e => setMode(e.target.checked ? 'adaptive' : 'normal')}/>{c.t('adaptive')}</label>
            <label className={s.toggle}><input type="checkbox" checked={mode === 'boosted'} onChange={e => setMode(e.target.checked ? 'boosted' : 'normal')}/>{c.t('boosted')}</label>
            <button type="button" className={s.guideToggle} aria-expanded={guide} onClick={() => setGuide(!guide)}><BookOpen size={15}/>{c.t(guide ? 'hideGuide' : 'showGuide')}</button>
            {mode !== 'normal' && <span className={s.adaptiveHint}>{c.t(mode === 'adaptive' ? 'adaptiveHint' : 'boostedHint')}</span>}
          </div>
          <details className={p.help}><summary><BookOpen size={17}/>{c.t('help')}<ChevronDown size={15} className={s.chevron}/></summary><ol><li>{c.t('step1')}</li><li>{c.t('step2')}</li><li>{c.t('step3')}</li></ol><p>{c.t('example')}</p></details>
          <details className={s.guide}><summary>{c.t('guide')}<ChevronDown size={15} className={s.chevron}/></summary><Guide c={c}/></details>
          <Stats c={c} locale={locale} history={history} warning={warning} onTrain={() => setMode('adaptive')}/>
          {round ? <Round key={round.id} {...round} c={c} showTimer={showTimer} onToggleTimer={toggleTimer} onSave={save} onNext={begin}/> : <div className={s.intro}><Spade size={36}/><h2>{c.t('ready')}</h2><p>{c.t('readyText')}</p><button type="button" className={s.primary} disabled={!loaded} onClick={begin}>{c.t('deal')}</button></div>}
        </div>
        <aside className={s.guideAside}><h2><BookOpen size={17}/>{c.t('guide')}</h2><Guide c={c}/></aside>
      </div>
    </section></GameScreen>}
  </main>;
}

function Round({ deal, startedAt, focus, c, showTimer, onToggleTimer, onSave, onNext }: {
  deal: Deal; startedAt: number; focus?: TrainingFocus; c: Copy; showTimer: boolean; onToggleTimer: () => void; onSave: (record: RoundRecord) => void; onNext: () => void;
}) {
  const ranked = rankPlayers(deal), pots = settle(deal, ranked), total = pots.reduce((a,b) => a + b.amount,0);
  const [hands, setHands] = useState<Record<number, HandId | undefined>>({});
  const [winners, setWinners] = useState<Record<number, number[]>>({});
  const [bank, setBank] = useState('');
  const [finished, setFinished] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [voice, setVoice] = useState<string | null>(null);
  const [voiceFailed, setVoiceFailed] = useState(false);
  const recording = useRef<(() => void) | null>(null);
  const saved = useRef(false);
  useEffect(() => { if (!showTimer || finished !== null) return; const task = setInterval(() => setElapsed(Date.now() - startedAt), 1000); return () => clearInterval(task); }, [showTimer, finished, startedAt]);
  useEffect(() => () => recording.current?.(), []);
  const checked = finished !== null;
  const handCorrect = ranked.filter(r => r.hand === hands[r.id]).length;
  const potsCorrect = pots.every((pot,i) => sameWinners(winners[i] ?? [],pot.winners));
  const bankCorrect = bank !== '' && Number(bank) === total;
  const perfect = handCorrect === ranked.length && potsCorrect && bankCorrect;
  const missing = [ranked.some(r => !hands[r.id]) && c.t('missingHand'), !bank && c.t('missingBank'), pots.some((_,i) => !winners[i]?.length) && c.t('missingWinner')].filter(Boolean);
  function toggle(i: number, id: number) { if (checked || voice) return; setWinners(old => ({...old,[i]:(old[i] ?? []).includes(id) ? old[i].filter(x=>x!==id) : [...(old[i] ?? []),id]})); }
  function submit() {
    if (checked) { onNext(); return; }
    if (voice || saved.current) return;
    if (missing.length) { setAttempted(true); return; }
    saved.current = true;
    const now = Date.now(); setFinished(now);
    const id = globalThis.crypto?.randomUUID?.() ?? now + '-' + Math.random().toString(36).slice(2);
    onSave(recordRound(id,now,now-startedAt,ranked,pots,hands,winners,bankCorrect,focus));
  }
  function voiceInput(id: string, apply: (text: string) => boolean) {
    if (voice === id) { recording.current?.(); return; }
    if (voice || checked) return;
    let heard = '', failed = false;
    setVoice(id); setVoiceFailed(false);
    try { recording.current = listen({
      onText(text) { heard = text; },
      onError() { failed = true; },
      onEnd() { setVoice(null); recording.current = null; if (failed || !apply(heard)) setVoiceFailed(true); },
    }); } catch { setVoice(null); setVoiceFailed(true); }
  }
  const mic = (id: string, apply: (text: string) => boolean) => <button type="button" className={s.mic} aria-label={c.t(voice === id ? 'stopVoice' : 'voice')} disabled={!!voice && voice !== id} aria-pressed={voice === id} onClick={() => voiceInput(id,apply)}><Mic size={17}/></button>;
  const potLabel = (i: number) => i ? c.t('side') + ' ' + i : c.t('main');
  return <>
    <div className={s.board + ' ' + p.board}><div className={s.boardHead}><span>{c.t('showdown')}</span><span>{deal.players.length} {c.t('players')}</span><button type="button" role="checkbox" className={s.clockControl} aria-checked={showTimer} aria-label={c.t('timer')} onClick={onToggleTimer}><span className={s.clockCheck}>{showTimer && <Check size={13}/>}</span><span className={s.roundClock}>{showTimer ? clock(finished === null ? elapsed : finished-startedAt) : c.t('off')}</span></button></div><Cards cards={deal.board}/></div>
    <div className={s.roundBank}><label className={s.bankLabel} htmlFor="public-total">{c.t('bank')}</label><div className={s.bankRow}><input id="public-total" className={s.bankInput} inputMode="numeric" value={bank} placeholder={c.t('bankPlaceholder')} disabled={checked} onChange={e => setBank(e.target.value.replace(/[^0-9]/g,''))}/><button type="button" className={s.primary + ' ' + s.bankCheck} disabled={checked || !!voice} onClick={submit}>{c.t(checked ? 'checked' : 'check')}</button></div>{checked && <span className={bankCorrect ? s.answerRight : s.wrong}>{bankCorrect ? c.t('correct') : c.t('correctTotal') + ' ' + total + ' (' + deal.players.map(v=>v.bet).join(' + ') + ')'}</span>}</div>
    {!checked && <p className={s.winnerHint}>{c.t('selectionHint')}</p>}
    <div className={s.players}>{ranked.map(player => {
      const picked = (winners[0] ?? []).includes(player.id), payout = pots.reduce((sum,pot)=>sum+(pot.payouts[player.id] ?? 0),0);
      const eligible = pots[0].eligible.includes(player.id);
      return <article key={player.id} className={s.player} data-selected={!checked && picked} data-won={checked && payout > 0} data-selectable={!checked && eligible && !voice}
        onClick={e => { if (e.target instanceof Element && e.currentTarget.contains(e.target) && !e.target.closest('button,input,select,[data-answer-control]') && eligible) toggle(0,player.id); }}>
        <div className={s.playerTop}><button type="button" className={s.playerSelect} disabled={checked || !!voice || !eligible} aria-pressed={picked} onClick={()=>toggle(0,player.id)}>{c.t('player')} {player.id} {player.id === deal.button && <span className={s.dealer}>D</span>} {!checked && picked && <span className={s.wonText}> · {c.t('selected')}</span>}</button><span className={s.bet}>◉ {player.bet}</span>{checked && <strong className={payout ? s.wonBadge : s.lostBadge}>{payout ? c.t('won') + ' · ' + payout : c.t('lost')}</strong>}</div>
        <Cards cards={player.cards}/>
        {!checked && <div className={s.answer} data-answer-control><HandPicker c={c} label={c.t('player') + ' ' + player.id} value={hands[player.id]} disabled={!!voice} onChange={h=>setHands(old=>({...old,[player.id]:h}))}/>
          {mic('hand'+player.id,text=>{const hand=spokenHand(text); if(!hand)return false;setHands(old=>({...old,[player.id]:hand}));return true;})}</div>}
        {pots.length > 1 && <div className={s.playerOutcomes} data-answer-control>{pots.map((pot,i) => !pot.eligible.includes(player.id) || (!checked && !i) ? null : checked ? <div key={i} className={s.potOutcome}><span>{potLabel(i)}</span><span>{pot.payouts[player.id] ?? '—'}</span></div> : <button type="button" key={i} className={s.winnerCheck} data-selected={(winners[i] ?? []).includes(player.id)} aria-pressed={(winners[i] ?? []).includes(player.id)} disabled={!!voice} onClick={()=>toggle(i,player.id)}>{potLabel(i)}</button>)}</div>}
        {checked && <div className={s.solution}><div className={s.handResult}><div><small>{c.t('bestFive')}</small><strong>{c.name(player.hand)}</strong></div><Cards small cards={player.best}/></div>
          {hands[player.id] !== player.hand && <p className={s.wrong}>{c.t('yourAnswer')} {c.name(hands[player.id]!)}. {c.explanation(player.hand)}</p>}
          {pots.map((pot,i) => {
            if (!pot.eligible.includes(player.id)) return null;
            const actual = pot.winners.includes(player.id), chosen = (winners[i] ?? []).includes(player.id);
            if (actual === chosen) return null;
            const winner = ranked.find(r=>pot.winners.includes(r.id))!;
            const other = actual ? ranked.filter(r=>pot.eligible.includes(r.id) && r.score < player.score).sort((a,b)=>b.score-a.score)[0] : player;
            return <div key={i} className={s.wrong}>{potLabel(i)}: {c.t(chosen ? 'extra' : 'missed')}. {c.t('winners')}: {pot.winners.join(', ')}. {pot.winners.length > 1 ? c.t('split') + '. ' : ''}{other ? c.comparison(comparisonKind(winner,other)) + ' — ' + c.explanation(winner.hand) : ''}</div>;
          })}
        </div>}
      </article>;
    })}</div>
    {!checked && <details className={s.announcement}><summary>{c.t('voice')}</summary>{pots.map((pot,i)=><div className={s.voicePot} key={i}>{potLabel(i)}{mic('pot'+i,text=>{const ids=spokenWinners(text,pot.eligible);if(!ids.length)return false;setWinners(old=>({...old,[i]:ids}));return true;})}</div>)}</details>}
    {!checked && (voice || voiceFailed) && <p className={s.muted} role="status">{c.t(voice ? 'listening' : 'voiceError')}</p>}
    {checked && <details className={s.announcement}><summary>{c.t('announce')}</summary>{pots.map((pot,i)=><p key={i} lang="en">{i ? 'Side pot '+i : 'Main pot'}: {pot.winners.length === 1 ? 'Player '+pot.winners[0]+' wins with '+HANDS.find(h=>h.id===ranked.find(r=>r.id===pot.winners[0])!.hand)!.en.toLowerCase()+'.' : 'Players '+pot.winners.join(', ')+' split the pot.'}</p>)}</details>}
    {attempted && !checked && missing.length > 0 && <div className={s.submitProblems} role="alert">{missing.map(message=><p key={String(message)}>{message}</p>)}</div>}
    <div className={s.dockSpace}/><div className={s.actionDock}><div className={s.dockInner}><button type="button" className={s.primary+' '+s.dockButton} onClick={submit} disabled={!!voice}>
      {checked && <strong className={s.dockResult} data-result={perfect ? 'success' : 'error'}>{c.t(perfect ? 'perfect' : 'wrong')}</strong>}{c.t(checked ? 'next' : 'check')}
      {!checked && <small>{c.t('winners')}: {(winners[0] ?? []).join(', ') || '—'}</small>}
    </button></div></div>
  </>;
}
