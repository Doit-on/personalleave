/**
 * ============================================================================
 * TWP & Pedoed Leave System — Interactive Bento Grid Calendar Module
 * High-Contrast Flat Bento Tiles, Monthly Summary Strip, Day Detail Card,
 * Range Sync with Leave Form, and 1-Click Date Selection (bento-grid-ui)
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var THAI_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  var THAI_WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

  var calState = {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    scope: 'MY', // MY | DEPT | COMPANY
    selectedIso: ''
  };

  function pad2(n) { return ('0' + n).slice(-2); }

  function buildHolidayMap() {
    var map = {};
    (TWP.App.state.holidays || []).forEach(function (h) {
      if (String(h.is_active).toUpperCase() === 'FALSE') return;
      map[String(h.holiday_date).replace(/^'/, '')] = String(h.holiday_name || '');
    });
    return map;
  }

  function getScopedRequests(st, user) {
    var compFilter = st.companyFilter || 'ALL';
    return (st.requests || []).filter(function (r) {
      if (['REJECTED', 'CANCELLED'].indexOf(String(r.status).toUpperCase()) !== -1) return false;
      if (calState.scope === 'MY') return String(r.emp_id) === String(user.emp_id);
      if (calState.scope === 'DEPT') return String(r.department) === String(user.department);
      return compFilter === 'ALL' || TWP.normalizeCompanyCode(r.company_code) === compFilter;
    });
  }

  function render(opts) {
    var options = opts || {};
    var host = document.getElementById(options.containerId || 'bentoCalendarHost');
    if (!host) return;

    var st = TWP.App.state;
    var user = st.user || {};
    var isPriv = TWP.App.isPrivileged && TWP.App.isPrivileged(user);
    if (calState.scope === 'COMPANY' && !isPriv) calState.scope = 'DEPT';

    var today = TWP.todayIso();
    if (!calState.selectedIso) calState.selectedIso = today;

    var satWorking = String((st.settings || {}).saturday_is_working || 'FALSE').toUpperCase() === 'TRUE';
    var holidayMap = buildHolidayMap();
    var scopedReqs = getScopedRequests(st, user);

    var formStart = (document.getElementById('lvStartDate') || {}).value || '';
    var formEnd = (document.getElementById('lvEndDate') || {}).value || formStart;

    var firstDay = new Date(calState.year, calState.month, 1).getDay();
    var daysInMonth = new Date(calState.year, calState.month + 1, 0).getDate();
    var workDaysCount = 0;
    var specialOffCount = 0;
    var leaveDaysSet = {};

    var cellsHtml = '';
    for (var b = 0; b < firstDay; b++) {
      cellsHtml += '<div class="cal-bento-pad" aria-hidden="true"></div>';
    }

    var selectedDayInfo = null;

    for (var day = 1; day <= daysInMonth; day++) {
      var iso = calState.year + '-' + pad2(calState.month + 1) + '-' + pad2(day);
      var dow = new Date(calState.year, calState.month, day).getDay();
      var holName = holidayMap[iso] || '';
      var isFriOff = TWP.Calc.isMonThuFridayOff(iso, st.settings);
      var isWeekend = dow === 0 || (!satWorking && dow === 6);
      var isOff = isWeekend || isFriOff || Boolean(holName);
      var dayReqs = scopedReqs.filter(function (r) { return iso >= r.start_date && iso <= r.end_date; });

      if (!isOff) workDaysCount++;
      if (holName || isFriOff) specialOffCount++;
      dayReqs.forEach(function (r) { leaveDaysSet[r.request_id] = true; });

      var isToday = iso === today;
      var isSelected = iso === calState.selectedIso;
      var inFormRange = Boolean(formStart && formEnd && iso >= formStart && iso <= formEnd && !isOff);

      var cls = ['cal-bento-tile'];
      if (isToday) cls.push('cal-bento-today');
      else if (holName) cls.push('cal-bento-hol');
      else if (isFriOff) cls.push('cal-bento-frioff');
      else if (isWeekend) cls.push('cal-bento-off');
      else if (inFormRange) cls.push('cal-bento-range');
      if (isSelected) cls.push('cal-bento-selected');

      if (isSelected) {
        selectedDayInfo = { iso: iso, dow: dow, holName: holName, isFriOff: isFriOff, isWeekend: isWeekend, isOff: isOff, reqs: dayReqs };
      }

      var dotsHtml = '';
      var labelsHtml = '';
      if (holName) {
        labelsHtml += '<div class="cal-bento-tag cal-tag-hol">' + TWP.escHtml(holName) + '</div>';
      } else if (isFriOff) {
        labelsHtml += '<div class="cal-bento-tag cal-tag-fri">ศุกร์หยุด</div>';
      }

      dayReqs.slice(0, 2).forEach(function (r) {
        var isApv = String(r.status).toUpperCase() === 'APPROVED';
        var shortTxt = calState.scope === 'MY'
          ? r.leave_type_name
          : (String(r.emp_name || '').replace(/^(นางสาว|นาง|นาย)\s*/, '').split(' ')[0] + ' • ' + r.leave_type_name);
        dotsHtml += '<span class="cal-bento-dot ' + (isApv ? 'dot-ok' : 'dot-wait') + '"></span>';
        labelsHtml += '<div class="cal-bento-tag ' + (isApv ? 'cal-tag-ok' : 'cal-tag-wait') + '">' + TWP.escHtml(shortTxt) + '</div>';
      });
      if (dayReqs.length > 2) {
        labelsHtml += '<div class="cal-bento-more">+' + (dayReqs.length - 2) + '</div>';
      }

      cellsHtml +=
        '<button type="button" data-cal-iso="' + iso + '" class="' + cls.join(' ') + '" aria-label="' + TWP.escHtml(TWP.fmtThaiDate(iso) + (holName ? ' ' + holName : '')) + '">' +
          '<div class="flex items-center justify-between w-full gap-1">' +
            '<span class="font-mono-num text-xs sm:text-sm font-bold leading-none ' + (!isToday && dow === 0 ? 'text-red-600' : '') + '">' + day + '</span>' +
            (dotsHtml ? '<span class="inline-flex items-center gap-0.5 sm:hidden">' + dotsHtml + '</span>' : '') +
            (isToday ? '<span class="hidden sm:inline text-[9px] font-bold px-1.5 py-0.5 rounded-full" style="background:rgba(255,255,255,0.2)">วันนี้</span>' : '') +
          '</div>' +
          '<div class="hidden sm:flex flex-col gap-0.5 w-full mt-1 overflow-hidden">' + labelsHtml + '</div>' +
          (holName ? '<div class="sm:hidden w-full text-[9px] font-bold truncate mt-0.5 opacity-90">หยุด</div>' : (isFriOff ? '<div class="sm:hidden w-full text-[9px] font-bold truncate mt-0.5 opacity-90">จ.–พฤ.</div>' : '')) +
        '</button>';
    }

    var scopeBtn = function (code, label) {
      return '<button type="button" data-cal-scope="' + code + '" class="px-3 py-1.5 rounded-full text-xs font-bold transition-colors ' +
        (calState.scope === code ? 'bg-[var(--bento-dark-bg)] text-[var(--bento-dark-fg)]' : 'text-[var(--text)] hover:bg-[var(--card)]') + '">' + label + '</button>';
    };

    var headersHtml = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map(function (d, idx) {
      return '<div class="text-center text-[11px] font-bold py-1 ' + (idx === 0 || idx === 6 ? 'text-red-600' : 'text-[var(--muted)]') + '">' + d + '</div>';
    }).join('');

    var monthReqsCount = Object.keys(leaveDaysSet).length;
    var detailCardHtml = renderDayDetailCard(selectedDayInfo);

    host.innerHTML =
      '<div class="space-y-3.5">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div class="flex flex-wrap items-center gap-2">' +
            '<h3 class="text-base font-bold m-0">ปฏิทินการลา</h3>' +
            '<div class="inline-flex rounded-full p-1 bg-[var(--sidebar)] gap-0.5">' +
              scopeBtn('MY', 'ของฉัน') +
              scopeBtn('DEPT', 'แผนก') +
              (isPriv ? scopeBtn('COMPANY', 'ทั้งบริษัท') : '') +
            '</div>' +
          '</div>' +
          '<div class="flex items-center gap-1.5">' +
            '<button type="button" id="calTodayBtn" class="twp-btn-secondary !min-h-[38px] !px-3 !text-xs">วันนี้</button>' +
            '<button type="button" id="calPrevBtn" class="twp-btn-secondary !min-h-[38px] !w-[38px] !p-0" aria-label="เดือนก่อนหน้า"><span class="material-symbols-outlined text-base">chevron_left</span></button>' +
            '<span id="calMonthTitle" class="text-sm font-bold min-w-[116px] text-center">' + THAI_MONTHS[calState.month] + ' ' + (calState.year + 543) + '</span>' +
            '<button type="button" id="calNextBtn" class="twp-btn-secondary !min-h-[38px] !w-[38px] !p-0" aria-label="เดือนถัดไป"><span class="material-symbols-outlined text-base">chevron_right</span></button>' +
          '</div>' +
        '</div>' +

        '<!-- Bento Monthly Summary Pill Strip -->' +
        '<div class="flex flex-wrap items-center gap-2 text-xs font-bold">' +
          '<span class="px-3 py-1 rounded-full bg-[var(--sidebar)] font-mono-num">วันทำงาน ' + workDaysCount + ' วัน</span>' +
          '<span class="px-3 py-1 rounded-full pill-butter font-mono-num">วันหยุดพิเศษ ' + specialOffCount + ' วัน</span>' +
          '<span class="px-3 py-1 rounded-full pill-brand font-mono-num">ใบลาในเดือน ' + monthReqsCount + ' รายการ</span>' +
        '</div>' +

        '<!-- High-Contrast Flat Bento Calendar Grid -->' +
        '<div class="cal-bento-grid">' + headersHtml + cellsHtml + '</div>' +

        '<!-- Interactive Day Detail Bento Card -->' +
        detailCardHtml +

        '<!-- Color Legend -->' +
        '<div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-[11px] text-[var(--muted)] font-semibold">' +
          '<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full" style="background:var(--bento-dark-bg)"></span>วันนี้</span>' +
          '<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full" style="background:var(--brand-accent-soft);border:1.5px solid var(--primary)"></span>ช่วงวันที่เลือกในฟอร์ม</span>' +
          '<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full" style="background:var(--error-bg)"></span>วันหยุดบริษัท</span>' +
          '<span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full" style="background:var(--butter-bg)"></span>ศุกร์หยุด (จ.–พฤ.)</span>' +
          '<span class="inline-flex items-center gap-1"><span class="cal-bento-dot dot-ok"></span>อนุมัติแล้ว</span>' +
          '<span class="inline-flex items-center gap-1"><span class="cal-bento-dot dot-wait"></span>รออนุมัติ</span>' +
        '</div>' +
      '</div>';

    bindCalendarEvents(host, options);
  }

  function renderDayDetailCard(info) {
    if (!info) {
      return '<div class="p-3.5 rounded-2xl bg-[var(--sidebar)] text-xs text-[var(--muted)] text-center">คลิกเลือกวันบนปฏิทินเพื่อดูรายละเอียด หรือจิ้มเลือกวันลาลงในฟอร์มได้ทันที</div>';
    }
    var statusBadge = info.holName
      ? '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold pill-error">วันหยุด: ' + TWP.escHtml(info.holName) + '</span>'
      : (info.isFriOff
        ? '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold pill-butter">วันศุกร์หยุด (รอบ จ.–พฤ.)</span>'
        : (info.isWeekend
          ? '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--card)] text-[var(--muted)]">วันหยุดสุดสัปดาห์</span>'
          : '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold pill-sage">วันทำงานปกติ</span>'));

    var leaveRows = info.reqs.length
      ? '<div class="space-y-1.5 pt-2">' + info.reqs.map(function (r) {
          var meta = TWP.CONFIG.STATUS_META[r.status] || { label: r.status, pill: 'pill-butter' };
          return (
            '<div class="px-3 py-2 rounded-xl bg-[var(--card)] flex flex-wrap items-center justify-between gap-2 text-xs">' +
              '<div><strong>' + TWP.escHtml(r.emp_name) + '</strong> <span class="text-[var(--muted)]">• ' + TWP.escHtml(r.leave_type_name) + ' (' + TWP.fmtNum(r.total_days) + ' วัน)</span></div>' +
              '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ' + meta.pill + '">' + TWP.escHtml(meta.label) + '</span>' +
            '</div>'
          );
        }).join('') + '</div>'
      : '<div class="text-xs text-[var(--muted)] pt-1">ไม่มีรายการลาหยุดในวันนี้</div>';

    var pickActions = !info.isOff
      ? '<div class="flex flex-wrap gap-1.5 pt-2">' +
          '<button type="button" data-pick-start="' + info.iso + '" class="twp-btn-primary !min-h-[36px] !px-3 !text-xs">เลือกวันลาวันนี้ (เริ่มลา)</button>' +
          '<button type="button" data-pick-end="' + info.iso + '" class="twp-btn-secondary !min-h-[36px] !px-3 !text-xs !bg-[var(--card)]">ตั้งเป็นวันสิ้นสุดลา</button>' +
        '</div>'
      : '';

    return (
      '<div class="p-4 rounded-2xl bg-[var(--sidebar)] space-y-1">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div class="font-bold text-sm">วัน' + THAI_WEEKDAYS[info.dow] + 'ที่ ' + TWP.fmtThaiDate(info.iso) + '</div>' +
          statusBadge +
        '</div>' +
        leaveRows +
        pickActions +
      '</div>'
    );
  }

  function bindCalendarEvents(host, options) {
    host.querySelectorAll('[data-cal-scope]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        calState.scope = btn.getAttribute('data-cal-scope');
        render(options);
      });
    });

    var prevBtn = host.querySelector('#calPrevBtn');
    var nextBtn = host.querySelector('#calNextBtn');
    var todayBtn = host.querySelector('#calTodayBtn');
    if (prevBtn) prevBtn.addEventListener('click', function () {
      calState.month--;
      if (calState.month < 0) { calState.month = 11; calState.year--; }
      calState.selectedIso = calState.year + '-' + pad2(calState.month + 1) + '-01';
      render(options);
    });
    if (nextBtn) nextBtn.addEventListener('click', function () {
      calState.month++;
      if (calState.month > 11) { calState.month = 0; calState.year++; }
      calState.selectedIso = calState.year + '-' + pad2(calState.month + 1) + '-01';
      render(options);
    });
    if (todayBtn) todayBtn.addEventListener('click', function () {
      var now = new Date();
      calState.year = now.getFullYear();
      calState.month = now.getMonth();
      calState.selectedIso = TWP.todayIso();
      render(options);
    });

    host.querySelectorAll('[data-cal-iso]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        calState.selectedIso = btn.getAttribute('data-cal-iso');
        render(options);
      });
    });

    var startBtn = host.querySelector('[data-pick-start]');
    if (startBtn) startBtn.addEventListener('click', function () {
      if (typeof options.onPickDate === 'function') options.onPickDate('START', startBtn.getAttribute('data-pick-start'));
    });
    var endBtn = host.querySelector('[data-pick-end]');
    if (endBtn) endBtn.addEventListener('click', function () {
      if (typeof options.onPickDate === 'function') options.onPickDate('END', endBtn.getAttribute('data-pick-end'));
    });
  }

  TWP.Calendar = { render: render };
  global.TWP = TWP;
})(window);
