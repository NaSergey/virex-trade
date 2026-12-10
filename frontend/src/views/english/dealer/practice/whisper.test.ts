import { afterEach, describe, expect, it, vi } from 'vitest';
import { WhisperRecognition } from './whisper';

afterEach(() => vi.unstubAllGlobals());

describe('Whisper microphone recording', () => {
  it('releases a microphone granted after cancellation', async () => {
    const stop = vi.fn();
    let grant!: (stream: unknown) => void;
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => new Promise(resolve => { grant = resolve; }) } });
    const recognition = new WhisperRecognition();
    recognition.onend = vi.fn();
    recognition.onstart = vi.fn();
    const starting = recognition.start();
    recognition.abort();
    grant({ getTracks: () => [{ stop }] });
    await starting;
    expect(stop).toHaveBeenCalledOnce();
    expect(recognition.onend).toHaveBeenCalledOnce();
    expect(recognition.onstart).not.toHaveBeenCalled();
  });
  it('reports permission denial without leaving an active recording', async () => {
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(new Error('denied')) } });
    const recognition = new WhisperRecognition();
    recognition.onerror = vi.fn();
    recognition.onend = vi.fn();
    await recognition.start();
    expect(recognition.onerror).toHaveBeenCalledWith({ error: 'not-allowed' });
    expect(recognition.onend).toHaveBeenCalledOnce();
  });
});
