import { useDealerHeader } from './useDealerHeader';
import { useEffect, useState, type ReactNode } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import s from './hub.module.css';

export function GameScreen({children,enabled=true,locale='ru'}:{
  children:ReactNode; enabled?:boolean; locale?:'ru'|'en'|'ka';
}) {
  const [expanded,setExpanded] = useState(false);
  useDealerHeader(expanded);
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
  return <div className={expanded?s.expanded:s.windowed}>
    {enabled && <div className={s.screenBar}>
      <button type="button" title={labels[Number(expanded)]} aria-label={labels[Number(expanded)]} onClick={toggleScreen} aria-pressed={expanded}>
        {expanded?<Minimize2 size={21}/>:<Maximize2 size={21}/>}
        <span>{labels[Number(expanded)]}</span>
      </button>
    </div>}
    {children}
  </div>;
}
