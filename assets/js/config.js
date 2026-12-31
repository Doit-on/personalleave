/**
 * ============================================================================
 * TWP & Pedoed Leave System — Frontend SSOT Config, Dual-Company Branding & Helpers
 * Zero hardcoded secrets/IDs/passwords ([PASSCODE-SERVER-ONLY])
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};

  TWP.COMPANIES = {
    TWP: {
      code: 'TWP',
      nameTh: 'บริษัท สำนักพิมพ์ไทยวัฒนาพานิช จำกัด',
      shortTh: 'สำนักพิมพ์ไทยวัฒนาพานิช',
      nameEn: 'Thai Watana Panich Press Co., Ltd.',
      logoUrl: 'assets/img/twp-logo.png?v=2.2.0',
      themeColor: '#3A36B6',
      chartPrimary: '#3A36B6',
      chartSecondary: '#6662E3'
    },
    PEEDOO: {
      code: 'PEEDOO',
      nameTh: 'บริษัท พีดูเอ็ด จำกัด',
      shortTh: 'พีดูเอ็ด (TWPnex)',
      nameEn: 'Pedoed Co.,Ltd.',
      logoUrl: 'assets/img/twpnex-logo.png?v=2.2.0',
      themeColor: '#1D1C19',
      chartPrimary: '#1D1C19',
      chartSecondary: '#E5B800'
    }
  };

  TWP.CONFIG = {
    APP_NAME_TH: 'ระบบแจ้งลาหยุดพนักงาน',
    GROUP_NAME_TH: 'กลุ่มบริษัท ไทยวัฒนาพานิช & พีดูเอ็ด',
    ENTITY_ID: 'ENT-TWP',
    DEFAULT_COMPANY: 'TWP',
    DEFAULT_API_URL: 'https://script.google.com/macros/s/AKfycbzOIog1XN6OBmnfhW4cGGtYsIMMfoR1RzHwZj1ltEvOwVudsMFIpn7J4Ee5DZUJp5Ls/exec',
    APP_VERSION: 'v2.2.0',
    APP_UPDATED: '2026-12-31',
    TIMEZONE: 'Asia/Bangkok',
    STORAGE_KEYS: {
      API_URL: 'twp_leave_gas_url',
      SESSION_TOKEN: 'twp_leave_session_token',
      SESSION_USER: 'twp_leave_session_user',
      OFFLINE_QUEUE: 'twp_leave_offline_queue',
      THEME: 'twp_leave_theme',
      COMPANY_PREF: 'twp_leave_company_pref',
      LAST_SYNC: 'twp_leave_last_sync',
      SIDEBAR_COLLAPSED: 'twp_leave_sidebar_collapsed'
    },
    REQUEST_TIMEOUT_MS: 30000,
    HEARTBEAT_MS: 45000,
    OVERDUE_SYNC_MIN: 5,
    ROLES: {
      EMPLOYEE: 'พนักงาน',
      MANAGER: 'ผู้จัดการแผนก',
      GM: 'ผู้จัดการทั่วไป (GM)',
      MD: 'กรรมการผู้จัดการ (MD)',
      ADMIN: 'ผู้ดูแลระบบ'
    },
    STATUS_META: {
      PENDING: { label: 'รออนุมัติ', pill: 'pill-butter', icon: 'schedule' },
      APPROVED: { label: 'อนุมัติแล้ว', pill: 'pill-sage', icon: 'check_circle' },
      REJECTED: { label: 'ไม่อนุมัติ', pill: 'pill-error', icon: 'cancel' },
      CANCEL_REQUESTED: { label: 'รออนุมัติยกเลิก', pill: 'pill-peach', icon: 'pending_actions' },
      CANCELLED: { label: 'ยกเลิกแล้ว', pill: 'bg-slate-200 text-slate-700', icon: 'block' }
    },
    DURATION_LABELS: {
      FULL: 'เต็มวัน',
      HALF_AM: 'ครึ่งวันเช้า',
      HALF_PM: 'ครึ่งวันบ่าย',
      HOURS: 'รายชั่วโมง'
    }
  };

  TWP.normalizeCompanyCode = function (code) {
    var c = String(code || '').trim().toUpperCase();
    return c === 'PEEDOO' ? 'PEEDOO' : 'TWP';
  };

  TWP.getCompanyMeta = function (code) {
    return TWP.COMPANIES[TWP.normalizeCompanyCode(code)];
  };

  /**
   * Resolves the authoritative direct approver for an employee or leave request
   * (prefers live Employees.approver_emp_id so Admin reassignments apply immediately).
   */
  TWP.resolveEmployeeApprover = function (empOrReq, employees) {
    var list = employees || (TWP.App && TWP.App.state && TWP.App.state.employees) || [];
    var empId = String((empOrReq && empOrReq.emp_id) || '').trim();
    var liveEmp = empId ? list.find(function (e) { return String(e.emp_id) === empId; }) : null;
    var rawId = liveEmp ? String(liveEmp.approver_emp_id || '').trim() : String((empOrReq && empOrReq.approver_emp_id) || '').trim();
    var apvId = (rawId && rawId !== empId) ? rawId : '';
    var apvEmp = apvId ? list.find(function (e) { return String(e.emp_id) === apvId; }) : null;
    return {
      id: apvId,
      emp: apvEmp || null,
      name: apvEmp ? apvEmp.full_name : (apvId ? ('รหัส ' + apvId) : ''),
      role: apvEmp ? String(apvEmp.role || '').toUpperCase() : ''
    };
  };

  /**
   * Centralized Dual-Company Logo SSOT (print-safe semantic <table>, zero flex/grid).
   * - TWP: ทวพ emblem nicely proportioned to screen + company name beside it.
   * - PEEDOO: TWPnex as main logo on top + small "บริษัท พีดูเอ็ด จำกัด" underneath.
   */
  TWP.getBrandLogoHtml = function (companyCode, sizePx, opts) {
    var comp = TWP.getCompanyMeta(companyCode);
    var options = opts || {};
    var h = Number(sizePx || 44);
    var isPrint = Boolean(options.isPrint);

    if (comp.code === 'PEEDOO') {
      var logoH = Math.max(24, Math.round(h * 0.66));
      var subPx = Math.max(10, Math.round(h * 0.24));
      var wrapCls = isPrint ? '' : ' class="brand-logo-twpnex-wrap"';
      return (
        '<table role="presentation" style="display:inline-table;border-collapse:collapse;vertical-align:middle;max-width:100%;">' +
          '<tr>' +
            '<td style="border:none;padding:0;text-align:left;vertical-align:middle;">' +
              '<span' + wrapCls + '>' +
                '<img src="' + comp.logoUrl + '" alt="TWPnex — Pedoed Co.,Ltd." class="brand-logo-twpnex" style="height:' + logoH + 'px;max-width:185px;width:auto;" />' +
              '</span>' +
              '<div style="font-weight:700;font-size:' + subPx + 'px;line-height:1.25;margin-top:3px;color:' + (isPrint ? '#222222' : 'var(--muted)') + ';letter-spacing:0.2px;">' +
                TWP.escHtml(comp.nameTh) +
              '</div>' +
            '</td>' +
          '</tr>' +
        '</table>'
      );
    }

    var twpH = Math.max(32, Math.round(h * 0.96));
    var titlePx = Math.max(12, Math.round(h * 0.30));
    var enPx = Math.max(9.5, Math.round(h * 0.20));
    var twpWrap = isPrint ? '' : ' class="brand-logo-twp-wrap"';
    return (
      '<table role="presentation" style="display:inline-table;border-collapse:collapse;vertical-align:middle;max-width:100%;">' +
        '<tr>' +
          '<td style="border:none;padding:0 10px 0 0;vertical-align:middle;">' +
            '<span' + twpWrap + '>' +
              '<img src="' + comp.logoUrl + '" alt="ทวพ — สำนักพิมพ์ไทยวัฒนาพานิช" class="brand-logo-twp" style="height:' + twpH + 'px;width:' + twpH + 'px;" />' +
            '</span>' +
          '</td>' +
          '<td style="border:none;padding:0;vertical-align:middle;line-height:1.2;text-align:left;">' +
            '<div style="font-weight:700;font-size:' + titlePx + 'px;color:' + (isPrint ? '#1B1D3B' : 'var(--text)') + ';">' + TWP.escHtml(comp.shortTh) + '</div>' +
            '<div style="font-weight:600;font-size:' + enPx + 'px;color:' + (isPrint ? '#3A36B6' : 'var(--muted)') + ';letter-spacing:0.2px;">' + TWP.escHtml(comp.nameEn) + '</div>' +
          '</td>' +
        '</tr>' +
      '</table>'
    );
  };

  /**
   * Switches the active CSS color palette, logos, theme-color meta, and favicon.
   */
  TWP.applyCompanyTheme = function (companyCode) {
    var comp = TWP.getCompanyMeta(companyCode);
    document.documentElement.setAttribute('data-company', comp.code);

    var metaTheme = document.getElementById('metaThemeColor');
    if (metaTheme) metaTheme.setAttribute('content', comp.themeColor);
    var fav = document.getElementById('dynamicFavicon');
    if (fav) fav.setAttribute('href', comp.logoUrl);

    var landingSlot = document.getElementById('landingLogoSlot');
    if (landingSlot) landingSlot.innerHTML = TWP.getBrandLogoHtml(comp.code, 48);
    var landingSub = document.getElementById('landingCompanySubtitle');
    if (landingSub) landingSub.textContent = comp.nameTh + ' (' + comp.nameEn + ')';

    var sidebarSlot = document.getElementById('sidebarLogoSlot');
    if (sidebarSlot) sidebarSlot.innerHTML = TWP.getBrandLogoHtml(comp.code, 40);

    document.querySelectorAll('[data-preview-company]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-preview-company') === comp.code);
    });
  };

  /**
   * Warm, natural Thai time-of-day greeting (humanized microcopy).
   */
  TWP.getThaiGreeting = function () {
    var hr = new Date().getHours();
    if (hr < 11) return 'อรุณสวัสดิ์ครับ';
    if (hr < 13) return 'สวัสดีช่วงสายครับ';
    if (hr < 17) return 'สวัสดีตอนบ่ายครับ';
    return 'สวัสดีตอนเย็นครับ';
  };

  TWP.escHtml = function (val) {
    return String(val === null || val === undefined ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  /**
   * Neutralizes Excel/CSV formula injection (=, +, -, @, tab) on exported strings ([SEC-API-SHIELD]).
   */
  TWP.sanitizeExportCell = function (val) {
    if (typeof val !== 'string') return val;
    var clean = val.replace(/\r/g, '');
    return /^[=+\-@\t]/.test(clean) ? ("'" + clean) : clean;
  };

  TWP.sanitizeExportRow = function (row) {
    var out = {};
    Object.keys(row || {}).forEach(function (k) { out[k] = TWP.sanitizeExportCell(row[k]); });
    return out;
  };

  TWP.isRemoteNewer = function (remoteVer, localVer) {
    var parse = function (v) {
      return String(v || '0.0.0').replace(/^v/i, '').split('.').map(function (n) {
        return parseInt(n, 10) || 0;
      });
    };
    var r = parse(remoteVer);
    var l = parse(localVer);
    for (var i = 0; i < 3; i++) {
      if ((r[i] || 0) > (l[i] || 0)) return true;
      if ((r[i] || 0) < (l[i] || 0)) return false;
    }
    return false;
  };

  TWP.fmtNum = function (val, maxDec) {
    var n = Number(val || 0);
    if (isNaN(n)) return '0';
    var dec = maxDec === undefined ? 2 : maxDec;
    return n.toLocaleString('en-US', {
      minimumFractionDigits: Number.isInteger(n) ? 0 : Math.min(dec, 2),
      maximumFractionDigits: dec
    });
  };

  /**
   * Pure SVG Circular Progress Ring for Bento Grid micro-visuals (zero <canvas> overhead).
   */
  TWP.svgRingHtml = function (pct, strokeColor, sizePx) {
    var s = Number(sizePx || 52);
    var r = Math.round((s - 8) / 2);
    var c = Math.round(2 * Math.PI * r * 10) / 10;
    var clamped = Math.max(0, Math.min(100, Number(pct || 0)));
    var offset = Math.round((c - (clamped / 100) * c) * 10) / 10;
    var cx = s / 2;
    return (
      '<svg width="' + s + '" height="' + s + '" viewBox="0 0 ' + s + ' ' + s + '" class="shrink-0" aria-hidden="true">' +
        '<circle cx="' + cx + '" cy="' + cx + '" r="' + r + '" fill="none" stroke="var(--outline-soft)" stroke-width="5.5" />' +
        '<circle cx="' + cx + '" cy="' + cx + '" r="' + r + '" fill="none" stroke="' + TWP.escHtml(strokeColor || 'var(--primary)') + '" stroke-width="5.5" stroke-linecap="round" ' +
          'stroke-dasharray="' + c + '" stroke-dashoffset="' + offset + '" transform="rotate(-90 ' + cx + ' ' + cx + ')" />' +
        '<text x="' + cx + '" y="' + (cx + 4) + '" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor" class="font-mono-num">' + Math.round(clamped) + '%</text>' +
      '</svg>'
    );
  };

  TWP.fmtThaiDate = function (isoStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoStr || '').trim());
    if (!m) return isoStr || '-';
    var months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    var beYear = parseInt(m[1], 10) + 543;
    var monthLabel = months[parseInt(m[2], 10) - 1] || m[2];
    return parseInt(m[3], 10) + ' ' + monthLabel + ' ' + beYear;
  };

  TWP.nowTimeHHmm = function () {
    return new Date().toLocaleTimeString('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  };

  TWP.todayIso = function () {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  };

  TWP.toast = function (message, type) {
    var stack = document.getElementById('toastStack');
    if (!stack) return;
    var cls = type === 'error' ? 'pill-error' : (type === 'warn' ? 'pill-butter' : 'pill-sage');
    var el = document.createElement('div');
    el.className = 'px-4 py-3 rounded-xl shadow-lg text-sm font-semibold flex items-center gap-2 ' + cls;
    el.setAttribute('role', 'status');
    el.innerHTML = '<span>' + TWP.escHtml(message) + '</span>';
    stack.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 4200);
  };

  var modalLocked = false;

  TWP.isModalLocked = function () {
    return modalLocked;
  };

  TWP.openModal = function (titleHtml, bodyHtml, maxWidthClass, opts) {
    var root = document.getElementById('modalRoot');
    if (!root) return;
    var locked = Boolean(opts && opts.locked);
    modalLocked = locked;
    root.innerHTML =
      '<div class="twp-modal-backdrop" id="activeModalBackdrop" role="dialog" aria-modal="true">' +
        '<div class="twp-modal-box ' + (maxWidthClass || 'max-w-xl') + ' p-5">' +
          '<div class="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-[var(--outline-soft)]">' +
            '<h3 class="text-lg font-bold m-0">' + titleHtml + '</h3>' +
            (locked ? '' : '<button type="button" id="closeActiveModalBtn" class="twp-btn-secondary !px-3 !min-w-[44px]" aria-label="ปิดหน้าต่าง"><span class="material-symbols-outlined text-lg">close</span></button>') +
          '</div>' +
          '<div>' + bodyHtml + '</div>' +
        '</div>' +
      '</div>';
    if (!locked) {
      var closeBtn = document.getElementById('closeActiveModalBtn');
      var backdrop = document.getElementById('activeModalBackdrop');
      if (closeBtn) closeBtn.addEventListener('click', TWP.closeModal);
      if (backdrop) {
        backdrop.addEventListener('click', function (ev) {
          if (ev.target === backdrop) TWP.closeModal();
        });
      }
    }
    TWP.enhancePasswordInputs(root);
  };

  /**
   * Automatically attaches an accessible >= 44x44px show/hide eye button to password inputs.
   */
  TWP.enhancePasswordInputs = function (rootEl) {
    var scope = rootEl || document;
    if (!scope || !scope.querySelectorAll) return;
    scope.querySelectorAll('input[type="password"]').forEach(function (inp) {
      if (inp.getAttribute('data-pw-enhanced') === '1' || !inp.parentNode) return;
      inp.setAttribute('data-pw-enhanced', '1');
      var wrap = document.createElement('div');
      wrap.className = 'pw-field-wrap';
      inp.parentNode.insertBefore(wrap, inp);
      wrap.appendChild(inp);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pw-toggle-btn';
      btn.setAttribute('aria-label', 'แสดงรหัสผ่าน');
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('title', 'แสดง / ซ่อนรหัสผ่าน');
      btn.innerHTML = '<span class="material-symbols-outlined text-xl" aria-hidden="true">visibility</span>';
      btn.addEventListener('click', function () {
        var reveal = inp.type === 'password';
        inp.type = reveal ? 'text' : 'password';
        btn.setAttribute('aria-pressed', reveal ? 'true' : 'false');
        btn.setAttribute('aria-label', reveal ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน');
        btn.innerHTML = '<span class="material-symbols-outlined text-xl" aria-hidden="true">' + (reveal ? 'visibility_off' : 'visibility') + '</span>';
        inp.focus();
      });
      wrap.appendChild(btn);
    });
  };

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', function () { TWP.enhancePasswordInputs(document); });
  }

  TWP.closeModal = function () {
    modalLocked = false;
    var root = document.getElementById('modalRoot');
    if (root) root.innerHTML = '';
  };

  TWP.withButtonLoading = async function (btnOrForm, loadingText, asyncFn) {
    var btn = btnOrForm;
    if (btn && btn.tagName === 'FORM') {
      btn = btn.querySelector('button[type="submit"]');
    }
    if (btn && btn.disabled) return;
    var origHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      btn.innerHTML =
        '<span class="material-symbols-outlined animate-spin text-base">progress_activity</span>' +
        '<span>' + TWP.escHtml(loadingText || 'กำลังบันทึก...') + '</span>';
    }
    try {
      return await asyncFn();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        btn.innerHTML = origHtml;
      }
    }
  };

  global.TWP = TWP;
})(window);
