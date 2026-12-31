/**
 * ============================================================================
 * TWP & Pedoed Leave System — Admin Schedule & Mon-Thu Month Policy Sub-Module
 * Manages: Mon-Fri default, Sat toggle, Specific-Month Mon-Thu (Friday Off)
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var monThuUiYear = new Date().getFullYear();
  var THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

  function padTimeHHmm(val, fallback) {
    var m = /^(\d{1,2}):(\d{2})/.exec(String(val || '').trim());
    return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : fallback;
  }

  function renderSettingsTab(settings) {
    var satWorking = String(settings.saturday_is_working || 'FALSE').toUpperCase() === 'TRUE';
    var emailNotify = String(settings.notify_email_enabled || 'TRUE').toUpperCase() === 'TRUE';
    var depts = [];
    try { depts = JSON.parse(settings.departments_json || '[]'); } catch (e) { depts = []; }
    var startTimeVal = padTimeHHmm(settings.work_start_time, '08:30');
    var endTimeVal = padTimeHHmm(settings.work_end_time, '17:30');
    var selectedMonths = TWP.Calc.parseJsonArraySafe(settings.mon_thu_months_json);
    var customRanges = TWP.Calc.parseJsonArraySafe(settings.mon_thu_ranges_json);

    var monthChips = THAI_MONTHS_SHORT.map(function (label, idx) {
      var ym = monThuUiYear + '-' + ('0' + (idx + 1)).slice(-2);
      var isOn = selectedMonths.indexOf(ym) !== -1;
      return '<button type="button" data-month-toggle="' + ym + '" class="month-chip ' + (isOn ? 'active' : '') + '">' +
        label + (isOn ? ' (จ.–พฤ.)' : '') + '</button>';
    }).join('');

    var yearOpts = [2025, 2026, 2027, 2028, 2029, 2030].map(function (y) {
      return '<option value="' + y + '" ' + (monThuUiYear === y ? 'selected' : '') + '>พ.ศ. ' + (y + 543) + ' (' + y + ')</option>';
    }).join('');

    var rangeRows = customRanges.map(function (rg, idx) {
      return (
        '<div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[var(--card)] border border-[var(--outline-soft)] text-xs">' +
          '<div><strong>' + TWP.fmtThaiDate(rg.start) + ' – ' + TWP.fmtThaiDate(rg.end) + '</strong>' +
            (rg.label ? ' <span class="text-[var(--muted)]">(' + TWP.escHtml(rg.label) + ')</span>' : '') + '</div>' +
          '<button type="button" data-rm-range="' + idx + '" class="twp-btn-danger !min-h-[34px] !py-1 !px-2.5 !text-xs">ลบช่วงนี้</button>' +
        '</div>'
      );
    }).join('');

    return (
      '<form id="adminSettingsForm" class="twp-card p-5 space-y-5 max-w-4xl">' +
        '<div class="p-4 rounded-xl border border-[var(--outline)] bg-[var(--sidebar)] flex flex-wrap items-center justify-between gap-3">' +
          '<div><div class="font-bold text-base">วันทำงานมาตรฐานของทั้ง 2 บริษัท</div>' +
          '<div class="text-xs text-[var(--muted)]">ค่าเริ่มต้นทำงาน จันทร์–ศุกร์ (หยุดเสาร์–อาทิตย์) และสลับนโยบายวันเสาร์ได้หากจำเป็น</div></div>' +
          '<select id="setSatWorking" class="twp-input !w-auto font-semibold">' +
            '<option value="FALSE" ' + (!satWorking ? 'selected' : '') + '>จันทร์–ศุกร์ (หยุดเสาร์–อาทิตย์)</option>' +
            '<option value="TRUE" ' + (satWorking ? 'selected' : '') + '>จันทร์–เสาร์ (หยุดเฉพาะวันอาทิตย์)</option>' +
          '</select>' +
        '</div>' +

        '<div class="p-4 rounded-xl border border-[var(--outline)] bg-[var(--sidebar)] space-y-3">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<div><div class="font-bold text-base">กำหนดช่วงเวลาทำงาน จันทร์–พฤหัสบดี (หยุดวันศุกร์เฉพาะเดือน)</div>' +
            '<div class="text-xs text-[var(--muted)]">คลิกเลือกเดือนที่ต้องการให้วันศุกร์เป็นวันหยุด ระบบคำนวณวันลาและปฏิทินจะเว้นวันศุกร์ให้อัตโนมัติ</div></div>' +
            '<select id="monThuYearSel" class="twp-input !w-auto !py-1.5 text-xs font-bold">' + yearOpts + '</select>' +
          '</div>' +
          '<div class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2" id="monThuMonthGrid">' + monthChips + '</div>' +
          '<input type="hidden" id="setMonThuMonthsJson" value="' + TWP.escHtml(JSON.stringify(selectedMonths)) + '" />' +
          '<input type="hidden" id="setMonThuRangesJson" value="' + TWP.escHtml(JSON.stringify(customRanges)) + '" />' +
          '<div class="pt-2 border-t border-[var(--outline-soft)] space-y-2">' +
            '<div class="text-xs font-bold">หรือกำหนดช่วงวันที่เฉพาะเจาะจง (กรณี จ.–พฤ. ไม่เต็มเดือน)</div>' +
            '<div class="grid grid-cols-1 sm:grid-cols-4 gap-2">' +
              '<input type="date" id="mtRangeStart" class="twp-input text-xs" aria-label="วันที่เริ่มช่วง จ.-พฤ." />' +
              '<input type="date" id="mtRangeEnd" class="twp-input text-xs" aria-label="วันที่สิ้นสุดช่วง จ.-พฤ." />' +
              '<input type="text" id="mtRangeLabel" class="twp-input text-xs" placeholder="หมายเหตุ เช่น รอบพิเศษ" />' +
              '<button type="button" id="addMonThuRangeBtn" class="twp-btn-secondary !text-xs">+ เพิ่มช่วงวันที่</button>' +
            '</div>' +
            (rangeRows ? '<div class="space-y-1.5" id="monThuRangesList">' + rangeRows + '</div>' : '<div class="text-[11px] text-[var(--muted)]" id="monThuRangesList">ยังไม่มีช่วงวันที่กำหนดเอง</div>') +
          '</div>' +
        '</div>' +

        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
          '<div><label class="block text-xs font-semibold mb-1">ลิงก์เว็บไซต์สาธารณะ (สำหรับใส่ในอีเมลแจ้งเตือน)</label>' +
          '<input type="text" id="setPublicUrl" class="twp-input font-mono-num text-xs" placeholder="https://your-org.github.io/personel-leave-tp/" value="' + TWP.escHtml(settings.webapp_public_url || '') + '" /></div>' +
          '<div><label class="block text-xs font-semibold mb-1">การแจ้งเตือนทางอีเมลอัตโนมัติ (ฟรีผ่าน GAS)</label>' +
          '<select id="setNotifyEmail" class="twp-input">' +
            '<option value="TRUE" ' + (emailNotify ? 'selected' : '') + '>เปิดแจ้งเตือนอีเมล (ยื่นลา / อนุมัติ / ขอยกเลิก)</option>' +
            '<option value="FALSE" ' + (!emailNotify ? 'selected' : '') + '>ปิดแจ้งเตือนอีเมลชั่วคราว</option>' +
          '</select></div>' +
        '</div>' +

        '<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">' +
          '<div><label class="block text-xs font-semibold mb-1">ชั่วโมงทำงาน/วัน (สำหรับลาชั่วโมง)</label>' +
          '<input type="number" id="setWorkHours" class="twp-input font-mono-num" min="4" max="12" step="0.5" value="' + TWP.escHtml(settings.work_hours_per_day || '8') + '" /></div>' +
          '<div><label class="block text-xs font-semibold mb-1">เวลาเข้างาน</label>' +
          '<input type="time" id="setWorkStart" class="twp-input" value="' + TWP.escHtml(startTimeVal) + '" /></div>' +
          '<div><label class="block text-xs font-semibold mb-1">เวลาเลิกงาน</label>' +
          '<input type="time" id="setWorkEnd" class="twp-input" value="' + TWP.escHtml(endTimeVal) + '" /></div>' +
        '</div>' +

        '<div><label class="block text-xs font-semibold mb-1">รายชื่อแผนกของกลุ่มบริษัท (คั่นด้วยเครื่องหมายจุลภาค ,)</label>' +
        '<input type="text" id="setDeptsCsv" class="twp-input" value="' + TWP.escHtml(depts.join(', ')) + '" /></div>' +

        '<button type="submit" class="twp-btn-primary">บันทึกการตั้งค่าวันทำงานทั้งหมด</button>' +
      '</form>' +

      '<!-- Authenticated Admin-Only GAS Endpoint Settings ([GAS-CONFIG-ADMIN-ONLY]) -->' +
      '<div class="twp-card p-5 space-y-3 max-w-4xl mt-4">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div><h3 class="text-base font-bold m-0">การเชื่อมต่อเซิร์ฟเวอร์ Google Apps Script (เฉพาะ Admin)</h3>' +
          '<p class="text-xs text-[var(--muted)] m-0">ระบบซ่อนช่องนี้จากหน้าเข้าสู่ระบบพนักงานเพื่อความปลอดภัย และอนุญาตเฉพาะลิงก์ https://script.google.com/macros/s/.../exec</p></div>' +
          '<span id="adminEndpointStatusBadge" class="px-3 py-1 rounded-full text-xs font-bold pill-sage">เชื่อมต่อปกติ</span>' +
        '</div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<input type="text" id="adminGasUrlInput" class="twp-input font-mono-num text-xs flex-1 min-w-[240px]" value="' + TWP.escHtml(TWP.Api.getApiUrl()) + '" aria-label="Google Apps Script Endpoint URL" />' +
          '<button type="button" id="adminSaveGasUrlBtn" class="twp-btn-secondary !text-xs">ทดสอบและบันทึก</button>' +
          '<button type="button" id="adminResetGasUrlBtn" class="twp-btn-secondary !text-xs">ใช้ค่าหลัก</button>' +
        '</div>' +
      '</div>'
    );
  }

  function bindSettingsEvents(rerenderAdmin) {
    var mtYearSel = document.getElementById('monThuYearSel');
    if (mtYearSel) {
      mtYearSel.addEventListener('change', function (e) { monThuUiYear = Number(e.target.value); rerenderAdmin(); });
    }

    document.querySelectorAll('[data-month-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var ym = btn.getAttribute('data-month-toggle');
        var hidden = document.getElementById('setMonThuMonthsJson');
        var arr = TWP.Calc.parseJsonArraySafe(hidden.value);
        var idx = arr.indexOf(ym);
        if (idx === -1) arr.push(ym); else arr.splice(idx, 1);
        arr.sort();
        hidden.value = JSON.stringify(arr);
        var isOn = idx === -1;
        btn.classList.toggle('active', isOn);
        btn.textContent = THAI_MONTHS_SHORT[parseInt(ym.slice(5, 7), 10) - 1] + (isOn ? ' (จ.–พฤ.)' : '');
      });
    });

    var addRangeBtn = document.getElementById('addMonThuRangeBtn');
    if (addRangeBtn) {
      addRangeBtn.addEventListener('click', function () {
        var s = document.getElementById('mtRangeStart').value;
        var e = document.getElementById('mtRangeEnd').value;
        var lbl = document.getElementById('mtRangeLabel').value.trim();
        if (!s || !e || e < s) { TWP.toast('กรุณาระบุวันที่เริ่มต้นและสิ้นสุดให้ถูกต้อง', 'warn'); return; }
        var arr = TWP.Calc.parseJsonArraySafe(document.getElementById('setMonThuRangesJson').value);
        arr.push({ start: s, end: e, label: lbl });
        TWP.App.state.settings.mon_thu_ranges_json = JSON.stringify(arr);
        TWP.App.state.settings.mon_thu_months_json = document.getElementById('setMonThuMonthsJson').value;
        rerenderAdmin();
        TWP.toast('เพิ่มช่วง จ.–พฤ. แล้ว (กด "บันทึกการตั้งค่าวันทำงานทั้งหมด" เพื่อยืนยัน)', 'warn');
      });
    }

    document.querySelectorAll('[data-rm-range]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-rm-range'));
        var arr = TWP.Calc.parseJsonArraySafe(document.getElementById('setMonThuRangesJson').value);
        arr.splice(idx, 1);
        TWP.App.state.settings.mon_thu_ranges_json = JSON.stringify(arr);
        TWP.App.state.settings.mon_thu_months_json = document.getElementById('setMonThuMonthsJson').value;
        rerenderAdmin();
      });
    });

    var setForm = document.getElementById('adminSettingsForm');
    if (setForm) {
      setForm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        TWP.withButtonLoading(setForm, 'กำลังบันทึกการตั้งค่า...', async function () {
          var deptsArr = document.getElementById('setDeptsCsv').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
          try {
            await TWP.Api.callGas('saveSettings', {
              webapp_public_url: document.getElementById('setPublicUrl').value.trim(),
              notify_email_enabled: document.getElementById('setNotifyEmail').value === 'TRUE',
              saturday_is_working: document.getElementById('setSatWorking').value === 'TRUE',
              mon_thu_months_json: document.getElementById('setMonThuMonthsJson').value,
              mon_thu_ranges_json: document.getElementById('setMonThuRangesJson').value,
              work_hours_per_day: Number(document.getElementById('setWorkHours').value || 8),
              work_start_time: document.getElementById('setWorkStart').value,
              work_end_time: document.getElementById('setWorkEnd').value,
              departments_json: JSON.stringify(deptsArr)
            });
            TWP.toast('บันทึกการตั้งค่าวันทำงานและรอบ จ.–พฤ. เรียบร้อยแล้ว', 'success');
            await TWP.App.refreshData(true);
          } catch (err) { TWP.toast(err.message || 'บันทึกไม่สำเร็จ', 'error'); }
        });
      });
    }

    var saveGasBtn = document.getElementById('adminSaveGasUrlBtn');
    if (saveGasBtn) {
      saveGasBtn.addEventListener('click', function () {
        TWP.withButtonLoading(saveGasBtn, 'กำลังทดสอบ...', async function () {
          var badge = document.getElementById('adminEndpointStatusBadge');
          var prevUrl = TWP.Api.getApiUrl();
          try {
            var nextUrl = document.getElementById('adminGasUrlInput').value.trim();
            TWP.Api.setApiUrl(nextUrl);
            var h = await TWP.Api.pingHealth();
            if (!h.ok) {
              TWP.Api.setApiUrl(prevUrl);
              if (badge) { badge.className = 'px-3 py-1 rounded-full text-xs font-bold pill-error'; badge.textContent = 'ทดสอบไม่ผ่าน (คืนค่าเดิม)'; }
              TWP.toast('เชื่อมต่อลิงก์ใหม่ไม่สำเร็จ ระบบคืนค่าเดิมให้แล้ว', 'error');
              return;
            }
            if (badge) { badge.className = 'px-3 py-1 rounded-full text-xs font-bold pill-sage'; badge.textContent = '🟢 พร้อมทำงาน (' + (h.meta ? h.meta.appVersion : 'OK') + ')'; }
            TWP.toast('ทดสอบและบันทึกการเชื่อมต่อเซิร์ฟเวอร์เรียบร้อยแล้ว', 'success');
          } catch (err) { TWP.toast(err.message || 'รูปแบบลิงก์ไม่ถูกต้อง', 'error'); }
        });
      });
    }
    var resetGasBtn = document.getElementById('adminResetGasUrlBtn');
    if (resetGasBtn) {
      resetGasBtn.addEventListener('click', function () {
        var defUrl = TWP.Api.resetApiUrl();
        var inp = document.getElementById('adminGasUrlInput');
        if (inp) inp.value = defUrl;
        TWP.toast('รีเซ็ตกลับไปใช้เซิร์ฟเวอร์หลักเรียบร้อยแล้ว', 'success');
      });
    }
  }

  TWP.AdminSchedule = { render: renderSettingsTab, bind: bindSettingsEvents };
  global.TWP = TWP;
})(window);
