(() => {
  'use strict';

  const SCREENSHOT_ORIGINS = ['<all_urls>'];
  const DEFAULT_SETTINGS = {
    enabled: true,
    hideWatermark: false,
    pauseHideBars: true,
    autoHideCursor: true,
    enableScreenshot: false,
    saveScreenshotLocal: false,
  };

  const SIMPLE_KEYS = [
    'enabled',
    'hideWatermark',
    'pauseHideBars',
    'autoHideCursor',
    'saveScreenshotLocal',
  ];

  function syncDisabledClass(enabled) {
    document.body.classList.toggle('is-disabled', !enabled);
  }

  function syncScreenshotSubUi(enabled) {
    const wrap = document.getElementById('wrap-saveScreenshotLocal');
    const saveEl = document.getElementById('opt-saveScreenshotLocal');
    if (wrap) wrap.classList.toggle('is-muted', !enabled);
    if (saveEl) saveEl.disabled = !enabled;
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!chrome || !chrome.storage || !chrome.storage.local) return;

    const shotEl = document.getElementById('opt-enableScreenshot');

    chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
      const current = Object.assign({}, DEFAULT_SETTINGS, items || {});
      SIMPLE_KEYS.forEach((key) => {
        const el = document.getElementById(`opt-${key}`);
        if (el) el.checked = Boolean(current[key]);
      });
      syncDisabledClass(Boolean(current.enabled));

      const applyShotState = (hasPerm) => {
        const shotOn = Boolean(current.enableScreenshot && hasPerm);
        if (shotEl) shotEl.checked = shotOn;
        syncScreenshotSubUi(shotOn);
        if (current.enableScreenshot && !hasPerm) {
          chrome.storage.local.set({ enableScreenshot: false });
        }
      };

      if (chrome.permissions && typeof chrome.permissions.contains === 'function') {
        chrome.permissions.contains({ origins: SCREENSHOT_ORIGINS }, (hasPerm) => {
          applyShotState(Boolean(hasPerm));
        });
      } else {
        applyShotState(Boolean(current.enableScreenshot));
      }
    });

    SIMPLE_KEYS.forEach((key) => {
      const el = document.getElementById(`opt-${key}`);
      if (!el) return;
      el.addEventListener('change', () => {
        const val = Boolean(el.checked);
        chrome.storage.local.set({ [key]: val });
        if (key === 'enabled') syncDisabledClass(val);
      });
    });

    if (shotEl) {
      shotEl.addEventListener('change', () => {
        const wantEnable = Boolean(shotEl.checked);
        if (wantEnable) {
          if (!chrome.permissions || typeof chrome.permissions.request !== 'function') {
            chrome.storage.local.set({ enableScreenshot: true });
            syncScreenshotSubUi(true);
            return;
          }
          chrome.permissions.request({ origins: SCREENSHOT_ORIGINS }, (granted) => {
            const ok = !chrome.runtime.lastError && Boolean(granted);
            shotEl.checked = ok;
            chrome.storage.local.set({ enableScreenshot: ok });
            syncScreenshotSubUi(ok);
          });
        } else {
          chrome.storage.local.set({ enableScreenshot: false });
          syncScreenshotSubUi(false);
          if (chrome.permissions && typeof chrome.permissions.remove === 'function') {
            chrome.permissions.remove({ origins: SCREENSHOT_ORIGINS }, () => {
              void chrome.runtime.lastError;
            });
          }
        }
      });
    }
  });
})();
