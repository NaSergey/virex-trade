'use client';

import { useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import s from './poker-dealer.module.css';

const subscribeToBody = () => () => {};

// Keep the buttons outside scroll containers and size the spacer to match.
// Submit buttons in the portal use the form attribute to retain validation.
export function TrainingActions({ children, className = '' }: { children: ReactNode; className?: string }) {
  const body = useSyncExternalStore(subscribeToBody, () => document.body, () => null);
  const panel = useRef<HTMLDivElement>(null);
  const spacer = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = panel.current;
    const space = spacer.current;
    if (!el || !space) return;
    const tabs = document.querySelector<HTMLElement>('.tabbar');
    const viewport = window.visualViewport;

    function keyboardInset() {
      if (!viewport || viewport.scale !== 1) return 0;
      return Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
    }
    const position = () => {
      const navHeight = tabs?.offsetHeight ?? 0;
      const keyboard = keyboardInset();
      el.style.bottom = Math.max(navHeight, keyboard) + 'px';
      el.toggleAttribute('data-raised', navHeight > 0 || keyboard > 0);
      // A fullscreen scroll container does not shrink for the iOS keyboard.
      space.style.height = (el.offsetHeight + keyboard) + 'px';
    };
    const revealInput = () => {
      position();
      const input = document.activeElement;
      if (input instanceof HTMLElement && input.matches('input,textarea,select') &&
          input.getBoundingClientRect().bottom > el.getBoundingClientRect().top) {
        const margin = input.style.scrollMarginBottom;
        input.style.scrollMarginBottom = (window.innerHeight - el.getBoundingClientRect().top + 8) + 'px';
        input.scrollIntoView({ block: 'end', behavior: 'instant' });
        input.style.scrollMarginBottom = margin;
      }
    };
    position();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(position);
    observer?.observe(el);
    if (tabs) observer?.observe(tabs);
    viewport?.addEventListener('resize', revealInput);
    viewport?.addEventListener('scroll', position);
    window.addEventListener('resize', position);
    document.addEventListener('focusin', revealInput);
    return () => {
      observer?.disconnect();
      viewport?.removeEventListener('resize', revealInput);
      viewport?.removeEventListener('scroll', position);
      window.removeEventListener('resize', position);
      document.removeEventListener('focusin', revealInput);
    };
  }, [body]);

  // Blurring a field brings back the mobile tabs. Defer that until the
  // click reaches the button so it cannot move between pointerdown and up.
  function editing() {
    return document.activeElement?.matches('input, textarea');
  }

  return <>
    <div ref={spacer} className={s.dockSpace} aria-hidden="true"/>
    {body && createPortal(
      <div ref={panel} className={s.actionDock} data-training-actions=""
        onPointerDown={event => {
          if (event.button === 0 && editing() && (event.target as Element).closest('button')) event.preventDefault();
        }}
        onClickCapture={event => {
          if (editing() && (event.target as Element).closest('button:enabled')) (document.activeElement as HTMLElement).blur();
        }}
      >
        <div className={s.dockInner + ' ' + className}>{children}</div>
      </div>, body,
    )}
  </>;
}
