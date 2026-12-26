/**
 * ============================================================================
 * TWP & Pedoed Leave System — CORS-Safe GAS API Client, Offline Queue & Sync Guard
 * Implements [GAS-CORS], [GAS-ACCESS-ANYONE], [OFFLINE-QUEUE-SYNC], [SYNC-REMINDER-POPUP]
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};

  var syncState = {
    lastSyncLabel: '',
    lastError: '',
    isSyncing: false,
    isDirty: false,
    dirtySinceMs: 0,
    remoteVersion: '',
    inFlight: 0
  };

  function setBusyDelta(delta, action) {
    if (action === 'heartbeat') return;
    syncState.inFlight = Math.max(0, syncState.inFlight + delta);
    var bar = document.getElementById('globalBusyBar');
    if (bar) bar.classList.toggle('hidden', syncState.inFlight === 0);
  }

  function isValidGasUrl(url) {
    return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec(\?.*)?$/.test(String(url || '').trim());
  }

  function getApiUrl() {
    var saved = (localStorage.getItem(TWP.CONFIG.STORAGE_KEYS.API_URL) || '').trim();
    if (saved && isValidGasUrl(saved)) return saved;
    return (TWP.CONFIG.DEFAULT_API_URL || '').trim();
  }

  function setApiUrl(url) {
    var clean = String(url || '').trim();
    if (!clean) {
      localStorage.removeItem(TWP.CONFIG.STORAGE_KEYS.API_URL);
      return getApiUrl();
    }
    if (!isValidGasUrl(clean)) {
      throw new Error('อนุญาตเฉพาะลิงก์ Google Apps Script ทางการ (https://script.google.com/macros/s/.../exec) เท่านั้น');
    }
    localStorage.setItem(TWP.CONFIG.STORAGE_KEYS.API_URL, clean);
    return clean;
  }

  function resetApiUrl() {
    localStorage.removeItem(TWP.CONFIG.STORAGE_KEYS.API_URL);
    return getApiUrl();
  }

  function getToken() {
    return sessionStorage.getItem(TWP.CONFIG.STORAGE_KEYS.SESSION_TOKEN) || '';
  }

  function setToken(token) {
    if (token) sessionStorage.setItem(TWP.CONFIG.STORAGE_KEYS.SESSION_TOKEN, token);
    else sessionStorage.removeItem(TWP.CONFIG.STORAGE_KEYS.SESSION_TOKEN);
  }

  function generateRequestId(prefix) {
    return (prefix || 'REQ') + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  }

  function getOfflineQueue() {
    try {
      var raw = localStorage.getItem(TWP.CONFIG.STORAGE_KEYS.OFFLINE_QUEUE);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveOfflineQueue(list) {
    localStorage.setItem(TWP.CONFIG.STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(list || []));
    renderSyncPill();
  }

  function enqueueOfflineAction(action, payload, label, requestId) {
    var queue = getOfflineQueue();
    queue.push({
      id: requestId || generateRequestId('Q'),
      action: action,
      payload: payload,
      label: label || action,
      queuedAt: new Date().toISOString()
    });
    syncState.dirtySinceMs = syncState.dirtySinceMs || Date.now();
    saveOfflineQueue(queue);
  }

  function setFormDirty(flag) {
    syncState.isDirty = Boolean(flag);
    if (flag && !syncState.dirtySinceMs) syncState.dirtySinceMs = Date.now();
    if (!flag && getOfflineQueue().length === 0) syncState.dirtySinceMs = 0;
    renderSyncPill();
  }

  function hasPendingOrDirty() {
    return syncState.isDirty || getOfflineQueue().length > 0;
  }

  async function callGas(action, payload, opts) {
    var options = opts || {};
    var url = getApiUrl();
    if (!url) {
      throw { code: 'ERR_NO_API_URL', message: 'ยังไม่ได้ตั้งค่าลิงก์ Google Apps Script Web App URL' };
    }

    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, options.timeoutMs || TWP.CONFIG.REQUEST_TIMEOUT_MS);
    var reqId = options.requestId || generateRequestId(action.slice(0, 4).toUpperCase());
    setBusyDelta(1, action);

    try {
      var res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: action,
          token: options.skipAuth ? '' : getToken(),
          requestId: reqId,
          payload: payload || {}
        }),
        signal: controller.signal
      });
      clearTimeout(timer);

      var text = await res.text();
      if (text.indexOf('accounts.google.com') !== -1 || /^\s*<!DOCTYPE html/i.test(text)) {
        throw {
          code: 'ERR_GAS_ACCESS_DENIED',
          message: 'GAS Web App ยังไม่ได้ตั้งสิทธิ์การเข้าถึงเป็น "Anyone" (ทุกคน) กรุณาตรวจสอบการ Deploy'
        };
      }

      var json = JSON.parse(text);
      if (json && json.meta && json.meta.appVersion) {
        checkVersionUpdateBanner(json.meta.appVersion);
      }
      if (!json.ok) {
        if ((json.code === 'ERR_AUTH_EXPIRED' || json.code === 'ERR_PASSWORD_CHANGE_REQUIRED') && TWP.Auth && TWP.Auth.handleSessionExpired) {
          TWP.Auth.handleSessionExpired();
        }
        throw { code: json.code || 'ERR_API', message: json.message || 'ไม่สามารถดำเนินการได้' };
      }

      syncState.lastSyncLabel = TWP.nowTimeHHmm();
      syncState.lastError = '';
      localStorage.setItem(TWP.CONFIG.STORAGE_KEYS.LAST_SYNC, syncState.lastSyncLabel);
      renderSyncPill();
      return json;
    } catch (err) {
      clearTimeout(timer);
      if (err && err.name === 'AbortError') {
        syncState.lastError = 'ERR_TIMEOUT';
        renderSyncPill();
        throw { code: 'ERR_TIMEOUT', message: 'การเชื่อมต่อเซิร์ฟเวอร์ใช้เวลานานเกินไป กรุณาลองใหม่อีกครั้ง' };
      }
      if (err && err.code) throw err;
      syncState.lastError = 'ERR_NETWORK';
      renderSyncPill();
      throw { code: 'ERR_NETWORK', message: 'ไม่สามารถเชื่อมต่ออินเทอร์เน็ตหรือเซิร์ฟเวอร์ GAS ได้' };
    } finally {
      setBusyDelta(-1, action);
    }
  }

  async function pingHealth() {
    var url = getApiUrl();
    if (!url) {
      return { ok: false, code: 'ERR_NO_API_URL', message: 'ยังไม่ได้ตั้งค่า GAS URL' };
    }
    try {
      return await callGas('pingHealth', {}, { skipAuth: true, timeoutMs: 12000 });
    } catch (err) {
      return { ok: false, code: err.code || 'ERR_HEALTH', message: err.message || 'ตรวจสอบสถานะไม่สำเร็จ' };
    }
  }

  function checkVersionUpdateBanner(remoteVer) {
    syncState.remoteVersion = remoteVer;
    var banner = document.getElementById('versionRefreshBanner');
    if (!banner) return;
    if (TWP.isRemoteNewer(remoteVer, TWP.CONFIG.APP_VERSION)) {
      banner.classList.remove('hidden');
      var txt = document.getElementById('versionRefreshText');
      if (txt) txt.textContent = 'มีเวอร์ชันใหม่ ' + remoteVer + ' พร้อมใช้งาน (ปัจจุบัน ' + TWP.CONFIG.APP_VERSION + ')';
    }
  }

  function renderSyncPill() {
    var pill = document.getElementById('syncStatusPill');
    if (!pill) return;
    var pending = getOfflineQueue().length;
    var lastT = syncState.lastSyncLabel || localStorage.getItem(TWP.CONFIG.STORAGE_KEYS.LAST_SYNC) || '--:--';

    pill.classList.remove('pill-sage', 'pill-butter', 'pill-error');
    if (syncState.isSyncing) {
      pill.classList.add('pill-butter');
      pill.innerHTML = '<span class="material-symbols-outlined text-base animate-spin">sync</span><span>กำลังซิงค์ข้อมูล...</span>';
    } else if (syncState.lastError && pending > 0) {
      pill.classList.add('pill-error');
      pill.innerHTML = '<span>🔴 ซิงค์ไม่สำเร็จ (' + pending + ') — คลิกเพื่อลองใหม่</span>';
    } else if (pending > 0 || syncState.isDirty) {
      pill.classList.add('pill-butter');
      var countLabel = pending > 0 ? 'รอซิงค์ ' + pending + ' รายการ' : 'มีข้อมูลยังไม่บันทึก';
      pill.innerHTML = '<span>🟠 ' + countLabel + '</span>';
    } else {
      pill.classList.add('pill-sage');
      pill.innerHTML = '<span>🟢 ซิงค์ล่าสุด ' + TWP.escHtml(lastT) + '</span>';
    }
  }

  async function flushOfflineQueue() {
    var queue = getOfflineQueue();
    if (queue.length === 0) {
      renderSyncPill();
      return { flushed: 0, remaining: 0 };
    }
    if (syncState.isSyncing) return { flushed: 0, remaining: queue.length };

    syncState.isSyncing = true;
    renderSyncPill();
    var flushed = 0;
    var remaining = [];

    for (var i = 0; i < queue.length; i++) {
      var item = queue[i];
      try {
        await callGas(item.action, item.payload, { requestId: item.id });
        flushed++;
      } catch (err) {
        remaining.push(item);
        syncState.lastError = err.code || 'ERR_SYNC';
        for (var j = i + 1; j < queue.length; j++) remaining.push(queue[j]);
        break;
      }
    }

    syncState.isSyncing = false;
    saveOfflineQueue(remaining);
    if (flushed > 0 && remaining.length === 0) {
      syncState.dirtySinceMs = 0;
      TWP.toast('ส่งข้อมูลค้าง ' + flushed + ' รายการเข้าสู่ระบบกลางเรียบร้อยแล้ว', 'success');
      if (TWP.App && TWP.App.refreshData) TWP.App.refreshData(true);
    } else if (remaining.length > 0) {
      openSyncReminderPopup('fail');
    }
    return { flushed: flushed, remaining: remaining.length };
  }

  function openSyncReminderPopup(triggerReason, onContinueAfterSync) {
    var pending = getOfflineQueue().length;
    if (pending === 0 && !syncState.isDirty) return false;

    var lastT = syncState.lastSyncLabel || localStorage.getItem(TWP.CONFIG.STORAGE_KEYS.LAST_SYNC) || 'ยังไม่เคยซิงค์';
    var heading = triggerReason === 'logout'
      ? 'มีข้อมูลที่ยังไม่ซิงค์ก่อนออกจากระบบ'
      : (triggerReason === 'fail'
        ? 'การซิงค์ขัดข้อง — ข้อมูลถูกสำรองไว้ในเครื่องชั่วคราว'
        : 'แจ้งเตือนรายการรอซิงค์เข้าสู่ระบบกลาง');

    var desc = pending > 0
      ? 'พบคำขอที่สำรองไว้ในเครื่องชั่วคราว <strong>' + pending + ' รายการ</strong> ยังไม่ได้บันทึกเข้าฐานข้อมูลกลาง (ซิงค์ล่าสุด: ' + TWP.escHtml(lastT) + ')'
      : 'คุณมีข้อมูลที่กำลังแก้ไขค้างอยู่ในแบบฟอร์มและยังไม่ได้กดส่งเข้าสู่ระบบกลาง';

    var primaryLabel = triggerReason === 'logout' ? 'บันทึกและซิงค์ก่อนออก' : 'ซิงค์ข้อมูลเข้าสู่ระบบตอนนี้';
    var secondaryHtml = triggerReason === 'logout'
      ? '<button type="button" id="syncPopForceLogoutBtn" class="twp-btn-danger">ออกโดยไม่ซิงค์</button>'
      : '<button type="button" id="syncPopLaterBtn" class="twp-btn-secondary">ซิงค์ภายหลัง</button>';

    TWP.openModal(
      heading,
      '<p class="text-sm mb-4">' + desc + '</p>' +
      '<div class="flex flex-wrap justify-end gap-2">' +
        secondaryHtml +
        '<button type="button" id="syncPopNowBtn" class="twp-btn-primary">' +
          '<span class="material-symbols-outlined text-lg">cloud_upload</span><span>' + primaryLabel + '</span>' +
        '</button>' +
      '</div>',
      'max-w-md'
    );

    var nowBtn = document.getElementById('syncPopNowBtn');
    if (nowBtn) {
      nowBtn.addEventListener('click', async function () {
        nowBtn.disabled = true;
        var res = await flushOfflineQueue();
        TWP.closeModal();
        if (res.remaining === 0 && typeof onContinueAfterSync === 'function') {
          onContinueAfterSync();
        }
      });
    }
    var laterBtn = document.getElementById('syncPopLaterBtn');
    if (laterBtn) laterBtn.addEventListener('click', TWP.closeModal);

    var forceBtn = document.getElementById('syncPopForceLogoutBtn');
    if (forceBtn) {
      forceBtn.addEventListener('click', function () {
        TWP.closeModal();
        if (typeof onContinueAfterSync === 'function') onContinueAfterSync();
      });
    }
    return true;
  }

  window.addEventListener('online', function () {
    if (getOfflineQueue().length > 0) openSyncReminderPopup('online');
  });

  window.addEventListener('beforeunload', function (ev) {
    if (hasPendingOrDirty()) {
      ev.preventDefault();
      ev.returnValue = '';
    }
  });

  setInterval(function () {
    if (hasPendingOrDirty() && syncState.dirtySinceMs > 0) {
      var elapsedMin = (Date.now() - syncState.dirtySinceMs) / 60000;
      if (elapsedMin >= TWP.CONFIG.OVERDUE_SYNC_MIN && !document.getElementById('activeModalBackdrop')) {
        syncState.dirtySinceMs = Date.now();
        openSyncReminderPopup('overdue');
      }
    }
  }, 60000);

  TWP.Api = {
    isValidGasUrl: isValidGasUrl,
    getApiUrl: getApiUrl,
    setApiUrl: setApiUrl,
    resetApiUrl: resetApiUrl,
    getToken: getToken,
    setToken: setToken,
    generateRequestId: generateRequestId,
    callGas: callGas,
    pingHealth: pingHealth,
    getOfflineQueue: getOfflineQueue,
    enqueueOfflineAction: enqueueOfflineAction,
    flushOfflineQueue: flushOfflineQueue,
    setFormDirty: setFormDirty,
    hasPendingOrDirty: hasPendingOrDirty,
    renderSyncPill: renderSyncPill,
    openSyncReminderPopup: openSyncReminderPopup
  };

  global.TWP = TWP;
})(window);
