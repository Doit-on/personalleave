/**
 * ============================================================================
 * TWP & Pedoed Leave System — Admin Management View
 * Controls: Schedule (via AdminSchedule), Holidays, Leave Types, Overrides, Employees
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var activeSubTab = 'SETTINGS'; // SETTINGS | EMPLOYEES | HOLIDAYS | TYPES | OVERRIDES
  var empCompanyTab = 'ALL'; // ALL | TWP | PEEDOO
  var holYearFilter = String(new Date().getFullYear()); // auto-defaults to current year (e.g. 2026 -> 2569)

  function renderAdminView(container) {
    var st = TWP.App.state;
    var user = st.user || {};
    if (!(user.role === 'ADMIN' || user.is_admin === true)) {
      container.innerHTML = '<div class="twp-card p-8 text-center text-sm text-[var(--muted)]">เมนูนี้สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) กรุณาเข้าสู่ระบบผ่านแท็บผู้ดูแลระบบ</div>';
      return;
    }

    var tabBtn = function (id, label, icon) {
      return '<button type="button" data-admin-tab="' + id + '" class="px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ' +
        (activeSubTab === id ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : 'twp-btn-secondary') + '">' +
        '<span class="material-symbols-outlined text-base">' + icon + '</span><span>' + label + '</span></button>';
    };

    var contentHtml = '';
    if (activeSubTab === 'SETTINGS') contentHtml = TWP.AdminSchedule ? TWP.AdminSchedule.render(st.settings || {}) : '';
    else if (activeSubTab === 'ANNOUNCEMENTS') contentHtml = TWP.Announcements ? TWP.Announcements.renderAdminTab(st) : '';
    else if (activeSubTab === 'HOLIDAYS') contentHtml = renderHolidaysTab(st.holidays || []);
    else if (activeSubTab === 'TYPES') contentHtml = renderLeaveTypesTab(st.leaveTypes || []);
    else if (activeSubTab === 'OVERRIDES') contentHtml = TWP.AdminOverrides ? TWP.AdminOverrides.render(st) : '';
    else contentHtml = renderEmployeesTab(st.employees || []);

    container.innerHTML =
      '<div class="space-y-4 twp-reveal">' +
        '<div><h2 class="text-xl font-bold m-0">ระบบจัดการหลังบ้าน (Admin Management)</h2>' +
        '<p class="text-xs text-[var(--muted)] m-0">กำหนดสังกัดบริษัทของพนักงาน วันทำงาน จ.–ศ. / รอบ จ.–พฤ. เฉพาะเดือน วันหยุด โควตา และประกาศแจ้งเตือน</p></div>' +
        '<div class="flex flex-wrap gap-2">' +
          tabBtn('SETTINGS', 'ตั้งค่าวันทำงาน / รอบ จ.–พฤ.', 'tune') +
          tabBtn('ANNOUNCEMENTS', 'ประกาศแจ้งเตือน', 'campaign') +
          tabBtn('EMPLOYEES', 'รายชื่อพนักงาน & สังกัดบริษัท', 'group') +
          tabBtn('HOLIDAYS', 'ปฏิทินวันหยุดบริษัท', 'event_busy') +
          tabBtn('TYPES', 'ประเภทการลา & โควตา', 'category') +
          tabBtn('OVERRIDES', 'โควตารายบุคคล / ยกยอด', 'manage_accounts') +
        '</div>' +
        '<div>' + contentHtml + '</div>' +
      '</div>';

    document.querySelectorAll('[data-admin-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeSubTab = btn.getAttribute('data-admin-tab');
        renderAdminView(container);
      });
    });

    bindAdminTabEvents(container);
  }

  function renderHolidaysTab(holidays) {
    var getHolYear = function (h) {
      return String(h.holiday_date || '').replace(/^'/, '').slice(0, 4) || String(h.holiday_year || '');
    };
    var curYear = new Date().getFullYear();
    var yearCounts = {};
    var yearSet = {};
    yearSet[String(curYear)] = true;
    yearSet[String(curYear + 1)] = true;
    holidays.forEach(function (h) {
      var y = getHolYear(h);
      if (/^\d{4}$/.test(y)) {
        yearSet[y] = true;
        yearCounts[y] = (yearCounts[y] || 0) + 1;
      }
    });
    var years = Object.keys(yearSet).sort();
    var scoped = holidays.filter(function (h) {
      return holYearFilter === 'ALL' || getHolYear(h) === holYearFilter;
    }).sort(function (a, b) {
      return String(a.holiday_date).localeCompare(String(b.holiday_date));
    });

    var yearPill = function (val, label) {
      return '<button type="button" data-hol-year-filter="' + val + '" class="px-3 py-1.5 rounded-full text-xs font-bold ' +
        (holYearFilter === val ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : 'twp-btn-secondary') + '">' + label + '</button>';
    };
    var yearPillsHtml = years.map(function (y) {
      return yearPill(y, 'พ.ศ. ' + (Number(y) + 543) + ' (' + (yearCounts[y] || 0) + ')');
    }).join('') + yearPill('ALL', 'ทั้งหมด (' + holidays.length + ')');

    var rows = scoped.map(function (h) {
      return (
        '<tr class="border-b border-[var(--outline-soft)] text-sm">' +
          '<td class="py-2.5 pr-2 font-mono-num">' + TWP.escHtml(h.holiday_date) + ' (' + TWP.fmtThaiDate(h.holiday_date) + ')</td>' +
          '<td class="py-2.5 px-2 font-semibold">' + TWP.escHtml(h.holiday_name) + '</td>' +
          '<td class="py-2.5 pl-2 text-right">' +
            '<button type="button" data-del-hol="' + TWP.escHtml(h.holiday_id) + '" data-hol-date="' + TWP.escHtml(h.holiday_date) + '" data-hol-name="' + TWP.escHtml(h.holiday_name) + '" class="twp-btn-danger !px-2.5 !text-xs">ปิดใช้งาน</button>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    var scopeTitle = holYearFilter === 'ALL' ? 'ทุกปี' : ('ปี พ.ศ. ' + (Number(holYearFilter) + 543));
    var emptyText = holYearFilter === 'ALL'
      ? 'ยังไม่มีวันหยุด'
      : ('ยังไม่มีวันหยุดในปี พ.ศ. ' + (Number(holYearFilter) + 543) + ' — กดปุ่ม "โหลดวันหยุดราชการประจำปี" ด้านบนเพื่อดึงข้อมูลปีนี้ได้ทันที');

    return (
      '<div class="space-y-4">' +
        '<div class="twp-card p-4 flex flex-wrap items-center justify-between gap-2 bg-[var(--sidebar)]">' +
          '<div><div class="font-bold text-sm">เครื่องมือนำเข้าวันหยุดประจำปีแบบครั้งเดียว</div>' +
          '<div class="text-xs text-[var(--muted)]">ดึงวันหยุดราชการไทยประจำปี (รองรับถึง พ.ศ. 2573) หรืออัปโหลดไฟล์ Excel / Word (.docx) / ภาพถ่ายประกาศวันหยุด</div></div>' +
          '<div class="flex flex-wrap gap-2">' +
            '<button type="button" id="openPresetHolidaysBtn" class="twp-btn-primary !text-xs">โหลดวันหยุดราชการประจำปี</button>' +
            '<button type="button" id="openImportHolidaysBtn" class="twp-btn-secondary !text-xs">นำเข้าจาก Excel / Word / ภาพถ่าย</button>' +
          '</div>' +
        '</div>' +
        '<div class="grid grid-cols-1 lg:grid-cols-12 gap-4">' +
          '<form id="addHolidayForm" class="lg:col-span-4 twp-card p-5 space-y-3 h-fit">' +
            '<h3 class="text-base font-bold m-0">เพิ่มวันหยุดบริษัท</h3>' +
            '<div><label class="block text-xs font-semibold mb-1">วันที่หยุด *</label><input type="date" id="holDateInput" class="twp-input" required /></div>' +
            '<div><label class="block text-xs font-semibold mb-1">ชื่อวันหยุด *</label><input type="text" id="holNameInput" class="twp-input" placeholder="เช่น วันสงกรานต์ / วันหยุดพิเศษบริษัท" required /></div>' +
            '<button type="submit" class="twp-btn-primary w-full">บันทึกวันหยุด</button>' +
          '</form>' +
          '<div class="lg:col-span-8 twp-card p-5 space-y-3 overflow-x-auto">' +
            '<div class="flex flex-wrap items-center justify-between gap-2">' +
              '<h3 class="text-base font-bold m-0">รายการวันหยุดที่เปิดใช้งาน — ' + scopeTitle + ' (' + scoped.length + ' วัน)</h3>' +
              '<span class="text-[11px] text-[var(--muted)]">แสดงปีปัจจุบันอัตโนมัติ (ประวัติปีก่อนยังคงเก็บไว้ใช้กับรายงานย้อนหลัง)</span>' +
            '</div>' +
            '<div class="flex flex-wrap gap-1.5">' + yearPillsHtml + '</div>' +
            '<table class="w-full text-left border-collapse"><tbody>' + (rows || '<tr><td class="p-6 text-center text-sm text-[var(--muted)]">' + emptyText + '</td></tr>') + '</tbody></table>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderLeaveTypesTab(types) {
    var rows = types.slice().sort(function (a, b) { return Number(a.sort_order) - Number(b.sort_order); }).map(function (lt) {
      var active = String(lt.is_active).toUpperCase() !== 'FALSE';
      return (
        '<tr class="border-b border-[var(--outline-soft)] text-sm">' +
          '<td class="py-2.5 pr-2 font-mono-num text-xs font-bold">' + TWP.escHtml(lt.type_code) + '</td>' +
          '<td class="py-2.5 px-2 font-semibold">' + TWP.escHtml(lt.type_name_th) + '</td>' +
          '<td class="py-2.5 px-2 text-right font-mono-num">' + TWP.fmtNum(lt.default_quota_days) + ' วัน</td>' +
          '<td class="py-2.5 px-2 text-xs">' + (Number(lt.require_doc_after_days) > 0 ? '≥ ' + lt.require_doc_after_days + ' วัน' : 'ไม่บังคับ') + '</td>' +
          '<td class="py-2.5 px-2"><span class="px-2 py-0.5 rounded-full text-xs font-semibold ' + (active ? 'pill-sage' : 'pill-error') + '">' + (active ? 'เปิดใช้' : 'ปิดใช้') + '</span></td>' +
          '<td class="py-2.5 pl-2 text-right"><button type="button" data-edit-lt="' + TWP.escHtml(lt.type_code) + '" class="twp-btn-secondary !px-2.5 !text-xs">แก้ไข</button></td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="twp-card p-5 space-y-3">' +
        '<div class="flex items-center justify-between"><h3 class="text-base font-bold m-0">ประเภทการลาและโควตาประจำปี</h3>' +
        '<button type="button" id="addLeaveTypeBtn" class="twp-btn-primary !text-xs">+ เพิ่มประเภทการลา</button></div>' +
        '<div class="overflow-x-auto"><table class="w-full text-left border-collapse">' +
          '<thead><tr class="border-b border-[var(--outline)] text-xs text-[var(--muted)]"><th class="py-2">รหัส</th><th>ชื่อประเภท</th><th class="text-right">โควตา/ปี</th><th>ใบรับรองแพทย์</th><th>สถานะ</th><th class="text-right">จัดการ</th></tr></thead>' +
          '<tbody>' + rows + '</tbody></table></div>' +
      '</div>'
    );
  }

  function buildApproverOptions(employees, selfId, curApvId) {
    var cur = String(curApvId || '').trim();
    var self = String(selfId || '').trim();
    var rank = { MD: 1, GM: 2, MANAGER: 3 };
    var candidates = (employees || []).filter(function (e) {
      var role = String(e.role || '').toUpperCase();
      return String(e.emp_id) !== self &&
        String(e.status || 'ACTIVE').toUpperCase() !== 'INACTIVE' &&
        String(e.is_deleted || '').toUpperCase() !== 'TRUE' &&
        (role === 'MANAGER' || role === 'GM' || role === 'MD');
    }).sort(function (a, b) {
      var ra = rank[String(a.role).toUpperCase()] || 9;
      var rb = rank[String(b.role).toUpperCase()] || 9;
      return ra !== rb ? ra - rb : String(a.emp_id).localeCompare(String(b.emp_id));
    });
    var opts = '<option value="" ' + (!cur ? 'selected' : '') + '>อัตโนมัติตามระดับตำแหน่ง</option>';
    opts += candidates.map(function (c) {
      var tag = c.role === 'MD' ? 'MD' : (c.role === 'GM' ? 'GM' : 'ผจก.');
      var label = '[' + tag + '] ' + c.full_name + (c.department ? ' (' + c.department + ')' : '');
      return '<option value="' + TWP.escHtml(c.emp_id) + '" ' + (String(c.emp_id) === cur ? 'selected' : '') + '>' + TWP.escHtml(label) + '</option>';
    }).join('');
    return opts;
  }

  function renderEmployeesTab(employees) {
    var twpCount = employees.filter(function (e) { return TWP.normalizeCompanyCode(e.company_code) === 'TWP'; }).length;
    var peedooCount = employees.filter(function (e) { return TWP.normalizeCompanyCode(e.company_code) === 'PEEDOO'; }).length;
    var scoped = employees.filter(function (e) {
      return empCompanyTab === 'ALL' || TWP.normalizeCompanyCode(e.company_code) === empCompanyTab;
    });

    var rows = scoped.map(function (e) {
      var cCode = TWP.normalizeCompanyCode(e.company_code);
      return (
        '<tr class="border-b border-[var(--outline-soft)] text-sm">' +
          '<td class="py-2.5 pr-2 font-mono-num font-bold">' + TWP.escHtml(e.emp_id) + '</td>' +
          '<td class="py-2.5 px-2"><div class="font-semibold">' + TWP.escHtml(e.full_name) + '</div><div class="text-xs text-[var(--muted)]">Username: ' + TWP.escHtml(e.username) + '</div></td>' +
          '<td class="py-2.5 px-2">' +
            '<select data-quick-company="' + TWP.escHtml(e.emp_id) + '" class="twp-input !min-h-[38px] !py-1 !px-2 text-xs font-semibold !w-auto" aria-label="เลือกสังกัดบริษัทของ ' + TWP.escHtml(e.full_name) + '">' +
              '<option value="TWP" ' + (cCode === 'TWP' ? 'selected' : '') + '>สำนักพิมพ์ไทยวัฒนาพานิช</option>' +
              '<option value="PEEDOO" ' + (cCode === 'PEEDOO' ? 'selected' : '') + '>พีดูเอ็ด (TWPnex)</option>' +
            '</select>' +
          '</td>' +
          '<td class="py-2.5 px-2 text-xs">' + TWP.escHtml(e.department || '-') + '</td>' +
          '<td class="py-2.5 px-2"><span class="px-2 py-0.5 rounded-full text-xs font-semibold ' + (e.role === 'MD' ? 'pill-peach' : (e.role === 'GM' ? 'pill-brand' : (e.role === 'MANAGER' ? 'pill-butter' : 'pill-sage'))) + '">' + TWP.escHtml(TWP.CONFIG.ROLES[e.role] || e.role) + '</span>' +
            (e.is_admin ? ' <span class="px-1.5 py-0.5 rounded bg-slate-800 text-white text-[10px]">Admin</span>' : '') + '</td>' +
          '<td class="py-2.5 px-2">' +
            '<select data-quick-approver="' + TWP.escHtml(e.emp_id) + '" class="twp-input !min-h-[38px] !py-1 !px-2 text-xs !w-auto max-w-[215px]" aria-label="เลือกผู้อนุมัติโดยตรงของ ' + TWP.escHtml(e.full_name) + '">' +
              buildApproverOptions(employees, e.emp_id, e.approver_emp_id) +
            '</select>' +
          '</td>' +
          '<td class="py-2.5 pl-2 text-right whitespace-nowrap"><div class="inline-flex gap-1">' +
            '<button type="button" data-edit-emp="' + TWP.escHtml(e.emp_id) + '" class="twp-btn-secondary !px-2.5 !text-xs">แก้ไข</button>' +
            '<button type="button" data-unlock-emp="' + TWP.escHtml(e.username) + '" class="twp-btn-secondary !px-2 !text-xs" title="ปลดล็อกกรณีกรอกรหัสผิดครบ 5 ครั้ง">ปลดล็อก</button>' +
          '</div></td>' +
        '</tr>'
      );
    }).join('');

    var pillBtn = function (code, label) {
      return '<button type="button" data-emp-comp-filter="' + code + '" class="px-3 py-1.5 rounded-full text-xs font-bold ' +
        (empCompanyTab === code ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : 'twp-btn-secondary') + '">' + label + '</button>';
    };

    return (
      '<div class="twp-card p-5 space-y-3">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div><h3 class="text-base font-bold m-0">รายชื่อพนักงาน สังกัดบริษัท และผู้อนุมัติโดยตรง (' + employees.length + ' คน)</h3>' +
          '<p class="text-xs text-[var(--muted)] m-0">Admin สลับบริษัทและระบุหัวหน้าสายตรง (ผู้อนุมัติ) ของพนักงานแต่ละคนได้ทันทีจากตาราง</p></div>' +
          '<button type="button" id="addEmployeeBtn" class="twp-btn-primary !text-xs">+ เพิ่มพนักงานใหม่</button>' +
        '</div>' +
        '<div class="flex flex-wrap gap-2">' +
          pillBtn('ALL', 'ทั้งหมด (' + employees.length + ')') +
          pillBtn('TWP', 'สำนักพิมพ์ไทยวัฒนาพานิช (' + twpCount + ')') +
          pillBtn('PEEDOO', 'พีดูเอ็ด — TWPnex (' + peedooCount + ')') +
        '</div>' +
        '<div class="overflow-x-auto"><table class="w-full text-left border-collapse">' +
          '<thead><tr class="border-b border-[var(--outline)] text-xs text-[var(--muted)]"><th class="py-2">รหัส</th><th>ชื่อ-นามสกุล</th><th>สังกัดบริษัท</th><th>แผนก</th><th>บทบาท / สิทธิ์</th><th>ผู้อนุมัติโดยตรง</th><th class="text-right">จัดการ</th></tr></thead>' +
          '<tbody>' + (rows || '<tr><td colspan="7" class="p-6 text-center text-sm text-[var(--muted)]">ไม่มีพนักงานในกลุ่มที่เลือก</td></tr>') + '</tbody></table></div>' +
      '</div>'
    );
  }

  function bindAdminTabEvents(container) {
    if (TWP.AdminSchedule) TWP.AdminSchedule.bind(function () { renderAdminView(container); });
    if (TWP.Announcements) TWP.Announcements.bindAdminEvents(function () { renderAdminView(container); });
    if (TWP.AdminOverrides) TWP.AdminOverrides.bind();

    document.querySelectorAll('[data-emp-comp-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () { empCompanyTab = btn.getAttribute('data-emp-comp-filter'); renderAdminView(container); });
    });

    document.querySelectorAll('[data-quick-company]').forEach(function (sel) {
      sel.addEventListener('change', async function () {
        var empId = sel.getAttribute('data-quick-company');
        var newComp = sel.value;
        var emp = (TWP.App.state.employees || []).find(function (e) { return String(e.emp_id) === String(empId); });
        if (!emp) return;
        sel.disabled = true;
        try {
          await TWP.Api.callGas('saveEmployee', {
            emp_id: emp.emp_id, username: emp.username, full_name: emp.full_name,
            department: emp.department, position: emp.position, role: emp.role,
            email: emp.email, is_admin: emp.is_admin, company_code: newComp,
            approver_emp_id: emp.approver_emp_id || '', status: emp.status || 'ACTIVE'
          });
          TWP.toast('ย้าย ' + emp.full_name + ' ไปสังกัด ' + TWP.getCompanyMeta(newComp).shortTh + ' เรียบร้อยแล้ว', 'success');
          await TWP.App.refreshData(true);
        } catch (err) {
          TWP.toast(err.message || 'เปลี่ยนสังกัดบริษัทไม่สำเร็จ', 'error');
          sel.disabled = false;
        }
      });
    });

    document.querySelectorAll('[data-quick-approver]').forEach(function (sel) {
      sel.addEventListener('change', async function () {
        var empId = sel.getAttribute('data-quick-approver');
        var newApv = sel.value;
        var allEmps = TWP.App.state.employees || [];
        var emp = allEmps.find(function (e) { return String(e.emp_id) === String(empId); });
        if (!emp) return;
        sel.disabled = true;
        try {
          await TWP.Api.callGas('saveEmployee', {
            emp_id: emp.emp_id, username: emp.username, full_name: emp.full_name,
            department: emp.department, position: emp.position, role: emp.role,
            email: emp.email, is_admin: emp.is_admin, company_code: emp.company_code,
            approver_emp_id: newApv, status: emp.status || 'ACTIVE'
          });
          var apvObj = newApv ? allEmps.find(function (e) { return String(e.emp_id) === String(newApv); }) : null;
          var apvTxt = apvObj ? apvObj.full_name : 'อัตโนมัติตามระดับตำแหน่ง';
          TWP.toast('กำหนดผู้อนุมัติของ ' + emp.full_name + ' เป็น ' + apvTxt + ' เรียบร้อยแล้ว', 'success');
          await TWP.App.refreshData(true);
        } catch (err) {
          TWP.toast(err.message || 'กำหนดผู้อนุมัติไม่สำเร็จ', 'error');
          sel.disabled = false;
        }
      });
    });

    document.querySelectorAll('[data-hol-year-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () { holYearFilter = btn.getAttribute('data-hol-year-filter'); renderAdminView(container); });
    });

    var targetHolYear = holYearFilter !== 'ALL' ? Number(holYearFilter) : TWP.App.state.year;
    var presetHolBtn = document.getElementById('openPresetHolidaysBtn');
    if (presetHolBtn) presetHolBtn.addEventListener('click', function () { if (TWP.HolidayImporter) TWP.HolidayImporter.openModal('PRESET', targetHolYear); });
    var importHolBtn = document.getElementById('openImportHolidaysBtn');
    if (importHolBtn) importHolBtn.addEventListener('click', function () { if (TWP.HolidayImporter) TWP.HolidayImporter.openModal('IMPORT', targetHolYear); });

    var holForm = document.getElementById('addHolidayForm');
    if (holForm) {
      holForm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var holDateVal = document.getElementById('holDateInput').value;
        TWP.withButtonLoading(holForm, 'กำลังบันทึกวันหยุด...', async function () {
          try {
            await TWP.Api.callGas('saveHoliday', { holiday_date: holDateVal, holiday_name: document.getElementById('holNameInput').value.trim(), is_active: true });
            if (holYearFilter !== 'ALL' && /^\d{4}/.test(holDateVal)) holYearFilter = holDateVal.slice(0, 4);
            TWP.toast('เพิ่มวันหยุดเรียบร้อยแล้ว', 'success');
            await TWP.App.refreshData(true);
          } catch (err) { TWP.toast(err.message || 'บันทึกวันหยุดไม่สำเร็จ', 'error'); }
        });
      });
    }

    document.querySelectorAll('[data-del-hol]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!confirm('ปิดใช้งานวันหยุด ' + btn.getAttribute('data-hol-name') + ' ใช่หรือไม่?')) return;
        TWP.withButtonLoading(btn, 'กำลังปิด...', async function () {
          try {
            await TWP.Api.callGas('saveHoliday', { holiday_id: btn.getAttribute('data-del-hol'), holiday_date: btn.getAttribute('data-hol-date'), holiday_name: btn.getAttribute('data-hol-name'), is_active: false });
            TWP.toast('อัปเดตวันหยุดเรียบร้อยแล้ว', 'success');
            await TWP.App.refreshData(true);
          } catch (err) { TWP.toast(err.message || 'ดำเนินการไม่สำเร็จ', 'error'); }
        });
      });
    });

    var addLtBtn = document.getElementById('addLeaveTypeBtn');
    if (addLtBtn) addLtBtn.addEventListener('click', function () { openLeaveTypeModal(null); });
    document.querySelectorAll('[data-edit-lt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var found = (TWP.App.state.leaveTypes || []).find(function (t) { return t.type_code === btn.getAttribute('data-edit-lt'); });
        openLeaveTypeModal(found || null);
      });
    });

    var addEmpBtn = document.getElementById('addEmployeeBtn');
    if (addEmpBtn) addEmpBtn.addEventListener('click', function () { openEmployeeModal(null); });
    document.querySelectorAll('[data-edit-emp]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var found = (TWP.App.state.employees || []).find(function (e) { return e.emp_id === btn.getAttribute('data-edit-emp'); });
        openEmployeeModal(found || null);
      });
    });
    document.querySelectorAll('[data-unlock-emp]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var uname = btn.getAttribute('data-unlock-emp');
        TWP.withButtonLoading(btn, 'กำลังปลดล็อก...', async function () {
          try {
            await TWP.Api.callGas('unlockUser', { username: uname });
            TWP.toast('ปลดล็อกบัญชี ' + uname + ' เรียบร้อยแล้ว', 'success');
          } catch (err) { TWP.toast(err.message || 'ปลดล็อกไม่สำเร็จ', 'error'); }
        });
      });
    });
  }

  function openLeaveTypeModal(lt) {
    var d = lt || { type_code: '', type_name_th: '', default_quota_days: 5, require_doc_after_days: 0, count_weekends: false, is_active: true, color_hex: '#3A36B6', sort_order: 8 };
    var active = String(d.is_active).toUpperCase() !== 'FALSE';
    var cw = String(d.count_weekends).toUpperCase() === 'TRUE' || d.count_weekends === true;

    TWP.openModal(
      (lt ? 'แก้ไขประเภทการลา ' + TWP.escHtml(d.type_code) : 'เพิ่มประเภทการลาใหม่'),
      '<form id="ltEditForm" class="space-y-3 text-sm">' +
        '<div class="grid grid-cols-2 gap-3">' +
          '<div><label class="block text-xs font-semibold mb-1">รหัส (อังกฤษตัวใหญ่) *</label><input type="text" id="ltCode" class="twp-input" value="' + TWP.escHtml(d.type_code) + '" ' + (lt ? 'readonly' : 'required') + ' /></div>' +
          '<div><label class="block text-xs font-semibold mb-1">ชื่อประเภท (ภาษาไทย) *</label><input type="text" id="ltName" class="twp-input" value="' + TWP.escHtml(d.type_name_th) + '" required /></div>' +
        '</div>' +
        '<div class="grid grid-cols-2 gap-3">' +
          '<div><label class="block text-xs font-semibold mb-1">โควตาวัน/ปี *</label><input type="number" id="ltQuota" class="twp-input font-mono-num" min="0" max="365" value="' + TWP.escHtml(d.default_quota_days) + '" required /></div>' +
          '<div><label class="block text-xs font-semibold mb-1">บังคับใบรับรองแพทย์เมื่อลา ≥ (วัน)</label><input type="number" id="ltReqDoc" class="twp-input font-mono-num" min="0" value="' + TWP.escHtml(d.require_doc_after_days || 0) + '" /></div>' +
        '</div>' +
        '<div class="flex flex-wrap gap-4">' +
          '<label class="flex items-center gap-2 text-xs"><input type="checkbox" id="ltActive" ' + (active ? 'checked' : '') + ' class="w-4 h-4" /> เปิดใช้งานประเภทการลานี้</label>' +
          '<label class="flex items-center gap-2 text-xs"><input type="checkbox" id="ltCountWk" ' + (cw ? 'checked' : '') + ' class="w-4 h-4" /> นับรวมวันหยุด (เช่น ลาคลอด)</label>' +
        '</div>' +
        '<div class="flex justify-end gap-2 pt-2"><button type="button" onclick="TWP.closeModal()" class="twp-btn-secondary">ยกเลิก</button><button type="submit" class="twp-btn-primary">บันทึก</button></div>' +
      '</form>',
      'max-w-md'
    );

    var ltForm = document.getElementById('ltEditForm');
    ltForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      TWP.withButtonLoading(ltForm, 'กำลังบันทึก...', async function () {
        try {
          await TWP.Api.callGas('saveLeaveType', {
            type_code: document.getElementById('ltCode').value.trim(), type_name_th: document.getElementById('ltName').value.trim(),
            default_quota_days: Number(document.getElementById('ltQuota').value), require_doc_after_days: Number(document.getElementById('ltReqDoc').value || 0),
            is_active: document.getElementById('ltActive').checked, count_weekends: document.getElementById('ltCountWk').checked,
            color_hex: d.color_hex || '#3A36B6', sort_order: d.sort_order || 8
          });
          TWP.closeModal(); TWP.toast('บันทึกประเภทการลาแล้ว', 'success'); await TWP.App.refreshData(true);
        } catch (err) { TWP.toast(err.message || 'บันทึกไม่สำเร็จ', 'error'); }
      });
    });
  }

  function openEmployeeModal(emp) {
    var d = emp || { emp_id: '', username: '', full_name: '', department: '', position: 'พนักงาน', role: 'EMPLOYEE', is_admin: false, company_code: 'TWP', approver_emp_id: '', email: '', status: 'ACTIVE' };
    var cCode = TWP.normalizeCompanyCode(d.company_code);
    var depts = [];
    try { depts = JSON.parse((TWP.App.state.settings || {}).departments_json || '[]'); } catch (e) { depts = []; }
    if (d.department && depts.indexOf(d.department) === -1) depts.push(d.department);
    var deptOptions = depts.map(function (dp) {
      return '<option value="' + TWP.escHtml(dp) + '" ' + (d.department === dp ? 'selected' : '') + '>' + TWP.escHtml(dp) + '</option>';
    }).join('');

    TWP.openModal(
      (emp ? 'แก้ไขพนักงาน ' + TWP.escHtml(d.emp_id) : 'เพิ่มพนักงานใหม่'),
      '<form id="empEditForm" class="space-y-3 text-sm">' +
        '<div class="grid grid-cols-2 gap-3">' +
          '<div><label class="block text-xs font-semibold mb-1">รหัสพนักงาน *</label><input type="text" id="emId" class="twp-input font-mono-num" value="' + TWP.escHtml(d.emp_id) + '" ' + (emp ? 'readonly' : 'required') + ' /></div>' +
          '<div><label class="block text-xs font-semibold mb-1">Username (ชื่อจริง) *</label><input type="text" id="emUser" class="twp-input" value="' + TWP.escHtml(d.username) + '" required /></div>' +
        '</div>' +
        '<div><label class="block text-xs font-semibold mb-1">ชื่อ-นามสกุลเต็ม *</label><input type="text" id="emFull" class="twp-input" value="' + TWP.escHtml(d.full_name) + '" required /></div>' +
        '<div class="grid grid-cols-2 gap-3">' +
          '<div><label class="block text-xs font-semibold mb-1">สังกัดบริษัท *</label>' +
            '<select id="emCompany" class="twp-input font-semibold">' +
              '<option value="TWP" ' + (cCode === 'TWP' ? 'selected' : '') + '>บริษัท สำนักพิมพ์ไทยวัฒนาพานิช จำกัด</option>' +
              '<option value="PEEDOO" ' + (cCode === 'PEEDOO' ? 'selected' : '') + '>บริษัท พีดูเอ็ด จำกัด (TWPnex)</option>' +
            '</select></div>' +
          '<div><label class="block text-xs font-semibold mb-1">แผนก</label><select id="emDept" class="twp-input">' + deptOptions + '</select></div>' +
        '</div>' +
        '<div class="grid grid-cols-2 gap-3">' +
          '<div><label class="block text-xs font-semibold mb-1">บทบาท (สายอนุมัติ) *</label>' +
            '<select id="emRole" class="twp-input">' +
              '<option value="EMPLOYEE" ' + (d.role === 'EMPLOYEE' ? 'selected' : '') + '>พนักงาน (ผจก.แผนกเดียวกัน หรือ Admin อนุมัติ)</option>' +
              '<option value="MANAGER" ' + (d.role === 'MANAGER' ? 'selected' : '') + '>ผู้จัดการแผนก (อนุมัติแผนกตนเอง • ใบลาตนเองส่ง GM)</option>' +
              '<option value="GM" ' + (d.role === 'GM' ? 'selected' : '') + '>ผู้จัดการทั่วไป / GM (อนุมัติ ผจก.แผนก • ใบลาตนเองส่ง MD)</option>' +
              '<option value="MD" ' + (d.role === 'MD' ? 'selected' : '') + '>กรรมการผู้จัดการ / MD (อนุมัติ GM • แจ้งหยุดอนุมัติอัตโนมัติ)</option>' +
            '</select></div>' +
          '<div><label class="block text-xs font-semibold mb-1">ตำแหน่ง</label><input type="text" id="emPos" class="twp-input" value="' + TWP.escHtml(d.position || '') + '" /></div>' +
        '</div>' +
        '<div><label class="block text-xs font-semibold mb-1">ผู้อนุมัติโดยตรง (หัวหน้าสายตรง)</label>' +
          '<select id="emApprover" class="twp-input">' + buildApproverOptions(TWP.App.state.employees || [], d.emp_id, d.approver_emp_id) + '</select>' +
          '<div class="text-[11px] text-[var(--muted)] mt-0.5">หากระบุไว้ ใบลาจะส่งตรงถึงผู้อนุมัติคนนี้เท่านั้น (สำหรับพนักงานทั่วไป Admin ยังอนุมัติแทนกรณีเร่งด่วนได้)</div></div>' +
        '<div><label class="block text-xs font-semibold mb-1">อีเมลแจ้งเตือน</label><input type="email" id="emEmail" class="twp-input" value="' + TWP.escHtml(d.email || '') + '" /></div>' +
        '<div><label class="block text-xs font-semibold mb-1">รีเซ็ตรหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)</label><input type="password" id="emResetPw" class="twp-input" placeholder="ระบุรหัสใหม่ถ้าต้องการรีเซ็ต" /></div>' +
        '<label class="flex items-center gap-2 text-xs"><input type="checkbox" id="emIsAdmin" ' + (d.is_admin ? 'checked' : '') + ' class="w-4 h-4" /> มอบสิทธิ์ผู้ดูแลระบบหลังบ้าน (Admin)</label>' +
        '<div class="flex justify-end gap-2 pt-2"><button type="button" onclick="TWP.closeModal()" class="twp-btn-secondary">ยกเลิก</button><button type="submit" class="twp-btn-primary">บันทึกข้อมูลพนักงาน</button></div>' +
      '</form>',
      'max-w-lg'
    );

    var empForm = document.getElementById('empEditForm');
    empForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      TWP.withButtonLoading(empForm, 'กำลังบันทึกพนักงาน...', async function () {
        try {
          await TWP.Api.callGas('saveEmployee', {
            emp_id: document.getElementById('emId').value.trim(), username: document.getElementById('emUser').value.trim(),
            full_name: document.getElementById('emFull').value.trim(), company_code: document.getElementById('emCompany').value,
            department: document.getElementById('emDept').value, position: document.getElementById('emPos').value.trim(),
            role: document.getElementById('emRole').value, approver_emp_id: document.getElementById('emApprover').value,
            email: document.getElementById('emEmail').value.trim(),
            is_admin: document.getElementById('emIsAdmin').checked, reset_password: document.getElementById('emResetPw').value.trim(), status: 'ACTIVE'
          });
          TWP.closeModal(); TWP.toast('บันทึกข้อมูลพนักงานเรียบร้อยแล้ว', 'success'); await TWP.App.refreshData(true);
        } catch (err) { TWP.toast(err.message || 'บันทึกไม่สำเร็จ', 'error'); }
      });
    });
  }

  TWP.AdminView = { render: renderAdminView };
  global.TWP = TWP;
})(window);
