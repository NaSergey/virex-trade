import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';

// Model weights are fetched once and cached in the browser. Audio stays local.
env.allowLocalModels = false;
let model: Promise<AutomaticSpeechRecognitionPipeline> | undefined;

self.onmessage = async (event: MessageEvent<Float32Array>) => {
  try {
    model ??= pipeline<'automatic-speech-recognition'>('automatic-speech-recognition', 'Xenova/whisper-base.en', {
      device: 'wasm',
      dtype: 'q8',
      progress_callback: progress => {
        if (progress.status === 'progress') self.postMessage({ progress: Math.round(progress.progress) });
      },
    });
    const transcribe = await model;
    self.postMessage({ processing: true });
    const output = await transcribe(event.data);
    const text = Array.isArray(output) ? output[0]?.text : output.text;
    self.postMessage({ text: text?.trim() ?? '' });
  } catch {
    model = undefined;
    self.postMessage({ error: true });
  }
};
