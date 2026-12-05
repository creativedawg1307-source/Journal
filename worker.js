// Runs Whisper (small, 8-bit) inside the phone's browser. Audio never leaves the device.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.6/dist/transformers.min.js';

env.allowLocalModels = false;   // model comes from Hugging Face once, then from the phone's cache
env.useBrowserCache = true;

const MODEL = 'onnx-community/whisper-small';
let asr = null;
let loading = null;

function load() {
  if (asr) return Promise.resolve(asr);
  if (!loading) {
    loading = pipeline('automatic-speech-recognition', MODEL, {
      device: 'wasm',
      dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
      progress_callback: (p) => postMessage({ type: 'progress', p }),
    }).then((p) => { asr = p; return p; })
      .catch((e) => { loading = null; throw e; });
  }
  return loading;
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'load') {
      await load();
      postMessage({ type: 'ready' });
    } else if (m.type === 'run') {
      await load();
      postMessage({ type: 'ready' });
      const out = await asr(m.audio, {
        language: m.lang,          // 'hindi' or 'english'
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
      });
      const text = Array.isArray(out) ? out.map((o) => o.text).join(' ') : out.text;
      postMessage({ type: 'done', id: m.id, text: (text || '').trim() });
    }
  } catch (err) {
    postMessage({ type: 'error', id: m.id, msg: String((err && err.message) || err) });
  }
};
