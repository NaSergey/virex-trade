'use client';

import type { ReactNode } from 'react';
import { Wrap } from '@/shared/ui/Wrap';
import './plan.css';

export function PlanLayout({ children }: { children: ReactNode }) {
  return <Wrap page className="pl pl-app">{children}</Wrap>;
}
