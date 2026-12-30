(() => {
  'use strict';

  const SCREENSHOT_ORIGINS = ['<all_urls>'];
  const SIMPLE_KEYS = ['hideWatermark', 'pauseHideBars', 'autoHideCursor'];
  const DEFAULT_SETTINGS = {
    hideWatermark: false,
    pauseHideBars: true,
    autoHideCursor: true,
    enableScreenshot: false,
    saveScreenshotLocal: false,
  };

  function syncScreenshotUi(shotOn, saveLocal) {
    const shotEl = document.getElementById('opt-enableScreenshot');
    const wrap = document.getElementById('wrap-saveScreenshotLocal');
    const saveEl = document.getElementById('opt-saveScreenshotLocal');
    const status = document.getElementById('shot-status');

    if (shotEl) shotEl.checked = Boolean(shotOn);
    if (wrap) wrap.classList.toggle('is-muted', !shotOn);
    if (saveEl) {
      saveEl.disabled = !shotOn;
      if (typeof saveLocal === 'boolean') saveEl.checked = saveLocal;
    }
    if (status) {
      status.textContent = shotOn ? '已授权 · 按 Ctrl + S 可直接截图' : '未开启';
      status.classList.toggle('is-on', Boolean(shotOn));
    }
  }

  function refreshFromStorage() {
    if (!chrome || !chrome.storage || !chrome.storage.local) return;
    chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
      const current = Object.assign({}, DEFAULT_SETTINGS, items || {});
      SIMPLE_KEYS.forEach((key) => {
        const el = document.getElementById(`opt-${key}`);
        if (el) el.checked = Boolean(current[key]);
      });
      if (chrome.permissions && typeof chrome.permissions.contains === 'function') {
        chrome.permissions.contains({ origins: SCREENSHOT_ORIGINS }, (hasPerm) => {
          const shotOn = Boolean(current.enableScreenshot && hasPerm);
          syncScreenshotUi(shotOn, Boolean(current.saveScreenshotLocal));
          if (current.enableScreenshot && !hasPerm) {
            chrome.storage.local.set({ enableScreenshot: false });
          }
        });
      } else {
        syncScreenshotUi(Boolean(current.enableScreenshot), Boolean(current.saveScreenshotLocal));
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    refreshFromStorage();

    if (chrome && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (
          areaName === 'local' &&
          (changes.enableScreenshot ||
            changes.saveScreenshotLocal ||
            changes.hideWatermark ||
            changes.pauseHideBars ||
            changes.autoHideCursor)
        ) {
          refreshFromStorage();
        }
      });
    }

    SIMPLE_KEYS.forEach((key) => {
      const el = document.getElementById(`opt-${key}`);
      if (!el) return;
      el.addEventListener('change', () => {
        chrome.storage.local.set({ [key]: Boolean(el.checked) });
      });
    });

    const shotEl = document.getElementById('opt-enableScreenshot');
    const saveEl = document.getElementById('opt-saveScreenshotLocal');
    const closeBtn = document.getElementById('btn-close');

    if (shotEl) {
      shotEl.addEventListener('change', () => {
        const wantEnable = Boolean(shotEl.checked);
        if (wantEnable) {
          if (!chrome.permissions || typeof chrome.permissions.request !== 'function') {
            chrome.storage.local.set({ enableScreenshot: true });
            syncScreenshotUi(true);
            return;
          }
          chrome.permissions.request({ origins: SCREENSHOT_ORIGINS }, (granted) => {
            const ok = !chrome.runtime.lastError && Boolean(granted);
            chrome.storage.local.set({ enableScreenshot: ok });
            syncScreenshotUi(ok);
          });
        } else {
          chrome.storage.local.set({ enableScreenshot: false });
          syncScreenshotUi(false);
          if (chrome.permissions && typeof chrome.permissions.remove === 'function') {
            chrome.permissions.remove({ origins: SCREENSHOT_ORIGINS }, () => {
              void chrome.runtime.lastError;
            });
          }
        }
      });
    }

    if (saveEl) {
      saveEl.addEventListener('change', () => {
        chrome.storage.local.set({ saveScreenshotLocal: Boolean(saveEl.checked) });
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        window.close();
      });
    }
  });
})();
