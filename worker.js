// Runs Whisper inside the phone's browser. Audio never leaves the device.
// Hindi entries use a Whisper model fine-tuned to write spoken Hindi as Hinglish (Roman letters).
// English entries use Whisper small.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6/dist/transformers.min.js';

env.allowLocalModels = false;   // models come from Hugging Face once, then from the phone's cache
env.useBrowserCache = true;

const MODELS = {
  hindi:   { id: 'Hirecentive-D3l/Whisper-Hindi2Hinglish-Swift-ONNX', language: 'en' },
  english: { id: 'onnx-community/whisper-small', language: 'english' },
};

let current = null;   // { key, pipe }
let loading = null;   // { key, promise }

async function load(key) {
  if (current && current.key === key) return current.pipe;
  if (loading && loading.key === key) return loading.promise;
  if (loading) { try { await loading.promise; } catch {} }
  if (current && current.key === key) return current.pipe;
  // free the other model first so two never sit in memory together
  if (current) { try { await current.pipe.dispose(); } catch {} current = null; }
  const promise = pipeline('automatic-speech-recognition', MODELS[key].id, {
    device: 'wasm',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    progress_callback: (p) => postMessage({ type: 'progress', key, p }),
  });
  loading = { key, promise };
  try {
    const pipe = await promise;
    current = { key, pipe };
    return pipe;
  } finally {
    if (loading && loading.promise === promise) loading = null;
  }
}

self.onmessage = async (e) => {
  const m = e.data;
  const key = MODELS[m.key] ? m.key : 'english';
  try {
    if (m.type === 'load') {
      await load(key);
      postMessage({ type: 'ready', key });
    } else if (m.type === 'run') {
      const asr = await load(key);
      postMessage({ type: 'ready', key });
      const out = await asr(m.audio, {
        language: MODELS[key].language,
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
      });
      const text = Array.isArray(out) ? out.map((o) => o.text).join(' ') : out.text;
      postMessage({ type: 'done', id: m.id, text: (text || '').trim() });
    }
  } catch (err) {
    postMessage({ type: 'error', id: m.id, key, msg: String((err && err.message) || err) });
  }
};
