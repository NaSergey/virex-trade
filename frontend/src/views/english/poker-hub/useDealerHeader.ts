import { useLayoutEffect } from 'react';

// Immersive games provide their exit control inside the game instead.
export function useDealerHeader(active:boolean,immersive=false) {
  useLayoutEffect(()=>{
    if (!active) return;
    const root=document.documentElement;
    root.setAttribute('data-dealer-expanded',immersive?'immersive':'');
    if (immersive) return ()=>root.removeAttribute('data-dealer-expanded');
    const headers=document.querySelectorAll<HTMLElement>('[data-admin-header],[data-public-dealer-header]');
    const measure=()=>{
      const height=Math.max(0,...Array.from(headers,h=>h.offsetHeight));
      root.style.setProperty('--dealer-header-height',height+'px');
    };
    const observer=new ResizeObserver(measure);
    headers.forEach(h=>observer.observe(h));
    measure();
    return ()=>{
      observer.disconnect();
      root.removeAttribute('data-dealer-expanded');
      root.style.removeProperty('--dealer-header-height');
    };
  },[active,immersive]);
}
