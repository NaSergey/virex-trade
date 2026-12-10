import type { SpeechResult } from './speech';

export function canUseWhisper() {
  return typeof window !== 'undefined' && Boolean(typeof navigator.mediaDevices?.getUserMedia === 'function'
    && window.MediaRecorder && window.AudioContext && window.OfflineAudioContext && window.Worker);
}

let worker: Worker | undefined;

async function decode(blob: Blob): Promise<Float32Array> {
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    const offline = new OfflineAudioContext(1, Math.ceil(audio.duration * 16000), 16000);
    const source = offline.createBufferSource();
    source.buffer = audio;
    source.connect(offline.destination);
    source.start();
    return (await offline.startRendering()).getChannelData(0);
  } finally {
    await context.close();
  }
}

// Same lifecycle as native recognition, but transcribes the whole recording.
export class WhisperRecognition {
  lang = 'en-US';
  continuous = true;
  interimResults = false;
  maxAlternatives = 1;
  onstart: (() => void) | null = null;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  onprogress: ((message: string) => void) | null = null;
  private recorder?: MediaRecorder;
  private stream?: MediaStream;
  private chunks: Blob[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  private cancelled = false;
  private processing = false;
  private finished = false;
  private releaseWorker?: () => void;

  async start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (this.cancelled) { stream.getTracks().forEach(track => track.stop()); return; }
      this.stream = stream;
      const recorder = new MediaRecorder(stream);
      this.recorder = recorder;
      recorder.ondataavailable = event => { if (event.data.size) this.chunks.push(event.data); };
      recorder.onstop = () => { void this.transcribe(); };
      recorder.onerror = () => this.fail('audio-capture');
      recorder.start();
      this.timer = setTimeout(() => this.stop(), 15000);
      this.onstart?.();
    } catch {
      if (!this.cancelled) this.fail('not-allowed');
    }
  }

  stop() {
    if (this.recorder?.state === 'recording') this.recorder.stop();
    else if (!this.processing && !this.finished) this.abort();
    clearTimeout(this.timer);
  }

  abort() {
    this.cancelled = true;
    if (this.recorder?.state === 'recording') this.recorder.stop();
    this.finish();
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    clearTimeout(this.timer);
    this.stream?.getTracks().forEach(track => track.stop());
    this.releaseWorker?.();
    this.onend?.();
  }

  private fail(error: string) {
    if (!this.cancelled && !this.finished) this.onerror?.({ error });
    this.finish();
  }

  private async transcribe() {
    if (this.cancelled || this.finished) return;
    this.processing = true;
    this.stream?.getTracks().forEach(track => track.stop());
    this.onprogress?.('Подготавливаю запись…');
    try {
      const audio = await decode(new Blob(this.chunks, { type: this.recorder?.mimeType }));
      if (this.cancelled || this.finished) return;
      if (audio.length < 1600 || !audio.some(sample => Math.abs(sample) > 0.008)) {
        this.fail('no-speech');
        return;
      }
      worker ??= new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
      const activeWorker = worker;
      const timeout = setTimeout(() => this.fail('model-error'), 600000);
      const onMessage = (event: MessageEvent<{ text?: string; error?: boolean; processing?: boolean; progress?: number }>) => {
        const data = event.data;
        if (data.error) this.fail('model-error');
        else if (data.text !== undefined) {
          this.completed = true;
          if (data.text) this.onresult?.({ results: [Object.assign([{ transcript: data.text }], { isFinal: true })] });
          else this.onerror?.({ error: 'no-speech' });
          this.finish();
        } else if (data.processing) this.onprogress?.('Whisper распознаёт речь…');
        else if (data.progress !== undefined) this.onprogress?.('Загрузка модели Whisper: ' + data.progress + '%');
      };
      const onWorkerError = () => this.fail('model-error');
      this.releaseWorker = () => {
        clearTimeout(timeout);
        activeWorker.removeEventListener('message', onMessage);
        activeWorker.removeEventListener('error', onWorkerError);
        // Terminate unfinished requests so a stale response cannot affect a new exercise.
        if (this.cancelled || !this.completed) { activeWorker.terminate(); worker = undefined; }
      };
      activeWorker.addEventListener('message', onMessage);
      activeWorker.addEventListener('error', onWorkerError);
      this.onprogress?.('Загружаю Whisper… (при первом запуске это может занять время)');
      activeWorker.postMessage(audio, [audio.buffer]);
    } catch {
      this.fail('model-error');
    }
  }

  private completed = false;
}
