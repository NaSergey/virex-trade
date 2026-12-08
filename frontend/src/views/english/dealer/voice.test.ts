import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { audioId } from '../model/audio';
import { listen } from '../model/speech';
import { playDealerVoice, stopDealerVoice, DEALER_AUDIO_FILE } from './audio';
import { dealerVoiceCatalog } from './audio-catalog';
import recordingIndex from './audio-index.json';
import { amount, dealFor, matches } from './model';

afterEach(() => {
  stopDealerVoice();
  vi.unstubAllGlobals();
});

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

  it('indexes a complete independent MP3 for every hint and plays both forms through Web Audio', async () => {
    const pack = readFileSync('public' + DEALER_AUDIO_FILE);
    const clips: Record<string, number[]> = recordingIndex.clips;
    const catalog = dealerVoiceCatalog();
    expect(Object.keys(clips)).toHaveLength(catalog.length);
    for (const { id } of catalog) {
      const [start, size] = clips[id];
      expect(pack.subarray(start, start + 3).toString()).toBe('ID3');
      expect(start + size).toBeLessThanOrEqual(pack.length);
    }

    const source = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn() };
    const decode = vi.fn().mockResolvedValue({});
    class Engine {
      destination = {};
      resume = vi.fn();
      createBufferSource = () => source;
      decodeAudioData = decode;
    }
    vi.stubGlobal('window', { AudioContext: Engine });
    const fetchClip = vi.fn(async (_url: string, options: { headers: { Range: string } }) => {
      const [start, end] = options.headers.Range.slice(6).split('-').map(Number);
      return new Response(new Uint8Array(pack.subarray(start, end + 1)), { status: 206 });
    });
    vi.stubGlobal('fetch', fetchClip);
    const dynamic = amount('', 'The dealer takes', 15);
    const fractional = amount('', 'The total return is', 62.5);
    const highBank = amount('', 'The pot is', 4800);
    const highSplit = amount('', 'Each player gets', 2400);
    const russianReturn = amount('', 'The total return is', 30300);
    const hints = [dynamic, fractional, highBank, highSplit, russianReturn];
    for (const text of hints.flatMap(({ sample, phrase }) => [sample, phrase])) {
      const [start, size] = clips[audioId(text)];
      await playDealerVoice(text);
      expect(fetchClip).toHaveBeenLastCalledWith(DEALER_AUDIO_FILE,
        expect.objectContaining({ headers: { Range: `bytes=${start}-${start + size - 1}` } }));
      const actual = decode.mock.lastCall?.[0];
      expect(Buffer.from(actual)).toEqual(pack.subarray(start, start + size));
    }
    expect(source.start).toHaveBeenCalledTimes(hints.length * 2);
  });
});
