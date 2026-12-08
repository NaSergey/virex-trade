import { afterEach, describe, expect, it, vi } from 'vitest';
import { listen, speak, stopSpeaking } from '../model/speech';
import { dealFor, matches } from './model';

afterEach(() => vi.unstubAllGlobals());

describe('browser speech integration', () => {
  it('matches a recognised phrase only for the requested payout', () => {
    const question = dealFor('russian', 0).steps[4];
    const stopRecognition = vi.fn();
    class Recognition {
      onresult?: (event: { results: ({ transcript: string }[] & { isFinal: boolean })[] }) => void;
      onend?: () => void;
      start() {
        this.onresult?.({ results: [Object.assign([{ transcript: 'Three hundred dollars.' }], { isFinal: true })] });
        this.onend?.();
      }
      stop = stopRecognition;
    }
    vi.stubGlobal('window', { SpeechRecognition: Recognition });
    const recognized = vi.fn();
    const onEnd = vi.fn();
    listen({ onText: (text, final) => recognized(matches(text, question), final), onEnd, onError: vi.fn() })();
    expect(recognized).toHaveBeenCalledWith(true, true);
    expect(onEnd).toHaveBeenCalledOnce();
    expect(stopRecognition).toHaveBeenCalledOnce();
  });

  it('uses browser synthesis if the standalone word or dealer phrase has no recording', async () => {
    const question = dealFor('russian', 0).steps[4];
    const synthesis = { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [] };
    vi.stubGlobal('window', { speechSynthesis: synthesis });
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    vi.stubGlobal('Audio', class {
      play() { return Promise.reject(new Error('Missing sound recording')); }
      pause = vi.fn();
    });
    speak(question.sample, true);
    await Promise.resolve();
    speak(question.phrase);
    await Promise.resolve();
    expect(synthesis.speak.mock.calls.map(([utterance]) => [utterance.text, utterance.rate]))
      .toEqual([[question.sample, 0.7], [question.phrase, 0.95]]);
    stopSpeaking();
    expect(synthesis.cancel).toHaveBeenCalled();
  });
});
