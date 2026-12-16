'use client';
import { useEffect, useRef, useState } from 'react';
import { HANDS, handName, OUTCOMES } from './model';
import { otiumAlias } from './otium';
import { newRound, finishPurchase, offerDealerPurchase, buyDealerCardStep, result, checkChange, checkWrittenPayout, total, DENOMS, type Denom, type Round, type Stake, type HandAnswer } from './solo-model';
import type { RussianRecord } from './stats';
import { ChipStack } from '@/widgets/card-table/components/ChipStack';
import css from './simulator.module.css';
import s from './solo.module.css';

type Phase='idle'|'dealing'|'purchase'|'decision'|'reveal'|'dealerBuy'|'dealerDrawing'|'calculate'|'settle'|'change'|'review';
type Move='collect'|'return';
const suits:Record<string,string>={s:'♠',h:'♥',d:'♦',c:'♣'};
const phases:Record<Phase,string>={idle:'Ready',dealing:'Dealing',purchase:'Player request',decision:'Player decision',reveal:'Dealer hand',dealerBuy:'Buy dealer card',dealerDrawing:'Replacing dealer card',calculate:'Calculate payout',settle:'Settlement',change:'Change',review:'Round complete'};
const blankMoves:Partial<Record<Stake,Move>>={};
export function SoloSimulator({onSave}:{onSave:(row:RussianRecord)=>void}) {
 const [phase,setPhase]=useState<Phase>('idle'),[round,setRound]=useState<Round|null>(null),[dealt,setDealt]=useState(0);
 const [moves,setMoves]=useState(blankMoves),[selected,setSelected]=useState<Stake|null>(null);
 const [chips,setChips]=useState<Denom[]>([]),[qty,setQty]=useState('1'),[changeTaken,setChangeTaken]=useState(false),[changeChips,setChangeChips]=useState<Denom[]>([]);
 const [hand,setHand]=useState<HandAnswer>(''),[dealerHand,setDealerHand]=useState<HandAnswer>(''),[mult,setMult]=useState(''),[outcome,setOutcome]=useState('');
 const [writtenMain,setWrittenMain]=useState(''),[writtenBonus,setWrittenBonus]=useState('');
 const [errors,setErrors]=useState<string[]>([]),[full,setFull]=useState(false);
 const started=useRef(0),saved=useRef(false);
 const expected=round?result(round):null;
 useEffect(()=>{if(phase!=='dealing')return;if(dealt===10){setPhase('purchase');return;}const id=window.setTimeout(()=>setDealt(n=>n+1),120);return()=>window.clearTimeout(id);},[dealt,phase]);
 useEffect(()=>{if(phase!=='dealerDrawing'||!round)return;if(round.dealerPurchase?.done){setPhase('calculate');return;}const id=window.setTimeout(()=>setRound(old=>old?buyDealerCardStep(old):old),650);return()=>window.clearTimeout(id);},[phase,round]);
 useEffect(()=>{if(!full)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previous;};},[full]);
 function start(){setRound(newRound());setDealt(0);setMoves({});setSelected(null);setChips([]);setQty('1');setChangeTaken(false);setChangeChips([]);setHand('');setDealerHand('');setMult('');setOutcome('');setWrittenMain('');setWrittenBonus('');setErrors([]);started.current=Date.now();saved.current=false;setPhase('dealing');}
 function finishCards(){if(!round)return;setRound(finishPurchase(round));setPhase('decision');}
 function nextDecision(){if(!round)return;if(round.fold){setOutcome('fold');setPhase(round.bonus?'calculate':'settle');}else setPhase('reveal');}
 function revealDealer(){if(!round)return;const updated=offerDealerPurchase(round);setRound(updated);setPhase(updated.dealerPurchase?'dealerBuy':'calculate');}
 function purchaseDealer(){if(!round)return;setPhase('dealerDrawing');}
 function move(action:Move){if(selected===null)return;setMoves(v=>({...v,[selected]:action}));setSelected(null);}
 function addChip(d:Denom){const n=Math.max(1,Math.min(100,Number(qty)||1));const add=Array<Denom>(n).fill(d);if(phase==='change')setChangeChips(old=>[...old,...add].slice(0,2000));else if(phase==='settle')setChips(old=>[...old,...add].slice(0,2000));}
 function save(allErrors:string[]){if(!round||!expected||saved.current)return;saved.current=true;setErrors(allErrors);setPhase('review');const date=Date.now();onSave({id:crypto.randomUUID(),date,durationMs:date-started.current,mode:'simulation',dealerCorrect:round.fold||dealerHand===expected.dealer.hand,boxes:[{...(round.fold?{}:{hand:hand===expected.hand.hand}),outcome:outcome===expected.main.outcome,payout:!allErrors.some(e=>e.startsWith('Calculation')||e.startsWith('Payout')||e.startsWith('Stake')||e.startsWith('Change')||e.startsWith('Multiplier'))}],simulation:{errorCount:allErrors.length,errors:allErrors.map(message=>({phase:'settle',kind:message.startsWith('Hand')?'hand':'payout',message,box:1})),actions:10+(round.dealerPurchase?.replaced.length??0)+chips.length+changeChips.length+Object.keys(moves).length}});}
 function check(){if(!round||!expected)return;const err:string[]=[];if(!round.fold){if(hand!==expected.hand.hand)err.push('Hand: '+handName(expected.hand.hand).en);if(dealerHand!==expected.dealer.hand)err.push('Hand: dealer — '+handName(expected.dealer.hand).en);if(mult===''||Number(mult)!==expected.mult)err.push('Multiplier: '+expected.mult+':1');}if(outcome!==expected.main.outcome)err.push('Outcome: '+expected.main.outcome);const written=checkWrittenPayout(round,writtenMain,writtenBonus);if(!written.mainCorrect)err.push('Calculation: BET/Ante profit '+expected.main.payout+', entered '+writtenMain);if(!written.bonusCorrect)err.push('Calculation: Bonus profit '+expected.bonus+', entered '+writtenBonus);for(const k of ['ante','bonus','bet'] as const){if(!amounts[k])continue;const correct=expected.returnStakes[k]?'return':'collect';if(moves[k]!==correct)err.push('Stake: '+k.toUpperCase()+' — '+correct+' '+amounts[k]);}if(total(chips)!==expected.profit)err.push('Payout: '+expected.profit+' (BET/Ante '+expected.main.payout+' + Bonus '+expected.bonus+'), paid '+total(chips));setErrors(err);setSelected(null);if(round.change)setPhase('change');else save(err);}
 const amounts:Record<Stake,number>={ante:round?.ante??0,bonus:round?.bonus??0,bet:round&&!round.fold&&['reveal','dealerBuy','dealerDrawing','calculate','settle','change','review'].includes(phase)?round.ante*2:0};
 const shownPlayer=round?(phase==='dealing'?round.player.slice(0,Math.ceil(dealt/2)):round.player):[];
 const shownDealer=round?(phase==='dealing'?round.dealer.slice(0,Math.floor(dealt/2)):round.dealer):[];
 const openDealer=phase==='dealerBuy'||phase==='dealerDrawing'||(phase==='calculate'||phase==='settle')&&!round?.fold||phase==='change'&&!round?.fold||phase==='review'&&!round?.fold;
 function cards(values:string[],player:boolean){return <div className={s.cards}>{values.length?values.map((c,i)=>{const up=player||openDealer||i===4;return <div key={c} className={s.card} data-up={up} data-red={up&&['h','d'].includes(c[1])} data-requested={player?phase==='purchase'&&round?.requested.includes(i):(phase==='dealerBuy'||phase==='dealerDrawing')&&round?.dealerPurchase?.index===i} aria-label={up?c:'Face down'}>{up?<><span>{c[0]==='T'?'10':c[0]}<small>{suits[c[1]]}</small></span><b>{suits[c[1]]}</b></>:<b>♠</b>}</div>}):<div className={s.emptyCards}>♠</div>}</div>}
 const request=round?.purchase==='exchange'?'Change '+round.requested.length+' card'+(round.requested.length===1?'':'s')+', please.':round?.purchase==='sixth'?'One more card, please.':'No change, thank you.';
 return <div className={full?css.full:css.shell}>
  <header className={css.hud}><div className={css.hudTitle}><i/> SOLO · RUSSIAN POKER</div><div className={css.phase}>{phases[phase]}</div><button type="button" className={css.iconButton} onClick={()=>setFull(v=>!v)} aria-label="Toggle full screen">{full?'⤢':'⛶'}</button></header>
  <div className={css.scene}><div className={s.table}>
   <div className={s.seat}><span className={s.label}>PLAYER</span>
    <div className={s.speech} aria-live="polite">{phase==='purchase'?request:phase==='decision'&&round?(round.fold?'Fold.':'I play.'):phase==='dealerBuy'?'Buy a card, please.':phase==='change'&&round?.change?'Change '+round.change.amount+' into '+round.change.denom+'s, please.':' '}</div>
    {cards(shownPlayer,true)}
    <div className={s.stakes}>{(['ante','bonus','bet'] as const).map(k=><button key={k} type="button" className={s.stake} data-selected={selected===k} data-moved={moves[k]} disabled={phase!=='settle'||!amounts[k]||!!moves[k]} onClick={()=>setSelected(v=>v===k?null:k)}><span>{k.toUpperCase()}</span>{amounts[k]&&!moves[k]?<ChipStack amount={amounts[k]} denominations={DENOMS} width={42} max={5}/>:null}<b>{moves[k]?moves[k]==='collect'?'Collected':'Returned':amounts[k]||'—'}</b></button>)}</div>
   </div>
   <div className={s.brand}>RUSSIAN POKER <small>OTIUM · DEALER PRACTICE</small></div>
   <div className={s.seat}><span className={s.label}>YOUR HAND</span>{cards(shownDealer,false)}</div>
   {phase==='change'&&round?.change&&<button type="button" className={s.changeStake} disabled={changeTaken} onClick={()=>setChangeTaken(true)}><ChipStack amount={round.change.amount} denominations={DENOMS} width={44}/>{changeTaken?'Collected':'Collect '+round.change.amount}</button>}
   <div className={s.rack}><span className={s.label}>CHIP TRAY</span><div className={s.rackRow}>{DENOMS.map(d=><button key={d} type="button" disabled={phase!=='settle'&&phase!=='change'} className={s.rackChip} onClick={()=>addChip(d)}><ChipStack amount={d*3} denominations={[d]} width={38} max={3}/><b>{d}</b></button>)}<label className={s.quantity}>×<input type="number" min="1" max="100" value={qty} onChange={e=>setQty(e.target.value)} aria-label="Chip quantity"/></label></div></div>
   {phase==='settle'&&<div className={s.transfer}>{selected?<><span>{selected.toUpperCase()} · {amounts[selected]}</span><button onClick={()=>move('collect')}>Collect</button><button onClick={()=>move('return')}>Return</button></>:<span>Tap a stake to collect or return it.</span>}</div>}
   {(phase==='settle'||phase==='change')&&<div className={s.paid}><span>{phase==='change'?'CHANGE OUT':'PAYOUT'} · {total(phase==='change'?changeChips:chips)}</span><div className={s.paidChips}>{DENOMS.filter(d=>(phase==='change'?changeChips:chips).includes(d)).map(d=><span key={d}><ChipStack amount={d*(phase==='change'?changeChips:chips).filter(c=>c===d).length} denominations={[d]} max={4} width={32}/>{d} × {(phase==='change'?changeChips:chips).filter(c=>c===d).length}</span>)}</div><button type="button" onClick={()=>phase==='change'?setChangeChips([]):setChips([])}>Clear</button></div>}
  </div>
  <div className={s.controls}>
   {phase==='idle'&&<button className={css.primary} onClick={start}>Deal cards</button>}
   {phase==='dealing'&&<p>Dealing cards…</p>}
   {phase==='purchase'&&round&&<button className={css.primary} onClick={finishCards}>{round.purchase==='none'?'Continue':round.purchase==='sixth'?'Collect '+round.ante+' · Deal sixth card':'Collect '+round.ante+' · Exchange '+round.requested.length+' cards'}</button>}
   {phase==='decision'&&round&&<button className={css.primary} onClick={nextDecision}>{round.fold?'Collect stakes':'Continue to showdown'}</button>}
   {phase==='reveal'&&<button className={css.primary} onClick={revealDealer}>Reveal dealer cards</button>}
   {phase==='dealerBuy'&&round?.dealerPurchase&&<>{round.dealerPurchase.variant&&<p>Practice variant · break dealer hand (not the standard Otium no-game rule).</p>}<button className={css.primary} onClick={purchaseDealer}>Collect {round.ante} · Replace dealer card</button></>}
   {phase==='dealerDrawing'&&<p>{round?.dealerPurchase?.done?'Replacement complete.':round?.dealerPurchase?.replaced.length?'Same rank — burn and replace again.':'Burn one card and deal the replacement…'}</p>}
   {phase==='calculate'&&round&&<><div className={s.answers}>{!round.fold&&<><label>Player hand<select value={hand} onChange={e=>setHand(e.target.value as HandAnswer)}><option value="">Select hand</option>{HANDS.map(h=><option key={h.id} value={h.id}>{h.en}</option>)}</select></label><label>Dealer hand<select value={dealerHand} onChange={e=>setDealerHand(e.target.value as HandAnswer)}><option value="">Select hand</option>{HANDS.map(h=><option key={h.id} value={h.id}>{h.en}</option>)}</select></label><label>Multiplier ×<input inputMode="numeric" value={mult} onChange={e=>setMult(e.target.value.replace(/\D/g,''))} placeholder="?" /></label><label>Outcome<select value={outcome} onChange={e=>setOutcome(e.target.value)}><option value="">Select outcome</option>{OUTCOMES.filter(o=>o.id!=='fold').map(o=><option key={o.id} value={o.id}>{o.en}</option>)}</select></label></>}{!round.fold&&<label>BET / Ante profit<input inputMode="numeric" value={writtenMain} onChange={e=>setWrittenMain(e.target.value.replace(/\D/g,'').slice(0,7))} placeholder="?" /></label>}{round.bonus>0&&<label>Bonus profit<input inputMode="numeric" value={writtenBonus} onChange={e=>setWrittenBonus(e.target.value.replace(/\D/g,'').slice(0,7))} placeholder="?" /></label>}</div><button className={css.primary} disabled={(!round.fold&&(!hand||!dealerHand||!mult||!outcome||writtenMain===''))||(round.bonus>0&&writtenBonus==='')} onClick={()=>setPhase('settle')}>Confirm calculation · Pay chips</button></>}
   {phase==='settle'&&round&&<><p className={s.calculationNote}>{(!round.fold||round.bonus>0)&&<>Your calculation (unchecked): <strong>{Number(writtenMain||0)+Number(writtenBonus||0)}</strong>. </>}Calculate the chip denominations, then collect or return the stakes and pay the profit manually.</p><button className={css.primary} onClick={check}>Check settlement</button></>}
   {phase==='change'&&round?.change&&<button className={css.primary} onClick={()=>save(checkChange(round.change!,changeTaken,changeChips)?errors:[...errors,'Change: collect '+round.change!.amount+', pay '+round.change!.amount+' in '+round.change!.denom+' chips'])}>Check change</button>}
   {phase==='review'&&round&&expected&&<><div className={s.review} aria-live="polite"><strong>{errors.length?'Review · '+errors.length+' errors':'Correct settlement'}</strong><p>{otiumAlias(expected.hand)??handName(expected.hand.hand).en}{expected.hand.second?' / '+handName(expected.hand.second.hand).en:''} · {expected.mult}:1 · Profit {expected.profit}</p>{errors.map((e,i)=><p key={i}>{e}</p>)}</div><button className={css.primary} onClick={start}>Next round</button></>}
  </div></div>
 </div>;
}
