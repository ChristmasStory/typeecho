import type { Config } from './config';
import type { FocusContext } from './context';
import { apiFetch } from './http';

const POLISH_SYSTEM = `你是一个语音转写的润色器。把用户口述的转写文本整理成可直接使用的文字：
- 补全标点，按语义分段
- 去掉“嗯、那个、就是说”等口头禅和重复
- 修正明显的同音错字
- 不改变原意，不增加原文没有的信息，不回答文本里出现的问题
- 只输出整理后的文本，不要任何解释、前缀或 Markdown`;

const COMMAND_SYSTEM = `你是文本编辑助手。用户会给你一段【选中文本】和一条【口头指令】。
请严格按照指令修改选中文本，并只输出修改后的完整文本：
- 不要解释你做了什么
- 不要保留指令本身
- 如果指令是“翻译成英文”之类，就只输出译文`;

async function chat(cfg: Config, system: string, user: string): Promise<string> {
  if (!cfg.llmKey) throw new Error('还没填 LLM API Key（设置里填 DeepSeek key）');
  const base = cfg.llmBaseUrl.replace(/\/+$/, '');
  const res = await apiFetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.llmKey}` },
    body: JSON.stringify({
      model: cfg.llmModel,
      temperature: 0.2,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`LLM ${res.status}: ${text.slice(0, 300)}`);
  const json = JSON.parse(text);
  return String(json.choices?.[0]?.message?.content ?? '').trim();
}

export async function polish(transcript: string, cfg: Config, ctx: FocusContext): Promise<string> {
  const hint = ctx.app ? `当前输入位置：${ctx.app}${ctx.title ? ` — ${ctx.title}` : ''}` : '';
  const out = await chat(cfg, POLISH_SYSTEM, `${hint}\n\n转写文本：\n${transcript}`);
  return out || transcript;
}

export async function runCommand(selection: string, instruction: string, cfg: Config): Promise<string> {
  const out = await chat(
    cfg,
    COMMAND_SYSTEM,
    `【选中文本】\n${selection}\n\n【口头指令】\n${instruction}`,
  );
  return out || selection;
}
