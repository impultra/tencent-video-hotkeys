# 隐私政策 / Privacy Policy

**适用扩展 / Extension**：快捷键与纯净播放优化 · 腾讯视频 / Clean Player & Hotkeys for Tencent Video  
**生效日期 / Effective Date**：2026-12-30

---

## 中文说明

本扩展由独立开发者维护，为第三方浏览器扩展，与腾讯及腾讯视频官方无任何隶属关系。

### 1. 数据收集声明
- 本扩展 **不收集、不存储、不上传** 任何个人身份信息、浏览历史、观看记录或页面内容。
- 本扩展 **不包含** 任何第三方统计、广告或追踪代码。
- 本扩展 **不发起** 任何外部网络请求，所有逻辑均在用户本地浏览器中离线完成。

### 2. 权限与本地数据处理
- **网站访问范围**：安装时必填权限仅限 `v.qq.com`。仅当用户主动打开「快捷截图功能」开关时，才通过可选权限（`optional_host_permissions`）按需申请 `<all_urls>` 用于调用 `captureVisibleTab`；关闭开关时立即撤销该权限。内容脚本仍仅在 `v.qq.com` 运行。
- **`storage`（本地存储）**：仅用于在本地浏览器（`chrome.storage.local`）保存用户在弹窗中勾选的功能开关状态；倍速记忆仅保存在 `v.qq.com` 的本地 `localStorage` 中。
- **`tabs` / `clipboardWrite` / `downloads`**：仅在用户主动按下 `Ctrl + S` 截取当前实际画面时使用。截取后的图像仅在本地内存中裁剪去黑边，随后写入系统剪贴板；仅当用户主动开启「截图并保存」选项时，才通过浏览器下载框保存至用户指定路径。

### 3. 联系与更新
如对本隐私政策有任何疑问，可通过商店页面提供的联系方式反馈。

---

## English

This extension is independently developed and is not affiliated with or endorsed by Tencent or Tencent Video.

### 1. Data Collection
- This extension does **not** collect, store, sell, or transmit any personal information, browsing history, watch history, or page content.
- It contains **no** analytics, telemetry, advertising, or tracking scripts.
- All processing happens **100% locally** inside your browser with zero external network requests.

### 2. Permissions & Local Processing
- **Site Scope**: Required host permissions are strictly limited to `v.qq.com`. The optional `<all_urls>` permission is requested on demand only when the user enables the screenshot toggle (required by Chromium for `captureVisibleTab`), and is immediately revoked when toggled off. Content scripts always run strictly on `v.qq.com`.
- **`storage`**: Used solely to persist user toggle preferences locally in `chrome.storage.local`. Playback speed memory is stored locally in `v.qq.com`'s `localStorage`.
- **`tabs` / `clipboardWrite` / `downloads`**: Invoked only when the user explicitly presses `Ctrl + S` to capture the current video frame. The captured PNG is cropped locally in memory and copied to the system clipboard. A file download dialog is triggered only if the user enables the optional "save screenshot locally" toggle.

### 3. Contact & Changes
If you have any questions about this policy, please contact the developer through the extension store listing page.
