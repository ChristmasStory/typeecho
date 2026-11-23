import type { Config } from './config';
import { apiFetch, buildMultipart } from './http';

export type SttResult = { text: string; language?: string; ms: number };

/** Groq / SiliconFlow / any OpenAI-compatible /audio/transcriptions */
export async function transcribe(
  audio: Buffer,
  cfg: Config,
  opts: { filename?: string; mime?: string } = {},
): Promise<SttResult> {
  if (!cfg.sttKey) throw new Error('还没填 STT API Key（设置里填 Groq / SiliconFlow key）');
  if (!audio.length) throw new Error('没有录到音频');

  const fields: Array<{ name: string; value?: string; file?: { name: string; type: string; data: Buffer } }> = [
    {
      name: 'file',
      file: {
        name: opts.filename ?? 'speech.webm',
        type: opts.mime ?? 'audio/webm',
        data: audio,
      },
    },
    { name: 'model', value: cfg.sttModel },
    { name: 'response_format', value: 'json' },
    { name: 'temperature', value: '0' },
  ];
  if (cfg.language && cfg.language !== 'auto') fields.push({ name: 'language', value: cfg.language });

  const { body, contentType } = buildMultipart(fields);
  const base = cfg.sttBaseUrl.replace(/\/+$/, '');
  const started = Date.now();
  const res = await apiFetch(`${base}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.sttKey}`, 'Content-Type': contentType },
    body,
  });
  const bodyText = await res.text();
  if (!res.ok) throw new Error(`STT ${res.status}: ${bodyText.slice(0, 300)}`);
  let json: any;
  try {
    json = JSON.parse(bodyText);
  } catch {
    throw new Error('STT 返回了非 JSON 内容');
  }
  return { text: String(json.text ?? '').trim(), language: json.language, ms: Date.now() - started };
}
