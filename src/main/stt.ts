import type { Config } from './config';

export type SttResult = { text: string; language?: string; ms: number };

/** Groq (OpenAI-compatible) /audio/transcriptions */
export async function transcribe(audio: Buffer, cfg: Config): Promise<SttResult> {
  if (!cfg.sttKey) throw new Error('还没填 STT API Key（设置里填 Groq key）');
  if (!audio.length) throw new Error('没有录到音频');

  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(audio)], { type: 'audio/webm' }), 'speech.webm');
  form.append('model', cfg.sttModel);
  form.append('response_format', 'json');
  form.append('temperature', '0');
  if (cfg.language && cfg.language !== 'auto') form.append('language', cfg.language);

  const base = cfg.sttBaseUrl.replace(/\/+$/, '');
  const started = Date.now();
  const res = await fetch(`${base}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.sttKey}` },
    body: form,
  });
  const bodyText = await res.text();
  if (!res.ok) {
    throw new Error(`STT ${res.status}: ${bodyText.slice(0, 300)}`);
  }
  let json: any;
  try {
    json = JSON.parse(bodyText);
  } catch {
    throw new Error('STT 返回了非 JSON 内容');
  }
  return { text: String(json.text ?? '').trim(), language: json.language, ms: Date.now() - started };
}
