import { useDealerHeader } from './useDealerHeader';
import { createPortal } from 'react-dom';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import s from './hub.module.css';

const noop=()=>()=>{};
function subscribe(notify:()=>void) {
  if(adminSlot())return ()=>{};
  const observer=new MutationObserver(()=>{
    if(adminSlot()){ observer.disconnect(); notify(); }
  });
  observer.observe(document.body,{childList:true,subtree:true});
  return ()=>observer.disconnect();
}
const adminSlot=()=>document.getElementById('adm-m-slot');

export function GameScreen({children,enabled=true,locale='ru',adminTools,immersive=false}:{
  immersive?:boolean; adminTools?:ReactNode; children:ReactNode; enabled?:boolean; locale?:'ru'|'en'|'ka';
}) {
  const slot=useSyncExternalStore(adminTools===undefined?noop:subscribe,adminSlot,()=>null);
  const [expanded,setExpanded] = useState(false);
  useDealerHeader(expanded,immersive);
  useEffect(()=>{
    if (!expanded) return;
    const close = () => {
      if (!document.fullscreenElement) setExpanded(false);
    };
    const escape = (event:KeyboardEvent) => {
      if (event.key==='Escape' && !event.defaultPrevented) close();
    };
    document.addEventListener('fullscreenchange',close);
    window.addEventListener('keydown',escape);
    return ()=>{
      document.removeEventListener('fullscreenchange',close);
      window.removeEventListener('keydown',escape);
      if (document.fullscreenElement===document.documentElement) void document.exitFullscreen().catch(()=>{});
    };
  },[expanded]);
  function toggleScreen() {
    if (!expanded && !document.fullscreenElement && document.fullscreenEnabled) {
      void document.documentElement.requestFullscreen().catch(()=>{ /* CSS fallback on mobile */ });
    }
    setExpanded(!expanded);
  }
  const labels = {ru:['На весь экран','Свернуть'],en:['Fullscreen','Exit fullscreen'],ka:['სრული ეკრანი','დახურვა']}[locale];
  const toggle=enabled && (
      <button type="button" title={labels[Number(expanded)]} aria-label={labels[Number(expanded)]} onClick={toggleScreen} aria-pressed={expanded}>
        {expanded?<Minimize2 size={21}/>:<Maximize2 size={21}/>}
        <span>{labels[Number(expanded)]}</span>
      </button>
  );
  const compact=adminTools!==undefined && !(expanded && immersive)?slot:null;
  return <div className={expanded?s.expanded:s.windowed} data-compact={compact?'true':undefined}>
    {compact?createPortal(<>{adminTools}{toggle}</>,compact):
      enabled && <div className={s.screenBar}>{toggle}</div>}
    {children}
  </div>;
}
