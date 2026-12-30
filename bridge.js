(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    hideWatermark: false,
    pauseHideBars: true,
    autoHideCursor: true,
    enableScreenshot: false,
    saveScreenshotLocal: false,
  };

  function base64ToPngBlob(base64) {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: 'image/png' });
  }

  async function copyPngToClipboard(pngBase64) {
    if (
      !navigator.clipboard ||
      typeof navigator.clipboard.write !== 'function' ||
      typeof ClipboardItem === 'undefined'
    ) {
      throw new Error('当前环境不支持写入剪贴板');
    }
    const blob = base64ToPngBlob(pngBase64);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  }

  function sendRuntimeMessage(payload) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(payload, (resp) => {
        const lastErr = chrome.runtime.lastError;
        if (lastErr) {
          resolve({ ok: false, error: lastErr.message });
        } else {
          resolve(resp || { ok: false, error: '未收到响应' });
        }
      });
    });
  }

  function pushSettings() {
    if (!chrome || !chrome.storage || !chrome.storage.local) return;
    chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
      window.postMessage(
        {
          type: 'TXV_SETTINGS_UPDATE',
          settings: Object.assign({}, DEFAULT_SETTINGS, items || {}),
        },
        window.location.origin
      );
    });
  }

  pushSettings();

  if (chrome && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local') pushSettings();
    });
  }

  if (chrome && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'TXV_CAPTURE_TAKEN' && msg.id) {
        window.postMessage(
          { type: 'TXV_CAPTURE_TAKEN', id: msg.id },
          window.location.origin
        );
      }
    });
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data) return;
    if (data.type === 'TXV_SETTINGS_REQUEST') {
      pushSettings();
      return;
    }
    if (data.type !== 'TXV_CAPTURE_REQUEST') return;

    const saveToDisk = Boolean(data.saveToDisk);
    try {
      chrome.runtime.sendMessage(
        {
          type: 'TXV_CAPTURE_PLAYER',
          id: data.id,
          rect: data.rect,
          viewport: data.viewport,
          nativeSize: data.nativeSize,
          defLabel: data.defLabel,
          filename: data.filename,
          saveToDisk,
        },
        (resp) => {
          const lastErr = chrome.runtime.lastError;
          (async () => {
            if (lastErr || !resp || !resp.ok) {
              window.postMessage(
                {
                  type: 'TXV_CAPTURE_RESULT',
                  id: data.id,
                  ok: false,
                  copied: false,
                  saved: false,
                  saveToDisk,
                  width: 0,
                  height: 0,
                  displayWidth: 0,
                  displayHeight: 0,
                  error: lastErr ? lastErr.message : resp && resp.error ? resp.error : '截图失败',
                },
                window.location.origin
              );
              return;
            }

            let copied = false;
            let copyError = '';
            try {
              if (resp.pngBase64) {
                await copyPngToClipboard(resp.pngBase64);
                copied = true;
              } else {
                copyError = '未获取到图像数据';
              }
            } catch (err) {
              copyError = err && err.message ? err.message : String(err);
            }

            let saved = false;
            let saveError = '';
            if (resp.saveId) {
              const saveResp = await sendRuntimeMessage({
                type: 'TXV_COMMIT_SAVE',
                saveId: resp.saveId,
              });
              saved = Boolean(saveResp && saveResp.ok);
              if (!saved) {
                saveError = saveResp && saveResp.error ? saveResp.error : '保存失败';
              }
            }

            window.postMessage(
              {
                type: 'TXV_CAPTURE_RESULT',
                id: data.id,
                ok: copied || saved,
                copied,
                saved,
                saveToDisk,
                width: resp.width || 0,
                height: resp.height || 0,
                displayWidth: resp.displayWidth || 0,
                displayHeight: resp.displayHeight || 0,
                error: !copied && !saved ? copyError || saveError : '',
              },
              window.location.origin
            );
          })();
        }
      );
    } catch (err) {
      window.postMessage(
        {
          type: 'TXV_CAPTURE_RESULT',
          id: data.id,
          ok: false,
          error: err && err.message ? err.message : String(err),
        },
        window.location.origin
      );
    }
  });
})();
