/**
 * ============================================================================
 * TWP & Pedoed Leave System — Zero-Trust Secure Drive File Viewer & Signature Resolver
 * Fetches authorized Drive files via GAS Session Token (Google Drive stays 100% Restricted)
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var memoryCache = {};

  function extractFileId(rawInput) {
    var str = String(rawInput || '').trim();
    if (!str) return '';
    if (str.indexOf('data:') === 0) return '';
    if (/^[a-zA-Z0-9_-]{20,}$/.test(str)) return str;
    var m1 = /\/d\/([a-zA-Z0-9_-]{20,})/.exec(str);
    if (m1) return m1[1];
    var m2 = /[?&]id=([a-zA-Z0-9_-]{20,})/.exec(str);
    if (m2) return m2[1];
    return '';
  }

  async function resolveFileObject(urlOrId) {
    var str = String(urlOrId || '').trim();
    if (!str) return null;
    if (str.indexOf('data:') === 0) {
      return { dataUrl: str, mimeType: 'image/png', fileName: 'signature.png' };
    }
    var fileId = extractFileId(str);
    if (!fileId) return null;
    if (memoryCache[fileId]) return memoryCache[fileId];

    var res = await TWP.Api.callGas('getAuthorizedFile', { fileId: fileId }, { timeoutMs: 25000 });
    if (res && res.ok && res.data && res.data.dataUrl) {
      memoryCache[fileId] = res.data;
      return res.data;
    }
    return null;
  }

  async function resolveDataUrl(urlOrId) {
    try {
      var obj = await resolveFileObject(urlOrId);
      return obj ? obj.dataUrl : '';
    } catch (err) {
      return '';
    }
  }

  async function openSecureAttachmentModal(urlOrId, title) {
    var heading = title || 'เอกสารแนบประกอบการลา';
    TWP.openModal(
      TWP.escHtml(heading),
      '<div id="secureFilePreviewBody" class="p-8 text-center space-y-2">' +
        '<span class="material-symbols-outlined text-3xl animate-spin" style="color:var(--primary)">progress_activity</span>' +
        '<div class="text-sm font-semibold">กำลังตรวจสอบสิทธิ์และเปิดเอกสารอย่างปลอดภัย...</div>' +
      '</div>',
      'max-w-3xl'
    );

    try {
      var fileObj = await resolveFileObject(urlOrId);
      var body = document.getElementById('secureFilePreviewBody');
      if (!body) return;
      if (!fileObj) {
        body.innerHTML = '<div class="p-4 rounded-xl pill-error text-sm font-semibold">ไม่พบไฟล์เอกสารหรือไม่มีสิทธิ์เข้าถึง</div>';
        return;
      }

      var isPdf = String(fileObj.mimeType || '').indexOf('pdf') !== -1;
      var previewHtml = isPdf
        ? '<iframe src="' + fileObj.dataUrl + '" title="' + TWP.escHtml(fileObj.fileName) + '" class="w-full h-[65vh] rounded-xl border"></iframe>'
        : '<img src="' + fileObj.dataUrl + '" alt="' + TWP.escHtml(fileObj.fileName) + '" class="max-h-[65vh] mx-auto rounded-xl border bg-white object-contain" />';

      body.className = 'space-y-3';
      body.innerHTML =
        '<div class="flex flex-wrap items-center justify-between gap-2 text-xs">' +
          '<span class="font-mono-num text-[var(--muted)] truncate">' + TWP.escHtml(fileObj.fileName) + '</span>' +
          '<a href="' + fileObj.dataUrl + '" download="' + TWP.escHtml(fileObj.fileName) + '" class="twp-btn-primary !text-xs !px-3">ดาวน์โหลดไฟล์</a>' +
        '</div>' +
        previewHtml;
    } catch (err) {
      var errBody = document.getElementById('secureFilePreviewBody');
      if (errBody) {
        errBody.innerHTML = '<div class="p-4 rounded-xl pill-error text-sm font-semibold">' +
          TWP.escHtml((err && err.message) || 'ไม่สามารถโหลดไฟล์เอกสารได้') + '</div>';
      }
    }
  }

  function clearCache() {
    memoryCache = {};
  }

  TWP.FileViewer = {
    extractFileId: extractFileId,
    resolveDataUrl: resolveDataUrl,
    openSecureAttachmentModal: openSecureAttachmentModal,
    clearCache: clearCache
  };

  global.TWP = TWP;
})(window);
