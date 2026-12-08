'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Mic } from 'lucide-react';
import { PlayingCard } from '@/widgets/card-table';
import { Button } from '@/shared/ui/Button';
import { listen, stopSpeaking } from '../model/speech';
import { playDealerVoice, stopDealerVoice } from './audio';
import { matches, type Question } from './model';

export const denominations = [100, 50, 25, 10, 5] as const;

export function CardRow({ label, cards, faceUp, slots }: { label: string; cards: string[]; faceUp: number; slots: number }) {
  return (
    <div className="en-dealer-row">
      <span>{label}</span>
      <div className="pk-board">
        {cards.slice(0, slots).map((card, index) => (
          <PlayingCard key={card} card={index < faceUp ? card : undefined} size="sm" />
        ))}
      </div>
    </div>
  );
}

const MICROPHONE_ERRORS: Record<string, string> = {
  unsupported: 'Этот браузер не поддерживает распознавание. Попробуй Chrome или Edge либо введи ответ.',
  'not-allowed': 'Разреши сайту доступ к микрофону или введи ответ.',
  'no-speech': 'Речь не распознана. Попробуй ещё раз.',
  'audio-capture': 'Микрофон не найден.',
  network: 'Сервис распознавания недоступен. Попробуй ещё раз или введи ответ.',
};

export function DealerCall({ question, step, total, onContinue }: { question: Question; step: number; total?: number; onContinue: () => void }) {
  const stop = useRef<(() => void) | null>(null);
  const request = useRef(0);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState<boolean | null>(null);
  const [error, setError] = useState('');

  useEffect(() => () => {
    request.current++;
    stop.current?.();
    stopDealerVoice();
  }, []);

  async function playHint(text: string) {
    stopSpeaking();
    const id = ++request.current;
    setError('');
    try {
      await playDealerVoice(text);
    } catch {
      if (request.current === id) setError('Запись не загрузилась. Нажми «Послушать» ещё раз.');
    }
  }

  function start() {
    stopDealerVoice();
    stopSpeaking();
    const id = ++request.current;
    setListening(true);
    setHeard('');
    setError('');
    setResult(null);
    let transcript = '';
    let failed = false;
    try {
      stop.current = listen({
        onText(text) {
          if (id !== request.current) return;
          transcript = text;
          setHeard(text);
        },
        onError(code) {
          if (id !== request.current) return;
          failed = true;
          setError(MICROPHONE_ERRORS[code] ?? 'Распознавание не сработало. Попробуй ещё раз.');
        },
        onEnd() {
          if (id !== request.current) return;
          setListening(false);
          if (!failed && transcript) setResult(matches(transcript, question));
          if (!failed && !transcript) setError(MICROPHONE_ERRORS['no-speech']);
        },
      });
    } catch {
      setListening(false);
      setError('Микрофон не удалось запустить. Попробуй ещё раз.');
    }
  }

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (listening || !answer.trim()) return;
    setHeard('');
    setError('');
    setResult(matches(answer, question));
  }

  return (
    <div className="en-ex">
      <p className="muted">Шаг {step}{total ? ' из ' + total : ''}</p>
      <p className="en-ex-q">{question.prompt}</p>
      <div className="en-ex-actions">
        <Button variant="solid" onClick={listening ? () => stop.current?.() : start}>
          <Mic size={16} aria-hidden /> {listening ? 'Остановить' : heard ? 'Сказать ещё раз' : 'Сказать в микрофон'}
        </Button>
        <Button onClick={() => void playHint(question.sample)} disabled={listening}>Послушать ответ</Button>
        <Button onClick={() => void playHint(question.phrase)} disabled={listening}>Послушать фразу дилера</Button>
      </div>
      <details>
        <summary>Ввести ответ вручную</summary>
        <form onSubmit={check} className="en-dealer-answer">
          <input aria-label="Ответ по-английски" lang="en" value={answer} onChange={(event) => setAnswer(event.target.value)} />
          <Button type="submit" disabled={listening || !answer.trim()}>Проверить</Button>
        </form>
      </details>
      <div role="status">
        {heard ? <p>Распознано: <span lang="en">{heard}</span></p> : null}
        {error ? <p className="neg">{error}</p> : null}
        {result === false ? <p className="neg">Ответ не совпал. Попробуй ещё раз.</p> : null}
        {result ? <p className="pos">Верно. <span lang="en">{question.phrase}.</span></p> : null}
      </div>
      <Button variant="solid" onClick={onContinue} disabled={result !== true || listening}>
        {step === total ? 'Завершить раздачу' : 'Следующий шаг'}
      </Button>
    </div>
  );
}
