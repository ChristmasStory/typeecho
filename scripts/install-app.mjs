import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'release/TypeEcho.app');
if (!fs.existsSync(src)) {
  console.error('还没有打包产物，请先运行 npm run package。');
  process.exit(1);
}

const candidates = [
  process.env.TYPECHO_INSTALL_DIR,
  '/Applications',
  path.join(os.homedir(), 'Applications'),
].filter(Boolean);

let targetDir = null;
for (const dir of candidates) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
  try {
    fs.accessSync(dir, fs.constants.W_OK);
    targetDir = dir;
    break;
  } catch {
    /* try next */
  }
}
if (!targetDir) {
  targetDir = path.join(os.homedir(), 'Applications');
  fs.mkdirSync(targetDir, { recursive: true });
}

const dest = path.join(targetDir, 'TypeEcho.app');
if (fs.existsSync(dest)) {
  fs.rmSync(dest, { recursive: true, force: true });
  console.log(`已移除旧版本：${dest}`);
}
execFileSync('ditto', [src, dest], { stdio: 'inherit' });
console.log(`已安装到：${dest}`);
console.log(`启动：open "${dest}"`);
