import { globalShortcut } from 'electron';

type Handlers = { onPress: () => void; onRelease: () => void };

let uio: any = null;
let listenersBound = false;
let current: { code: number; handlers: Handlers } | null = null;
let keyDown = false;

function loadUiohook() {
  if (uio) return uio;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    uio = require('uiohook-napi');
    return uio;
  } catch {
    return null;
  }
}

/**
 * Listen for a single key (default Right Option). Requires Input Monitoring permission.
 * Repeated keydown events from holding the key are ignored; callers decide whether
 * press/release means hold-to-talk or press-to-toggle.
 */
export function startPtt(keyName: string, handlers: Handlers): boolean {
  const lib = loadUiohook();
  if (!lib) return false;
  const { uIOhook, UiohookKey } = lib;
  const code = (UiohookKey as Record<string, number>)[keyName];
  if (typeof code !== 'number') return false;

  current = { code, handlers };
  keyDown = false;

  if (!listenersBound) {
    uIOhook.on('keydown', (e: any) => {
      if (!current || e.keycode !== current.code) return;
      if (keyDown) return;
      keyDown = true;
      current.handlers.onPress();
    });
    uIOhook.on('keyup', (e: any) => {
      if (!current || e.keycode !== current.code) return;
      keyDown = false;
      current.handlers.onRelease();
    });
    listenersBound = true;
  }

  try {
    uIOhook.start();
  } catch {
    return false;
  }
  return true;
}

export function stopPtt() {
  current = null;
  keyDown = false;
  if (!uio || !listenersBound) return;
  try {
    uio.uIOhook.stop();
  } catch {
    /* ignore */
  }
}

/** Toggle shortcut (press once to start, again to stop). */
export function registerToggle(accelerator: string, handlers: Handlers): boolean {
  try {
    globalShortcut.unregisterAll();
    return globalShortcut.register(accelerator, handlers.onPress);
  } catch {
    return false;
  }
}

export const PTT_KEYS = [
  'AltRight',
  'ControlRight',
  'ShiftRight',
  'AltLeft',
  'F13',
  'F14',
  'F15',
  'F18',
  'F19',
  'Backquote',
];
