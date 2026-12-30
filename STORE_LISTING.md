# Edge 扩展商店上架材料（Store Listing Kit）

可直接复制粘贴到 [Microsoft Partner Center — Edge Add-ons](https://partner.microsoft.com/dashboard/microsoftedge/) 后台使用。

---

## 1. 推荐上架名称（规避商标风险）

- **中文**：`快捷键与纯净播放优化 · 腾讯视频`
- **英文**：`Clean Player & Hotkeys for Tencent Video`

---

## 2. 简短描述（Short Description，建议 ≤ 132 字符）

- **中文**：
  `为腾讯视频网页端补齐快捷键、自适应帧率逐帧、0.2X精细倍速与纯净剪贴板截图。纯本地运行，不联网不收集数据。`
- **英文**：
  `Keyboard shortcuts, adaptive frame-stepping, 0.2X speed control, and clean clipboard screenshots for v.qq.com. 100% local.`

---

## 3. 详细说明（Detailed Description）

### 中文版
> 说明：本扩展为第三方独立工具，与腾讯及腾讯视频官方无任何隶属关系。

一款轻量、纯本地运行的腾讯视频网页端（`v.qq.com`）观影快捷键与画面控制工具，按物理键位识别，兼容中文输入法与大写锁定状态。

**核心功能**
- **常用快捷键**：`F` 全屏、`W` 网页全屏（两者严格互斥）、`I` 画中画、`D` 弹幕开关、`M` 静音、`空格`/`K` 播放暂停、`↑`/`↓` 音量 ±5%。
- **精细进度与选集**：保留原版 `←`/`→`（±5 秒、长按 `→` 3× 倍速）与 `[`/`]` 原生倍速；补充 `H`/`J`/`L`/`;`（±20 / ±2 秒）、`(`/`)`（主键盘 `9`/`0`）上下集。
- **自适应逐帧**：`<`/`>`（主键盘 `,`/`.`）自动暂停并按实测帧率（24 / 25 / 30 / 50 / 60fps）逐帧步进，提示栏直观显示帧序号。
- **精细倍速与记忆**：`-`/`+`（主键盘 `-`/`=`）以 `0.2X` 步长在 `0.2X`–`4.0X` 间调节，`退格` 键双向切换原速与上次倍速，跨集自动记忆。
- **快捷截图功能**：`Ctrl + S` 一键截取当前实际画面（自动隐藏操作栏并裁剪对称黑边），默认直接复制无损 PNG 到剪贴板，可在弹窗内开启「截图并保存」同时保存到本地。
- **可选功能**：支持暂停时隐藏上下栏（移近顶/底边浮现）、全屏迅速隐藏鼠标（静止 1 秒自动隐藏），所有增强均可在工具栏弹窗单独开关。

**隐私承诺**：纯本地运行，不联网、不含统计与广告，不收集任何个人数据。

### English
> Disclaimer: This is an independent third-party extension and is not affiliated with or endorsed by Tencent or Tencent Video.

A lightweight, 100% local browser extension that enhances keyboard control and viewing comfort on Tencent Video (`v.qq.com`). Keys are matched by physical key code for full compatibility with CJK IMEs and Caps Lock.

**Key Features**
- **Playback & Display**: `F` fullscreen, `W` web fullscreen (mutually exclusive), `I` Picture-in-Picture, `D` danmaku toggle, `M` mute, `Space`/`K` play/pause, `Up`/`Down` volume ±5%.
- **Seek & Episodes**: Preserves native `Left`/`Right` (±5s & hold-right 3× speed) and `[`/`]` speed presets; adds `H`/`J`/`L`/`;` (±20s / ±2s) and `(`/`)` (keys `9`/`0`) for previous/next episode.
- **Adaptive Frame-Stepping**: `<`/`>` (keys `,`/`.`) auto-pauses and steps by real detected video FPS (24/25/30/50/60fps) with frame index readout.
- **Fine Speed Control**: `-`/`+` (keys `-`/`=`) adjusts speed in `0.2X` increments (`0.2X`–`4.0X`); `Backspace` toggles between `1.0X` and your last speed, persisted across episodes.
- **Clean Screenshots**: `Ctrl + S` captures the current video frame (auto-hides player chrome and trims symmetric black bars), copies lossless PNG to clipboard by default, with an optional toggle to also save locally.
- **Viewing Comfort**: Auto-hides control bars when paused (reveals on top/bottom edge hover) and auto-hides the cursor after 1s of inactivity in fullscreen/web-fullscreen.

**Privacy**: 100% local execution, zero telemetry, zero ads, zero external network requests.

---

## 4. 权限申报说明（Certification Notes / Justification）

### 中文版
- **`host_permissions`（`https://v.qq.com/*`、`http://v.qq.com/*`）**：必填权限仅限于腾讯视频播放页，安装时无全站警告。
- **`optional_host_permissions`（`<all_urls>`）**：按需可选权限。仅当用户在弹窗中主动开启「快捷截图功能」开关时才请求授权，用于调用 `chrome.tabs.captureVisibleTab`（Chromium MV3 硬性要求 `<all_urls>`）；关闭开关时立即调用 `chrome.permissions.remove` 撤销授权。内容脚本始终严格仅注入 `v.qq.com`。
- **`tabs`**：仅用于在用户已开启并授权截图、且按下 `Ctrl + S` 时调用 `chrome.tabs.captureVisibleTab` 截取当前 `v.qq.com` 标签页画面。
- **`clipboardWrite`**：仅用于在 `Ctrl + S` 截图完成后将裁剪后的 PNG 图片写入系统剪贴板。
- **`downloads`**：仅在用户主动开启「截图并保存」选项并按下 `Ctrl + S` 时，弹出另存为对话框并指定 `剧名_当前时间.png` 文件名。
- **`storage`**：仅用于在本地 `chrome.storage.local` 保存弹窗中的功能开关状态。

### English
- **`host_permissions` (`https://v.qq.com/*`, `http://v.qq.com/*`)**: Required host permissions are strictly limited to Tencent Video pages with no broad install-time warning.
- **`optional_host_permissions` (`<all_urls>`)**: Requested on demand only when the user enables the screenshot toggle, because Chromium MV3 requires `<all_urls>` for `chrome.tabs.captureVisibleTab`. Immediately revoked via `chrome.permissions.remove` when toggled off. Content scripts remain strictly scoped to `v.qq.com`.
- **`tabs`**: Used solely to capture the active `v.qq.com` tab frame via `chrome.tabs.captureVisibleTab` when screenshots are enabled and the user presses `Ctrl + S`.
- **`clipboardWrite`**: Used solely to copy the cropped lossless PNG screenshot to the clipboard.
- **`downloads`**: Used solely to trigger a user-initiated Save As dialog with a readable filename when the optional "save screenshot locally" toggle is enabled.
- **`storage`**: Used solely to persist user toggle states locally in `chrome.storage.local`.

---

## 5. 提交审核前检查清单（Checklist）

- [x] **最小权限按需授权**：必填 `host_permissions` 已收窄至 `v.qq.com/*`，`<all_urls>` 已迁移至 `optional_host_permissions`（开启「快捷截图功能」时申请、关闭时撤销）。
- [x] **确认「隐藏右上角台标」去留**：已改为默认关闭，并从 `manifest.json` 的 `description` 中移除相关描述（商店文案与截图同样不宣传隐藏台标）。
- [ ] **托管隐私政策**：将 `PRIVACY.md` 放到公开可访问的地址（如 GitHub 仓库或 GitHub Gist），填入 Partner Center 的 Privacy Policy URL 字段。
- [ ] **准备商店截图**：准备 1～2 张 `1280×800` PNG（如播放页展示弹窗卡片 + 截图两列像素对比提示卡片）。
- [ ] **上传打包文件**：使用 `bash build-zip.sh` 生成的 `dist/tencent-video-hotkeys-v<version>.zip` 上传。
