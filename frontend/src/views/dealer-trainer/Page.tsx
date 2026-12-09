'use client';

import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { Wrap } from '@/shared/ui/Wrap';

export function DealerTrainerPage() {
  const [height, setHeight] = useState(640);
  const observer = useRef<ResizeObserver | null>(null);

  useEffect(() => () => observer.current?.disconnect(), []);

  function fitFrame(event: SyntheticEvent<HTMLIFrameElement>) {
    observer.current?.disconnect();
    const main = event.currentTarget.contentDocument?.querySelector('main');
    if (!main) return;

    function fit(element: HTMLElement) {
      setHeight(Math.ceil(element.getBoundingClientRect().height));
    }

    fit(main);
    observer.current = new ResizeObserver(() => fit(main));
    observer.current.observe(main);
  }

  return (
    <Wrap page>
      <iframe
        src="/assets/dealer-trainer/index.html"
        title="Дилерская практика"
        allow="microphone"
        onLoad={fitFrame}
        style={{ display: 'block', width: '100%', height, border: 0 }}
      />
    </Wrap>
  );
}
