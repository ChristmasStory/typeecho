import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const electronApp = path.join(root, 'node_modules/electron/dist/Electron.app');
const releaseDir = path.join(root, 'release');
const appPath = path.join(releaseDir, 'TypeEcho.app');
const resourcesPath = path.join(appPath, 'Contents/Resources');
const appResourcesPath = path.join(resourcesPath, 'app');

const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });

if (!fs.existsSync(path.join(root, 'dist/main/index.js'))) {
  console.error('还没有构建产物，请先运行 npm run build。');
  process.exit(1);
}
if (!fs.existsSync(electronApp)) {
  console.error('没有找到 Electron 运行时，请先运行 npm install。');
  process.exit(1);
}

// 1. 以 Electron 运行时为骨架，生成独立的 TypeEcho.app
fs.rmSync(releaseDir, { recursive: true, force: true });
fs.mkdirSync(releaseDir, { recursive: true });
run('ditto', [electronApp, appPath]);
fs.rmSync(path.join(resourcesPath, 'default_app.asar'), { force: true });

// 2. 放入应用代码和运行期依赖（Electron 会自动加载 Resources/app）
fs.mkdirSync(appResourcesPath, { recursive: true });
fs.copyFileSync(path.join(root, 'package.json'), path.join(appResourcesPath, 'package.json'));
for (const item of ['dist', 'assets']) {
  run('ditto', [path.join(root, item), path.join(appResourcesPath, item)]);
}
const runtimeModules = ['uiohook-napi', 'node-gyp-build', 'koffi', '@koromix'];
fs.mkdirSync(path.join(appResourcesPath, 'node_modules'), { recursive: true });
for (const name of runtimeModules) {
  const src = path.join(root, 'node_modules', name);
  if (!fs.existsSync(src)) {
    console.warn(`跳过不存在的运行期依赖：${name}`);
    continue;
  }
  run('ditto', [src, path.join(appResourcesPath, 'node_modules', name)]);
}

// 3. 修改 Info.plist：应用名、Bundle ID、菜单栏模式（不显示 Dock 图标）、权限说明
const plist = path.join(appPath, 'Contents/Info.plist');
function setPlist(key, type, value) {
  let exists = true;
  try {
    execFileSync('plutil', ['-extract', key, 'raw', '-o', '-', plist], { stdio: 'pipe' });
  } catch {
    exists = false;
  }
  run('plutil', [
    exists ? '-replace' : '-insert',
    key,
    `-${type}`,
    value,
    plist,
  ]);
}
setPlist('CFBundleIdentifier', 'string', 'com.typeecho.dictation');
setPlist('CFBundleName', 'string', 'TypeEcho');
setPlist('CFBundleDisplayName', 'string', 'TypeEcho');
setPlist('CFBundleShortVersionString', 'string', pkg.version);
setPlist('CFBundleVersion', 'string', pkg.version);
setPlist('LSUIElement', 'bool', 'true');
setPlist('LSApplicationCategoryType', 'string', 'public.app-category.productivity');
setPlist('NSMicrophoneUsageDescription', 'string', 'TypeEcho 需要访问麦克风来录制你的语音。');
setPlist(
  'NSAppleEventsUsageDescription',
  'string',
  'TypeEcho 需要通过 System Events 发送粘贴快捷键，把听写结果插入当前输入框。',
);

// 4. 重新做 ad-hoc 签名（本机自用，不需要 Apple 开发者账号）
run('codesign', ['--force', '--deep', '--sign', '-', appPath]);
run('codesign', ['--verify', '--deep', '--strict', appPath]);

console.log(`\n已生成：${appPath}`);
console.log(`安装：npm run install:app（或把 TypeEcho.app 拖进「应用程序」）`);
