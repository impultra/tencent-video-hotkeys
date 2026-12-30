(() => {
  'use strict';

  if (window.__txvMinimalHotkeysLoaded) return;
  window.__txvMinimalHotkeysLoaded = true;

  const SEEK_STEP = 2; // 快进/快退秒数（±2秒）
  const FRAME_STEP = 1 / 25; // 逐帧兜底步进秒数（未采样到真实帧率时按 25fps，约 0.04 秒/帧）
  const STANDARD_FPS = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60];
  let detectedFps = null;
  let fpsSampling = false;
  let fpsSampledKey = '';
  const VOLUME_STEP = 5; // 音量调整步长（±5%）
  const CURSOR_HIDE_DELAY = 1000; // 全屏/网页全屏下鼠标静止自动隐藏延迟（毫秒）
  const SPEED_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
  const RATE_STORAGE_KEY = '__txv_saved_rate__';
  const RATE_STEP = 0.2;
  const RATE_MIN = 0.2;
  const RATE_MAX = 4.0;

  const settings = {
    enabled: true,
    hideWatermark: false,
    pauseHideBars: true,
    autoHideCursor: true,
    enableScreenshot: false,
    saveScreenshotLocal: false,
  };

  let osdTimer = null;
  let osdHideTimer = null;
  let pendingWebFsAfterExit = false;
  let lastFsState = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  let lastSeekHint = { time: 0, ts: 0 };
  let lastVolumeHint = { value: null, ts: 0 };
  let lastRateHint = { value: null, ts: 0 };
  let lastNonOneRate = null;
  let lastRestoredUrl = '';
  let rateRestoreTimer = null;
  const attachedWindows = new WeakSet();
  const pointerByWin = new WeakMap();
  const pauseSyncTimers = new WeakMap();
  const cursorTimers = new WeakMap();
  const osdByDoc = new WeakMap();

  const PAUSE_HIDE_STYLE_ID = '__txv_pause_hide_style__';
  const PAUSE_HIDE_CSS = `
    .txv-pause-clean .up_ctrl_top,
    .txv-pause-clean .up_ctrl_header,
    .txv-pause-clean .up_header,
    .txv-pause-clean .up_ctrl_bottom,
    .txv-pause-clean [class*="up_ctrl_top"],
    .txv-pause-clean [class*="up_ctrl_header"],
    .txv-pause-clean [class*="up_ctrl_mask"],
    .txv-pause-clean [class*="up_header"],
    .txv-pause-clean [class*="up_title"],
    .txv-pause-clean .plugin_ctrl_txp_bottom,
    .txv-pause-clean .txp_bottom_controls,
    .txv-pause-clean .txp_top_controls,
    .txv-pause-clean [class*="play-title"],
    .txv-pause-clean [class*="client-title"],
    .txv-pause-clean .player-top-vip-slot,
    .txv-pause-clean .txp_shadow_top,
    .txv-pause-clean .txp_shadow_bottom {
      transition: opacity 0.18s ease !important;
    }
    .txv-pause-clean:not(.txv-edge-hover) .up_ctrl_top,
    .txv-pause-clean:not(.txv-edge-hover) .up_ctrl_header,
    .txv-pause-clean:not(.txv-edge-hover) .up_header,
    .txv-pause-clean:not(.txv-edge-hover) .up_ctrl_bottom,
    .txv-pause-clean:not(.txv-edge-hover) [class*="up_ctrl_top"],
    .txv-pause-clean:not(.txv-edge-hover) [class*="up_ctrl_header"],
    .txv-pause-clean:not(.txv-edge-hover) [class*="up_ctrl_mask"],
    .txv-pause-clean:not(.txv-edge-hover) [class*="up_header"],
    .txv-pause-clean:not(.txv-edge-hover) [class*="up_title"],
    .txv-pause-clean:not(.txv-edge-hover) .plugin_ctrl_txp_bottom,
    .txv-pause-clean:not(.txv-edge-hover) .txp_bottom_controls,
    .txv-pause-clean:not(.txv-edge-hover) .txp_top_controls,
    .txv-pause-clean:not(.txv-edge-hover) [class*="play-title"],
    .txv-pause-clean:not(.txv-edge-hover) [class*="client-title"],
    .txv-pause-clean:not(.txv-edge-hover) .player-top-vip-slot,
    .txv-pause-clean:not(.txv-edge-hover) .txp_shadow_top,
    .txv-pause-clean:not(.txv-edge-hover) .txp_shadow_bottom,
    .txv-shot-hide .up_ctrl_top,
    .txv-shot-hide .up_ctrl_header,
    .txv-shot-hide .up_header,
    .txv-shot-hide .up_ctrl_bottom,
    .txv-shot-hide [class*="up_ctrl_top"],
    .txv-shot-hide [class*="up_ctrl_header"],
    .txv-shot-hide [class*="up_ctrl_mask"],
    .txv-shot-hide [class*="up_header"],
    .txv-shot-hide [class*="up_title"],
    .txv-shot-hide .plugin_ctrl_txp_bottom,
    .txv-shot-hide .txp_bottom_controls,
    .txv-shot-hide .txp_top_controls,
    .txv-shot-hide [class*="play-title"],
    .txv-shot-hide [class*="client-title"],
    .txv-shot-hide .player-top-vip-slot,
    .txv-shot-hide .txp_shadow_top,
    .txv-shot-hide .txp_shadow_bottom,
    .txv-shot-hide #__txv_hotkey_osd__ {
      opacity: 0 !important;
      pointer-events: none !important;
    }
    .txv-shot-hide,
    .txv-shot-hide * {
      transition: none !important;
    }
    html.txv-hide-cursor,
    html.txv-hide-cursor body,
    .txv-hide-cursor,
    .txv-hide-cursor * {
      cursor: none !important;
    }
    .txv-hide-cursor iframe {
      pointer-events: none !important;
      cursor: none !important;
    }
    html.txv-hide-wm #main-player [data-role="txp-ui-watermark-mod"],
    html.txv-hide-wm #main-player [data-role="txp-ui-watermark-mod"] img,
    html.txv-hide-wm #main-player .txp-watermark,
    html.txv-hide-wm #main-player .txp-watermark img,
    html.txv-hide-wm #main-player .txp_watermark,
    html.txv-hide-wm #main-player .txp_waterMark_pic,
    html.txv-hide-wm #main-player .up-watermark,
    html.txv-hide-wm #main-player .up_watermark,
    html.txv-hide-wm #main-player [class*="watermark" i],
    html.txv-hide-wm #main-player [data-role*="watermark" i],
    html.txv-hide-wm #player-component [data-role="txp-ui-watermark-mod"],
    html.txv-hide-wm #player-component [data-role="txp-ui-watermark-mod"] img,
    html.txv-hide-wm #player-component .txp-watermark,
    html.txv-hide-wm #player-component .txp-watermark img,
    html.txv-hide-wm .up-root [class*="watermark" i],
    html.txv-hide-wm .up-root [data-role*="watermark" i] {
      clip-path: inset(100%) !important;
    }
  `;

  function ensurePauseStyle(root = document) {
    if (!root) return;
    if (typeof root.getElementById === 'function' && root.getElementById(PAUSE_HIDE_STYLE_ID)) {
      return;
    }
    const isShadow = typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot;
    if (isShadow) {
      const style = (root.ownerDocument || document).createElement('style');
      style.id = PAUSE_HIDE_STYLE_ID;
      style.textContent = PAUSE_HIDE_CSS;
      root.appendChild(style);
      return;
    }
    if (!root.head) return;
    const style = root.createElement('style');
    style.id = PAUSE_HIDE_STYLE_ID;
    style.textContent = PAUSE_HIDE_CSS;
    root.head.appendChild(style);
  }

  function applySettingsToDoc(doc) {
    if (doc && doc.documentElement) {
      doc.documentElement.classList.toggle(
        'txv-hide-wm',
        Boolean(settings.enabled && settings.hideWatermark)
      );
    }
  }

  function applySettings() {
    applySettingsToDoc(document);
    syncPauseUI(window);
    if (!settings.enabled && rateRestoreTimer) {
      clearTimeout(rateRestoreTimer);
      rateRestoreTimer = null;
    }
    if (settings.enabled && settings.autoHideCursor) scheduleCursorHide(window);
    else showCursor(window);
    const pipWin = getPipWindow();
    if (pipWin) {
      applySettingsToDoc(pipWin.document);
      syncPauseUI(pipWin);
      if (settings.enabled && settings.autoHideCursor) scheduleCursorHide(pipWin);
      else showCursor(pipWin);
    }
  }

  function getPauseHost(win = window) {
    const doc = (win && win.document) || document;
    return (
      doc.querySelector('#main-player') ||
      doc.querySelector('.up-root') ||
      doc.querySelector('#player-component')
    );
  }

  function isPlayerPaused() {
    const playBtn = queryPlayer(['.up_btn_play', '.txp_btn_play']);
    if (playBtn) {
      const st = playBtn.getAttribute('data-status');
      if (st === 'play' || st === 'replay') return true;
      if (st === 'pause') return false;
      const cls = playBtn.className || '';
      if (cls.includes('play_btn_play')) return true;
      if (cls.includes('play_btn_pause')) return false;
    }
    const media = getDirectMedia();
    if (media && typeof media.paused === 'boolean') return media.paused;
    return false;
  }

  function shouldRevealPausedBars(win, host, target) {
    const doc = (win && win.document) || document;
    // 1. 正在播放器内输入（如发弹幕）时保持显示
    const active = getDeepActiveElement(doc);
    if (isEditableTarget(active) && host.contains(active)) return true;

    // 2. 鼠标正悬停在弹出的二级菜单（倍速/音量/设置等）上时保持显示
    if (target && target.closest) {
      if (target.closest('.up_popup, .txp_popup, .up_popup_playrate, .up_popup_volume')) {
        return true;
      }
    }

    // 3. 基于播放器自身矩形区域的相对位置判定（兼容普通小窗、网页全屏、真全屏）
    const ptr = pointerByWin.get(win);
    if (!ptr || !ptr.inside) return false;
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    const { x, y } = ptr;
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
      return false;
    }

    const topZone = Math.min(90, Math.max(48, rect.height * 0.16));
    const bottomZone = Math.min(120, Math.max(64, rect.height * 0.22));
    return y - rect.top <= topZone || rect.bottom - y <= bottomZone;
  }

  function getFullscreenElement(doc = document) {
    return doc.fullscreenElement || doc.webkitFullscreenElement || null;
  }

  function isWebFullscreen(doc = document) {
    const fakeBtn = queryPlayer(['.up_btn_fake', '.txp_btn_fake']);
    if (fakeBtn && fakeBtn.getAttribute('data-status') === 'true') return true;
    return Boolean(doc.querySelector('.txp-player--fake-fullscreen, .plugin_ctrl_fake_fullscreen'));
  }

  function isFullscreenOrWebFs(win = window) {
    const doc = (win && win.document) || document;
    if (getFullscreenElement(doc)) return true;
    if (isWebFullscreen(doc)) return true;
    const host = getPauseHost(win);
    if (host && win.innerWidth > 0 && win.innerHeight > 0) {
      const rect = host.getBoundingClientRect();
      if (rect.width >= win.innerWidth * 0.92 && rect.height >= win.innerHeight * 0.88) {
        return true;
      }
    }
    return false;
  }

  function showCursor(win = window) {
    const prev = cursorTimers.get(win);
    if (prev) {
      clearTimeout(prev);
      cursorTimers.delete(win);
    }
    const doc = (win && win.document) || document;
    if (doc && doc.documentElement) {
      doc.documentElement.classList.remove('txv-hide-cursor');
    }
    const host = getPauseHost(win);
    if (host) host.classList.remove('txv-hide-cursor');
    const fsEl = doc ? getFullscreenElement(doc) : null;
    if (fsEl && fsEl !== host) fsEl.classList.remove('txv-hide-cursor');
  }

  function scheduleCursorHide(win = window, target = null) {
    showCursor(win);
    if (!settings.enabled || !settings.autoHideCursor) return;
    const doc = (win && win.document) || document;
    if (!doc || doc.visibilityState !== 'visible') return;
    if (!isFullscreenOrWebFs(win)) return;
    if (target && target.closest && target.closest('.up_popup, .txp_popup')) return;
    const active = getDeepActiveElement(doc);
    const host = getPauseHost(win);
    if (host && isEditableTarget(active) && host.contains(active)) return;
    if (isPlayerPaused() && host && shouldRevealPausedBars(win, host, target)) return;

    const timer = setTimeout(() => {
      cursorTimers.delete(win);
      if (!doc || doc.visibilityState !== 'visible') return;
      if (!isFullscreenOrWebFs(win)) return;
      const curHost = getPauseHost(win);
      const curActive = getDeepActiveElement(doc);
      if (curHost && isEditableTarget(curActive) && curHost.contains(curActive)) return;
      if (isPlayerPaused() && curHost && shouldRevealPausedBars(win, curHost, target)) return;
      ensurePauseStyle(doc);
      if (doc.documentElement) doc.documentElement.classList.add('txv-hide-cursor');
      if (curHost) {
        curHost.classList.add('txv-hide-cursor');
        if (curHost.shadowRoot) ensurePauseStyle(curHost.shadowRoot);
      }
      const fsEl = getFullscreenElement(doc);
      if (fsEl && fsEl !== curHost) fsEl.classList.add('txv-hide-cursor');
      if (fsEl && fsEl.shadowRoot) ensurePauseStyle(fsEl.shadowRoot);
    }, CURSOR_HIDE_DELAY);
    cursorTimers.set(win, timer);
  }

  function syncPauseUI(win = window, target = null) {
    const host = getPauseHost(win);
    if (!host) return;
    if (!settings.enabled || !settings.pauseHideBars) {
      host.classList.remove('txv-pause-clean', 'txv-edge-hover');
      return;
    }
    const paused = isPlayerPaused();
    if (!paused) {
      if (host.classList.contains('txv-pause-clean')) {
        host.classList.remove('txv-pause-clean', 'txv-edge-hover');
      }
      return;
    }
    ensurePauseStyle(host.ownerDocument);
    if (!host.classList.contains('txv-pause-clean')) {
      host.classList.add('txv-pause-clean');
    }
    const reveal = shouldRevealPausedBars(win, host, target);
    if (reveal) showCursor(win);
    if (reveal !== host.classList.contains('txv-edge-hover')) {
      host.classList.toggle('txv-edge-hover', reveal);
    }
  }

  function schedulePauseSync(win = window) {
    const prev = pauseSyncTimers.get(win);
    if (prev) {
      clearTimeout(prev.t1);
      clearTimeout(prev.t2);
    }
    const t1 = setTimeout(() => {
      syncPauseUI(win);
      if (isFullscreenOrWebFs(win)) {
        if (!cursorTimers.has(win) && !win.document.documentElement.classList.contains('txv-hide-cursor')) {
          scheduleCursorHide(win);
        }
      }
    }, 70);
    const t2 = setTimeout(() => {
      syncPauseUI(win);
      if (isFullscreenOrWebFs(win)) {
        if (!cursorTimers.has(win) && !win.document.documentElement.classList.contains('txv-hide-cursor')) {
          scheduleCursorHide(win);
        }
      }
    }, 240);
    pauseSyncTimers.set(win, { t1, t2 });
  }

  // ---------- 轻量 DOM 工具（仅在按键时按需查询，零启动开销） ----------

  function getPipWindow() {
    try {
      const dpip = window.documentPictureInPicture;
      if (dpip && dpip.window && !dpip.window.closed) return dpip.window;
    } catch (_) {}
    return null;
  }

  function getPlayerRoot() {
    const pipWin = getPipWindow();
    const pipDoc = pipWin ? pipWin.document : null;
    return (
      (pipDoc && (pipDoc.querySelector('#main-player') || pipDoc.querySelector('.up-root'))) ||
      document.querySelector('#main-player') ||
      document.querySelector('#player-component') ||
      document.querySelector('.up-root') ||
      document.querySelector('fake-iframe-video') ||
      document.querySelector('video')
    );
  }

  function deepQuery(selector, root = document) {
    if (!root || !root.querySelector) return null;
    const direct = root.querySelector(selector);
    if (direct) return direct;
    const nodes = root.querySelectorAll('*');
    for (let i = 0; i < nodes.length; i++) {
      const sr = nodes[i].shadowRoot;
      if (sr) {
        const found = deepQuery(selector, sr);
        if (found) return found;
      }
    }
    return null;
  }

  function deepQueryAll(selector, root = document, out = []) {
    if (!root || !root.querySelectorAll) return out;
    const list = root.querySelectorAll(selector);
    for (let i = 0; i < list.length; i++) out.push(list[i]);
    const nodes = root.querySelectorAll('*');
    for (let i = 0; i < nodes.length; i++) {
      const sr = nodes[i].shadowRoot;
      if (sr) deepQueryAll(selector, sr, out);
    }
    return out;
  }

  function getDeepActiveElement(doc = document) {
    let el = doc.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) {
      el = el.shadowRoot.activeElement;
    }
    return el;
  }

  function isEditableTarget(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
    if (typeof el.getAttribute === 'function' && el.getAttribute('contenteditable') === 'true') {
      return true;
    }
    return false;
  }

  function isPlayerControlFocused(el) {
    if (!el || !el.closest) return false;
    return Boolean(el.closest('.up_btn, .barrage-switch'));
  }

  function queryPlayer(selectors) {
    const pipWin = getPipWindow();
    const pipDoc = pipWin ? pipWin.document : null;
    const roots = [];
    if (pipDoc) roots.push(pipDoc);
    const mainPlayer = document.querySelector('#main-player');
    if (mainPlayer) roots.push(mainPlayer);
    roots.push(document);
    for (const sel of selectors) {
      for (const root of roots) {
        const el = deepQuery(sel, root);
        if (el) return el;
      }
    }
    return null;
  }

  // ---------- OSD 轻提示（按需创建，pointer-events: none） ----------

  function getOsdMount(targetDoc, targetWin, fsEl, pipDoc) {
    if (pipDoc) {
      return {
        container: pipDoc.querySelector('.up-root') || pipDoc.body,
        mode: 'absolute',
        usePopover: false,
      };
    }
    if (fsEl) {
      if (fsEl.shadowRoot) {
        return { container: fsEl.shadowRoot, mode: 'fixed', usePopover: false };
      }
      if (fsEl.tagName !== 'VIDEO' && fsEl.tagName !== 'IFRAME') {
        return { container: fsEl, mode: 'fixed', usePopover: false };
      }
      const canPopover =
        typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype;
      return { container: targetDoc.body, mode: 'fixed', usePopover: canPopover };
    }
    const host = getPauseHost(targetWin) || getPlayerRoot();
    if (host && host.shadowRoot) {
      return { container: host.shadowRoot, mode: 'absolute', usePopover: false };
    }
    if (host && host.tagName !== 'VIDEO' && host.tagName !== 'IFRAME') {
      return { container: host, mode: 'absolute', usePopover: false };
    }
    return { container: targetDoc.body, mode: 'fixed', usePopover: false };
  }

  function showOSD(content, duration = 900) {
    const pipWin = getPipWindow();
    const pipDoc = pipWin ? pipWin.document : null;
    const targetDoc = pipDoc || document;
    const targetWin = pipWin || window;
    const fsEl = getFullscreenElement(targetDoc);
    const { container: mount, mode, usePopover } = getOsdMount(targetDoc, targetWin, fsEl, pipDoc);
    if (!mount) return;

    let el = osdByDoc.get(targetDoc) || null;
    if (!el) {
      el = targetDoc.createElement('div');
      el.id = '__txv_hotkey_osd__';
      el.style.cssText = [
        `position: ${mode}`,
        'inset: auto',
        'margin: 0',
        'border: none',
        'left: 50%',
        'top: 14%',
        'transform: translateX(-50%)',
        'z-index: 2147483647',
        'pointer-events: none',
        'padding: 8px 16px',
        'border-radius: 6px',
        'background: rgba(15, 15, 18, 0.80)',
        'color: #fff',
        'font: 500 15px/1.3 -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
        'letter-spacing: 0.2px',
        'white-space: nowrap',
        'box-shadow: 0 2px 10px rgba(0,0,0,0.35)',
        'transition: opacity 0.16s ease',
        'opacity: 0',
      ].join(';');
      osdByDoc.set(targetDoc, el);
    }

    el.style.position = mode;
    el.style.inset = 'auto';
    el.style.margin = '0';
    el.style.border = 'none';
    el.style.left = '50%';
    el.style.top = '14%';
    el.style.transform = 'translateX(-50%)';

    if (usePopover) {
      if (el.getAttribute('popover') !== 'manual') {
        el.setAttribute('popover', 'manual');
      }
    } else if (el.hasAttribute('popover')) {
      try {
        if (typeof el.hidePopover === 'function' && el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch (_) {}
      el.removeAttribute('popover');
    }

    if (el.parentNode !== mount) {
      if (mode === 'absolute' && mount.nodeType === 1 && mount !== targetDoc.body) {
        const cs = targetWin.getComputedStyle(mount);
        if (cs.position === 'static') mount.style.position = 'relative';
      }
      mount.appendChild(el);
    }

    if (osdTimer) {
      clearTimeout(osdTimer);
      osdTimer = null;
    }
    if (osdHideTimer) {
      clearTimeout(osdHideTimer);
      osdHideTimer = null;
    }

    if (content && typeof content === 'object' && content.title) {
      el.textContent = '';
      const wrap = targetDoc.createElement('div');
      wrap.style.cssText = 'display:inline-flex;align-items:center;gap:12px;';

      const titleEl = targetDoc.createElement('span');
      titleEl.textContent = content.title;
      titleEl.style.cssText = 'font-size:15px;font-weight:500;line-height:1.3;color:#fff;';
      wrap.appendChild(titleEl);

      if (Array.isArray(content.rows) && content.rows.length > 0) {
        const gridEl = targetDoc.createElement('div');
        gridEl.style.cssText =
          'display:grid;grid-template-columns:auto auto;column-gap:10px;row-gap:2px;' +
          'padding-left:12px;border-left:1px solid rgba(255,255,255,0.22);' +
          'font-size:12.5px;line-height:1.35;font-weight:400;';

        for (const [label, value] of content.rows) {
          const labelEl = targetDoc.createElement('span');
          labelEl.textContent = label;
          labelEl.style.cssText = 'color:rgba(255,255,255,0.72);text-align:left;';

          const valEl = targetDoc.createElement('span');
          valEl.textContent = value;
          valEl.style.cssText = 'color:#fff;text-align:right;font-variant-numeric:tabular-nums;';

          gridEl.appendChild(labelEl);
          gridEl.appendChild(valEl);
        }
        wrap.appendChild(gridEl);
      }

      el.appendChild(wrap);
    } else {
      el.textContent = content;
    }

    if (usePopover && typeof el.showPopover === 'function') {
      try {
        if (el.matches(':popover-open')) el.hidePopover();
        el.showPopover();
        if (!el.matches(':popover-open')) {
          el.removeAttribute('popover');
        }
      } catch (_) {
        el.removeAttribute('popover');
      }
    }
    el.style.opacity = '1';

    osdTimer = setTimeout(() => {
      osdTimer = null;
      el.style.opacity = '0';
      osdHideTimer = setTimeout(() => {
        osdHideTimer = null;
        try {
          if (typeof el.hidePopover === 'function' && el.matches(':popover-open')) {
            el.hidePopover();
          }
        } catch (_) {}
      }, 180);
    }, duration);
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '--:--';
    const total = Math.floor(sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function getEffectiveFps() {
    if (detectedFps && detectedFps > 0) return detectedFps;
    const label = getDefinitionLabel().toUpperCase();
    if (/60\s*(?:FPS|帧)/.test(label)) return 60;
    return Math.round(1 / FRAME_STEP);
  }

  function formatFrameTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '--:-- [--/--帧]';
    const fps = getEffectiveFps();
    const displayFps = Math.round(fps);
    const totalFrames = Math.max(0, Math.round(sec * fps));
    const wholeSec = Math.floor(totalFrames / displayFps);
    const frameIdx = totalFrames - wholeSec * displayFps;
    return `${formatTime(wholeSec)} [${String(frameIdx).padStart(2, '0')}/${displayFps}帧]`;
  }

  function formatSeekOSD(label, sec, precise) {
    return precise ? `${label} · ${formatFrameTime(sec)}` : `${label} (${formatTime(sec)})`;
  }

  function parseTime(str) {
    if (!str) return NaN;
    const m = str.trim().match(/(?:(\d+):)?(\d{1,2}):(\d{2})/);
    if (!m) return NaN;
    const h = m[1] ? parseInt(m[1], 10) : 0;
    const min = parseInt(m[2], 10);
    const sec = parseInt(m[3], 10);
    return h * 3600 + min * 60 + sec;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  // ---------- 探测播放器实例 / 媒体元素 ----------

  function getDirectMedia() {
    const candidates = [
      ...deepQueryAll('video'),
      ...deepQueryAll('fake-iframe-video'),
    ];
    for (const el of candidates) {
      if (
        el &&
        typeof el.currentTime === 'number' &&
        Number.isFinite(el.duration) &&
        el.duration > 0
      ) {
        return el;
      }
    }
    return candidates[0] || null;
  }

  function looksLikePlayer(obj) {
    if (!obj || typeof obj !== 'object') return false;
    const hasSeek =
      typeof obj.seekTo === 'function' ||
      typeof obj.seek === 'function' ||
      typeof obj.setCurrentTime === 'function';
    const hasTime =
      typeof obj.currentTime === 'number' ||
      typeof obj.getCurrentTime === 'function' ||
      typeof obj.duration === 'number' ||
      typeof obj.getDuration === 'function';
    return hasSeek && hasTime;
  }

  function findPlayerInstance() {
    // 1. 常见 DOM 挂载属性 / Vue 内部属性
    const hosts = [
      document.querySelector('#player-component'),
      document.querySelector('#main-player'),
      document.querySelector('.up-root'),
      document.querySelector('fake-iframe-video'),
    ].filter(Boolean);

    const visited = new Set();
    const queue = [];

    for (const h of hosts) {
      try {
        const keys = Object.getOwnPropertyNames(h);
        for (const k of keys) {
          if (/player|uni|txp|__vue|ctrl|core|api|instance|video/i.test(k)) {
            const val = h[k];
            if (val && typeof val === 'object') queue.push({ obj: val, depth: 0 });
          }
        }
      } catch (_) {}
    }

    // 2. window 上的候选键
    try {
      const wKeys = Object.getOwnPropertyNames(window);
      for (const k of wKeys) {
        if (/player|txp|uniplayer|tenvideo/i.test(k)) {
          try {
            const val = window[k];
            if (val && typeof val === 'object') queue.push({ obj: val, depth: 0 });
          } catch (_) {}
        }
      }
    } catch (_) {}

    // 有界广度搜索，最多检查 120 个对象，避免任何性能开销
    let checks = 0;
    while (queue.length > 0 && checks < 120) {
      const { obj, depth } = queue.shift();
      if (!obj || typeof obj !== 'object' || visited.has(obj)) continue;
      if (obj instanceof Node || obj === window || obj === document) continue;
      visited.add(obj);
      checks++;

      if (looksLikePlayer(obj)) return obj;
      if (depth >= 2) continue;

      try {
        const keys = Object.keys(obj);
        for (let i = 0; i < Math.min(keys.length, 40); i++) {
          const k = keys[i];
          if (/player|core|api|video|media|instance|exposed|setupState|ctx|proxy/i.test(k)) {
            const val = obj[k];
            if (val && typeof val === 'object' && !visited.has(val)) {
              queue.push({ obj: val, depth: depth + 1 });
            }
          }
        }
      } catch (_) {}
    }
    return null;
  }

  function getProgressInfo() {
    const bar = queryPlayer(['.up_progress_bar_container', '.txp_progress_bar_container']);
    const curEl = queryPlayer(['.up_time_current', '.txp_time_current']);
    const durEl = queryPlayer(['.up_time_duration', '.txp_time_duration']);

    let duration = parseTime(durEl ? durEl.textContent : '');
    let current = parseTime(curEl ? curEl.textContent : '');
    let ratio = NaN;

    if (bar) {
      const inlineVar = bar.style.getPropertyValue('--up-play') ||
        window.getComputedStyle(bar).getPropertyValue('--up-play');
      const parsed = parseFloat(inlineVar);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
        ratio = parsed;
      }
    }

    if (Number.isFinite(ratio) && Number.isFinite(duration) && duration > 0) {
      current = ratio * duration;
    } else if (Number.isFinite(current) && Number.isFinite(duration) && duration > 0) {
      ratio = current / duration;
    }

    return { bar, current, duration, ratio };
  }

  function dispatchMouseClickAt(el, clientX, clientY) {
    const opts = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX,
      clientY,
      button: 0,
      buttons: 1,
    };
    try {
      el.dispatchEvent(new PointerEvent('pointerenter', { ...opts, buttons: 0 }));
      el.dispatchEvent(new PointerEvent('pointermove', { ...opts, buttons: 0 }));
      el.dispatchEvent(new PointerEvent('pointerdown', opts));
      el.dispatchEvent(new MouseEvent('mousedown', opts));
      el.dispatchEvent(new PointerEvent('pointerup', { ...opts, buttons: 0 }));
      el.dispatchEvent(new MouseEvent('mouseup', { ...opts, buttons: 0 }));
      el.dispatchEvent(new MouseEvent('click', { ...opts, buttons: 0 }));
    } catch (_) {
      el.dispatchEvent(new MouseEvent('mousedown', opts));
      el.dispatchEvent(new MouseEvent('mouseup', { ...opts, buttons: 0 }));
      el.dispatchEvent(new MouseEvent('click', { ...opts, buttons: 0 }));
    }
  }

  function dispatchHover(el, enter) {
    if (!el) return;
    const type = enter ? 'mouseenter' : 'mouseleave';
    const overType = enter ? 'mouseover' : 'mouseout';
    const rect = el.getBoundingClientRect();
    const opts = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
    };
    try {
      el.dispatchEvent(new PointerEvent(enter ? 'pointerenter' : 'pointerleave', opts));
    } catch (_) {}
    el.dispatchEvent(new MouseEvent(type, { ...opts, bubbles: false }));
    el.dispatchEvent(new MouseEvent(overType, opts));
  }

  // ---------- 动作实现 ----------

  function seekToTarget(targetSec, label, precise = false) {
    const now = Date.now();
    // 1. 直接控制 video / fake-iframe-video（若暴露媒体属性）
    const media = getDirectMedia();
    if (
      media &&
      typeof media.currentTime === 'number' &&
      Number.isFinite(media.duration) &&
      media.duration > 0
    ) {
      const clamped = clamp(targetSec, 0, media.duration);
      try {
        media.currentTime = clamped;
        lastSeekHint = { time: clamped, ts: now };
        showOSD(formatSeekOSD(label, clamped, precise));
        return true;
      } catch (_) {}
    }

    // 2. 尝试播放器实例 API
    const player = findPlayerInstance();
    if (player) {
      try {
        const dur =
          typeof player.getDuration === 'function'
            ? player.getDuration()
            : player.duration;
        const clamped =
          Number.isFinite(dur) && dur > 0 ? clamp(targetSec, 0, dur) : Math.max(0, targetSec);
        if (typeof player.seekTo === 'function') {
          player.seekTo(clamped);
        } else if (typeof player.seek === 'function') {
          player.seek(clamped);
        } else if (typeof player.setCurrentTime === 'function') {
          player.setCurrentTime(clamped);
        }
        lastSeekHint = { time: clamped, ts: now };
        showOSD(formatSeekOSD(label, clamped, precise));
        return true;
      } catch (_) {}
    }

    // 3. 回退：点击 UniPlayer 进度条
    const info = getProgressInfo();
    if (info.bar && Number.isFinite(info.duration) && info.duration > 0) {
      const rect = info.bar.getBoundingClientRect();
      if (rect.width > 0) {
        const clamped = clamp(targetSec, 0, info.duration);
        const ratio = clamp(clamped / info.duration, 0, 1);
        const x = rect.left + clamp(ratio * rect.width, 1, rect.width - 1);
        const y = rect.top + rect.height / 2;
        dispatchMouseClickAt(info.bar, x, y);
        lastSeekHint = { time: clamped, ts: now };
        showOSD(formatSeekOSD(label, clamped, precise));
        return true;
      }
    }

    showOSD(`${label}`);
    return false;
  }

  function getCurrentTimeAndDuration() {
    const now = Date.now();
    let cur = NaN;
    let dur = NaN;

    const media = getDirectMedia();
    if (
      media &&
      typeof media.currentTime === 'number' &&
      Number.isFinite(media.duration) &&
      media.duration > 0
    ) {
      cur = media.currentTime;
      dur = media.duration;
    } else {
      const player = findPlayerInstance();
      if (player) {
        try {
          const pCur =
            typeof player.getCurrentTime === 'function'
              ? player.getCurrentTime()
              : player.currentTime;
          const pDur =
            typeof player.getDuration === 'function'
              ? player.getDuration()
              : player.duration;
          if (Number.isFinite(pCur)) cur = pCur;
          if (Number.isFinite(pDur) && pDur > 0) dur = pDur;
        } catch (_) {}
      }
    }

    if (!Number.isFinite(dur) || dur <= 0 || !Number.isFinite(cur)) {
      const info = getProgressInfo();
      if (!Number.isFinite(cur) && Number.isFinite(info.current)) cur = info.current;
      if ((!Number.isFinite(dur) || dur <= 0) && Number.isFinite(info.duration)) dur = info.duration;
    }

    // 连续快速按键时使用最近一次目标时间避免读到未刷新的旧值
    if (now - lastSeekHint.ts < 450 && Number.isFinite(lastSeekHint.time)) {
      cur = lastSeekHint.time;
    }

    return { cur, dur };
  }

  function getDefinitionLabel() {
    const defEl = queryPlayer([
      '.up_btn_definition .up_label',
      '.up_btn_definition',
      '.txp_btn_definition .txp_label',
      '.txp_btn_definition',
    ]);
    return defEl ? (defEl.textContent || '').trim() : '';
  }

  function snapToStandardFps(rawFps) {
    if (!Number.isFinite(rawFps) || rawFps < 15 || rawFps > 125) return null;
    let best = null;
    let bestDiff = Infinity;
    for (const std of STANDARD_FPS) {
      const diff = Math.abs(rawFps - std) / std;
      if (diff < bestDiff) {
        bestDiff = diff;
        best = std;
      }
    }
    return best !== null && bestDiff <= 0.06 ? best : Math.round(rawFps);
  }

  function startFpsProbe(force = false) {
    const key = `${location.href}|${getDefinitionLabel()}`;
    if (fpsSampling) return;
    if (!force && fpsSampledKey === key) return;
    if (force || fpsSampledKey !== key) {
      detectedFps = null;
    }

    const media = getDirectMedia();
    if (
      !media ||
      media.paused ||
      typeof media.requestVideoFrameCallback !== 'function'
    ) {
      return;
    }

    fpsSampling = true;
    const probeKey = key;
    const samples = [];
    let lastTime = null;
    let lastFrames = null;
    let calls = 0;
    const MAX_SAMPLES = 6;
    const MAX_CALLS = 18;

    const finish = () => {
      fpsSampling = false;
      if (samples.length >= 3) {
        samples.sort((a, b) => a - b);
        const mid = Math.floor(samples.length / 2);
        const med =
          samples.length % 2 === 1
            ? samples[mid]
            : (samples[mid - 1] + samples[mid]) / 2;
        const snapped = snapToStandardFps(1 / med);
        if (snapped) {
          detectedFps = snapped;
          fpsSampledKey = probeKey;
        }
      }
    };

    const onFrame = (_now, metadata) => {
      if (!metadata || media.paused || `${location.href}|${getDefinitionLabel()}` !== probeKey) {
        finish();
        return;
      }
      calls++;
      const t = metadata.mediaTime;
      const f = typeof metadata.presentedFrames === 'number' ? metadata.presentedFrames : null;

      if (lastTime !== null && Number.isFinite(t)) {
        const dt = t - lastTime;
        const df = f !== null && lastFrames !== null ? f - lastFrames : 1;
        if (df === 1 && dt > 0.006 && dt < 0.09) {
          samples.push(dt);
        }
      }
      lastTime = t;
      lastFrames = f;

      if (samples.length >= MAX_SAMPLES || calls >= MAX_CALLS) {
        finish();
        return;
      }
      try {
        media.requestVideoFrameCallback(onFrame);
      } catch (_) {
        finish();
      }
    };

    try {
      media.requestVideoFrameCallback(onFrame);
    } catch (_) {
      fpsSampling = false;
    }
  }

  function getDynamicFrameStep() {
    const label = getDefinitionLabel().toUpperCase();
    const key = `${location.href}|${getDefinitionLabel()}`;
    if (fpsSampledKey !== key && !fpsSampling) {
      startFpsProbe();
    }
    if (detectedFps && detectedFps > 0) return 1 / detectedFps;
    // 明确标注 60 帧时使用 1/60s，其余（24/25/30fps 及未标注帧率的臻彩档）默认 1/25s（0.04s）
    if (/60\s*(?:FPS|帧)/.test(label)) return 1 / 60;
    return FRAME_STEP;
  }

  function stepFrame(dir) {
    // 若当前正在播放，逐帧前先自动暂停，避免画面继续跑走
    if (!isPlayerPaused()) {
      const btn = queryPlayer(['.up_btn_play', '.txp_btn_play']);
      if (btn) {
        btn.click();
        schedulePauseSync(getPipWindow() || window);
      } else {
        const media = getDirectMedia();
        if (media && typeof media.pause === 'function') media.pause();
      }
    }

    const step = getDynamicFrameStep();
    const { cur, dur } = getCurrentTimeAndDuration();
    const label = dir > 0 ? '下一帧' : '上一帧';
    if (!Number.isFinite(cur)) {
      showOSD(label);
      return;
    }
    const target = Number.isFinite(dur) && dur > 0 ? clamp(cur + dir * step, 0, dur) : Math.max(0, cur + dir * step);
    seekToTarget(target, label, true);
  }

  function seekBy(deltaSec) {
    const { cur, dur } = getCurrentTimeAndDuration();
    if (!Number.isFinite(cur)) {
      showOSD(deltaSec > 0 ? `快进 ${deltaSec}秒` : `快退 ${Math.abs(deltaSec)}秒`);
      return;
    }
    const label = deltaSec > 0 ? `快进 ${deltaSec}秒` : `快退 ${Math.abs(deltaSec)}秒`;
    const target = Number.isFinite(dur) && dur > 0 ? clamp(cur + deltaSec, 0, dur) : Math.max(0, cur + deltaSec);
    seekToTarget(target, label);
  }

  function togglePlay() {
    const btn = queryPlayer(['.up_btn_play', '.txp_btn_play']);
    if (btn) {
      const beforeStatus = btn.getAttribute('data-status');
      const beforeLabel = btn.getAttribute('aria-label') || '';
      const media = getDirectMedia();
      const beforePaused = media && typeof media.paused === 'boolean' ? media.paused : null;

      btn.click();

      setTimeout(() => {
        const afterStatus = btn.getAttribute('data-status');
        const afterLabel = btn.getAttribute('aria-label') || '';
        const afterPaused = media && typeof media.paused === 'boolean' ? media.paused : null;
        const btnChanged = afterStatus !== beforeStatus || afterLabel !== beforeLabel;

        if (btnChanged) {
          if (afterStatus === 'play' || afterStatus === 'replay' || afterLabel === '播放') {
            showOSD('已暂停');
          } else if (afterStatus === 'pause' || afterLabel === '暂停') {
            showOSD('播放');
          }
        } else if (afterPaused !== null && afterPaused !== beforePaused) {
          showOSD(afterPaused ? '已暂停' : '播放（缓冲中）');
        } else if (afterPaused === false) {
          showOSD('播放（缓冲中）');
        } else if (beforeStatus === 'play' || beforeStatus === 'replay' || beforeLabel === '播放') {
          showOSD('缓冲中…');
        } else {
          showOSD('已暂停');
        }

        syncPauseUI(getPipWindow() || window);
      }, 90);
      schedulePauseSync(getPipWindow() || window);
      return;
    }
    const media = getDirectMedia();
    if (media && typeof media.play === 'function' && typeof media.pause === 'function') {
      if (media.paused) {
        media.play();
        showOSD('播放');
      } else {
        media.pause();
        showOSD('已暂停');
      }
      schedulePauseSync(getPipWindow() || window);
    }
  }

  function toggleFullscreen() {
    pendingWebFsAfterExit = false;
    if (getFullscreenElement(document)) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      showCursor(window);
      return;
    }
    const btn = queryPlayer(['.up_btn_fullscreen', '.txp_btn_fullscreen']);
    if (btn) {
      btn.click();
      return;
    }
    const root = getPlayerRoot();
    if (root && root.requestFullscreen) {
      root.requestFullscreen().catch(() => {});
    }
  }

  function toggleWebFullscreen() {
    if (getFullscreenElement(document)) {
      pendingWebFsAfterExit = true;
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {
          pendingWebFsAfterExit = false;
        });
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
      return;
    }
    const btn = queryPlayer(['.up_btn_fake', '.txp_btn_fake']);
    if (btn) {
      btn.click();
      setTimeout(() => {
        const isWebFs = isWebFullscreen(document);
        showOSD(isWebFs ? '网页全屏' : '退出网页全屏');
        if (isWebFs) scheduleCursorHide(window);
        else showCursor(window);
      }, 60);
    }
  }

  function handleFullscreenChange(win = window) {
    const doc = (win && win.document) || document;
    const isNowFs = Boolean(getFullscreenElement(doc));
    if (isNowFs === lastFsState) return;
    lastFsState = isNowFs;
    if (!settings.enabled) return;

    if (isNowFs) {
      pendingWebFsAfterExit = false;
      showOSD('全屏');
      schedulePauseSync(win);
      scheduleCursorHide(win);
      setTimeout(() => {
        if (
          !cursorTimers.has(win) &&
          !win.document.documentElement.classList.contains('txv-hide-cursor')
        ) {
          scheduleCursorHide(win);
        }
      }, 400);
      return;
    }

    if (pendingWebFsAfterExit) {
      pendingWebFsAfterExit = false;
      const alreadyWebFs = isWebFullscreen(doc);
      if (!alreadyWebFs) {
        const fakeBtn = queryPlayer(['.up_btn_fake', '.txp_btn_fake']);
        if (fakeBtn) fakeBtn.click();
      }
      setTimeout(() => {
        showOSD('网页全屏');
        schedulePauseSync(win);
        scheduleCursorHide(win);
      }, alreadyWebFs ? 0 : 60);
      setTimeout(() => {
        if (
          !cursorTimers.has(win) &&
          !win.document.documentElement.classList.contains('txv-hide-cursor')
        ) {
          scheduleCursorHide(win);
        }
      }, 400);
      return;
    }

    // 严格互斥：退出原生全屏时顺带清掉底层残留的网页全屏，直接回到普通小窗
    if (isWebFullscreen(doc)) {
      const fakeBtn = queryPlayer(['.up_btn_fake', '.txp_btn_fake']);
      if (fakeBtn) fakeBtn.click();
    }
    showOSD('退出全屏');
    showCursor(win);
    schedulePauseSync(win);
  }

  function togglePiP() {
    // 1. 腾讯视频新版使用 Document Picture-in-Picture 弹窗
    const pipWin = getPipWindow();
    if (pipWin) {
      const pipDoc = pipWin.document;
      const exitBtn =
        deepQuery('.up_btn_pip[data-status="true"]', pipDoc) ||
        deepQuery('[aria-label*="退出画中画"], [title*="退出画中画"]', pipDoc) ||
        deepQuery('.up_btn_pip, .txp_btn_pip', pipDoc);
      if (exitBtn) {
        exitBtn.click();
        setTimeout(() => {
          const stillOpen = getPipWindow();
          if (stillOpen) {
            try { stillOpen.close(); } catch (_) {}
          }
        }, 80);
      } else {
        try { pipWin.close(); } catch (_) {}
      }
      setTimeout(() => showOSD('已退出画中画'), 120);
      return;
    }

    // 2. 兼容传统 <video> 画中画
    if (document.pictureInPictureElement && document.exitPictureInPicture) {
      document.exitPictureInPicture().catch(() => {});
      showOSD('已退出画中画');
      return;
    }

    // 3. 进入画中画（并兜底绑定浮动窗口按键监听）
    const btn = queryPlayer(['.up_btn_pip', '.txp_btn_pip']);
    if (btn) {
      btn.click();
      setTimeout(() => {
        const w = getPipWindow();
        if (w) attachKeyListeners(w);
      }, 250);
    }
  }

  function toggleDanmaku() {
    const btn = queryPlayer([
      '.barrage-control-v2 > .barrage-switch',
      '.barrage-switch',
      '.txp_btn_barrage',
    ]);
    if (!btn) {
      showOSD('未找到弹幕开关');
      return;
    }
    const beforeTitle = btn.getAttribute('title') || '';
    btn.click();
    setTimeout(() => {
      const afterTitle = btn.getAttribute('title') || '';
      if (afterTitle.includes('关闭')) showOSD('弹幕已开启');
      else if (afterTitle.includes('开启') || afterTitle.includes('打开')) showOSD('弹幕已关闭');
      else if (beforeTitle.includes('关闭')) showOSD('弹幕已关闭');
      else if (beforeTitle.includes('开启') || beforeTitle.includes('打开')) showOSD('弹幕已开启');
      else showOSD('已切换弹幕');
    }, 80);
  }

  function toggleMute() {
    const btn = queryPlayer([
      '.up_btn_volume > div[role="button"]',
      '.up_btn_volume > [role="button"]',
      '.up_btn_volume',
      '.txp_btn_volume',
    ]);
    if (btn) {
      btn.click();
      setTimeout(() => {
        const container = queryPlayer(['.up_btn_volume']);
        const status = container ? container.getAttribute('data-status') : '';
        const label = btn.getAttribute('aria-label') || '';
        if (status === 'mute' || label.includes('取消静音')) showOSD('已静音');
        else showOSD('已取消静音');
      }, 60);
      return;
    }
    const media = getDirectMedia();
    if (media && typeof media.muted === 'boolean') {
      media.muted = !media.muted;
      showOSD(media.muted ? '已静音' : '已取消静音');
    }
  }

  function adjustVolume(deltaPercent) {
    const now = Date.now();
    // 1. 直接媒体属性
    const media = getDirectMedia();
    if (media && typeof media.volume === 'number') {
      try {
        const base =
          now - lastVolumeHint.ts < 450 && lastVolumeHint.value !== null
            ? lastVolumeHint.value
            : Math.round(media.volume * 100);
        const next = clamp(base + deltaPercent, 0, 100);
        if (deltaPercent > 0 && media.muted) media.muted = false;
        media.volume = next / 100;
        lastVolumeHint = { value: next, ts: now };
        showOSD(`音量 ${next}%`);
        return;
      } catch (_) {}
    }

    // 2. 播放器实例 API
    const player = findPlayerInstance();
    if (player && typeof player.setVolume === 'function') {
      try {
        const curVol =
          typeof player.getVolume === 'function'
            ? player.getVolume()
            : typeof player.volume === 'number'
            ? player.volume
            : NaN;
        if (Number.isFinite(curVol)) {
          const isNorm = curVol <= 1 && curVol >= 0 && !Number.isInteger(curVol) || (curVol === 1 && player.volume <= 1);
          const curPct = isNorm ? Math.round(curVol * 100) : Math.round(curVol);
          const base =
            now - lastVolumeHint.ts < 450 && lastVolumeHint.value !== null
              ? lastVolumeHint.value
              : curPct;
          const next = clamp(base + deltaPercent, 0, 100);
          player.setVolume(isNorm ? next / 100 : next);
          lastVolumeHint = { value: next, ts: now };
          showOSD(`音量 ${next}%`);
          return;
        }
      } catch (_) {}
    }

    // 3. 回退：操作 UniPlayer / ThumbPlayer 音量滑块
    const group = queryPlayer(['.up_volume_group', '.up_btn_volume', '.txp_btn_volume']);
    const volBtn = queryPlayer(['.up_btn_volume', '.txp_btn_volume']);
    if (!volBtn) return;

    dispatchHover(group, true);
    dispatchHover(volBtn, true);

    const applySlider = () => {
      const textEl = queryPlayer(['.up_volume_text', '.txp_volume_text']);
      const rangeEl = queryPlayer(['.up_volume_range', '.txp_volume_range', '.txp_volume_bar']);
      if (!rangeEl) {
        dispatchHover(volBtn, false);
        dispatchHover(group, false);
        return;
      }
      const parsed = parseInt((textEl && textEl.textContent) || '', 10);
      const base =
        now - lastVolumeHint.ts < 450 && lastVolumeHint.value !== null
          ? lastVolumeHint.value
          : Number.isFinite(parsed)
          ? parsed
          : 50;
      const next = clamp(base + deltaPercent, 0, 100);
      const rect = rangeEl.getBoundingClientRect();
      if (rect.height > 0) {
        const x = rect.left + rect.width / 2;
        const y = rect.bottom - clamp((next / 100) * rect.height, 1, rect.height - 1);
        dispatchMouseClickAt(rangeEl, x, y);
        lastVolumeHint = { value: next, ts: Date.now() };
        showOSD(`音量 ${next}%`);
      }
      setTimeout(() => {
        dispatchHover(volBtn, false);
        dispatchHover(group, false);
      }, 60);
    };

    if (queryPlayer(['.up_volume_range', '.txp_volume_range', '.txp_volume_bar'])) {
      applySlider();
    } else {
      setTimeout(applySlider, 40);
    }
  }

  function normalizeRate(r) {
    return clamp(Math.round(r * 100) / 100, RATE_MIN, RATE_MAX);
  }

  function formatRate(r) {
    const n = Number(r);
    if (!Number.isFinite(n)) return '1.0X';
    return Number.isInteger(n) ? `${n.toFixed(1)}X` : `${Number(n.toFixed(2))}X`;
  }

  function parseRateText(text) {
    const raw = String(text || '').trim().toUpperCase();
    if (!raw || raw === '倍速' || raw === '正常') return 1;
    const m = raw.match(/(\d+(?:\.\d+)?)/);
    if (!m) return NaN;
    const v = parseFloat(m[1]);
    return Number.isFinite(v) && v >= RATE_MIN && v <= RATE_MAX ? v : NaN;
  }

  function savePlaybackRate(rate) {
    const n = normalizeRate(rate);
    try {
      localStorage.setItem(RATE_STORAGE_KEY, String(n));
    } catch (_) {}
  }

  function loadSavedPlaybackRate() {
    try {
      const raw = localStorage.getItem(RATE_STORAGE_KEY);
      if (!raw) return null;
      const v = parseFloat(raw);
      return Number.isFinite(v) && v >= RATE_MIN && v <= RATE_MAX ? normalizeRate(v) : null;
    } catch (_) {
      return null;
    }
  }

  function getPlayrateButton() {
    return queryPlayer(['.up_btn_playrate', '.txp_btn_playrate']);
  }

  function getPlayrateMenuItems() {
    const root = document.querySelector('#main-player') || document;
    return deepQueryAll('.up_popup_playrate .up_menuitem, .txp_popup_playrate .txp_menuitem', root);
  }

  function getCurrentPlaybackRate() {
    if (Date.now() - lastRateHint.ts < 600 && Number.isFinite(lastRateHint.value)) {
      return lastRateHint.value;
    }
    const items = getPlayrateMenuItems();
    const curItem = items.find(
      (el) => el.classList.contains('up_current') || el.classList.contains('txp_current')
    );
    if (curItem) {
      const parsed = parseRateText(curItem.textContent);
      if (Number.isFinite(parsed)) return parsed;
    }
    const rateBtn = getPlayrateButton();
    if (rateBtn) {
      const label = deepQuery('.up_label, .txp_label', rateBtn);
      const parsed = parseRateText((label && label.textContent) || rateBtn.textContent);
      if (Number.isFinite(parsed)) return parsed;
    }
    const player = findPlayerInstance();
    if (player) {
      try {
        const cur =
          typeof player.getPlayrate === 'function'
            ? player.getPlayrate()
            : typeof player.getPlaybackRate === 'function'
            ? player.getPlaybackRate()
            : typeof player.playbackRate === 'number'
            ? player.playbackRate
            : NaN;
        if (Number.isFinite(cur) && cur >= RATE_MIN && cur <= RATE_MAX) return cur;
      } catch (_) {}
    }
    const media = getDirectMedia();
    if (media && Number.isFinite(media.playbackRate) && media.playbackRate > 0) {
      return media.playbackRate;
    }
    return 1;
  }

  function trySetApiRate(target) {
    const player = findPlayerInstance();
    if (player && (typeof player.setPlayrate === 'function' || typeof player.setPlaybackRate === 'function')) {
      try {
        if (typeof player.setPlayrate === 'function') player.setPlayrate(target);
        else player.setPlaybackRate(target);
        return true;
      } catch (_) {}
    }
    const media = getDirectMedia();
    if (media && typeof media.playbackRate === 'number') {
      try {
        media.playbackRate = target;
        return true;
      } catch (_) {}
    }
    return false;
  }

  function applyPlaybackRate(targetRate, opts = {}) {
    const direction = typeof opts.direction === 'number' ? opts.direction : 0;
    const shouldSave = opts.save !== false;
    const silent = Boolean(opts.silent);
    const target = normalizeRate(targetRate);

    const finalize = (actualRate) => {
      const norm = normalizeRate(actualRate);
      lastRateHint = { value: norm, ts: Date.now() };
      if (Math.abs(norm - 1) >= 0.01) lastNonOneRate = norm;
      if (shouldSave) savePlaybackRate(norm);
      if (!silent) showOSD(`倍速 ${formatRate(norm)}`);
    };

    const rateBtn = getPlayrateButton();
    if (rateBtn) {
      const label = deepQuery('.up_label, .txp_label', rateBtn);
      let items = getPlayrateMenuItems();
      const closeMenu = () => {
        setTimeout(() => {
          dispatchHover(rateBtn, false);
          if (label) dispatchHover(label, false);
        }, 40);
      };

      const pickFromMenu = () => {
        items = getPlayrateMenuItems();
        if (items.length === 0) return 'no-menu';

        // 1. 优先精确匹配菜单项
        const exact = items.find((el) => {
          const v = parseRateText(el.textContent);
          return Number.isFinite(v) && Math.abs(v - target) < 0.01;
        });
        if (exact) {
          const rect = exact.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            dispatchMouseClickAt(exact, rect.left + rect.width / 2, rect.top + rect.height / 2);
          } else {
            exact.click();
          }
          finalize(target);
          closeMenu();
          return 'ok';
        }

        // 2. 菜单中无该中间档位（如 1.75X / 2.25X / 2.5X / 2.75X），尝试直接调播放器 API / media
        if (trySetApiRate(target)) {
          finalize(target);
          closeMenu();
          return 'ok';
        }

        // 3. 跨域播放器无法直接写入中间档位时，沿 direction 回退点击最近相邻菜单项
        if (direction !== 0) {
          let curIdx = items.findIndex(
            (el) => el.classList.contains('up_current') || el.classList.contains('txp_current')
          );
          if (curIdx === -1) {
            const curVal = getCurrentPlaybackRate();
            curIdx = items.findIndex((el) => {
              const v = parseRateText(el.textContent);
              return Number.isFinite(v) && Math.abs(v - curVal) < 0.01;
            });
          }
          if (curIdx !== -1) {
            // 菜单顺序从快到慢：3.0X(0), ..., 0.5X(n-1)
            const nextIdx = clamp(direction > 0 ? curIdx - 1 : curIdx + 1, 0, items.length - 1);
            const fallbackItem = items[nextIdx];
            const parsed = parseRateText(fallbackItem.textContent);
            const rect = fallbackItem.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              dispatchMouseClickAt(fallbackItem, rect.left + rect.width / 2, rect.top + rect.height / 2);
            } else {
              fallbackItem.click();
            }
            finalize(Number.isFinite(parsed) ? parsed : target);
            closeMenu();
            return 'ok';
          }
        }

        closeMenu();
        return 'miss';
      };

      if (items.length === 0) {
        dispatchHover(rateBtn, true);
        if (label) dispatchHover(label, true);
      }

      const first = pickFromMenu();
      if (first === 'ok') return true;
      if (first === 'no-menu') {
        setTimeout(() => {
          const second = pickFromMenu();
          if (second === 'ok') return;
          if (label) {
            label.click();
            setTimeout(() => {
              if (pickFromMenu() !== 'ok') {
                dispatchHover(rateBtn, false);
                if (trySetApiRate(target)) finalize(target);
              }
            }, 80);
          } else {
            dispatchHover(rateBtn, false);
            if (trySetApiRate(target)) finalize(target);
          }
        }, 100);
        return true;
      }
      return false;
    }

    if (trySetApiRate(target)) {
      finalize(target);
      return true;
    }
    return false;
  }

  function stepPlaybackRate(delta) {
    const cur = getCurrentPlaybackRate();
    const target = clamp(Math.round((cur + delta) * 5) / 5, RATE_MIN, RATE_MAX);
    applyPlaybackRate(target, { direction: delta > 0 ? 1 : -1, save: true, silent: false });
  }

  function toggleResetPlaybackRate() {
    const cur = getCurrentPlaybackRate();
    if (Math.abs(cur - 1) >= 0.01) {
      lastNonOneRate = normalizeRate(cur);
      applyPlaybackRate(1, { direction: 0, save: true, silent: false });
    } else if (lastNonOneRate && Math.abs(lastNonOneRate - 1) >= 0.01) {
      applyPlaybackRate(lastNonOneRate, { direction: 0, save: true, silent: false });
    } else {
      applyPlaybackRate(1, { direction: 0, save: true, silent: false });
    }
  }

  function scheduleRateRestore(forceResetUrl = false) {
    if (!settings.enabled) return;
    if (forceResetUrl) lastRestoredUrl = '';
    if (rateRestoreTimer) {
      clearTimeout(rateRestoreTimer);
      rateRestoreTimer = null;
    }
    const saved = loadSavedPlaybackRate();
    if (!saved || Math.abs(saved - 1) < 0.01) {
      lastRestoredUrl = location.href;
      return;
    }
    if (lastNonOneRate === null) lastNonOneRate = saved;
    let attempts = 0;
    const maxAttempts = 16;
    const tick = () => {
      rateRestoreTimer = null;
      if (location.href === lastRestoredUrl) return;
      const ready = getPlayrateButton() || findPlayerInstance() || getDirectMedia();
      if (!ready) {
        if (++attempts < maxAttempts) {
          rateRestoreTimer = setTimeout(tick, 500);
        }
        return;
      }
      lastRestoredUrl = location.href;
      applyPlaybackRate(saved, { direction: 0, save: false, silent: false });
    };
    rateRestoreTimer = setTimeout(tick, 350);
  }

  function findEpisodeList() {
    const mod =
      document.querySelector('#module-pc_web_episode_list_main') ||
      document.querySelector('#mvp_pc_web_episode_list');
    if (!mod) return null;

    // 1. 电视剧 / 动漫数字选集（.episode-item，当前项带 .selected）
    let items = Array.from(mod.querySelectorAll('.episode-item'));
    let curIdx = -1;
    if (items.length > 0) {
      curIdx = items.findIndex((el) => el.classList.contains('selected'));
    } else {
      // 2. 综艺卡片列表（.video-item.video-item-wrapper，当前项内部 .video-item-right-main.selected）
      items = Array.from(mod.querySelectorAll('.video-item.video-item-wrapper'));
      if (items.length === 0) {
        items = Array.from(mod.querySelectorAll('.video-item'));
      }
      if (items.length > 0) {
        curIdx = items.findIndex(
          (el) => el.classList.contains('selected') || Boolean(el.querySelector('.selected'))
        );
      }
    }

    // 兜底：通过当前 URL 中的 vid 匹配 dt-params 或 id
    if (items.length > 0 && curIdx === -1) {
      const m = location.pathname.match(/\/([^/]+)\.html$/);
      if (m && m[1]) {
        const vid = m[1];
        curIdx = items.findIndex((el) => {
          const params = el.getAttribute('dt-params') || '';
          const id = el.getAttribute('id') || '';
          return params.includes(`vid=${vid}`) || id.includes(`_${vid}_`);
        });
      }
    }

    return items.length > 0 ? { items, curIdx } : null;
  }

  function switchEpisode(delta) {
    showCursor(window);
    detectedFps = null;
    fpsSampledKey = '';
    const label = delta < 0 ? '上一集' : '下一集';
    const list = findEpisodeList();

    if (list && list.curIdx !== -1) {
      const targetIdx = list.curIdx + delta;
      if (targetIdx < 0) {
        showOSD('已是第一集');
        return;
      }
      if (targetIdx >= list.items.length) {
        if (delta > 0) {
          const nextBtn = queryPlayer(['.up_btn_next', '.txp_btn_next_u', '.txp_btn_next']);
          if (nextBtn) {
            nextBtn.click();
            showOSD(label);
            scheduleRateRestore(true);
            return;
          }
        }
        showOSD('已是最后一集');
        return;
      }
      const target = list.items[targetIdx];
      if (target) {
        target.click();
        showOSD(label);
        scheduleRateRestore(true);
        return;
      }
    }

    // 兜底：播放器原生按钮
    if (delta > 0) {
      const nextBtn = queryPlayer(['.up_btn_next', '.txp_btn_next_u', '.txp_btn_next']);
      if (nextBtn) {
        nextBtn.click();
        showOSD(label);
        scheduleRateRestore(true);
        return;
      }
      showOSD('未找到下一集');
    } else {
      const prevBtn = queryPlayer(['.up_btn_prev', '.txp_btn_prev']);
      if (prevBtn) {
        prevBtn.click();
        showOSD(label);
        scheduleRateRestore(true);
        return;
      }
      showOSD('未找到上一集');
    }
  }

  let screenshotBusy = false;

  function buildScreenshotFilename() {
    let rawTitle = (document.title || '腾讯视频')
      .replace(/_(?:综艺|电视剧|电影|动漫|少儿|纪录片)?_?高清完整版视频在线观看_腾讯视频.*$/, '')
      .replace(/_腾讯视频.*$/, '')
      .trim();
    rawTitle = rawTitle
      .replace(/[\\/:*?"<>|：！？，。、“”‘’（）()【】\[\]\s]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || '腾讯视频';

    const { cur } = getCurrentTimeAndDuration();
    const timeStr = Number.isFinite(cur) ? formatTime(cur).replace(/:/g, '-') : '';
    return timeStr ? `${rawTitle}_${timeStr}.png` : `${rawTitle}.png`;
  }

  function formatScreenshotError(raw) {
    if (!raw) return '';
    const msg = String(raw).trim();
    const lower = msg.toLowerCase();
    if (lower.includes('extension context invalidated')) {
      return '扩展已更新，请刷新页面后重试';
    }
    if (lower.includes('receiving end does not exist') || lower.includes('message port closed')) {
      return '扩展连接已断开，请刷新页面后重试';
    }
    if (
      lower.includes('document is not focused') ||
      lower.includes('notallowederror') ||
      lower.includes('write permission denied')
    ) {
      return '页面未聚焦或剪贴板写入被拒绝';
    }
    if (lower.includes('max_capture_visible_tab_calls_per_second')) {
      return '截图过于频繁，请稍后再试';
    }
    if (
      lower.includes('cannot be captured') ||
      lower.includes('activetab') ||
      lower.includes('permission')
    ) {
      return '当前页面暂不支持抓帧，请重试';
    }
    if (lower.includes('user_canceled') || lower.includes('canceled') || lower.includes('cancelled')) {
      return '已取消保存';
    }
    if (/[\u4e00-\u9fff]/.test(msg)) {
      return msg;
    }
    return '操作异常，请刷新页面后重试';
  }

  function captureCurrentFrame() {
    if (screenshotBusy) return;
    if (!settings.enableScreenshot) {
      showOSD('快捷截图功能未开启，请点右上角拼图图标 → 本扩展弹窗开启', 3000);
      return;
    }
    if (getPipWindow()) {
      showOSD('画中画暂不支持截图，请先按 I 返回主窗口');
      return;
    }
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    const host = fsEl || getPauseHost(window) || getPlayerRoot();
    if (!host) {
      showOSD('未找到播放器');
      return;
    }
    const rect = host.getBoundingClientRect();
    if (rect.width <= 1 || rect.height <= 1) {
      showOSD('播放器区域不可见');
      return;
    }

    screenshotBusy = true;
    ensurePauseStyle(document);
    if (osdTimer) {
      clearTimeout(osdTimer);
      osdTimer = null;
    }
    if (osdHideTimer) {
      clearTimeout(osdHideTimer);
      osdHideTimer = null;
    }
    const osdEl = osdByDoc.get(document) || document.getElementById('__txv_hotkey_osd__');
    if (osdEl) {
      osdEl.style.opacity = '0';
      try {
        if (typeof osdEl.hidePopover === 'function' && osdEl.matches(':popover-open')) {
          osdEl.hidePopover();
        }
      } catch (_) {}
    }
    host.classList.add('txv-shot-hide');

    const reqId = `shot_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let finished = false;
    let uiRestored = false;

    const restoreUi = () => {
      if (uiRestored) return;
      uiRestored = true;
      host.classList.remove('txv-shot-hide');
      syncPauseUI(window);
    };

    const cleanup = (result) => {
      if (finished) return;
      finished = true;
      screenshotBusy = false;
      window.removeEventListener('message', onResult);
      restoreUi();
      const {
        ok,
        copied,
        saved,
        saveToDisk,
        error: errMsg,
        width = 0,
        height = 0,
        displayWidth = 0,
        displayHeight = 0,
      } = result || {};
      if (ok) {
        const rows = [];
        if (displayWidth > 0 && displayHeight > 0) {
          rows.push(['画面实际像素', `${displayWidth}×${displayHeight}`]);
        }
        if (width > 0 && height > 0) {
          rows.push(['截图输出像素', `${width}×${height}`]);
        }
        let prefix = '已截取当前画面';
        if (copied && saved) {
          prefix = '已复制并保存';
        } else if (copied && saveToDisk && !saved) {
          prefix = '已复制当前画面（保存失败）';
        } else if (copied) {
          prefix = '已复制当前画面';
        } else if (saved) {
          prefix = '已保存当前画面（复制失败）';
        }
        showOSD(rows.length > 0 ? { title: prefix, rows } : prefix, 2600);
      } else {
        const friendly = formatScreenshotError(errMsg);
        showOSD(friendly ? `截图失败：${friendly}` : '截图失败', 2200);
      }
    };

    const onResult = (event) => {
      if (event.source !== window) return;
      const data = event.data;
      if (!data || data.id !== reqId) return;
      if (data.type === 'TXV_CAPTURE_TAKEN') {
        if (!finished) {
          restoreUi();
          showOSD('正在处理当前画面…', 5000);
        }
        return;
      }
      if (data.type !== 'TXV_CAPTURE_RESULT') return;
      cleanup(data);
    };

    window.addEventListener('message', onResult);
    setTimeout(() => cleanup({ ok: false, error: '超时' }), 8000);

    // 读取片源原生宽高（若可访问）及当前清晰度标签（如 1080P / 720P）
    const media = getDirectMedia();
    const nativeSize =
      media && media.videoWidth > 0 && media.videoHeight > 0
        ? { width: media.videoWidth, height: media.videoHeight }
        : null;
    const defLabel = getDefinitionLabel();

    // 等浏览器合成两帧，确保上下栏和提示条已完全隐藏再抓帧
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const liveRect = host.getBoundingClientRect();
        let cropRect = {
          left: liveRect.left,
          top: liveRect.top,
          width: liveRect.width,
          height: liveRect.height,
        };
        // 若已知原视频比例，直接按 contain 比例精准定位内容区（避免黑边）
        if (nativeSize) {
          const natRatio = nativeSize.width / nativeSize.height;
          const boxRatio = liveRect.width / liveRect.height;
          if (boxRatio > natRatio + 0.01) {
            const innerW = liveRect.height * natRatio;
            cropRect = {
              left: liveRect.left + (liveRect.width - innerW) / 2,
              top: liveRect.top,
              width: innerW,
              height: liveRect.height,
            };
          } else if (boxRatio < natRatio - 0.01) {
            const innerH = liveRect.width / natRatio;
            cropRect = {
              left: liveRect.left,
              top: liveRect.top + (liveRect.height - innerH) / 2,
              width: liveRect.width,
              height: innerH,
            };
          }
        }
        window.postMessage(
          {
            type: 'TXV_CAPTURE_REQUEST',
            id: reqId,
            rect: cropRect,
            viewport: {
              width: window.innerWidth,
              height: window.innerHeight,
            },
            nativeSize,
            defLabel,
            filename: buildScreenshotFilename(),
            saveToDisk: Boolean(settings.saveScreenshotLocal),
          },
          window.location.origin
        );
      });
    });
  }

  // ---------- 键盘事件解析（使用 e.code 兼容中文输入法） ----------

  function matchAction(e) {
    // Ctrl + S：截取当前实际画面（默认复制剪贴板，可选同时保存；macOS 下不与 Cmd + S 冲突）
    if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.code === 'KeyS') {
      return captureCurrentFrame;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return null;

    const code = e.code;
    const shift = e.shiftKey;
    if (shift) return null;

    switch (code) {
      case 'Space':
      case 'KeyK':
        return togglePlay;
      case 'KeyF':
        return toggleFullscreen;
      case 'KeyW':
        return toggleWebFullscreen;
      case 'KeyI':
        return togglePiP;
      case 'KeyD':
        return toggleDanmaku;
      case 'KeyM':
        return toggleMute;
      case 'Minus':
        return () => stepPlaybackRate(-RATE_STEP);
      case 'Equal':
        return () => stepPlaybackRate(RATE_STEP);
      case 'Backspace':
        return toggleResetPlaybackRate;
      case 'KeyJ':
        return () => seekBy(-SEEK_STEP);
      case 'KeyL':
        return () => seekBy(SEEK_STEP);
      case 'KeyH':
        return () => seekBy(-20);
      case 'Semicolon':
        return () => seekBy(20);
      case 'ArrowUp':
        return () => adjustVolume(VOLUME_STEP);
      case 'ArrowDown':
        return () => adjustVolume(-VOLUME_STEP);
      case 'Digit9':
        return () => switchEpisode(-1);
      case 'Digit0':
        return () => switchEpisode(1);
      case 'Comma':
        return () => stepFrame(-1);
      case 'Period':
        return () => stepFrame(1);
      default:
        return null;
    }
  }

  function handleKeyEvent(e, isKeyDown, win) {
    if (!settings.enabled) return;
    if (!getPlayerRoot()) return;

    const doc = (win && win.document) || document;
    const active = getDeepActiveElement(doc);
    if (isEditableTarget(active) || isEditableTarget(e.target)) return;

    const action = matchAction(e);
    if (!action) return;

    // 防止按钮聚焦时按空格重复触发原生 click
    if (e.code === 'Space' && isPlayerControlFocused(active)) {
      active.blur();
    }

    // 拦截腾讯视频原生按键（如原生 ±5s keyup、原生空格等），避免双重触发
    e.preventDefault();
    e.stopImmediatePropagation();

    if (isKeyDown) {
      // 对一次性开关按键忽略长按连发，快进/快退/音量支持长按连发
      const isContinuous =
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'KeyH' ||
        e.code === 'KeyJ' ||
        e.code === 'KeyL' ||
        e.code === 'Semicolon' ||
        e.code === 'Comma' ||
        e.code === 'Period';
      if (e.repeat && !isContinuous) return;
      action();
    }
  }

  function attachKeyListeners(win) {
    if (!win || attachedWindows.has(win)) return;
    attachedWindows.add(win);
    try {
      win.addEventListener('keydown', (e) => handleKeyEvent(e, true, win), true);
      win.addEventListener('keyup', (e) => handleKeyEvent(e, false, win), true);

      // 暂停时自动隐藏上下栏，鼠标移近播放器顶/底边缘时一起显示；全屏/网页全屏下静止 1 秒自动隐藏鼠标
      win.addEventListener(
        'mousemove',
        (e) => {
          pointerByWin.set(win, { x: e.clientX, y: e.clientY, inside: true });
          syncPauseUI(win, e.target);
          scheduleCursorHide(win, e.target);
        },
        { passive: true }
      );
      win.addEventListener('mousedown', (e) => scheduleCursorHide(win, e.target), { passive: true });
      win.addEventListener('wheel', (e) => scheduleCursorHide(win, e.target), { passive: true });
      win.addEventListener('blur', () => showCursor(win));
      win.addEventListener('focus', () => scheduleCursorHide(win));
      const doc = win.document;
      if (doc) {
        ensurePauseStyle(doc);
        applySettingsToDoc(doc);
        if (doc.documentElement) {
          doc.documentElement.addEventListener('mouseleave', () => {
            pointerByWin.set(win, { x: -1, y: -1, inside: false });
            syncPauseUI(win);
            showCursor(win);
          });
        }
        doc.addEventListener(
          'click',
          (e) => {
            if (e.target && e.target.closest) {
              const rateItem = e.target.closest(
                '.up_popup_playrate .up_menuitem, .txp_popup_playrate .txp_menuitem'
              );
              if (rateItem) {
                const parsed = parseRateText(rateItem.textContent);
                if (Number.isFinite(parsed)) {
                  if (Math.abs(parsed - 1) >= 0.01) lastNonOneRate = parsed;
                  savePlaybackRate(parsed);
                }
              }
              const defItem = e.target.closest(
                '.up_popup_definition .up_menuitem, .txp_popup_definition .txp_menuitem'
              );
              if (defItem) {
                detectedFps = null;
                fpsSampledKey = '';
                setTimeout(() => startFpsProbe(true), 800);
              }
            }
            const host = getPauseHost(win);
            if (host && e.target && host.contains(e.target)) {
              schedulePauseSync(win);
            }
          },
          true
        );
        doc.addEventListener('play', () => {
          schedulePauseSync(win);
          scheduleCursorHide(win);
          startFpsProbe();
          if (location.href !== lastRestoredUrl) scheduleRateRestore();
        }, true);
        doc.addEventListener('pause', () => {
          schedulePauseSync(win);
          scheduleCursorHide(win);
        }, true);
        doc.addEventListener('focusin', (e) => {
          const active = getDeepActiveElement(doc);
          if (isEditableTarget(active) || isEditableTarget(e.target)) {
            showCursor(win);
          } else {
            scheduleCursorHide(win, e.target);
          }
          syncPauseUI(win);
        }, true);
        doc.addEventListener('focusout', () => schedulePauseSync(win), true);
        doc.addEventListener('visibilitychange', () => {
          if (doc.visibilityState !== 'visible') showCursor(win);
        });
        doc.addEventListener('fullscreenchange', () => handleFullscreenChange(win));
        doc.addEventListener('webkitfullscreenchange', () => handleFullscreenChange(win));
      }
    } catch (_) {}
  }

  attachKeyListeners(window);
  applySettingsToDoc(document);
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.type !== 'TXV_SETTINGS_UPDATE' || !data.settings) return;
    Object.assign(settings, data.settings);
    applySettings();
  });
  window.postMessage({ type: 'TXV_SETTINGS_REQUEST' }, window.location.origin);
  window.addEventListener('popstate', () => {
    detectedFps = null;
    fpsSampledKey = '';
    scheduleRateRestore(true);
  });
  window.addEventListener('hashchange', () => {
    detectedFps = null;
    fpsSampledKey = '';
    scheduleRateRestore(true);
  });
  scheduleRateRestore();
  startFpsProbe();

  // 腾讯视频使用 Document Picture-in-Picture，进入画中画时同步监听浮动窗口内的按键
  try {
    if (window.documentPictureInPicture && typeof window.documentPictureInPicture.addEventListener === 'function') {
      window.documentPictureInPicture.addEventListener('enter', (ev) => {
        if (ev && ev.window) attachKeyListeners(ev.window);
      });
    }
  } catch (_) {}
})();
