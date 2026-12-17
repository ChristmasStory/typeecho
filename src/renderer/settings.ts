const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const PTT_KEYS = [
  ['AltRight', '右 Option (⌥)'],
  ['ControlRight', '右 Control (⌃)'],
  ['ShiftRight', '右 Shift (⇧)'],
  ['AltLeft', '左 Option'],
  ['F13', 'F13'],
  ['F14', 'F14'],
  ['F15', 'F15'],
  ['F18', 'F18'],
  ['F19', 'F19'],
  ['Backquote', '反引号 `'],
];

type Config = {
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
};

type Info = {
  version: string;
  configPath: string;
  accessibility: boolean;
  mic: string;
  inputMonitoring: boolean | null;
};

type Item = { id: string; ts: number; text: string; raw: string; app: string; mode: string; ms: number };

function setStatus(info: Info) {
  const el = $('status');
  const micOk = info.mic === 'granted';
  const inputOk = info.inputMonitoring === true;
  const inputText =
    info.inputMonitoring === null ? '未知' : inputOk ? '已授权' : '未授权';
  el.innerHTML = `
    <span class="pill">麦克风 <b class="${micOk ? 'ok' : 'bad'}">${micOk ? '已授权' : info.mic}</b></span>
    <span class="pill">辅助功能 <b class="${info.accessibility ? 'ok' : 'bad'}">${info.accessibility ? '已授权' : '未授权'}</b></span>
    <span class="pill">输入监控 <b class="${inputOk ? 'ok' : 'bad'}">${inputText}</b></span>
    <span class="pill">v${info.version}</span>
  `;
}

function fillPttKeys(current: string) {
  const sel = $<HTMLSelectElement>('pttKey');
  sel.innerHTML = '';
  const list = PTT_KEYS.slice();
  if (!list.some(([k]) => k === current)) list.unshift([current, current]);
  for (const [value, label] of list) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    sel.appendChild(opt);
  }
  sel.value = current;
}

function formatTime(ts: number) {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function loadHistory() {
  const items = (await window.api.invoke('history:list')) as Item[];
  const box = $('hist');
  if (!items.length) {
    box.innerHTML = '<div class="empty">还没有记录</div>';
    return;
  }
  box.innerHTML = '';
  for (const it of items.slice(0, 50)) {
    const div = document.createElement('div');
    div.className = 'item';
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = `${formatTime(it.ts)} · ${it.app || '未知应用'} · ${it.mode === 'command' ? '指令' : '听写'} · ${(it.ms / 1000).toFixed(1)}s`;
    const txt = document.createElement('div');
    txt.className = 'txt';
    txt.textContent = it.text;
    div.append(meta, txt);
    box.appendChild(div);
  }
}

async function load() {
  const cfg = (await window.api.invoke('config:get')) as Config;
  $<HTMLInputElement>('sttBaseUrl').value = cfg.sttBaseUrl;
  $<HTMLInputElement>('sttModel').value = cfg.sttModel;
  $<HTMLInputElement>('sttKey').value = cfg.sttKey;
  $<HTMLInputElement>('llmBaseUrl').value = cfg.llmBaseUrl;
  $<HTMLInputElement>('llmModel').value = cfg.llmModel;
  $<HTMLInputElement>('llmKey').value = cfg.llmKey;
  $<HTMLSelectElement>('language').value = cfg.language;
  $<HTMLInputElement>('polish').checked = cfg.polish;
  $<HTMLInputElement>('commandMode').checked = cfg.commandMode;
  $<HTMLInputElement>('toggleHotkey').value = cfg.toggleHotkey;
  $<HTMLInputElement>('pttEnabled').checked = cfg.pttEnabled;
  $<HTMLSelectElement>('pttMode').value = cfg.pttMode;
  $<HTMLInputElement>('launchAtLogin').checked = cfg.launchAtLogin;
  fillPttKeys(cfg.pttKey);

  const info = (await window.api.invoke('app:info')) as Info;
  setStatus(info);
  await loadHistory();
}

function collect(): Partial<Config> {
  return {
    sttBaseUrl: $<HTMLInputElement>('sttBaseUrl').value.trim(),
    sttModel: $<HTMLInputElement>('sttModel').value.trim(),
    sttKey: $<HTMLInputElement>('sttKey').value.trim(),
    llmBaseUrl: $<HTMLInputElement>('llmBaseUrl').value.trim(),
    llmModel: $<HTMLInputElement>('llmModel').value.trim(),
    llmKey: $<HTMLInputElement>('llmKey').value.trim(),
    language: $<HTMLSelectElement>('language').value,
    polish: $<HTMLInputElement>('polish').checked,
    commandMode: $<HTMLInputElement>('commandMode').checked,
    toggleHotkey: $<HTMLInputElement>('toggleHotkey').value.trim() || 'CommandOrControl+Shift+Space',
    pttEnabled: $<HTMLInputElement>('pttEnabled').checked,
    pttKey: $<HTMLSelectElement>('pttKey').value,
    pttMode: $<HTMLSelectElement>('pttMode').value as Config['pttMode'],
    launchAtLogin: $<HTMLInputElement>('launchAtLogin').checked,
  };
}

async function save() {
  await window.api.invoke('config:set', collect());
  const toast = $<HTMLSpanElement>('toast');
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 1400);
  const info = (await window.api.invoke('app:info')) as Info;
  setStatus(info);
}

async function requestPerms() {
  const btn = $<HTMLButtonElement>('requestPerms');
  btn.disabled = true;
  try {
    await window.api.invoke('permissions:request');
  } finally {
    btn.disabled = false;
  }
  const info = (await window.api.invoke('app:info')) as Info;
  setStatus(info);
}

$('requestPerms').addEventListener('click', () => void requestPerms());
for (const btn of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-pane]'))) {
  btn.addEventListener('click', () => window.api.send('permissions:open', btn.dataset.pane));
}
$('save').addEventListener('click', () => void save());
$('clear').addEventListener('click', async () => {
  await window.api.invoke('history:clear');
  await loadHistory();
});
$('quit').addEventListener('click', () => window.api.send('app:quit'));
window.api.on('history:changed', () => void loadHistory());

void load();
