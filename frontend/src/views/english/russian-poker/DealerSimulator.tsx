'use client';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { act, automaticAction, newSim, PHASES, PHRASES, ZONES, CHIP_VALUES, handChoices, expectedBox, type Sim, type Action, type Chip, type Zone, type CardView } from './simulator-model';
import type { HandId } from './model';
import type { RussianRecord } from './stats';
import { ChipStack } from '@/widgets/card-table/components/ChipStack';
import { TableDefs } from '@/widgets/card-table/components/TableDefs';
import css from './simulator.module.css';
type Place={box:number;zone:Zone};
type Selection={from:Place|null;chips:Chip[]};
type Payload={kind:'chips';selection:Selection}|{kind:'deck'}|{kind:'card';target:number;card:string};
type Sheet='speech'|'calculation'|'deck'|'marker'|'zones'|null;
const suits:Record<string,string>={s:'♠',h:'♥',d:'♦',c:'♣'};
const phaseKeys=Object.keys(PHASES);
const englishPhases={prep:'Preparation',deal:'Dealing',request:'Player decision',draw:'Exchange / extra card',bet:'Bet / Fold',reveal:'Dealer reveal',buy:'Buy a card',settle:'Settlement',done:'Review'};
const mainZones:Zone[]=['ante','bonus','bet'];
const extraZones:Zone[]=['fee','changeIn','changeOut','return','payout'];
const same=(a:Place|null,b:Place|null)=>a?.box===b?.box&&a?.zone===b?.zone;
const numberText=(v:string)=>v.replace(/[^0-9]/g,'').slice(0,7);
const shortZone:Record<Zone,string>={ante:'ANTE',bonus:'BONUS',fee:'FEE',bet:'BET',changeIn:'CHANGE IN',changeOut:'CHANGE OUT',return:'RETURN',payout:'WIN'};
const names=['Player 1','Player 2','Player 3'];
function toRecord(s:Sim):RussianRecord{
 const valid=(box:number,kinds:string[])=>!s.issues.some(i=>i.box===box&&kinds.includes(i.kind));
 return {id:globalThis.crypto?.randomUUID?.()??s.started+'-'+Math.random().toString(36).slice(2),date:s.finished??Date.now(),durationMs:(s.finished??Date.now())-s.started,mode:'simulation',dealerCorrect:!s.issues.some(i=>!i.box&&i.kind==='hand'),boxes:s.boxes.map(b=>({hand:valid(b.id,['hand']),outcome:b.answer.outcome===expectedBox(s,b).outcome,payout:valid(b.id,['payout','chips'])})),simulation:{errorCount:s.issues.length,errors:s.issues.slice(0,200).map(i=>({phase:i.phase,kind:i.kind,message:i.message, ...(i.box?{box:i.box}:{})})),actions:s.events.length+s.spoken.length+s.chipEvents.length}};
}

export function DealerSimulator({onSave,simple=false}:{onSave:(row:RussianRecord)=>void;simple?:boolean}){
 const [sim,setSim]=useState<Sim>(()=>newSim(Math.random,simple));
 const [full,setFull]=useState(false),[playing,setPlaying]=useState(false),[activeBox,setActiveBox]=useState(1);
 const [chipSelection,setChipSelection]=useState<Selection|null>(null);
 const [selectedCards,setSelectedCards]=useState<string[]>([]);
 const [selectedCard,setSelectedCard]=useState<{target:number;card:string}|null>(null);
 const [deckSelected,setDeckSelected]=useState(false);
 const [sheet,setSheet]=useState<Sheet>(null);
 const [markerTool,setMarkerTool]=useState<'white'|'red'|'none'|null>(null);
 const [last,setLast]=useState(''),[clock,setClock]=useState(0),[rackQty,setRackQty]=useState('1'),[confirmFinish,setConfirmFinish]=useState(false);
 const [ghost,setGhost]=useState<{x:number;y:number;label:string}|null>(null);
 const drag=useRef<{x:number;y:number;payload:Payload;moving:boolean}|null>(null);
 const suppress=useRef(false);
 const auto=playing?automaticAction(sim):null;
 const autoBusy=auto!==null;
 useEffect(()=>{
  if(!playing)return;
  const action=automaticAction(sim);
  if(!action)return;
  const timer=window.setTimeout(()=>{
   setSim(prev=>{const next=automaticAction(prev);return next?act(prev,next):prev;});
   if(action.type==='advance'){clearSelection();setSheet(null);setLast('Игроки принимают решения.');}
  },action.type==='advance'?420:sim.phase==='deal'?155:220);
  return()=>window.clearTimeout(timer);
 },[playing,sim]);
 useEffect(()=>{if(!playing||sim.phase==='done')return;const id=window.setInterval(()=>setClock(Math.floor((Date.now()-sim.started)/1000)),1000);return()=>clearInterval(id)},[playing,sim.phase,sim.started]);
 useEffect(()=>{if(!full)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setSheet(null);setFull(false)}};window.addEventListener('keydown',escape);return()=>{document.body.style.overflow=previous;window.removeEventListener('keydown',escape)}},[full]);
 function clearSelection(){setSelectedCards([]);setChipSelection(null);setSelectedCard(null);setDeckSelected(false);setMarkerTool(null);}
 function perform(a:Action,description:string){if(!playing||autoBusy)return;if(a.type==='deal'||a.type==='burn'||(a.type==='flip'&&sim.phase!=='settle')||(a.type==='discard'&&['draw','buy'].includes(sim.phase)&&!(simple&&sim.phase==='draw')))return;const next=act(sim,a);setSim(next);setLast(description);if(next.phase!==sim.phase){clearSelection();setSheet(null);setConfirmFinish(false);}if(next.phase==='done'&&sim.phase!=='done')onSave(toRecord(next));}
 function begin(){if(window.matchMedia('(max-width: 680px)').matches)setFull(true);setSim(newSim(Math.random,simple));setClock(0);setPlaying(true);clearSelection();setSheet(null);setLast('');setConfirmFinish(false);setActiveBox(1);}
 function pickChips(from:Place|null,n:Chip,count=1){
  setSelectedCards([]);setSelectedCard(null);setDeckSelected(false);setMarkerTool(null);
  const current=chipSelection&&same(chipSelection.from,from)?chipSelection.chips:[];
  const source=from?sim.boxes.find(b=>b.id===from.box)!.zones[from.zone].filter(c=>c===n).length:sim.rack[n];
  const remaining=source-current.filter(c=>c===n).length;
  if(remaining<=0){setChipSelection({from,chips:current.filter(c=>c!==n)});return;}
  setChipSelection({from,chips:[...current,...Array(Math.min(count,remaining)).fill(n)]});
 }
 function transfer(to:Place|null,selection=chipSelection){if(!selection?.chips.length)return;perform({type:'chips',from:selection.from,to,chips:selection.chips},'Фишки перемещены');clearSelection();}
 function openCard(target:number,card:CardView){if(simple&&target===1){setChipSelection(null);setDeckSelected(false);setMarkerTool(null);setSelectedCard(null);setSelectedCards(prev=>prev.includes(card.card)?prev.filter(c=>c!==card.card):[...prev,card.card]);return;}clearSelection();setSelectedCard({target,card:card.card});if(target)setActiveBox(target);}
 function draw(target:number){if(target)setActiveBox(target);setLast('Карты выдаются автоматически на соответствующем этапе.');}
 function muck(){if(simple&&selectedCards.length&&!autoBusy&&['draw','bet','settle'].includes(sim.phase)){if(sim.phase==='draw'&&selectedCards.some(c=>!sim.boxes[0].requested.includes(c))){setLast('Select the requested cards.');return;}setSim(prev=>selectedCards.reduce((state,card)=>act(state,{type:'discard',target:1,card}),prev));setSelectedCards([]);setLast('Cards collected.');return;}if(selectedCard){perform({type:'discard',target:selectedCard.target,card:selectedCard.card},'Карта забрана');setSelectedCard(null);}else if(deckSelected){perform({type:'burn'},'Карта сброшена');}else{setLast('Выбери карту или шуз');}}
 function drop(payload:Payload,where:string){
  const [type,id,z]=where.split(':');
  if(payload.kind==='chips'){if(type==='rack')transfer(null,payload.selection);else if(type==='zone'&&z){setActiveBox(Number(id));transfer({box:Number(id),zone:z as Zone},payload.selection);}}
  else if(payload.kind==='deck'){if(type==='hand')draw(Number(id));else if(type==='muck'){perform({type:'burn'},'Карта сброшена');setDeckSelected(true);}}
  else if(payload.kind==='card'&&type==='muck'){if(simple&&sim.phase==='draw'&&!sim.boxes[0].requested.includes(payload.card))return;perform({type:'discard',target:payload.target,card:payload.card},'Карта забрана');clearSelection();}
 }
 function pointer(payload:Payload,label:string){return {
  onPointerDown:(e:ReactPointerEvent<HTMLButtonElement>)=>{if(e.button!==0)return;suppress.current=false;drag.current={x:e.clientX,y:e.clientY,payload,moving:false};e.currentTarget.setPointerCapture(e.pointerId);},
  onPointerMove:(e:ReactPointerEvent<HTMLButtonElement>)=>{const d=drag.current;if(!d)return;if(!d.moving&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>9)d.moving=true;if(d.moving)setGhost({x:e.clientX,y:e.clientY,label});},
  onPointerUp:(e:ReactPointerEvent<HTMLButtonElement>)=>{const d=drag.current;if(d?.moving){suppress.current=true;const at=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-drop]')?.dataset.drop;if(at)drop(d.payload,at);}drag.current=null;setGhost(null);},
  onPointerCancel:()=>{drag.current=null;setGhost(null);}
 };}
 const click=(fn:()=>void)=>()=>{if(suppress.current){suppress.current=false;return;}fn();};
 function placeMarker(box:number){if(markerTool===null||autoBusy)return false;perform({type:'marker',box,marker:markerTool},'Маркер бокса '+box);setMarkerTool(null);setActiveBox(box);return true;}
 const stage=phaseKeys.indexOf(sim.phase),current=sim.boxes[activeBox-1];
 const say=(phrase:string)=>{const targeted=['One Ante, please.','Correct your payment, please.','Your bet should be twice the Ante.','How many cards?','Change, please.','Player wins.','Dealer wins.','Push.'].includes(phrase);perform({type:'say',phrase,...(targeted?{box:activeBox}:{})},'Dealer: '+phrase);setSheet(null);};
 function chip(n:Chip,count:number,from:Place|null,rack=false){
  const qty=rack?Math.max(1,Math.min(300,Number(rackQty)||1)):count;
  const amount=Math.min(qty,from?count:sim.rack[n]);const preselected=chipSelection&&same(chipSelection.from,from)&&chipSelection.chips.includes(n);const single:Selection={from,chips:Array<Chip>(Math.max(0,amount)).fill(n)};
  return <button key={n} type="button" className={css.chip} data-value={n} data-active={!!preselected} aria-label={n+' × '+count} {...pointer({kind:'chips',selection:preselected?chipSelection!:single},n+' × '+(preselected?chipSelection!.chips.length:amount))} onClick={click(()=>{if(from){setActiveBox(from.box);if(from.zone==='bonus'&&placeMarker(from.box))return;}pickChips(from,n,rack?qty:1)})}><ChipStack amount={n*(rack?3:count)} denominations={[n]} max={5} width={40}/><span className={css.chipValue}>{n}</span>{!rack&&count>1&&<i>×{count}</i>}</button>;
 }
 function handCards(target:number,cards:CardView[],requested:string[]=[]){return <div className={css.hand} data-drop={'hand:'+target} onClick={()=>{if(target)setActiveBox(target);}}>
   {!cards.length&&<button type="button" className={css.cardSlot} aria-label={'Раздать карту '+(target?'боксу '+target:'дилеру')} disabled>♠</button>}
   {cards.map(c=><button type="button" key={c.card} className={css.card} data-up={c.up} data-red={c.up&&['h','d'].includes(c.card[1])} data-selected={selectedCard?.card===c.card||selectedCards.includes(c.card)} data-requested={requested.includes(c.card)} aria-label={c.up?c.card:'Закрытая карта'} {...pointer({kind:'card',target,card:c.card},'Карта')} onClick={e=>{e.stopPropagation();click(()=>openCard(target,c))()}}>{c.up?<><span className={css.corner}>{c.card[0]==='T'?'10':c.card[0]}<small>{suits[c.card[1]]}</small></span><b>{suits[c.card[1]]}</b></>:<span className={css.backMark}>♠</span>}</button>)}
 </div>}
 function zone(box:number,z:Zone,compact=false){const loc={box,zone:z},b=sim.boxes[box-1],chips=b.zones[z];const counts=CHIP_VALUES.map(n=>({n,count:chips.filter(c=>c===n).length})).filter(x=>x.count);const selected=!!chipSelection&&same(chipSelection.from,loc);return <div className={compact?css.extraSpot:css.spot} key={z} data-drop={'zone:'+box+':'+z} data-selected={selected} data-filled={!!chips.length} data-zone={z}>
   <button type="button" className={css.spotTarget} aria-label={ZONES[z]+' бокса '+box} onClick={()=>{setActiveBox(box);if(z==='bonus'&&placeMarker(box))return;else if(chipSelection?.chips.length&&!same(chipSelection.from,loc))transfer(loc);else if(chips.length){clearSelection();setChipSelection({from:loc,chips:[...chips]});}}}><span>{shortZone[z]}</span></button>
   {counts.length>0&&<div className={css.stack}>{counts.map(({n,count})=>chip(n,count,loc))}</div>}
   {z==='bonus'&&b.marker!=='none'&&<span title={b.marker==='red'?'30%':'Bonus отменён'} className={css.marker} data-marker={b.marker}><ChipStack amount={b.marker==='red'?5:1} denominations={[b.marker==='red'?5:1]} max={1} width={22}/><small>{b.marker==='red'?'30%':'×'}</small></span>}
 </div>}
 function playerSpeech(b:Sim['boxes'][number]){
  const p=sim.phase;const msg:string[]=[];
  if(sim.betsCalled&&b.change&&b.zones.changeIn.length)msg.push('Change, please. '+b.change.denom+' chips.');
  if(p==='request'||p==='draw')msg.push(b.request==='exchange'?'Change '+b.exchangeCount+' card'+(b.exchangeCount>1?'s':'')+', please.':b.request==='sixth'?'One more card, please.':'No change, thank you.');
  if(['bet','reveal','buy','settle'].includes(p))msg.push(b.willFold?'Fold.':'I play.');
  if(p==='buy'&&!b.willFold)msg.push(b.willBuy?'Buy a card, please.':'Ante, please.');
  return msg.join(' ');
 }
 const answerField=(key:'mult'|'profit'|'bonus',label:string)=><label className={css.field}>{label}<input inputMode="numeric" placeholder="0" value={current.answer[key]??''} onChange={e=>perform({type:'answer',box:activeBox,key,value:numberText(e.target.value)},'Расчёт записан')}/></label>;
 function advance(){if(autoBusy)return;if(simple&&sim.phase==='draw'&&sim.boxes[0].requested.some(c=>sim.boxes[0].cards.some(v=>v.card===c))){setLast('Collect the requested cards first.');return;}if(sim.phase==='settle'&&!confirmFinish){setConfirmFinish(true);return;}perform({type:'advance'},'Следующий этап');}
 const screen=full?css.full:css.shell;
 return <div className={screen} data-dealer-sim data-solo={simple||undefined}><TableDefs/>
  {!playing?<section className={css.lobby}><div className={css.lobbyTable}><span>RUSSIAN POKER</span><b>♠</b><div className={css.lobbyChips}>{CHIP_VALUES.map(n=><span key={n} className={css.chip} data-value={n}><ChipStack amount={n} denominations={[n]} max={1} width={40}/><span className={css.chipValue}>{n}</span></span>)}</div></div><small>OTIUM · TRAINING TABLE</small><h2>{simple?'Solo Dealer Simulator':'Dealer Simulator'}</h2><p>{simple?'One player. One dealer.':'Три игрока. Один стол. Ты — дилер.'}</p><button type="button" className={css.primary} onClick={begin}>{simple?'Start round':'Сесть за стол'}</button><button type="button" className={css.linkButton} onClick={()=>setFull(v=>!v)}>{full?'Выйти из полного экрана':'⛶ На весь экран'}</button><p className={css.subtle}>{simple?'Cards open after the deal. Select requested cards and collect them in MUCK during the exchange. Calculate and pay manually.':'Раздача, обмен, шестая карта, покупка карты дилера и вскрытие автоматические. Фишки перемещай касанием или перетаскиванием. Ошибки — после раздачи.'}</p></section>:sim.phase==='done'?<section className={css.review}><small>SESSION COMPLETE</small><h2>Раздача завершена</h2><div className={css.metrics}><strong>{sim.issues.length} ошибок</strong><strong>{Math.floor(clock/60)}:{String(clock%60).padStart(2,'0')}</strong><strong>{sim.events.length} действий с картами</strong></div>
   {sim.issues.length?sim.issues.map((e,i)=><article key={i} className={css.error}><small>{PHASES[e.phase]} · {e.kind} {e.box?'· бокс '+e.box:''}</small><p>{e.message}</p></article>):<p>Все проверенные действия выполнены правильно.</p>}
   {sim.boxes.map(b=>{const e=expectedBox(sim,b);return <article className={css.summary} key={b.id}><strong>Бокс {b.id} · {e.outcome}</strong><p>{e.h?.hand??'—'}{e.h?.second?' + '+e.h.second.hand:''} · {e.mult}:1</p><p>Выигрыш {e.profit} · Bonus {e.bonus} · возврат {e.returned+e.bonusReturn}</p></article>})}<button className={css.primary} onClick={begin} type="button">Следующая раздача</button><button className={css.linkButton} onClick={()=>setFull(false)} type="button">Свернуть</button></section>:<>
   <header className={css.hud}><div className={css.hudTitle}><i/> <span>RUSSIAN POKER</span></div><div className={css.phase}><span>{stage+1}/{phaseKeys.length-1}</span> {sim.phase==='deal'?(simple?'Dealing ':'Раздача ')+sim.events.filter(e=>e.phase==='deal'&&e.type==='deal').length+'/'+(sim.boxes.length+1)*5:simple?englishPhases[sim.phase]:PHASES[sim.phase]}</div><span className={css.timer}>{Math.floor(clock/60)}:{String(clock%60).padStart(2,'0')}</span><button type="button" className={css.iconButton} title={full?'Свернуть':'На весь экран'} aria-label={full?'Свернуть':'На весь экран'} onClick={()=>setFull(v=>!v)}>{full?'⤢':'⛶'}</button></header>
   <div className={css.scene}>
    <div className={css.table}>
      <div className={css.tableName}>RUSSIAN POKER <small>ANTE 15–100 · BONUS 5–10</small></div>
      <div className={css.seats} style={simple?{display:'flex',justifyContent:'center'}:undefined}>{sim.boxes.map(b=><section className={css.seat} style={simple?{width:'100%',maxWidth:360}:undefined} data-active={activeBox===b.id} key={b.id}>
       <button type="button" className={css.avatar} data-player={b.id} aria-label={'Выбрать бокс '+b.id} onClick={()=>setActiveBox(b.id)}><span>{b.id}</span><small>{names[b.id-1]}</small></button>
       <div className={css.bubble} data-live={!!playerSpeech(b)}>{playerSpeech(b)||'　'}</div>
       {handCards(b.id,b.cards,['request','draw'].includes(sim.phase)?b.requested:[])}
       <div className={css.bets}>{mainZones.map(z=>zone(b.id,z))}</div>
       <div className={css.extraBets}>{extraZones.filter(z=>b.zones[z].length||((sim.phase==='settle')&&(z==='return'||z==='payout'))||(sim.phase==='request'||sim.phase==='draw'||sim.phase==='buy')&&z==='fee'&&b.zones.fee.length||b.change&&b.zones.changeIn.length&&z==='changeOut').map(z=>zone(b.id,z,true))}</div>
      </section>)}</div>
      <div className={css.dealerArea}>
       <button type="button" data-drop="muck" className={css.muck} onClick={muck} aria-label="Сбросить или забрать выбранную карту"><span className={css.discardStack}>♠</span><small>MUCK · {sim.discarded.length}</small></button>
       <section className={css.dealerHand}><span>YOUR HAND</span>{handCards(0,sim.dealer)}</section>
       <button type="button" data-drop="shoe" className={css.shoe} data-selected={deckSelected} {...pointer({kind:'deck'},'Карта из шуза')} onClick={click(()=>{clearSelection();setDeckSelected(true);setSheet('deck')})} aria-label="Шуз и действия с колодой"><i>♠</i><small>{sim.deck.length} cards</small></button>
      </div>
      <div className={css.rack} data-drop="rack"><button type="button" className={css.rackLabel} onClick={()=>transfer(null)}>CHIP TRAY <small>Принять фишки</small></button><div className={css.rackSlots}>{CHIP_VALUES.map(n=><div key={n} className={css.rackSlot}>{chip(n,1,null,true)}</div>)}</div><label className={css.quantity}>×<input aria-label="Количество фишек" inputMode="numeric" value={rackQty} onChange={e=>setRackQty(numberText(e.target.value).slice(0,3))}/></label></div>
    </div>
    <div className={css.dealerBar}><div className={css.held} aria-live="polite">{autoBusy?<span>⏳ {sim.phase==='deal'?'Раздаю карты по кругу…':sim.phase==='draw'?'Обмен и дополнительные карты…':sim.phase==='buy'?'Замена карты дилера…':'Открываю карты…'}</span>:chipSelection?.chips.length?<><span>В руке</span><strong>{CHIP_VALUES.filter(n=>chipSelection.chips.includes(n)).map(n=>n+' × '+chipSelection.chips.filter(c=>c===n).length).join(' · ')}</strong></>:selectedCards.length?<><span>{selectedCards.length} cards selected</span><button type="button" onClick={muck}>Collect cards</button></>:selectedCard?<><span>Карта выбрана</span><button type="button" onClick={()=>perform({type:'flip',target:selectedCard.target,card:selectedCard.card},'Карта перевёрнута')}>Перевернуть</button><button type="button" onClick={muck}>Забрать</button></>:markerTool!==null?<span>Маркер: нажми на BONUS или его фишку</span>:deckSelected?<span>Шуз выбран · коснись руки или сброса</span>:<span>{last||'Твой ход'}</span>}{(chipSelection||selectedCard||selectedCards.length>0||deckSelected||markerTool!==null)&&<button type="button" className={css.clear} onClick={clearSelection} aria-label="Снять выбор">×</button>}</div>
    <nav className={css.actions}><button type="button" onClick={()=>setSheet('speech')}><span>◌</span>{simple?'Phrase':'Фраза'}</button><button type="button" onClick={()=>setSheet('marker')}><span>◉</span>Маркер</button><button type="button" onClick={()=>setSheet('zones')}><span>◇</span>Бокс {activeBox}</button><button type="button" onClick={()=>setSheet('calculation')}><span>⌗</span>{simple?'Payout':'Расчёт'}</button><button type="button" className={css.next} disabled={autoBusy} onClick={advance}>{autoBusy?'Подожди…':sim.phase==='prep'?'Раздать карты':sim.phase==='settle'?(confirmFinish?'Да, закончить':'Готово'):'Далее →'}</button></nav></div>
    {sheet&&<div className={css.scrim} onClick={()=>setSheet(null)}><section className={css.sheet} role="dialog" aria-label="Игровые действия" onClick={e=>e.stopPropagation()}><div className={css.sheetHead}><span>{sheet==='speech'?'Сказать игрокам':sheet==='calculation'?'Расчёт':sheet==='deck'?'Колода':sheet==='marker'?'Служебный маркер':'Зоны бокса '+activeBox}</span><button type="button" aria-label="Закрыть" onClick={()=>setSheet(null)}>×</button></div>
      {sheet==='deck'&&<div className={css.actionGrid}>{([['shuffle','Shuffle'],['cut','Cut'],['load','Load shoe']] as const).map(([type,label])=><button type="button" key={type} onClick={()=>{perform({type},label);setSheet(null);setDeckSelected(type==='load');}}>{label}</button>)}</div>}
      {sheet==='speech'&&<><label className={css.field}>Адресат<select value={activeBox} onChange={e=>setActiveBox(Number(e.target.value))}>{sim.boxes.map(b=><option key={b.id} value={b.id}>Бокс {b.id}</option>)}</select></label><div className={css.phrases}>{PHRASES.map(p=><button key={p} type="button" onClick={()=>say(p)}>{p}</button>)}</div></>}
      {sheet==='marker'&&<div className={css.actionGrid}>{(['white','red','none'] as const).map(m=><button type="button" key={m} onClick={()=>{clearSelection();setMarkerTool(m);setSheet(null)}}>{m==='none'?'Убрать маркер':m==='white'?'⚪ Белый':'🔴 Красный'}</button>)}</div>}
      {sheet==='zones'&&<><div className={css.answerTabs}>{sim.boxes.map(b=><button key={b.id} type="button" aria-pressed={activeBox===b.id} onClick={()=>setActiveBox(b.id)}>Бокс {b.id}</button>)}</div><div className={css.zoneSheet}>{[...mainZones,...extraZones].map(z=>zone(activeBox,z,true))}</div><p className={css.subtle}>Выбери стопку или пустое место, чтобы переместить фишки.</p></>}
      {sheet==='calculation'&&<><label className={css.field}>{simple?'Dealer hand':'Комбинация дилера'}<select value={sim.dealerAnswer??''} onChange={e=>perform({type:'dealerAnswer',value:e.target.value as HandId},'Комбинация дилера записана')}><option value="">Выбрать</option>{handChoices.map(h=><option value={h.id} key={h.id}>{h.label}</option>)}</select></label><div className={css.answerTabs}>{sim.boxes.map(b=><button key={b.id} type="button" aria-pressed={activeBox===b.id} onClick={()=>setActiveBox(b.id)}>Бокс {b.id}</button>)}</div><div className={css.answerGrid}>
      <label className={css.field}>{simple?'Main hand':'Основная комбинация'}<select value={current.answer.hand??''} onChange={e=>perform({type:'answer',box:activeBox,key:'hand',value:e.target.value},'Комбинация записана')}><option value="">Выбрать</option>{handChoices.map(h=><option key={h.id} value={h.id}>{h.label}</option>)}</select></label><label className={css.field}>{simple?'Second hand':'Вторая комбинация'}<select value={current.answer.second??''} onChange={e=>perform({type:'answer',box:activeBox,key:'second',value:e.target.value},'Вторая записана')}><option value="">Выбрать</option><option value="none">Нет</option>{handChoices.filter(h=>h.id!=='noGame').map(h=><option key={h.id} value={h.id}>{h.label}</option>)}</select></label>
      <label className={css.field}>{simple?'Outcome':'Исход'}<select value={current.answer.outcome??''} onChange={e=>perform({type:'answer',box:activeBox,key:'outcome',value:e.target.value},'Исход записан')}><option value="">Выбрать</option><option value="win">Player wins</option><option value="lose">Dealer wins</option><option value="tie">Push</option><option value="noGame">No game / Ante</option><option value="fold">Fold</option></select></label>{answerField('mult',simple?'Multiplier ×':'Коэффициент ×')}{answerField('profit',simple?'Bet / Ante profit':'Выигрыш BET / Ante')}{answerField('bonus',simple?'Bonus profit':'Выигрыш Bonus')}</div><button className={css.primary} type="button" onClick={()=>setSheet(null)}>На стол</button></>}
    </section></div>}
    {ghost&&<div className={css.ghost} style={{left:ghost.x,top:ghost.y}}>{ghost.label}</div>}
   </div>
 </>}
 </div>;
}
