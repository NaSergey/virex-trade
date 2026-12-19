import { useLayoutEffect } from 'react';

// All dealer fullscreen views must keep the site header visible and usable.
export function useDealerHeader(active:boolean) {
  useLayoutEffect(()=>{
    if (!active) return;
    const root=document.documentElement;
    const headers=document.querySelectorAll<HTMLElement>('[data-admin-header],[data-public-dealer-header]');
    root.setAttribute('data-dealer-expanded','');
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
  },[active]);
}
