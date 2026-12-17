import { systemPreferences, shell } from 'electron';

type CoreGraphicsAccess = {
  preflight: () => boolean;
  request: () => boolean;
};

let cg: CoreGraphicsAccess | null | undefined;

/** 通过 koffi 调用 CoreGraphics 的「监听输入」权限 API（Electron 没有暴露）。 */
function loadCoreGraphics(): CoreGraphicsAccess | null {
  if (cg !== undefined) return cg;
  cg = null;
  if (process.platform !== 'darwin') return cg;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const koffi = require('koffi');
    const lib = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics');
    const preflight = lib.func('bool CGPreflightListenEventAccess()');
    const request = lib.func('bool CGRequestListenEventAccess()');
    cg = {
      preflight: () => Boolean(preflight()),
      request: () => Boolean(request()),
    };
  } catch {
    cg = null;
  }
  return cg;
}

export function micStatus(): string {
  if (process.platform !== 'darwin') return 'granted';
  try {
    return systemPreferences.getMediaAccessStatus('microphone');
  } catch {
    return 'unknown';
  }
}

export async function ensureMicPermission(): Promise<boolean> {
  if (process.platform !== 'darwin') return true;
  try {
    const status = micStatus();
    if (status === 'granted') return true;
    if (status === 'denied' || status === 'restricted') return false;
    return await systemPreferences.askForMediaAccess('microphone');
  } catch {
    return true;
  }
}

export function accessibilityGranted(): boolean {
  if (process.platform !== 'darwin') return true;
  try {
    return systemPreferences.isTrustedAccessibilityClient(false);
  } catch {
    return true;
  }
}

export function ensureAccessibility(): boolean {
  if (process.platform !== 'darwin') return true;
  try {
    if (systemPreferences.isTrustedAccessibilityClient(false)) return true;
    systemPreferences.isTrustedAccessibilityClient(true);
    return false;
  } catch {
    return true;
  }
}

/** null 表示当前环境无法检测（例如找不到 koffi）。 */
export function inputMonitoringStatus(): boolean | null {
  const lib = loadCoreGraphics();
  if (!lib) return null;
  try {
    return lib.preflight();
  } catch {
    return null;
  }
}

export function requestInputMonitoring(): boolean | null {
  const lib = loadCoreGraphics();
  if (!lib) return null;
  try {
    if (lib.preflight()) return true;
    lib.request();
    return lib.preflight();
  } catch {
    return null;
  }
}

/** 首次启动/设置页按钮：把缺失的系统权限申请逐项弹出来。 */
export async function requestAllPermissions(): Promise<void> {
  if (process.platform !== 'darwin') return;
  await ensureMicPermission();
  if (!accessibilityGranted()) {
    systemPreferences.isTrustedAccessibilityClient(true);
  }
  if (inputMonitoringStatus() === false) {
    requestInputMonitoring();
  }
}

export function openPrivacyPane(kind: string): void {
  if (process.platform !== 'darwin') return;
  const panes: Record<string, string> = {
    microphone: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone',
    accessibility: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
    'input-monitoring': 'x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent',
  };
  const url = panes[kind];
  if (!url) return;
  void shell.openExternal(url).catch(() => {});
}
