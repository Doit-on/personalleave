/**
 * ============================================================================
 * TWP & Pedoed Leave System — Admin Individual Quota Overrides & Carry-Over Sub-Tab
 * Manages Leave_Quota_Overrides (custom annual quota per seniority + carry-over)
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};

  function renderQuotaOverridesTab(st) {
    var employees = st.employees || [];
    var leaveTypes = (st.leaveTypes || []).filter(function (lt) {
      return String(lt.is_active).toUpperCase() !== 'FALSE';
    });
    var overrides = st.quotaOverrides || [];
    var curYear = Number(st.year || new Date().getFullYear());

    var empMap = {};
    var empOpts = employees.map(function (e) {
      empMap[e.emp_id] = e.full_name;
      var compShort = TWP.getCompanyMeta(e.company_code).shortTh;
      return '<option value="' + TWP.escHtml(e.emp_id) + '">' + TWP.escHtml(e.emp_id + ' — ' + e.full_name + ' (' + compShort + ')') + '</option>';
    }).join('');

    var ltMap = {};
    var ltOpts = leaveTypes.map(function (lt) {
      ltMap[lt.type_code] = lt.type_name_th + ' (ปกติ ' + TWP.fmtNum(lt.default_quota_days) + ' วัน)';
      return '<option value="' + TWP.escHtml(lt.type_code) + '">' + TWP.escHtml(ltMap[lt.type_code]) + '</option>';
    }).join('');

    var rowsHtml = overrides.slice().sort(function (a, b) {
      return Number(b.leave_year) - Number(a.leave_year) || String(a.emp_id).localeCompare(String(b.emp_id));
    }).map(function (ov) {
      return (
        '<tr class="border-b border-[var(--outline-soft)] text-sm">' +
          '<td class="py-2.5 pr-2 font-mono-num text-xs">' + (Number(ov.leave_year) + 543) + ' (' + ov.leave_year + ')</td>' +
          '<td class="py-2.5 px-2 font-semibold">' + TWP.escHtml(empMap[ov.emp_id] || ov.emp_id) + '</td>' +
          '<td class="py-2.5 px-2 text-xs">' + TWP.escHtml(ltMap[ov.type_code] || ov.type_code) + '</td>' +
          '<td class="py-2.5 px-2 text-right font-mono-num">' + (ov.custom_quota_days !== '' && ov.custom_quota_days !== null ? TWP.fmtNum(ov.custom_quota_days) + ' วัน' : 'ตามค่ากลาง') + '</td>' +
          '<td class="py-2.5 px-2 text-right font-mono-num font-bold">' + (Number(ov.carried_over_days || 0) >= 0 ? '+' : '') + TWP.fmtNum(ov.carried_over_days || 0) + ' วัน</td>' +
          '<td class="py-2.5 pl-2 text-xs text-[var(--muted)]">' + TWP.escHtml(ov.note || '-') + '</td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="grid grid-cols-1 lg:grid-cols-12 gap-4">' +
        '<form id="quotaOverrideForm" class="lg:col-span-5 twp-card p-5 space-y-3 h-fit">' +
          '<h3 class="text-base font-bold m-0">กำหนดโควตาเฉพาะบุคคล / ยกยอดข้ามปี</h3>' +
          '<p class="text-xs text-[var(--muted)] m-0">ใช้กรณีพนักงานมีอายุงานต่างกัน (เช่น พักร้อนเพิ่มเป็น 8–10 วัน) หรือยกวันลาคงเหลือจากปีก่อน</p>' +
          '<div><label class="block text-xs font-semibold mb-1" for="ovEmpSelect">เลือกพนักงาน *</label>' +
          '<select id="ovEmpSelect" class="twp-input" required>' + empOpts + '</select></div>' +
          '<div class="grid grid-cols-2 gap-3">' +
            '<div><label class="block text-xs font-semibold mb-1" for="ovYearInput">ปีปฏิทิน (ค.ศ.) *</label>' +
            '<input type="number" id="ovYearInput" class="twp-input font-mono-num" min="2024" max="2050" value="' + curYear + '" required /></div>' +
            '<div><label class="block text-xs font-semibold mb-1" for="ovTypeSelect">ประเภทการลา *</label>' +
            '<select id="ovTypeSelect" class="twp-input" required>' + ltOpts + '</select></div>' +
          '</div>' +
          '<div class="grid grid-cols-2 gap-3">' +
            '<div><label class="block text-xs font-semibold mb-1" for="ovCustomDays">โควตาใหม่เฉพาะคน (เว้นว่าง=ใช้ค่ากลาง)</label>' +
            '<input type="number" id="ovCustomDays" class="twp-input font-mono-num" min="0" max="365" step="0.5" placeholder="เช่น 10" /></div>' +
            '<div><label class="block text-xs font-semibold mb-1" for="ovCarryDays">วันลายกยอดสะสม (+/- วัน)</label>' +
            '<input type="number" id="ovCarryDays" class="twp-input font-mono-num" min="-30" max="100" step="0.5" value="0" /></div>' +
          '</div>' +
          '<div><label class="block text-xs font-semibold mb-1" for="ovNoteInput">หมายเหตุ (เช่น อายุงานครบ 3 ปี)</label>' +
          '<input type="text" id="ovNoteInput" class="twp-input" placeholder="ระบุเหตุผลประกอบการปรับโควตา" /></div>' +
          '<button type="submit" id="ovSaveBtn" class="twp-btn-primary w-full">บันทึกโควตาเฉพาะบุคคล</button>' +
        '</form>' +

        '<div class="lg:col-span-7 twp-card p-5 overflow-x-auto">' +
          '<h3 class="text-base font-bold m-0 mb-3">รายการปรับโควตาเฉพาะบุคคล (' + overrides.length + ' รายการ)</h3>' +
          (overrides.length === 0
            ? '<div class="p-6 rounded-xl bg-[var(--sidebar)] text-center text-sm text-[var(--muted)]">ยังไม่มีการกำหนดโควตาเฉพาะบุคคล (พนักงานทุกคนใช้โควตาปกติตามประเภทการลา)</div>'
            : '<table class="w-full text-left border-collapse">' +
                '<thead><tr class="border-b border-[var(--outline)] text-xs text-[var(--muted)]">' +
                  '<th class="py-2 pr-2">ปี</th><th class="py-2 px-2">พนักงาน</th><th class="py-2 px-2">ประเภท</th>' +
                  '<th class="py-2 px-2 text-right">โควตาเฉพาะคน</th><th class="py-2 px-2 text-right">ยกยอด</th><th class="py-2 pl-2">หมายเหตุ</th>' +
                '</tr></thead><tbody>' + rowsHtml + '</tbody></table>') +
        '</div>' +
      '</div>'
    );
  }

  function bindQuotaOverrideEvents() {
    var form = document.getElementById('quotaOverrideForm');
    if (!form) return;
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      TWP.withButtonLoading(document.getElementById('ovSaveBtn'), 'กำลังบันทึกโควตา...', async function () {
        try {
          var customRaw = document.getElementById('ovCustomDays').value.trim();
          await TWP.Api.callGas('saveQuotaOverride', {
            emp_id: document.getElementById('ovEmpSelect').value,
            leave_year: Number(document.getElementById('ovYearInput').value),
            type_code: document.getElementById('ovTypeSelect').value,
            custom_quota_days: customRaw === '' ? '' : Number(customRaw),
            carried_over_days: Number(document.getElementById('ovCarryDays').value || 0),
            note: document.getElementById('ovNoteInput').value.trim()
          });
          TWP.toast('บันทึกโควตาเฉพาะบุคคลเรียบร้อยแล้ว', 'success');
          await TWP.App.refreshData(true);
        } catch (err) {
          TWP.toast(err.message || 'บันทึกโควตาไม่สำเร็จ', 'error');
        }
      });
    });
  }

  TWP.AdminOverrides = {
    render: renderQuotaOverridesTab,
    bind: bindQuotaOverrideEvents
  };

  global.TWP = TWP;
})(window);
