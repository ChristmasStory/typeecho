# TypeEcho

macOS 菜单栏语音听写 —— 按一下开始持续收音，再按一下结束，自动转写、润色，并粘贴到当前光标位置（也支持按住说话）。
按 Typeless 的产品形态自己实现的一套，用**你自己的** STT / LLM key。

```
按下热键（默认免按住）→ 麦克风录音 (webm/opus) → Groq Whisper 转写 → DeepSeek 润色
        → 写回焦点输入框（剪贴板 + ⌘V，随后还原剪贴板）
```

## 功能

- **免按住听写（默认）**：按一下右 `Option (⌥)` 开始持续收音，再按一下结束并转写；也可以在设置里换成右 `Control`、`F13`–`F19` 等
- **按住说话**：在设置里把触发模式改成「按住说话」，按住右 `Option` 期间录音，松开即转写
- **快捷键切换**：默认 `⌘⇧Space`，始终是「按一下开始、再按一下结束」，无需输入监控权限
- **菜单栏常驻**：`TypeEcho.app` 是菜单栏应用（`LSUIElement`，不占 Dock），点击图标打开菜单：开始/停止听写、打开设置、退出
- **指令模式**：先选中一段文字，按一下触发键说「改成更正式的语气 / 翻译成英文 / 缩短一半」，按指令改写选区并替换
- **润色**：去口头禅、补标点、修正同音错字（可关闭）
- **上下文感知**：润色时带上当前 App 名与窗口标题
- **悬浮提示**：屏幕底部显示「正在听… / 转写中… / 结果」
- **历史记录**：本地保存最近 200 条（设置页可查看、清空）
- **Key 安全**：API Key 用 macOS Keychain（Electron `safeStorage`）加密后落盘，明文不进配置文件
- **权限引导**：首次启动自动弹出麦克风、辅助功能、输入监控的系统授权申请；设置页也会显示三项权限状态，并提供「重新申请权限」和对应系统设置入口

## 快速开始

### 安装为菜单栏应用（推荐）

```bash
cd typeecho
npm install
npm run install:app   # 构建并安装 TypeEcho.app（优先 /Applications，否则 ~/Applications）
open /Applications/TypeEcho.app
```

也可以直接从 GitHub Releases 下载打包好的 `TypeEcho-<version>-arm64.zip`，解压后把 `TypeEcho.app` 拖进「应用程序」再打开（Apple Silicon；本地自签名，首次打开需在「隐私与安全性」里放行）。

安装启动后，菜单栏会出现 TypeEcho 图标（Dock 中不显示）。之后每次都从「应用程序」里打开 `TypeEcho` 即可。

首次启动后：

1. 菜单栏出现一个小图标，点它 →「打开设置…」
2. 填两个 Key：
   - **语音识别**：Groq 的 `gsk_…`（https://console.groq.com/keys ，模型默认 `whisper-large-v3-turbo`）
   - **润色**：DeepSeek 的 `sk-…`（https://platform.deepseek.com ）
   - 也可以把 Base URL 换成任何 OpenAI 兼容服务（SiliconFlow、OpenAI、本地 vLLM…）
3. 首次启动会自动弹出三项授权申请（如果之前点过拒绝，可在设置页点「重新申请权限」或对应设置按钮）：
   - **麦克风**：系统设置 → 隐私与安全性 → 麦克风 → 勾选 TypeEcho
   - **辅助功能**：系统设置 → 隐私与安全性 → 辅助功能 → 勾选 TypeEcho（自动粘贴需要）
   - **输入监控**：系统设置 → 隐私与安全性 → 输入监控 → 勾选 TypeEcho（用右 `Option` 单键触发时需要）
4. 回到任意输入框，按一下右 Option 开始说，再按一下结束；也可以随时用 `⌘⇧Space` 开始/结束。

### 开发运行

```bash
npm install
npm start
```

开发模式直接用 Electron 运行，`⌘⇧Space` 的切换功能同样可用；但菜单栏应用名会显示为 Electron，且不会隐藏 Dock 图标。

### 菜单栏看不到图标？

1. 打开「系统设置 → 菜单栏」，在「允许在菜单栏显示」列表里确认 **TypeEcho** 已打开。
2. 刘海屏 Mac 的菜单栏右侧可用空间有限；图标太多时，macOS 会把多出来的状态项挤到刘海左边并隐藏。**TypeEcho 也受这个限制**——关掉几个不常用的菜单栏图标（或退出一些后台应用）再重新打开 TypeEcho 即可。
3. 即使图标被挤掉，TypeEcho 仍在运行：再次从「应用程序」打开 TypeEcho 会弹出设置窗口，`⌘⇧Space` 快捷键也照常可用。
4. 重新安装/升级后首次启动，系统可能弹出对钥匙串条目 `TypeEcho Safe Storage` 的授权，点「始终允许」即可继续使用之前保存的 API Key。
5. 每次重新构建/重新安装都会变成一个新的应用签名，macOS 会要求重新授权麦克风/辅助功能，首次启动也可能再次弹出钥匙串授权。**安装后请始终从「应用程序」打开 `TypeEcho`，不要运行项目目录 `release/` 里的构建产物**，避免同一台电脑上出现两份 TypeEcho 导致权限错乱。

## 使用

| 操作 | 效果 |
|---|---|
| 按一下右 ⌥（默认模式） | 开始持续录音；再按一下结束并转写、粘贴 |
| 按住右 ⌥（设置里切到「按住说话」） | 按住期间录音，松开后转写并粘贴 |
| `⌘⇧Space` | 按一下开始 / 再按一下结束（始终免按住） |
| 选中文字 + 按一下右 ⌥ 说指令 | 按指令改写选中文本并替换 |
| 菜单栏图标 | 状态、开始/停止、设置、退出 |

## 结构

```
src/main/        主进程
  index.ts       生命周期、托盘、状态机、窗口
  config.ts      配置 + Keychain 加密
  stt.ts         Groq / OpenAI 兼容转写
  llm.ts         DeepSeek 润色 / 指令改写
  context.ts     前台 App、窗口标题、选中文字
  insert.ts      剪贴板 + ⌘V 插入并还原
  hotkeys.ts     全局快捷键 + 按住说话
  history.ts     本地历史
src/preload/     contextBridge
src/renderer/    recorder（录音）/ overlay（悬浮条）/ settings（设置页）
```

录音放在隐藏窗口里用 `getUserMedia + MediaRecorder`（webm/opus，32 kbps），
主进程拿到 ArrayBuffer 后直接以 multipart 发给 STT，不落临时文件。

## 数据位置

```
~/Library/Application Support/TypeEcho/
  config.json    配置（key 为 safeStorage 密文）
  history.json   历史记录
```

## 网络 / 代理

API 请求走 Electron 的 `net`（Chromium 网络栈），**自动跟随系统代理**。
如果你的机器需要代理才能访问 api.groq.com（国内常见），只要系统代理是开的就会自动生效；
Node 的 `fetch` 不走系统代理，所以这里特意没有用它。

自检命令：

```bash
curl -x http://127.0.0.1:<你的代理端口> https://api.groq.com/openai/v1/models
# 返回 401 Invalid API Key 说明网络通了；返回 403 Forbidden 说明被墙
```

## 已知限制

- 只支持 macOS（依赖 `osascript` 做粘贴与读取选区）
- 粘贴走「写剪贴板 → ⌘V → 还原文本剪贴板」：富文本/图片剪贴板内容会被清掉
- 非流式：松手后才开始转写，1–3 秒出结果（Groq 很快）
- 打包的 `.app` 只做本机 ad-hoc 签名、未公证；换到别的 Mac 需要重新构建并在首次打开时放行

## 下一步可以加

- 流式转写（边说话边出字）
- 自定义词表 / 热词
- 按 App 或域名禁用
- 更细的上下文（浏览器 URL、光标前后文本），需要原生 AX 模块
