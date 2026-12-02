'use client';

import type { CSSProperties, ReactNode, RefObject } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/utils/css';
import styles from './SessionScreen.module.css';

export function TerminalFrame({
  children,
  panelWidth,
  live,
  fullChart,
  loading,
  gridRef,
}: {
  children: ReactNode;
  panelWidth: number;
  live: boolean;
  fullChart: boolean;
  loading?: boolean;
  gridRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      className={cn('asym terminal', fullChart && 'chart-full', live && styles.liveTerminal)}
      ref={gridRef}
      style={{ '--panel-w': `${panelWidth}px` } as CSSProperties}
      aria-busy={loading}
      inert={loading}
    >
      {children}
    </div>
  );
}

export function TerminalRailHeading() {
  const t = useTranslations('backtest');
  return <div className="panel-heading">{t('rail.order')}</div>;
}
