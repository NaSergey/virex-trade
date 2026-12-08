'use client';

import { useState } from 'react';
import { Button } from '@/shared/ui/Button';
import { GamePage } from '../game/GamePage';
import { DealerTrainer } from './DealerTrainer';
import { LABELS, MODES, type Mode } from './model';

export function GameHub() {
  const [mode, setMode] = useState<Mode | 'mind'>('russian');
  return (
    <>
      <div className="en-ex-actions" role="group" aria-label="Выбрать игру">
        {MODES.map((id) => (
          <Button key={id} aria-pressed={mode === id} variant={mode === id ? 'solid' : 'default'}
            onClick={() => setMode(id)}>{LABELS[id]}</Button>
        ))}
        <Button aria-pressed={mode === 'mind'} variant={mode === 'mind' ? 'solid' : 'default'}
          onClick={() => setMode('mind')}>Mind the Gap</Button>
      </div>
      {mode === 'mind' ? <GamePage /> : <DealerTrainer mode={mode} key={mode} />}
    </>
  );
}
