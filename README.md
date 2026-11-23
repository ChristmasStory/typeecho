# TypeEcho

macOS 菜单栏语音听写 —— 按住说话，松开后自动转写、润色，并粘贴到当前光标位置。
按 Typeless 的产品形态自己实现的一套，用**你自己的** STT / LLM key。

```
按住热键 → 麦克风录音 (webm/opus) → Groq Whisper 转写 → DeepSeek 润色
        → 写回焦点输入框（剪贴板 + ⌘V，随后还原剪贴板）
```

## 功能

- **按住说话**：默认按住右 `Option (⌥)`，松开即转写；也可以在设置里换成右 `Control`、`F13`–`F19` 等
- **快捷键切换**：默认 `⌘⇧Space`，按一下开始、再按一下结束
- **指令模式**：先选中一段文字，按住说话说「改成更正式的语气 / 翻译成英文 / 缩短一半」，按指令改写选区并替换
- **润色**：去口头禅、补标点、修正同音错字（可关闭）
- **上下文感知**：润色时带上当前 App 名与窗口标题
- **悬浮提示**：屏幕底部显示「正在听… / 转写中… / 结果」
- **历史记录**：本地保存最近 200 条（设置页可查看、清空）
- **Key 安全**：API Key 用 macOS Keychain（Electron `safeStorage`）加密后落盘，明文不进配置文件

## 快速开始

```bash
cd typeecho
npm install
npm start
```

首次启动后：

1. 菜单栏出现一个小图标，点它 →「打开设置…」
2. 填两个 Key：
   - **语音识别**：Groq 的 `gsk_…`（https://console.groq.com/keys ，模型默认 `whisper-large-v3-turbo`）
   - **润色**：DeepSeek 的 `sk-…`（https://platform.deepseek.com ）
   - 也可以把 Base URL 换成任何 OpenAI 兼容服务（SiliconFlow、OpenAI、本地 vLLM…）
3. 授权三件事：
   - **麦克风**（首次录音时系统会弹）
   - **辅助功能**：系统设置 → 隐私与安全性 → 辅助功能 → 勾选 TypeEcho / Electron（自动粘贴需要）
   - **输入监控**：系统设置 → 隐私与安全性 → 输入监控 → 勾选（「按住说话」需要）
4. 回到任意输入框，按住右 Option 说一句话，松开。

## 使用

| 操作 | 效果 |
|---|---|
| 按住右 ⌥ 说话 | 录音，松开后转写并粘贴 |
| `⌘⇧Space` | 开始 / 停止（不必一直按住） |
| 选中文字 + 按住右 ⌥ 说指令 | 按指令改写选中文本并替换 |
| 菜单栏图标 | 状态、设置、退出 |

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
- 打包成 .app 需要额外跑 electron-builder，目前用 `npm start` 直接跑

## 下一步可以加

- 流式转写（边说话边出字）
- 自定义词表 / 热词
- 按 App 或域名禁用
- 更细的上下文（浏览器 URL、光标前后文本），需要原生 AX 模块
