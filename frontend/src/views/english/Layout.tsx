'use client';

import type { ReactNode } from 'react';
import { Wrap } from '@/shared/ui/Wrap';
import './english.css';

export function EnglishLayout({ children }: { children: ReactNode }) {
  return <Wrap page className="en en-app">{children}</Wrap>;
}
