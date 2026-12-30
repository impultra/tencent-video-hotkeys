'use strict';

const pendingFilenames = new Map();
const pendingCaptures = new Map();
let latestPending = { filename: '', ts: 0 };

function syncActionBadge(enabled) {
  if (!chrome.action || typeof chrome.action.setBadgeText !== 'function') return;
  try {
    chrome.action.setBadgeText({ text: enabled ? '' : 'OFF' });
    if (typeof chrome.action.setBadgeBackgroundColor === 'function') {
      chrome.action.setBadgeBackgroundColor({ color: '#5f6368' });
    }
  } catch (_) {}
}

if (chrome.storage && chrome.storage.local) {
  chrome.storage.local.get({ enabled: true }, (items) => {
    syncActionBadge(items ? items.enabled !== false : true);
  });
  if (chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes.enabled) {
        syncActionBadge(changes.enabled.newValue !== false);
      }
    });
  }
}

// 弹窗在 Edge 原生授权框弹出时会被强制关闭，导致 popup.js 的回调无法执行；
// 由后台 Service Worker 统一监听授权结果并同步 enableScreenshot 状态，确保一次允许即刻生效
if (chrome.permissions && chrome.storage && chrome.storage.local) {
  const hasAllUrls = (perms) =>
    Boolean(perms && Array.isArray(perms.origins) && perms.origins.includes('<all_urls>'));

  if (chrome.permissions.onAdded) {
    chrome.permissions.onAdded.addListener((perms) => {
      if (hasAllUrls(perms)) {
        chrome.storage.local.set({ enableScreenshot: true });
      }
    });
  }
  if (chrome.permissions.onRemoved) {
    chrome.permissions.onRemoved.addListener((perms) => {
      if (hasAllUrls(perms)) {
        chrome.storage.local.set({ enableScreenshot: false });
      }
    });
  }
}

// 仅在首次安装时打开一次欢迎页（支持页内直接授权截图，不打扰更新与重载）
if (chrome.runtime && chrome.runtime.onInstalled) {
  chrome.runtime.onInstalled.addListener((details) => {
    if (details && details.reason === 'install' && chrome.tabs && chrome.tabs.create) {
      try {
        chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
      } catch (_) {}
    }
  });
}

function sanitizeFilename(name) {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
    .replace(/^\.+/, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .trim();
  if (!cleaned) return `腾讯视频截图_${Date.now()}.png`;
  return cleaned.toLowerCase().endsWith('.png') ? cleaned : `${cleaned}.png`;
}

// 强制为本扩展触发的截图下载指定预设文件名（绕过 data: URL 在 Chromium/Edge 中默认回退为「下载.png」的问题）
if (chrome.downloads && chrome.downloads.onDeterminingFilename) {
  chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
    if (!item || item.byExtensionId !== chrome.runtime.id) return;

    let desired = pendingFilenames.get(item.id);
    if (desired) {
      pendingFilenames.delete(item.id);
    } else if (latestPending.filename && Date.now() - latestPending.ts < 5000) {
      desired = latestPending.filename;
      latestPending = { filename: '', ts: 0 };
    }

    if (desired) {
      suggest({ filename: desired, conflictAction: 'uniquify' });
    }
  });
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// 使用极小探测画布（最大 240×180）快速检测并去除对称纯黑上下/左右黑边
function detectSymmetricBlackBarsFromBitmap(bitmap, sx, sy, sw, sh) {
  const probeW = Math.min(sw, 240);
  const probeH = Math.min(sh, 180);
  const probeCanvas = new OffscreenCanvas(probeW, probeH);
  const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
  probeCtx.imageSmoothingEnabled = false;
  probeCtx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, probeW, probeH);

  const data = probeCtx.getImageData(0, 0, probeW, probeH).data;
  const maxY = Math.floor(probeH * 0.35);
  const maxX = Math.floor(probeW * 0.35);

  function isBlackRow(y) {
    let nonBlack = 0;
    const rowOffset = y * probeW * 4;
    for (let x = 0; x < probeW; x++) {
      const idx = rowOffset + x * 4;
      if (data[idx] > 4 || data[idx + 1] > 4 || data[idx + 2] > 4) {
        nonBlack++;
        if (nonBlack > 1) return false;
      }
    }
    return probeW > 0 && nonBlack / probeW <= 0.005;
  }

  function isBlackCol(x) {
    let nonBlack = 0;
    for (let y = 0; y < probeH; y++) {
      const idx = (y * probeW + x) * 4;
      if (data[idx] > 4 || data[idx + 1] > 4 || data[idx + 2] > 4) {
        nonBlack++;
        if (nonBlack > 1) return false;
      }
    }
    return probeH > 0 && nonBlack / probeH <= 0.005;
  }

  let top = 0;
  while (top < maxY && isBlackRow(top)) top++;
  let bottom = 0;
  while (bottom < maxY && isBlackRow(probeH - 1 - bottom)) bottom++;

  let left = 0;
  while (left < maxX && isBlackCol(left)) left++;
  let right = 0;
  while (right < maxX && isBlackCol(probeW - 1 - right)) right++;

  const tolY = Math.max(2, Math.round(probeH * 0.015));
  const tolX = Math.max(2, Math.round(probeW * 0.015));

  // 仅当上下/左右黑边对称时裁剪，避免误裁暗场画面
  let trimTop = 0;
  let trimBottom = 0;
  if (top > 0 && bottom > 0 && Math.abs(top - bottom) <= tolY) {
    trimTop = Math.round((top / probeH) * sh);
    trimBottom = Math.round((bottom / probeH) * sh);
  }

  let trimLeft = 0;
  let trimRight = 0;
  if (left > 0 && right > 0 && Math.abs(left - right) <= tolX) {
    trimLeft = Math.round((left / probeW) * sw);
    trimRight = Math.round((right / probeW) * sw);
  }

  return {
    x: trimLeft,
    y: trimTop,
    w: sw - trimLeft - trimRight,
    h: sh - trimTop - trimBottom,
  };
}

function getTargetMaxHeight(nativeSize, defLabel) {
  if (nativeSize && nativeSize.height > 0) {
    return nativeSize.height;
  }
  const label = String(defLabel || '').toUpperCase();
  const m = label.match(/\b(270|360|480|540|720|1080)P\b/);
  if (m) return parseInt(m[1], 10);
  // 4K / 臻彩MAX 等未标明具体高度时保留完整物理像素，不做降采样
  return 0;
}

async function cropPngToBlob(dataUrl, rect, viewport, nativeSize, defLabel) {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);

  try {
    const vpW = viewport && viewport.width > 0 ? viewport.width : bitmap.width;
    const vpH = viewport && viewport.height > 0 ? viewport.height : bitmap.height;
    const scaleX = bitmap.width / vpW;
    const scaleY = bitmap.height / vpH;

    const visLeft = Math.max(0, rect.left);
    const visTop = Math.max(0, rect.top);
    const visRight = Math.min(vpW, rect.left + rect.width);
    const visBottom = Math.min(vpH, rect.top + rect.height);

    const sx = Math.max(0, Math.round(visLeft * scaleX));
    const sy = Math.max(0, Math.round(visTop * scaleY));
    const sw = Math.min(bitmap.width - sx, Math.round((visRight - visLeft) * scaleX));
    const sh = Math.min(bitmap.height - sy, Math.round((visBottom - visTop) * scaleY));

    if (sw <= 1 || sh <= 1) {
      return {
        blob,
        width: bitmap.width,
        height: bitmap.height,
        displayWidth: bitmap.width,
        displayHeight: bitmap.height,
      };
    }

    // 1. 极小探测画布检测对称纯黑黑边（无全尺寸回读）
    const box = detectSymmetricBlackBarsFromBitmap(bitmap, sx, sy, sw, sh);
    const trimmedW = box.w > 16 ? box.w : sw;
    const trimmedH = box.h > 16 ? box.h : sh;
    const trimmedX = box.w > 16 ? box.x : 0;
    const trimmedY = box.h > 16 ? box.y : 0;

    // 2. 若当前清晰度已知（如 1080P/720P）且 Retina 截图像素高于片源，则高质量等比缩回片源原生像素（不反向拉伸）
    let finalW = trimmedW;
    let finalH = trimmedH;
    const maxH = getTargetMaxHeight(nativeSize, defLabel);
    if (maxH > 0 && finalH > maxH * 1.03) {
      finalH = maxH;
      finalW = Math.round((trimmedW / trimmedH) * finalH);
      // 常见 16:9 像素对齐（如 1919/1921 -> 1920）
      if (Math.abs(finalW - Math.round((finalH * 16) / 9)) <= 2) {
        finalW = Math.round((finalH * 16) / 9);
      }
    }

    const finalSx = sx + trimmedX;
    const finalSy = sy + trimmedY;

    // 快速通道：无需裁剪与缩放时直接复用原始 PNG，跳过重编码
    if (
      finalSx === 0 &&
      finalSy === 0 &&
      trimmedW === bitmap.width &&
      trimmedH === bitmap.height &&
      finalW === bitmap.width &&
      finalH === bitmap.height
    ) {
      return {
        blob,
        width: finalW,
        height: finalH,
        displayWidth: trimmedW,
        displayHeight: trimmedH,
      };
    }

    // 3. 单次绘制直出最终画布（移除中间全尺寸 stageCanvas）
    const outCanvas = new OffscreenCanvas(finalW, finalH);
    const outCtx = outCanvas.getContext('2d');
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(
      bitmap,
      finalSx,
      finalSy,
      trimmedW,
      trimmedH,
      0,
      0,
      finalW,
      finalH
    );

    const outBlob = await outCanvas.convertToBlob({ type: 'image/png' });
    return {
      blob: outBlob,
      width: finalW,
      height: finalH,
      displayWidth: trimmedW,
      displayHeight: trimmedH,
    };
  } finally {
    if (bitmap && typeof bitmap.close === 'function') bitmap.close();
  }
}

async function triggerDownload(outBlob, filename) {
  let downloadUrl = '';
  let revokeLater = false;
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    downloadUrl = URL.createObjectURL(outBlob);
    revokeLater = true;
  } else {
    const buf = await outBlob.arrayBuffer();
    downloadUrl = 'data:image/png;base64,' + arrayBufferToBase64(buf);
  }

  latestPending = { filename, ts: Date.now() };

  chrome.downloads.download(
    {
      url: downloadUrl,
      filename,
      conflictAction: 'uniquify',
      saveAs: true,
    },
    (downloadId) => {
      if (typeof downloadId === 'number') {
        pendingFilenames.set(downloadId, filename);
        setTimeout(() => pendingFilenames.delete(downloadId), 15000);
      }
      if (revokeLater) {
        setTimeout(() => {
          try { URL.revokeObjectURL(downloadUrl); } catch (_) {}
        }, 30000);
      }
      void chrome.runtime.lastError;
    }
  );
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;

  if (msg.type === 'TXV_COMMIT_SAVE') {
    const saveId = msg.saveId;
    const entry = saveId ? pendingCaptures.get(saveId) : null;
    if (!entry) {
      sendResponse({ ok: false, error: '截图缓存已过期' });
      return;
    }
    pendingCaptures.delete(saveId);
    clearTimeout(entry.timer);
    triggerDownload(entry.blob, entry.filename)
      .then(() => sendResponse({ ok: true }))
      .catch((err) =>
        sendResponse({ ok: false, error: err && err.message ? err.message : String(err) })
      );
    return true;
  }

  if (msg.type !== 'TXV_CAPTURE_PLAYER') return;

  (async () => {
    try {
      if (chrome.permissions && typeof chrome.permissions.contains === 'function') {
        const hasPerm = await chrome.permissions.contains({ origins: ['<all_urls>'] });
        if (!hasPerm) {
          sendResponse({ ok: false, error: '截图尚未授权，请在扩展弹窗中重新开启' });
          return;
        }
      }
      const windowId = sender && sender.tab ? sender.tab.windowId : undefined;
      const rawDataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
      // 抓帧完成的瞬间立刻通知页面恢复控制栏并给出即时反馈，无需等待后续裁剪与编码
      if (sender && sender.tab && typeof sender.tab.id === 'number' && msg.id) {
        try {
          chrome.tabs.sendMessage(
            sender.tab.id,
            { type: 'TXV_CAPTURE_TAKEN', id: msg.id },
            () => { void chrome.runtime.lastError; }
          );
        } catch (_) {}
      }
      const {
        blob: outBlob,
        width,
        height,
        displayWidth,
        displayHeight,
      } = await cropPngToBlob(
        rawDataUrl,
        msg.rect,
        msg.viewport,
        msg.nativeSize,
        msg.defLabel
      );
      const buf = await outBlob.arrayBuffer();
      const pngBase64 = arrayBufferToBase64(buf);

      let saveId = '';
      if (msg.saveToDisk) {
        const filename = sanitizeFilename(msg.filename);
        saveId = `save_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const timer = setTimeout(() => pendingCaptures.delete(saveId), 15000);
        pendingCaptures.set(saveId, { blob: outBlob, filename, timer });
      }

      sendResponse({ ok: true, width, height, displayWidth, displayHeight, pngBase64, saveId });
    } catch (err) {
      sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
    }
  })();

  return true;
});
