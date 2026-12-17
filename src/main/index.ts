import {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  nativeImage,
  globalShortcut,
  systemPreferences,
  Notification,
  screen,
} from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { initConfig, getConfig, saveConfig, type Config } from './config';
import { captureContext, readSelection } from './context';
import { insertText } from './insert';
import { transcribe } from './stt';
import { polish, runCommand } from './llm';
import { initHistory, addHistory, listHistory, clearHistory } from './history';
import { registerToggle, startPtt, stopPtt } from './hotkeys';
import {
  accessibilityGranted,
  ensureAccessibility,
  ensureMicPermission,
  inputMonitoringStatus,
  micStatus,
  openPrivacyPane,
  requestAllPermissions,
} from './permissions';

type State = 'idle' | 'recording' | 'busy';

let state: State = 'idle';
let tray: Tray | null = null;
let settingsWin: BrowserWindow | null = null;
let recorderWin: BrowserWindow | null = null;
let overlayWin: BrowserWindow | null = null;

let recorderReady: Promise<void> | null = null;
let resolveRecorderReady: (() => void) | null = null;
let pendingAudio: ((buf: Buffer) => void) | null = null;
let failAudio: ((err: Error) => void) | null = null;
let recStartedAt = 0;
let overlayTimer: NodeJS.Timeout | null = null;
let lastText = '';
let trayMenu: Menu | null = null;

const preloadPath = () => path.join(__dirname, '../preload/index.js');
const rendererPath = (name: string) => path.join(__dirname, `../renderer/${name}.html`);

const toggleAccel = () => getConfig().toggleHotkey || 'CommandOrControl+Shift+Space';

/* ------------------------------------------------------------------ */
/* windows                                                             */
/* ------------------------------------------------------------------ */

function createTray() {
  const iconPath = path.join(app.getAppPath(), 'assets', 'trayTemplate.png');
  let img = nativeImage.createEmpty();
  if (fs.existsSync(iconPath)) {
    img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty()) img.setTemplateImage(true);
  }
  const safeImg = img.isEmpty()
    ? nativeImage.createFromDataURL(
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      )
    : img;
  tray = new Tray(safeImg);
  if (img.isEmpty()) tray.setTitle('🎙');
  tray.setToolTip('TypeEcho — 听写');
  const showMenu = () => {
    refreshTray();
    tray?.popUpContextMenu(trayMenu ?? undefined);
  };
  tray.on('click', showMenu);
  tray.on('right-click', showMenu);
  refreshTray();
}

function refreshTray() {
  if (!tray) return;
  const status =
    state === 'recording' ? '● 录音中…' : state === 'busy' ? '◌ 处理中…' : '○ 待命';
  trayMenu = Menu.buildFromTemplate([
      { label: status, enabled: false },
      { type: 'separator' },
      { label: state === 'recording' ? '停止并转写' : '开始听写', click: () => toggle() },
      { label: '打开设置…', click: () => openSettings() },
      { type: 'separator' },
      { label: '退出 TypeEcho', click: () => app.quit() },
    ]);
  tray.setToolTip(`TypeEcho — ${status}`);
}

function createRecorder() {
  if (recorderWin) return;
  recorderReady = new Promise<void>((resolve) => {
    resolveRecorderReady = resolve;
  });
  recorderWin = new BrowserWindow({
    show: false,
    width: 480,
    height: 240,
    webPreferences: {
      preload: preloadPath(),
      backgroundThrottling: false,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  recorderWin.loadFile(rendererPath('recorder'));
}

function createOverlay() {
  if (overlayWin) return;
  const { workArea } = screen.getPrimaryDisplay();
  const w = 420;
  const h = 104;
  overlayWin = new BrowserWindow({
    width: w,
    height: h,
    x: Math.round(workArea.x + (workArea.width - w) / 2),
    y: workArea.y + workArea.height - h - 60,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    show: false,
    webPreferences: {
      preload: preloadPath(),
      backgroundThrottling: false,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  overlayWin.setIgnoreMouseEvents(true, { forward: true });
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWin.loadFile(rendererPath('overlay'));
}

function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.show();
    settingsWin.focus();
    return;
  }
  settingsWin = new BrowserWindow({
    width: 760,
    height: 680,
    title: 'TypeEcho 设置',
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  settingsWin.loadFile(rendererPath('settings'));
  settingsWin.on('closed', () => {
    settingsWin = null;
  });
}

/* ------------------------------------------------------------------ */
/* overlay                                                             */
/* ------------------------------------------------------------------ */

function overlay(kind: 'listening' | 'working' | 'done' | 'error', text = '', sticky = false) {
  if (!overlayWin) return;
  if (overlayTimer) {
    clearTimeout(overlayTimer);
    overlayTimer = null;
  }
  overlayWin.webContents.send('overlay:state', { kind, text });
  if (!overlayWin.isVisible()) overlayWin.showInactive();
  if (!sticky) {
    overlayTimer = setTimeout(() => {
      overlayWin?.hide();
      overlayTimer = null;
    }, kind === 'done' ? 2600 : 2200);
  }
}

function hideOverlay() {
  overlayWin?.hide();
}

function notify(body: string, title = 'TypeEcho') {
  try {
    new Notification({ title, body }).show();
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* recording pipeline                                                  */
/* ------------------------------------------------------------------ */

function toggle() {
  if (state === 'idle') void startRecording();
  else if (state === 'recording') void finishRecording();
}

async function startRecording() {
  if (state !== 'idle') return;
  const cfg = getConfig();
  if (!cfg.sttKey) {
    notify('还没填 STT Key。已在设置里填好 Groq API Key 吗？');
    openSettings();
    return;
  }
  if (!(await ensureMicPermission())) {
    notify('没有麦克风权限，请在 系统设置 → 隐私与安全性 → 麦克风 里允许。');
    return;
  }
  if (!ensureAccessibility()) {
    notify('请把 TypeEcho 加到 辅助功能，才能自动粘贴。设置好后重试。');
  }
  state = 'recording';
  recStartedAt = Date.now();
  overlay('listening', '正在听…', true);
  refreshTray();

  createRecorder();
  try {
    await recorderReady;
    recorderWin?.webContents.send('rec:start');
  } catch (e) {
    fail(String(e));
  }
}

async function finishRecording() {
  if (state !== 'recording') return;
  state = 'busy';
  refreshTray();
  overlay('working', '转写中…', true);

  let audio: Buffer;
  try {
    audio = await collectAudio();
  } catch (e) {
    fail(String((e as Error)?.message ?? e));
    return;
  }

  const durationMs = Date.now() - recStartedAt;
  if (durationMs < 350 || audio.length < 1200) {
    state = 'idle';
    hideOverlay();
    refreshTray();
    notify('太短了，再说一次试试。');
    return;
  }

  const cfg = getConfig();
  try {
    const ctx = await captureContext();
    const selection = cfg.commandMode ? await readSelection() : '';

    const stt = await transcribe(audio, cfg);
    if (!stt.text) throw new Error('没有识别到语音内容');

    let out = stt.text;
    let mode: 'dictation' | 'command' = 'dictation';
    if (selection && cfg.commandMode) {
      mode = 'command';
      out = await runCommand(selection, stt.text, cfg);
    } else if (cfg.polish) {
      out = await polish(stt.text, cfg, ctx);
    }

    const ins = await insertText(out);
    lastText = out;
    addHistory({
      text: out,
      raw: stt.text,
      app: ctx.app,
      title: ctx.title,
      ms: Date.now() - recStartedAt,
      mode,
      inserted: ins.ok,
    });
    overlay('done', out || '（空）');
    if (!ins.ok) notify('已复制到剪贴板，按 ⌘V 粘贴。');
    settingsWin?.webContents.send('history:changed');
  } catch (e) {
    fail(String((e as Error)?.message ?? e));
  } finally {
    state = 'idle';
    refreshTray();
  }
}

function collectAudio(): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingAudio = null;
      failAudio = null;
      reject(new Error('没有收到录音数据'));
    }, 8000);
    pendingAudio = (buf) => {
      clearTimeout(timer);
      pendingAudio = null;
      failAudio = null;
      resolve(buf);
    };
    failAudio = (err) => {
      clearTimeout(timer);
      pendingAudio = null;
      failAudio = null;
      reject(err);
    };
    recorderWin?.webContents.send('rec:stop');
  });
}

function fail(message: string) {
  state = 'idle';
  refreshTray();
  overlay('error', message);
  notify(message);
}

/* ------------------------------------------------------------------ */
/* config application                                                  */
/* ------------------------------------------------------------------ */

function applyConfig(cfg: Config) {
  globalShortcut.unregisterAll();
  const ok = registerToggle(cfg.toggleHotkey, { onPress: () => toggle(), onRelease: () => {} });
  if (!ok) notify(`快捷键 ${cfg.toggleHotkey} 注册失败，可能被占用了。`);

  stopPtt();
  if (cfg.pttEnabled) {
    const holdMode = cfg.pttMode === 'hold';
    const started = startPtt(cfg.pttKey, {
      onPress: () => {
        if (holdMode) {
          if (state === 'idle') void startRecording();
        } else {
          // Toggle mode: press once to start listening, press again to stop and transcribe.
          toggle();
        }
      },
      onRelease: () => {
        if (holdMode && state === 'recording') void finishRecording();
      },
    });
    if (!started) {
      notify(
        `「${cfg.pttKey} 触发听写」没启用：需要「输入监控」权限。可先用 ${cfg.toggleHotkey}。`,
      );
    }
  }

  try {
    app.setLoginItemSettings({ openAtLogin: cfg.launchAtLogin });
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* ipc                                                                 */
/* ------------------------------------------------------------------ */

function registerIpc() {
  ipcMain.on('rec:ready', () => resolveRecorderReady?.());
  ipcMain.on('rec:data', (_e, ab: ArrayBuffer) => {
    try {
      pendingAudio?.(Buffer.from(ab));
    } catch (e) {
      failAudio?.(new Error(String(e)));
    }
  });
  ipcMain.on('rec:error', (_e, msg: string) => failAudio?.(new Error(msg)));

  ipcMain.handle('config:get', () => getConfig());
  ipcMain.handle('config:set', (_e, patch: Partial<Config>) => {
    const cfg = saveConfig(patch);
    applyConfig(cfg);
    return cfg;
  });
  ipcMain.handle('history:list', () => listHistory());
  ipcMain.handle('history:clear', () => {
    clearHistory();
    return true;
  });
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    configPath: app.getPath('userData'),
    accessibility: accessibilityGranted(),
    mic: micStatus(),
    inputMonitoring: inputMonitoringStatus(),
    pttAvailable: true,
    lastText,
  }));
  ipcMain.handle('permissions:request', async () => {
    await requestAllPermissions();
    return {
      accessibility: accessibilityGranted(),
      mic: micStatus(),
      inputMonitoring: inputMonitoringStatus(),
    };
  });
  ipcMain.on('permissions:open', (_e, kind: string) => openPrivacyPane(kind));
  ipcMain.on('app:quit', () => app.quit());
  ipcMain.on('settings:open', () => openSettings());
}

/* ------------------------------------------------------------------ */
/* lifecycle                                                           */
/* ------------------------------------------------------------------ */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => openSettings());

  app.whenReady().then(() => {
    if (process.platform === 'darwin') {
      (app as any).dock?.hide();
      (app as any).setActivationPolicy?.('accessory');
    }
    // Allow microphone access from our own windows (file:// origin).
    const { session } = require('electron') as typeof import('electron');
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
      cb(permission === 'media');
    });
    // 先创建菜单栏图标，再读取配置：配置里的 API Key 需要解密，
    // 首次用新签名启动时系统可能弹出钥匙串授权框，不能让它挡住菜单栏图标。
    createTray();
    initConfig();
    initHistory(getConfig().maxHistory, app.getPath('userData'));
    registerIpc();
    createRecorder();
    createOverlay();
    applyConfig(getConfig());
    const missingPermissions =
      process.platform === 'darwin' &&
      (micStatus() !== 'granted' || !accessibilityGranted() || inputMonitoringStatus() === false);
    if (process.argv.includes('--settings') || !getConfig().sttKey || missingPermissions) openSettings();

    // 首次启动自动弹出系统授权申请（之后也可以在设置页里重新申请）。
    let permissionFlag = '';
    try {
      permissionFlag = path.join(app.getPath('userData'), '.permissions-requested');
      if (!fs.existsSync(permissionFlag)) {
        fs.writeFileSync(permissionFlag, '1');
        setTimeout(() => void requestAllPermissions(), 800);
      }
    } catch {
      /* ignore */
    }

    if (process.env.TYPECHO_DEBUG) {
      (globalThis as any).__te = {
        config: () => {
          const c = getConfig();
          return { ...c, sttKey: `len:${c.sttKey.length}`, llmKey: `len:${c.llmKey.length}` };
        },
        sttFile: async (file: string) => {
          const buf = fs.readFileSync(file);
          const ext = path.extname(file).slice(1).toLowerCase();
          const mime = ext === 'wav' ? 'audio/wav' : ext === 'mp3' ? 'audio/mpeg' : 'audio/webm';
          return transcribe(buf, getConfig(), { filename: path.basename(file), mime });
        },
        polish: (text: string) => polish(text, getConfig(), { app: 'Test', title: '' }),
        accessibility: () =>
          process.platform === 'darwin' ? systemPreferences.isTrustedAccessibilityClient(false) : true,
        mic: () => (process.platform === 'darwin' ? systemPreferences.getMediaAccessStatus('microphone') : 'granted'),
        insert: (text: string) => insertText(text),
        command: (sel: string, ins: string) => runCommand(sel, ins, getConfig()),
      };
    }
  });

  // Menu-bar app: keep running with no windows open.
  app.on('window-all-closed', () => {
    /* no-op */
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    stopPtt();
  });
}
