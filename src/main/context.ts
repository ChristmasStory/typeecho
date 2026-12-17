import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { clipboard } from 'electron';

const exec = promisify(execFile);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type FocusContext = { app: string; title: string };

/** Frontmost app + window title, via System Events (needs Accessibility). */
export async function captureContext(): Promise<FocusContext> {
  const script = [
    'tell application "System Events"',
    '  set p to first application process whose frontmost is true',
    '  set n to name of p',
    '  set t to ""',
    '  try',
    '    set t to name of front window of p',
    '  end try',
    '  return n & "\\n" & t',
    'end tell',
  ].join('\n');
  try {
    const { stdout } = await exec('osascript', ['-e', script], { timeout: 1500 });
    const lines = stdout.trim().split('\n');
    return { app: (lines[0] || '').trim(), title: (lines[1] || '').trim() };
  } catch {
    return { app: '', title: '' };
  }
}

/**
 * Selected text in the frontmost app. Uses ⌘C and restores the previous text clipboard.
 * Only called in command mode.
 */
export async function readSelection(): Promise<string> {
  const prev = await clipboard.readText();
  try {
    await exec('osascript', ['-e', 'tell application "System Events" to keystroke "c" using command down'], {
      timeout: 1500,
    });
    await sleep(120);
    const sel = await clipboard.readText();
    await clipboard.writeText(prev);
    return sel && sel !== prev ? sel : '';
  } catch {
    await clipboard.writeText(prev);
    return '';
  }
}
