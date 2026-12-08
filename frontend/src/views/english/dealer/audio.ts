import { audioId, VOICE } from '../model/audio';
import recordingIndex from './audio-index.json';

const clips: Record<string, number[] | undefined> = recordingIndex.clips;
export const DEALER_AUDIO_FILE = '/assets/english-dealer-audio/' + VOICE + '/' + recordingIndex.pack;

let audioContext: AudioContext | undefined;
let activeSource: AudioBufferSourceNode | undefined;
let activeRequest: AbortController | undefined;

export function stopDealerVoice() {
  activeRequest?.abort();
  activeRequest = undefined;
  activeSource?.stop();
  activeSource = undefined;
}

export async function playDealerVoice(text: string): Promise<void> {
  stopDealerVoice();
  const clip = clips[audioId(text)];
  if (!clip) throw new Error('Dealer recording missing');
  const [start, length] = clip;
  const request = new AbortController();
  activeRequest = request;

  try {
    const AudioEngine = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioEngine) throw new Error('AudioContext unavailable');
    const context = audioContext ??= new AudioEngine();
    const resume = context.resume();
    const response = fetch(DEALER_AUDIO_FILE, {
      headers: { Range: 'bytes=' + start + '-' + (start + length - 1) },
      signal: request.signal,
    });
    const [, result] = await Promise.all([resume, response]);
    if (result.status !== 206) {
      await result.body?.cancel();
      throw new Error('Dealer recording byte range unavailable');
    }
    const bytes = await result.arrayBuffer();
    if (bytes.byteLength !== length) throw new Error('Incomplete dealer recording');
    if (request.signal.aborted) return;
    const buffer = await context.decodeAudioData(bytes);
    if (request.signal.aborted) return;

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = () => {
      if (activeSource === source) activeSource = undefined;
      source.disconnect();
    };
    activeSource = source;
    source.start();
  } catch (error) {
    if (!request.signal.aborted) throw error;
  } finally {
    if (activeRequest === request) activeRequest = undefined;
  }
}
