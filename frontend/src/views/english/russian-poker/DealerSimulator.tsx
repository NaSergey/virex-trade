'use client';
import { useEffect, useState } from 'react';
import { act, newSim, PHASES, PHRASES, ZONES, CHIP_VALUES, handChoices, expectedBox, type Sim, type Action, type Chip, type Zone, type CardView } from './simulator-model';
import type { HandId } from './model';
import type { RussianRecord } from './stats';
import css from './simulator.module.css';
type Place={box:number;zone:Zone};
type Selection={from:Place|null;chips:Chip[]};
const suits:Record<string,string>={s:'♠',h:'♥',d:'♦',c:'♣'};
const zoneList=Object.keys(ZONES) as Zone[];
const phaseKeys=Object.keys(PHASES);
const same=(a:Place|null,b:Place|null)=>a?.box===b?.box&&a?.zone===b?.zone;
const numberText=(v:string)=>v.replace(/[^0-9]/g,'').slice(0,7);
function ChipToken({n,count=1,onClick,active=false}:{n:Chip;count?:number;onClick?:()=>void;active?:boolean}){
 return <button type="button" className={css.chip} data-value={n} data-active={active} aria-label={n+' × '+count} onClick={onClick}><b>{n}</b>{count>1&&<small>×{count}</small>}</button>;
}
function CardToken({card,selected,requested,onClick}:{card:CardView;selected:boolean;requested?:boolean;onClick:()=>void}){
 return <button type="button" className={css.card} data-up={card.up} data-red={card.up&&['h','d'].includes(card.card[1])} data-selected={selected} data-requested={requested} aria-label={card.up?card.card:'Закрытая карта'} onClick={onClick}>{card.up?<><b>{card.card[0]==='T'?'10':card.card[0]}</b><span>{suits[card.card[1]]}</span></>:<span>◆</span>}</button>;
}
function toRecord(s:Sim):RussianRecord{
 const valid=(box:number,kinds:string[])=>!s.issues.some(i=>i.box===box&&kinds.includes(i.kind));
 return {id:globalThis.crypto?.randomUUID?.()??s.started+'-'+Math.random().toString(36).slice(2),date:s.finished??Date.now(),durationMs:(s.finished??Date.now())-s.started,mode:'simulation',dealerCorrect:!s.issues.some(i=>!i.box&&i.kind==='hand'),boxes:s.boxes.map(b=>({hand:valid(b.id,['hand']),outcome:b.answer.outcome===expectedBox(s,b).outcome,payout:valid(b.id,['payout','chips'])})),simulation:{errorCount:s.issues.length,errors:s.issues.slice(0,200).map(i=>({phase:i.phase,kind:i.kind,message:i.message, ...(i.box?{box:i.box}:{})})),actions:s.events.length+s.spoken.length+s.chipEvents.length}};
}
export function DealerSimulator({onSave}:{onSave:(row:RussianRecord)=>void}){
 const [sim,setSim]=useState<Sim>(()=>newSim());
 const [full,setFull]=useState(false);
 const [playing,setPlaying]=useState(false);
 const [activeBox,setActiveBox]=useState(1);
 const [chipSelection,setChipSelection]=useState<Selection|null>(null);
 const [selectedCard,setSelectedCard]=useState<{target:number;card:string}|null>(null);
 const [last,setLast]=useState('');
 const [phrase,setPhrase]=useState<string>(PHRASES[0]);
 const [clock,setClock]=useState(0);
 const [rackQty,setRackQty]=useState('1');
 const [confirmFinish,setConfirmFinish]=useState(false);
 useEffect(()=>{if(!playing||sim.phase==='done')return;const id=window.setInterval(()=>setClock(Math.floor((Date.now()-sim.started)/1000)),1000);return()=>clearInterval(id)},[playing,sim.phase,sim.started]);
 useEffect(()=>{if(!full)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setFull(false)};window.addEventListener('keydown',escape);return()=>{document.body.style.overflow=previous;window.removeEventListener('keydown',escape)}},[full]);
 function perform(a:Action,description:string){if(!playing)return;const next=act(sim,a);setSim(next);setLast(description);if(next.phase!==sim.phase){setChipSelection(null);setSelectedCard(null);setConfirmFinish(false);}if(next.phase==='done'&&sim.phase!=='done')onSave(toRecord(next));}
 function begin(){setSim(newSim());setClock(0);setPlaying(true);setSelectedCard(null);setChipSelection(null);setLast('');setConfirmFinish(false);}
 function pickChips(from:Place|null,n:Chip,count=1){
  const current=chipSelection&&same(chipSelection.from,from)?chipSelection.chips:[];
  const source=from?sim.boxes.find(b=>b.id===from.box)!.zones[from.zone].filter(c=>c===n).length:sim.rack[n];
  const remaining=source-current.filter(c=>c===n).length;
  if(remaining<=0){setChipSelection({from,chips:current.filter(c=>c!==n)});return;}
  setChipSelection({from,chips:[...current,...Array(Math.min(count,remaining)).fill(n)]});
 }
 function transfer(to:Place|null){if(!chipSelection?.chips.length)return;perform({type:'chips',from:chipSelection.from,to,chips:chipSelection.chips},'Фишки перемещены');setChipSelection(null);}
 function openCard(target:number,card:CardView){setSelectedCard({target,card:card.card});setActiveBox(target||activeBox);}
 function draw(target:number){perform({type:'deal',target},'Карта выдана '+(target?'боксу '+target:'дилеру'));setSelectedCard(null);}
 const stage=phaseKeys.indexOf(sim.phase);
 const current=sim.boxes[activeBox-1];
 const say=()=>{const targeted=['One Ante, please.','Correct your payment, please.','Your bet should be twice the Ante.','How many cards?','Change, please.','Player wins.','Dealer wins.','Push.'].includes(phrase);perform({type:'say',phrase,...(targeted?{box:activeBox}:{})},'Dealer: '+phrase);};
 function cardRow(target:number,cards:CardView[],requested:string[]=[]){return <div className={css.cards}>{cards.map(c=><CardToken key={c.card} card={c} selected={selectedCard?.card===c.card} requested={requested.includes(c.card)} onClick={()=>openCard(target,c)}/>)}{!cards.length&&<span className={css.empty}>—</span>}<button className={css.smallButton} type="button" onClick={()=>draw(target)}>+ карта</button></div>}
 function zone(box:number,z:Zone,chips:Chip[]){const loc={box,zone:z};const counts=CHIP_VALUES.map(n=>({n,count:chips.filter(c=>c===n).length})).filter(x=>x.count);return <div className={css.zone} key={z} data-selected={!!chipSelection&&same(chipSelection.from,loc)}><button type="button" className={css.zoneLabel} onClick={()=>{setActiveBox(box);if(chipSelection?.chips.length&&!same(chipSelection.from,loc))transfer(loc);else if(chips.length)setChipSelection({from:loc,chips:[...chips]});}}>{ZONES[z]} {z==='bonus'&&sim.boxes[box-1].marker!=='none'&&<i className={css.marker} data-marker={sim.boxes[box-1].marker}/>}</button><div className={css.chips}>{counts.map(({n,count})=><ChipToken key={n} n={n} count={count} active={!!chipSelection&&same(chipSelection.from,loc)&&chipSelection.chips.includes(n)} onClick={()=>{setActiveBox(box);pickChips(loc,n)}}/>)}</div><div className={css.zoneButtons}><button type="button" onClick={()=>{setActiveBox(box);setChipSelection({from:loc,chips:[...chips]})}}>Взять всё</button><button type="button" onClick={()=>transfer(loc)}>Сюда</button></div></div>}
 function playerSpeech(b:Sim['boxes'][number]){
  const p=sim.phase;const msg:string[]=[];
  if(sim.betsCalled&&b.change&&b.zones.changeIn.length)msg.push('Change, please. '+b.change.denom+' chips.');
  if(p==='request'||p==='draw')msg.push(b.request==='exchange'?'Change '+b.exchangeCount+' card'+(b.exchangeCount>1?'s':'')+', please.':b.request==='sixth'?'One more card, please.':'No change, thank you.');
  if(['bet','reveal','buy','settle'].includes(p))msg.push(b.willFold?'Fold.':'I play.');
  if(p==='buy'&&!b.willFold)msg.push(b.willBuy?'Buy a card, please.':'Ante, please.');
  return msg.join(' ');
 }
 const answerField=(box:number,key:'mult'|'profit'|'bonus',label:string)=><label className={css.field}>{label}<input inputMode="numeric" value={sim.boxes[box-1].answer[key]??''} onChange={e=>perform({type:'answer',box,key,value:numberText(e.target.value)},'Расчёт записан')}/></label>;
 return <div className={full?css.full:css.shell}>
  <header className={css.header}><div><small>OTIUM · DEALER SIMULATOR</small><h2>Русский покер · стол</h2></div><button type="button" className={css.control} onClick={()=>setFull(v=>!v)}>{full?'Свернуть':'⛶ Весь экран'}</button></header>
  {!playing?<div className={css.intro}><h3>Три бокса. Ты управляешь столом.</h3><p>Нажми на карту или фишку, затем выбери действие или место назначения. «Следующий этап» сообщает игрокам, что наступила новая фаза, но не выполняет действия дилера. Ошибки не показываются до финального разбора. Фишки учебные, не реальные деньги.</p><p>Номиналы 5, 25, 100. Лимит 5 000 указан в регламенте; порядок его применения ещё уточняется.</p><button className={css.primary} type="button" onClick={begin}>Начать раздачу</button></div>:sim.phase==='done'?<section className={css.review}><h3>Раздача завершена</h3><div className={css.metrics}><strong>{sim.issues.length} ошибок</strong><strong>{Math.floor(clock/60)}:{String(clock%60).padStart(2,'0')}</strong><strong>{sim.events.length} операций с картами</strong></div>
   {sim.issues.length?sim.issues.map((e,i)=><article key={i} className={css.error}><small>{PHASES[e.phase]} · {e.kind} {e.box?'· бокс '+e.box:''}</small><p>{e.message}</p></article>):<p>Все проверенные действия выполнены правильно.</p>}
   {sim.boxes.map(b=>{const e=expectedBox(sim,b);return <article className={css.summary} key={b.id}><strong>Бокс {b.id} · {e.outcome}</strong><p>{e.h?.hand??'—'}{e.h?.second?' + '+e.h.second.hand:''} · {e.mult}:1</p><p>Выигрыш {e.profit} · Bonus {e.bonus} · возврат {e.returned+e.bonusReturn}</p></article>})}<button className={css.primary} onClick={begin} type="button">Следующая раздача</button></section>:<>
   <div className={css.stage}><span>{stage+1}/{phaseKeys.length-1} · {PHASES[sim.phase]}</span><span>{Math.floor(clock/60)}:{String(clock%60).padStart(2,'0')}</span></div><div className={css.progress}>{phaseKeys.slice(0,-1).map((p,i)=><i key={p} data-current={i<=stage}/>)}</div>
   <div className={css.felt}>
    <div className={css.players}>{sim.boxes.map(b=><section className={css.box} data-active={activeBox===b.id} key={b.id}><button className={css.boxName} type="button" onClick={()=>setActiveBox(b.id)}>BOX {b.id}</button><div className={css.speech}>{playerSpeech(b)||'Player'}</div>{cardRow(b.id,b.cards,['request','draw'].includes(sim.phase)?b.requested:[])}
    <div className={css.zoneGrid}>{zoneList.filter(z=>!['changeIn','changeOut'].includes(z)||b.change).map(z=>zone(b.id,z,b.zones[z]))}</div>
    <div className={css.markerRow}><span>Marker</span>{(['white','red','none'] as const).map(m=><button type="button" key={m} aria-pressed={b.marker===m} onClick={()=>perform({type:'marker',box:b.id,marker:m},'Маркер бокса '+b.id)}>{m==='none'?'Убрать':<i className={css.marker} data-marker={m}/>}</button>)}</div>
    </section>)}</div>
    <section className={css.dealer}><div><small>DEALER · YOUR HAND</small>{cardRow(0,sim.dealer)}</div><div className={css.shoe}><button type="button" onClick={()=>setLast('Шуз: '+sim.deck.length+' карт')} className={css.deck}>◆<small>{sim.deck.length} карт</small></button><div><button type="button" className={css.smallButton} onClick={()=>perform({type:'shuffle'},'Колода перемешана')}>Shuffle</button><button type="button" className={css.smallButton} onClick={()=>perform({type:'cut'},'Колода снята')}>Cut</button><button type="button" className={css.smallButton} onClick={()=>perform({type:'load'},'Колода в шузе')}>Load</button><button type="button" className={css.smallButton} onClick={()=>perform({type:'burn'},'Карта сброшена')}>Burn · {sim.discarded.length}</button></div></div></section>
    <div className={css.tools}><div><small>Выбрана карта: {selectedCard?(selectedCard.target?'бокс '+selectedCard.target:'дилер'):'—'}</small><div className={css.actions}><button type="button" disabled={!selectedCard} onClick={()=>{if(selectedCard)perform({type:'flip',target:selectedCard.target,card:selectedCard.card},'Карта перевёрнута')}}>Перевернуть</button><button type="button" disabled={!selectedCard} onClick={()=>{if(selectedCard)perform({type:'discard',target:selectedCard.target,card:selectedCard.card},'Карта забрана');setSelectedCard(null)}}>Забрать карту</button></div></div><div className={css.rack}><small>CHIP TRAY · Касса</small><label className={css.quantity}>Кол-во<input inputMode="numeric" aria-label="Количество фишек за нажатие" value={rackQty} onChange={e=>setRackQty(numberText(e.target.value).slice(0,3))}/></label><div className={css.chips}>{CHIP_VALUES.map(n=><ChipToken key={n} n={n} active={!!chipSelection&&!chipSelection.from&&chipSelection.chips.includes(n)} onClick={()=>pickChips(null,n,Math.max(1,Math.min(300,Number(rackQty)||1)))}/>)}</div><button type="button" className={css.smallButton} onClick={()=>transfer(null)}>Забрать в кассу</button></div></div>
    {chipSelection?.chips.length?<div className={css.selected}><strong>В руке: {CHIP_VALUES.filter(n=>chipSelection.chips.includes(n)).map(n=>n+' × '+chipSelection.chips.filter(c=>c===n).length).join(' + ')}</strong><button type="button" onClick={()=>setChipSelection(null)}>Отмена выбора</button></div>:null}
   </div>
   <section className={css.console}><div className={css.talk}><label className={css.field}>Фраза дилера<select value={phrase} onChange={e=>setPhrase(e.target.value)}>{PHRASES.map(p=><option key={p}>{p}</option>)}</select></label><label className={css.field}>Адресат<select value={activeBox} onChange={e=>setActiveBox(Number(e.target.value))}>{sim.boxes.map(b=><option key={b.id} value={b.id}>Бокс {b.id}</option>)}</select></label><button className={css.primary} type="button" onClick={say}>Сказать</button></div>
   <p className={css.last} aria-live="polite">{last||'Выбери действие на столе'}</p>
   <details open={sim.phase==='reveal'||sim.phase==='buy'||sim.phase==='settle'} className={css.answers}><summary>Определение комбинации и расчёт</summary><label className={css.field}>Комбинация дилера<select value={sim.dealerAnswer??''} onChange={e=>perform({type:'dealerAnswer',value:e.target.value as HandId},'Комбинация дилера записана')}><option value="">Выбрать</option>{handChoices.map(h=><option value={h.id} key={h.id}>{h.label}</option>)}</select></label>
    <div className={css.answerTabs}>{sim.boxes.map(b=><button key={b.id} type="button" aria-pressed={activeBox===b.id} onClick={()=>setActiveBox(b.id)}>Бокс {b.id}</button>)}</div>
    <div className={css.answerGrid}><label className={css.field}>Основная комбинация<select value={current.answer.hand??''} onChange={e=>perform({type:'answer',box:activeBox,key:'hand',value:e.target.value},'Комбинация записана')}><option value="">Выбрать</option>{handChoices.map(h=><option key={h.id} value={h.id}>{h.label}</option>)}</select></label><label className={css.field}>Вторая комбинация<select value={current.answer.second??''} onChange={e=>perform({type:'answer',box:activeBox,key:'second',value:e.target.value},'Вторая записана')}><option value="">Выбрать</option><option value="none">Нет</option>{handChoices.filter(h=>h.id!=='noGame').map(h=><option key={h.id} value={h.id}>{h.label}</option>)}</select></label>
    <label className={css.field}>Исход<select value={current.answer.outcome??''} onChange={e=>perform({type:'answer',box:activeBox,key:'outcome',value:e.target.value},'Исход записан')}><option value="">Выбрать</option><option value="win">Player wins</option><option value="lose">Dealer wins</option><option value="tie">Push</option><option value="noGame">No game / Ante</option><option value="fold">Fold</option></select></label>{answerField(activeBox,'mult','Коэффициент ×')}{answerField(activeBox,'profit','Выигрыш BET / Ante')}{answerField(activeBox,'bonus','Выигрыш Bonus')}</div></details>
   <button className={css.primary} type="button" onClick={()=>{if(sim.phase==='settle'&&!confirmFinish){setConfirmFinish(true);return;}perform({type:'advance'},'Следующая фаза')}}>{sim.phase==='settle'?(confirmFinish?'Подтвердить завершение':'Завершить раздачу'):'Следующий этап'}</button>
   </section></>}
 </div>;
}
