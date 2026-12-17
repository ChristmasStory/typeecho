import { app, safeStorage } from 'electron';
import path from 'node:path';
import fs from 'node:fs';

export type Config = {
  sttBaseUrl: string;
  sttModel: string;
  sttKey: string;
  llmBaseUrl: string;
  llmModel: string;
  llmKey: string;
  language: string;
  polish: boolean;
  commandMode: boolean;
  toggleHotkey: string;
  pttEnabled: boolean;
  pttKey: string;
  pttMode: 'toggle' | 'hold';
  launchAtLogin: boolean;
  maxHistory: number;
};

type Stored = Omit<Config, 'sttKey' | 'llmKey'> & { sttKeyEnc?: string; llmKeyEnc?: string };

const DEFAULTS: Config = {
  sttBaseUrl: 'https://api.groq.com/openai/v1',
  sttModel: 'whisper-large-v3-turbo',
  sttKey: '',
  llmBaseUrl: 'https://api.deepseek.com',
  llmModel: 'deepseek-chat',
  llmKey: '',
  language: 'zh',
  polish: true,
  commandMode: true,
  toggleHotkey: 'CommandOrControl+Shift+Space',
  pttEnabled: true,
  pttKey: 'AltRight',
  pttMode: 'toggle',
  launchAtLogin: false,
  maxHistory: 200,
};

let configPath = '';
let config: Config = { ...DEFAULTS };

function enc(v: string): string | undefined {
  if (!v) return undefined;
  try {
    if (safeStorage.isEncryptionAvailable()) return 'enc:' + safeStorage.encryptString(v).toString('base64');
  } catch {
    /* fall through to plain */
  }
  return 'plain:' + Buffer.from(v, 'utf8').toString('base64');
}

function dec(v?: string): string {
  if (!v) return '';
  try {
    const idx = v.indexOf(':');
    const kind = v.slice(0, idx);
    const body = v.slice(idx + 1);
    if (kind === 'enc') return safeStorage.decryptString(Buffer.from(body, 'base64'));
    if (kind === 'plain') return Buffer.from(body, 'base64').toString('utf8');
  } catch {
    /* keychain mismatch, ignore */
  }
  return '';
}

export function initConfig(): Config {
  configPath = path.join(app.getPath('userData'), 'config.json');
  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<Stored>;
    const { sttKeyEnc, llmKeyEnc, ...rest } = raw;
    config = { ...DEFAULTS, ...(rest as Omit<Config, 'sttKey' | 'llmKey'>), sttKey: dec(sttKeyEnc), llmKey: dec(llmKeyEnc) };
  } catch {
    config = { ...DEFAULTS };
  }
  return config;
}

export function getConfig(): Config {
  return { ...config };
}

export function saveConfig(patch: Partial<Config>): Config {
  config = { ...config, ...patch };
  const { sttKey, llmKey, ...rest } = config;
  const out: Stored = { ...rest, sttKeyEnc: enc(sttKey), llmKeyEnc: enc(llmKey) };
  try {
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(configPath, JSON.stringify(out, null, 2));
  } catch {
    /* ignore disk errors */
  }
  return getConfig();
}

export const configFile = () => configPath;
