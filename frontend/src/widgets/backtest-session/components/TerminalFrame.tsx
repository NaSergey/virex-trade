'use client';

import type { CSSProperties, ReactNode, RefObject } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/utils/css';
import { Button } from '@/shared/ui/Button';
import type { RailPanel } from '../model/useChartSettings';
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

export function TerminalRailTabs({
  value,
  onChange,
}: {
  value: RailPanel | null;
  onChange?: (value: RailPanel) => void;
}) {
  const t = useTranslations('backtest');
  return (
    <div className="panel-tabs" role="tablist" aria-label={t('rail.label')}>
      {(['order', 'watch'] as const).map((tab) => (
        <Button
          key={tab}
          variant="none"
          role="tab"
          aria-selected={value === tab}
          className={cn('panel-tab', value === tab && 'on')}
          onClick={onChange && (() => onChange(tab))}
        >
          {t(`rail.${tab}`)}
        </Button>
      ))}
    </div>
  );
}
