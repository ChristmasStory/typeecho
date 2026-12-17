import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { clipboard } from 'electron';

const exec = promisify(execFile);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Types text into the frontmost app by putting it on the clipboard and sending ⌘V,
 * then restores the previous clipboard text. Falls back to clipboard-only.
 */
export async function insertText(text: string): Promise<{ ok: boolean; method: 'paste' | 'clipboard' }> {
  if (!text.trim()) return { ok: true, method: 'clipboard' };
  const prev = await clipboard.readText();
  await clipboard.writeText(text);
  try {
    await exec('osascript', ['-e', 'tell application "System Events" to keystroke "v" using command down'], {
      timeout: 2000,
    });
    await sleep(350);
    await clipboard.writeText(prev);
    return { ok: true, method: 'paste' };
  } catch {
    // Leave the text on the clipboard so the user can still paste manually.
    return { ok: false, method: 'clipboard' };
  }
}
