/**
 * ============================================================================
 * TWP & Pedoed Leave System — Employee View (Quotas, Leave Form, Hourly, Sig, Calendar)
 * Supports Mon-Fri default + Specific-Month Mon-Thu (Friday Off) schedule display
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var calState = { year: new Date().getFullYear(), month: new Date().getMonth(), scope: 'MY' };
  var formState = { editingRequestId: '', attachment: null, sigPad: null, showAllQuotas: false };

  function buildHolidayMap() {
    var map = {};
    (TWP.App.state.holidays || []).forEach(function (h) {
      if (String(h.is_active).toUpperCase() === 'FALSE') return;
      map[String(h.holiday_date).replace(/^'/, '')] = String(h.holiday_name || '');
    });
    return map;
  }

  function formatMonThuBadge(settings) {
    var months = TWP.Calc.parseJsonArraySafe(settings && settings.mon_thu_months_json);
    var ranges = TWP.Calc.parseJsonArraySafe(settings && settings.mon_thu_ranges_json);
    var curYm = TWP.todayIso().slice(0, 7);
    var activeNow = months.indexOf(curYm) !== -1 || ranges.some(function (rg) {
      var today = TWP.todayIso();
      return rg && rg.start && rg.end && today >= rg.start && today <= rg.end;
    });
    if (activeNow) {
      return '<span class="px-2.5 py-1 rounded-full text-xs font-bold pill-butter">เดือนนี้ทำงาน จันทร์–พฤหัสบดี (หยุดศุกร์–อาทิตย์)</span>';
    }
    if (months.length > 0 || ranges.length > 0) {
      return '<span class="px-2.5 py-1 rounded-full text-xs font-semibold pill-brand">มีกำหนดรอบ จ.–พฤ. ' + (months.length + ranges.length) + ' ช่วง</span>';
    }
    return '';
  }

  function renderEmployeeView(container) {
    var st = TWP.App.state;
    var user = st.user || {};
    var quotas = st.quotas || [];
    var satWorking = String((st.settings || {}).saturday_is_working || 'FALSE').toUpperCase() === 'TRUE';
    var myReqs = (st.requests || []).filter(function (r) {
      return String(r.emp_id) === String(user.emp_id);
    }).sort(function (a, b) {
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

    var coreCodes = ['ANNUAL', 'PERSONAL', 'SICK'];
    var coreQuotas = quotas.filter(function (q) { return coreCodes.indexOf(q.type_code) !== -1; });
    var extraQuotas = quotas.filter(function (q) { return coreCodes.indexOf(q.type_code) === -1; });
    if (!coreQuotas.length) { coreQuotas = quotas.slice(0, 3); extraQuotas = quotas.slice(3); }
    var visibleQuotas = formState.showAllQuotas ? quotas : coreQuotas;
    var coreRemTotal = coreQuotas.reduce(function (s, q) { return s + Number(q.remaining_days || 0); }, 0);

    var quotaCards = visibleQuotas.map(function (q) {
      var pct = q.quota_days > 0 ? Math.min(100, Math.round((q.remaining_days / q.quota_days) * 100)) : 0;
      return (
        '<div class="bento-card gap-2">' +
          '<div class="flex items-start justify-between gap-2">' +
            '<div><div class="text-xs font-bold text-[var(--muted)]">' + TWP.escHtml(q.type_name_th) + '</div>' +
            '<div class="flex items-baseline gap-1 mt-1"><span class="text-2xl font-bold font-mono-num">' + TWP.fmtNum(q.remaining_days) + '</span><span class="text-xs text-[var(--muted)]">/ ' + TWP.fmtNum(q.quota_days) + ' วัน</span></div></div>' +
            TWP.svgRingHtml(pct, q.color_hex, 50) +
          '</div>' +
          '<div class="text-[11px] text-[var(--muted)] flex justify-between"><span>ใช้ไป ' + TWP.fmtNum(q.used_days) + ' วัน</span>' +
            (q.pending_days > 0 ? '<span class="px-2 py-0.5 rounded-full font-bold pill-butter">รอ ' + TWP.fmtNum(q.pending_days) + '</span>' : '<span>พร้อมใช้</span>') + '</div>' +
        '</div>'
      );
    }).join('');

    var leaveTypeOpts = (st.leaveTypes || [])
      .filter(function (lt) { return String(lt.is_active).toUpperCase() !== 'FALSE'; })
      .map(function (lt) {
        return '<option value="' + TWP.escHtml(lt.type_code) + '">' + TWP.escHtml(lt.type_name_th) + ' (โควตา ' + TWP.fmtNum(lt.default_quota_days) + ' วัน)</option>';
      }).join('');

    var cfgSet = st.settings || {};
    var padT = function (v, fb) { var m = /^(\d{1,2}):(\d{2})/.exec(String(v || '')); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : fb; };
    var wStart = padT(cfgSet.work_start_time, '08:30');
    var wEnd = padT(cfgSet.work_end_time, '17:30');
    var lStart = padT(cfgSet.lunch_start_time, '12:00');
    var lEnd = padT(cfgSet.lunch_end_time, '13:00');

    var workModeBadge = satWorking
      ? '<span class="px-2.5 py-1 rounded-full text-xs font-semibold pill-peach">วันทำงานปกติ: จันทร์–เสาร์</span>'
      : '<span class="px-2.5 py-1 rounded-full text-xs font-semibold pill-sage">วันทำงานปกติ: จันทร์–ศุกร์ (หยุดเสาร์–อาทิตย์)</span>';

    var myApv = TWP.resolveEmployeeApprover(user, st.employees);
    var routingNote = user.role === 'MD'
      ? 'สิทธิ์กรรมการผู้จัดการ: ยื่นแจ้งวันหยุดจะอนุมัติอัตโนมัติ (แจ้งเพื่อทราบ) พร้อมส่งอีเมลแจ้งผู้จัดการทั่วไป/ผู้จัดการ/HR'
      : (myApv.id
        ? ('ผู้อนุมัติโดยตรงของคุณ: ' + myApv.name + (user.role === 'EMPLOYEE' ? ' (หรือ Admin กรณีเร่งด่วน)' : ''))
        : (user.role === 'GM' ? 'สายอนุมัติ 1 ขั้นตอน: ส่งคำขอถึงกรรมการผู้จัดการ (MD)'
          : (user.role === 'MANAGER' ? 'สายอนุมัติ 1 ขั้นตอน: ส่งคำขอถึงผู้จัดการทั่วไป (GM)'
            : ('สายอนุมัติ 1 ขั้นตอน: ส่งคำขอถึงผู้จัดการแผนก (' + (user.department || 'แผนกตนเอง') + ') หรือผู้ดูแลระบบ (Admin)'))));

    container.innerHTML =
      '<div class="space-y-4 twp-reveal">' +
        '<!-- Bento Grid Top Section: Dark Brand Hero + SVG Ring Quota Cards -->' +
        '<div class="bento-grid">' +
          '<div class="bento-card bento-card-dark bento-span-2 gap-3">' +
            '<div class="flex flex-wrap items-start justify-between gap-2">' +
              '<div>' +
                '<div class="text-xs font-bold bento-accent">' + TWP.getThaiGreeting() + ' คุณ' + TWP.escHtml(user.username || user.full_name || '') + '</div>' +
                '<div class="flex items-baseline gap-2 mt-1"><span class="text-4xl font-bold font-mono-num">' + TWP.fmtNum(coreRemTotal) + '</span><span class="text-xs bento-muted">วันลาหลักคงเหลือ (พักร้อน/กิจ/ป่วย)</span></div>' +
              '</div>' +
              (extraQuotas.length ? '<button type="button" id="toggleAllQuotasBtn" class="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer" style="background:rgba(255,255,255,0.16);color:inherit">' + (formState.showAllQuotas ? 'ซ่อนสิทธิ์อื่น' : '+ สิทธิ์อื่น (' + extraQuotas.length + ')') + '</button>' : '') +
            '</div>' +
            '<div class="text-xs bento-muted">' + TWP.escHtml(routingNote) + '</div>' +
            '<div class="flex flex-wrap items-center gap-1.5">' + workModeBadge + formatMonThuBadge(cfgSet) + '</div>' +
          '</div>' +
          (quotaCards || '<div class="bento-card bento-span-2 text-center text-sm text-[var(--muted)]">ยังไม่มีข้อมูลโควตาประเภทการลา</div>') +
        '</div>' +

        '<div class="grid grid-cols-1 xl:grid-cols-12 gap-5">' +
          '<section class="xl:col-span-5 twp-card p-5">' +
            '<div class="flex items-center justify-between mb-3">' +
              '<h3 class="text-base font-bold m-0" id="leaveFormHeading">ยื่นคำขอลาหยุด</h3>' +
              '<button type="button" id="cancelEditLeaveBtn" class="twp-btn-secondary !text-xs !px-2.5 hidden">ยกเลิกการแก้ไข</button>' +
            '</div>' +
            '<form id="leaveRequestForm" class="space-y-3">' +
              '<div>' +
                '<label class="block text-sm font-semibold mb-1" for="lvTypeSelect">ประเภทการลา *</label>' +
                '<select id="lvTypeSelect" class="twp-input" required>' + leaveTypeOpts + '</select>' +
              '</div>' +
              '<div>' +
                '<label class="block text-sm font-semibold mb-1" for="lvDurationMode">รูปแบบช่วงเวลา *</label>' +
                '<select id="lvDurationMode" class="twp-input">' +
                  '<option value="FULL">เต็มวัน (1.0 วัน/วันทำการ)</option>' +
                  '<option value="HALF_AM">ครึ่งวันเช้า (' + wStart + '–' + lStart + ' / 0.5 วัน)</option>' +
                  '<option value="HALF_PM">ครึ่งวันบ่าย (' + lEnd + '–' + wEnd + ' / 0.5 วัน)</option>' +
                  '<option value="HOURS">ลาแบบรายชั่วโมง (ระบุเวลาหรือชั่วโมง)</option>' +
                '</select>' +
              '</div>' +
              '<div class="grid grid-cols-2 gap-3">' +
                '<div><label class="block text-sm font-semibold mb-1" for="lvStartDate">วันที่เริ่มลา *</label>' +
                '<input type="date" id="lvStartDate" class="twp-input" value="' + TWP.todayIso() + '" required /></div>' +
                '<div><label class="block text-sm font-semibold mb-1" for="lvEndDate">ถึงวันที่ *</label>' +
                '<input type="date" id="lvEndDate" class="twp-input" value="' + TWP.todayIso() + '" required /></div>' +
              '</div>' +
              '<div id="hourlyFieldsBox" class="hidden p-3 rounded-xl bg-[var(--sidebar)] space-y-2">' +
                '<div class="grid grid-cols-2 gap-2">' +
                  '<div><label class="block text-xs font-semibold mb-1" for="lvStartTime">เวลาเริ่ม</label>' +
                  '<input type="time" id="lvStartTime" class="twp-input" value="' + wStart + '" /></div>' +
                  '<div><label class="block text-xs font-semibold mb-1" for="lvEndTime">เวลาสิ้นสุด</label>' +
                  '<input type="time" id="lvEndTime" class="twp-input" value="' + lStart + '" /></div>' +
                '</div>' +
                '<div><label class="block text-xs font-semibold mb-1" for="lvHoursCount">จำนวนชั่วโมงสุทธิ (หักพักเที่ยง ' + lStart + '–' + lEnd + ' อัตโนมัติ)</label>' +
                '<input type="number" id="lvHoursCount" class="twp-input font-mono-num" step="0.5" min="0.5" max="8" value="2" /></div>' +
              '</div>' +

              '<div id="lvCalcSummaryBox" class="p-3 rounded-xl pill-sage text-sm font-semibold">กำลังคำนวณวันลาสุทธิ...</div>' +
              '<div id="lvMedCertAlert" class="hidden p-3 rounded-xl pill-error text-xs font-semibold">การลาป่วยตั้งแต่ 3 วันทำการขึ้นไป จำเป็นต้องแนบใบรับรองแพทย์</div>' +

              '<div>' +
                '<label class="block text-sm font-semibold mb-1" for="lvReason">เหตุผลการลา *</label>' +
                '<textarea id="lvReason" rows="2" class="twp-input" placeholder="ระบุรายละเอียดสั้นๆ เช่น ธุระส่วนตัว พบแพทย์ พักผ่อน..." required></textarea>' +
              '</div>' +

              '<div>' +
                '<label class="block text-sm font-semibold mb-1" for="lvAttachment">แนบใบรับรองแพทย์ / เอกสารประกอบ (JPG, PNG, PDF ≤ 5MB)</label>' +
                '<input type="file" id="lvAttachment" accept="image/*,.pdf" capture="environment" class="twp-input !py-2 text-xs" />' +
                '<div id="lvAttachmentInfo" class="text-xs text-[var(--muted)] mt-1"></div>' +
              '</div>' +

              '<div class="p-3 rounded-xl border border-[var(--outline-soft)] space-y-2">' +
                '<div class="flex items-center justify-between">' +
                  '<label class="text-sm font-semibold">ลายเซ็นดิจิทัลผู้ขอลา</label>' +
                  '<button type="button" id="clearLvSigBtn" class="text-xs underline text-[var(--muted)] !min-h-[32px] px-2">ล้างลายเซ็น</button>' +
                '</div>' +
                (user.signature_url
                  ? '<label class="flex items-center gap-2 text-xs"><input type="checkbox" id="useSavedSigChk" checked class="w-4 h-4" /> ใช้ลายเซ็นประจำตัวที่บันทึกไว้ (หรือเซ็นใหม่ด้านล่าง)</label>'
                  : '') +
                '<canvas id="lvSigCanvas" class="sig-canvas"></canvas>' +
              '</div>' +

              '<div class="text-[11px] text-[var(--muted)]">🛡️ ระบบนี้ไม่มีนโยบายขอเลขประจำตัวประชาชนหรือเลขที่บัญชีธนาคาร</div>' +
              '<button type="submit" id="lvSubmitBtn" class="twp-btn-primary w-full">' +
                '<span class="material-symbols-outlined text-lg">send</span><span>ส่งคำขอลาหยุด</span>' +
              '</button>' +
            '</form>' +
          '</section>' +

          '<section class="xl:col-span-7 space-y-5">' +
            '<div class="twp-card p-5">' +
              '<div class="flex flex-wrap items-center justify-between gap-2 mb-3">' +
                '<h3 class="text-base font-bold m-0">ปฏิทินการลา</h3>' +
                '<div class="flex flex-wrap items-center gap-2">' +
                  '<div class="inline-flex rounded-xl border border-[var(--outline)] overflow-hidden">' +
                    '<button type="button" id="calScopeMy" class="px-3 text-xs font-semibold ' + (calState.scope === 'MY' ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : '') + '">ของฉัน</button>' +
                    '<button type="button" id="calScopeDept" class="px-3 text-xs font-semibold ' + (calState.scope === 'DEPT' ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : '') + '">แผนกเดียวกัน</button>' +
                  '</div>' +
                  '<button type="button" id="calPrevBtn" class="twp-btn-secondary !px-2.5" aria-label="เดือนก่อนหน้า"><span class="material-symbols-outlined text-base">chevron_left</span></button>' +
                  '<span id="calMonthTitle" class="text-sm font-bold min-w-[110px] text-center"></span>' +
                  '<button type="button" id="calNextBtn" class="twp-btn-secondary !px-2.5" aria-label="เดือนถัดไป"><span class="material-symbols-outlined text-base">chevron_right</span></button>' +
                '</div>' +
              '</div>' +
              '<div id="interactiveCalendarBox" class="overflow-x-auto"></div>' +
            '</div>' +

            '<div class="twp-card p-5">' +
              '<h3 class="text-base font-bold m-0 mb-3">ประวัติคำขอลาของฉัน (' + TWP.fmtNum(myReqs.length, 0) + ' รายการ)</h3>' +
              renderMyRequestsTable(myReqs) +
            '</div>' +
          '</section>' +
        '</div>' +
      '</div>';

    bindEmployeeEvents();
    renderInteractiveCalendar();
    recalcFormPreview();
  }

  function renderMyRequestsTable(list) {
    if (!list.length) {
      return '<div class="p-6 text-center rounded-xl bg-[var(--sidebar)] text-sm text-[var(--muted)]">ยังไม่มีประวัติคำขอลาหยุดในระบบ</div>';
    }
    var rows = list.map(function (r) {
      var meta = TWP.CONFIG.STATUS_META[r.status] || { label: r.status, pill: 'pill-butter' };
      var isPending = String(r.status).toUpperCase() === 'PENDING';
      var isApproved = String(r.status).toUpperCase() === 'APPROVED';
      var durText = TWP.CONFIG.DURATION_LABELS[r.duration_mode] || 'เต็มวัน';
      if (r.duration_mode === 'HOURS') durText += ' (' + TWP.fmtNum(r.hours_count) + ' ชม.)';

      return (
        '<tr class="border-b border-[var(--outline-soft)] text-sm">' +
          '<td class="py-2.5 pr-2 font-mono-num text-xs">' + TWP.escHtml(r.request_id) + '</td>' +
          '<td class="py-2.5 px-2"><div class="font-semibold">' + TWP.escHtml(r.leave_type_name) + '</div><div class="text-xs text-[var(--muted)]">' + TWP.escHtml(durText) + '</div></td>' +
          '<td class="py-2.5 px-2 whitespace-nowrap text-xs">' + TWP.fmtThaiDate(r.start_date) + (r.end_date !== r.start_date ? ' – ' + TWP.fmtThaiDate(r.end_date) : '') + '</td>' +
          '<td class="py-2.5 px-2 text-right font-mono-num font-bold">' + TWP.fmtNum(r.total_days) + '</td>' +
          '<td class="py-2.5 px-2"><span class="px-2.5 py-1 rounded-full text-xs font-semibold ' + meta.pill + '">' + TWP.escHtml(meta.label) + '</span>' +
            (r.approver_note ? '<div class="text-[11px] text-[var(--muted)] mt-0.5">หมายเหตุ: ' + TWP.escHtml(r.approver_note) + '</div>' : '') +
          '</td>' +
          '<td class="py-2.5 pl-2 text-right whitespace-nowrap">' +
            '<div class="inline-flex gap-1">' +
              (isPending ? '<button type="button" data-edit-req="' + TWP.escHtml(r.request_id) + '" class="twp-btn-secondary !px-2.5 !text-xs">แก้ไข</button>' : '') +
              ((isPending || isApproved) ? '<button type="button" data-cancel-req="' + TWP.escHtml(r.request_id) + '" class="twp-btn-danger !px-2.5 !text-xs">' + (isApproved ? 'ขอยกเลิก' : 'ยกเลิก') + '</button>' : '') +
              '<button type="button" data-print-req="' + TWP.escHtml(r.request_id) + '" class="twp-btn-secondary !px-2.5 !text-xs" aria-label="พิมพ์ใบลา A4">A4</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="overflow-x-auto">' +
        '<table class="w-full text-left border-collapse">' +
          '<thead><tr class="border-b border-[var(--outline)] text-xs text-[var(--muted)]">' +
            '<th class="py-2 pr-2">เลขที่</th><th class="py-2 px-2">ประเภท</th><th class="py-2 px-2">ช่วงวันที่</th>' +
            '<th class="py-2 px-2 text-right">วันสุทธิ</th><th class="py-2 px-2">สถานะ</th><th class="py-2 pl-2 text-right">จัดการ</th>' +
          '</tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +
      '</div>'
    );
  }

  function recalcFormPreview() {
    var st = TWP.App.state;
    var typeCode = document.getElementById('lvTypeSelect').value;
    var mode = document.getElementById('lvDurationMode').value;
    var startEl = document.getElementById('lvStartDate');
    var endEl = document.getElementById('lvEndDate');
    var hourlyBox = document.getElementById('hourlyFieldsBox');
    var hrsInput = document.getElementById('lvHoursCount');

    if (mode === 'HALF_AM' || mode === 'HALF_PM' || mode === 'HOURS') {
      endEl.value = startEl.value;
      endEl.readOnly = true;
    } else {
      endEl.readOnly = false;
    }
    hourlyBox.classList.toggle('hidden', mode !== 'HOURS');

    var leaveType = (st.leaveTypes || []).find(function (t) { return t.type_code === typeCode; }) || {};
    var calc = TWP.Calc.calculateNetDays({
      startDate: startEl.value,
      endDate: endEl.value,
      durationMode: mode,
      hoursCount: Number(hrsInput.value || 0),
      startTime: document.getElementById('lvStartTime').value,
      endTime: document.getElementById('lvEndTime').value,
      settings: st.settings,
      holidayMap: buildHolidayMap(),
      leaveType: leaveType
    });

    var sumBox = document.getElementById('lvCalcSummaryBox');
    var medBox = document.getElementById('lvMedCertAlert');
    if (calc.valid) {
      var notes = [];
      if (calc.skippedHolidays && calc.skippedHolidays.length) notes.push('เว้นวันหยุดบริษัท: ' + calc.skippedHolidays.join(', '));
      if (calc.skippedFridays && calc.skippedFridays.length) notes.push('เว้นวันศุกร์ (รอบ จ.–พฤ.) ' + calc.skippedFridays.length + ' วัน');
      sumBox.className = 'p-3 rounded-xl pill-sage text-sm font-semibold';
      sumBox.innerHTML = 'วันลาสุทธิ: <span class="font-mono-num text-base">' + TWP.fmtNum(calc.totalDays) + '</span> วันทำการ (' + TWP.fmtNum(calc.hours) + ' ชม.)' +
        (notes.length ? '<div class="text-xs font-normal mt-1">' + TWP.escHtml(notes.join(' • ')) + '</div>' : '');
    } else {
      sumBox.className = 'p-3 rounded-xl pill-error text-sm font-semibold';
      sumBox.textContent = calc.message;
    }

    var reqDoc = Number(leaveType.require_doc_after_days || 0);
    if (calc.valid && reqDoc > 0 && calc.totalDays >= reqDoc) {
      medBox.classList.remove('hidden');
      medBox.textContent = 'การ' + (leaveType.type_name_th || 'ลา') + 'ตั้งแต่ ' + reqDoc + ' วันทำงานขึ้นไป จำเป็นต้องแนบใบรับรองแพทย์/เอกสารประกอบ';
    } else {
      medBox.classList.add('hidden');
    }
    return calc;
  }

  function renderInteractiveCalendar() {
    var box = document.getElementById('interactiveCalendarBox');
    var titleEl = document.getElementById('calMonthTitle');
    if (!box || !titleEl) return;

    var thaiMonths = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    titleEl.textContent = thaiMonths[calState.month] + ' ' + (calState.year + 543);

    var st = TWP.App.state;
    var user = st.user || {};
    var satWorking = String((st.settings || {}).saturday_is_working || 'FALSE').toUpperCase() === 'TRUE';
    var holidayMap = buildHolidayMap();
    var today = TWP.todayIso();

    var scopedReqs = (st.requests || []).filter(function (r) {
      if (['REJECTED', 'CANCELLED'].indexOf(String(r.status).toUpperCase()) !== -1) return false;
      if (calState.scope === 'MY') return String(r.emp_id) === String(user.emp_id);
      return String(r.department) === String(user.department);
    });

    var firstDay = new Date(calState.year, calState.month, 1).getDay();
    var daysInMonth = new Date(calState.year, calState.month + 1, 0).getDate();
    var headers = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map(function (d, idx) {
      return '<div class="text-center text-xs font-bold py-1 ' + (idx === 0 || idx === 6 ? 'text-red-600' : 'text-[var(--muted)]') + '">' + d + '</div>';
    }).join('');

    var cells = '';
    for (var b = 0; b < firstDay; b++) cells += '<div class="cal-cell cal-off opacity-40"></div>';

    for (var day = 1; day <= daysInMonth; day++) {
      var iso = calState.year + '-' + ('0' + (calState.month + 1)).slice(-2) + '-' + ('0' + day).slice(-2);
      var dow = new Date(calState.year, calState.month, day).getDay();
      var holName = holidayMap[iso] || '';
      var isFriOff = TWP.Calc.isMonThuFridayOff(iso, st.settings);
      var isOff = dow === 0 || (!satWorking && dow === 6) || isFriOff || Boolean(holName);
      var dayReqs = scopedReqs.filter(function (r) { return iso >= r.start_date && iso <= r.end_date; });

      var badges = '';
      if (holName) badges += '<div class="text-[10px] px-1 rounded bg-red-100 text-red-800 truncate" title="' + TWP.escHtml(holName) + '">หยุด: ' + TWP.escHtml(holName) + '</div>';
      else if (isFriOff) badges += '<div class="text-[10px] px-1 rounded pill-butter truncate" title="วันศุกร์หยุดตามรอบทำงาน จันทร์–พฤหัสบดี">หยุดศุกร์ (จ.–พฤ.)</div>';

      dayReqs.slice(0, 2).forEach(function (r) {
        var shortName = calState.scope === 'MY' ? r.leave_type_name : (String(r.emp_name).split(' ')[0] + ' (' + r.leave_type_name + ')');
        badges += '<div class="text-[10px] px-1 rounded mt-0.5 truncate ' + (r.status === 'APPROVED' ? 'pill-sage' : 'pill-butter') + '" title="' + TWP.escHtml(r.emp_name + ' - ' + r.leave_type_name) + '">' + TWP.escHtml(shortName) + '</div>';
      });
      if (dayReqs.length > 2) badges += '<div class="text-[10px] text-[var(--muted)]">+' + (dayReqs.length - 2) + ' รายการ</div>';

      cells += '<div class="cal-cell ' + (isOff ? 'cal-off' : '') + (iso === today ? ' cal-today' : '') + '">' +
        '<div class="font-mono-num text-xs font-bold mb-0.5 ' + (dow === 0 ? 'text-red-600' : '') + '">' + day + '</div>' +
        badges +
      '</div>';
    }

    box.innerHTML = '<div class="cal-grid">' + headers + cells + '</div>';
  }

  function bindEmployeeEvents() {
    formState.sigPad = TWP.Calc.createSignaturePad(document.getElementById('lvSigCanvas'));
    document.getElementById('clearLvSigBtn').addEventListener('click', function () {
      if (formState.sigPad) formState.sigPad.clear();
    });

    document.getElementById('lvTypeSelect').addEventListener('change', onFormInputChange);
    ['lvDurationMode', 'lvStartDate', 'lvEndDate', 'lvHoursCount'].forEach(function (id) {
      document.getElementById(id).addEventListener('change', onFormInputChange);
    });
    function onFormInputChange() { TWP.Api.setFormDirty(true); recalcFormPreview(); }

    ['lvStartTime', 'lvEndTime'].forEach(function (id) {
      document.getElementById(id).addEventListener('change', function () {
        var hrs = TWP.Calc.calcHourlyFromTimes(document.getElementById('lvStartTime').value, document.getElementById('lvEndTime').value, TWP.App.state.settings);
        if (hrs > 0) document.getElementById('lvHoursCount').value = hrs;
        recalcFormPreview();
      });
    });

    document.getElementById('lvAttachment').addEventListener('change', async function (ev) {
      var file = ev.target.files && ev.target.files[0];
      var info = document.getElementById('lvAttachmentInfo');
      if (!file) { formState.attachment = null; info.textContent = ''; return; }
      info.textContent = 'กำลังบีบอัดและตรวจสอบไฟล์...';
      try {
        formState.attachment = await TWP.Calc.prepareAttachmentFile(file);
        info.textContent = 'พร้อมอัปโหลด: ' + formState.attachment.fileName + ' (' + formState.attachment.sizeKb + ' KB)';
      } catch (err) {
        formState.attachment = null; ev.target.value = ''; info.textContent = err.message; TWP.toast(err.message, 'error');
      }
    });

    document.getElementById('cancelEditLeaveBtn').addEventListener('click', function () {
      formState.editingRequestId = ''; formState.attachment = null; TWP.Api.setFormDirty(false);
      renderEmployeeView(document.getElementById('mainViewContainer'));
    });

    var toggleQBtn = document.getElementById('toggleAllQuotasBtn');
    if (toggleQBtn) toggleQBtn.addEventListener('click', function () {
      formState.showAllQuotas = !formState.showAllQuotas;
      renderEmployeeView(document.getElementById('mainViewContainer'));
    });

    document.getElementById('leaveRequestForm').addEventListener('submit', handleLeaveFormSubmit);
    document.getElementById('calScopeMy').addEventListener('click', function () { calState.scope = 'MY'; renderEmployeeView(document.getElementById('mainViewContainer')); });
    document.getElementById('calScopeDept').addEventListener('click', function () { calState.scope = 'DEPT'; renderEmployeeView(document.getElementById('mainViewContainer')); });
    document.getElementById('calPrevBtn').addEventListener('click', function () { calState.month--; if (calState.month < 0) { calState.month = 11; calState.year--; } renderInteractiveCalendar(); });
    document.getElementById('calNextBtn').addEventListener('click', function () { calState.month++; if (calState.month > 11) { calState.month = 0; calState.year++; } renderInteractiveCalendar(); });

    document.querySelectorAll('[data-edit-req]').forEach(function (btn) { btn.addEventListener('click', function () { loadRequestIntoForm(btn.getAttribute('data-edit-req')); }); });
    document.querySelectorAll('[data-cancel-req]').forEach(function (btn) { btn.addEventListener('click', function () { cancelMyRequest(btn.getAttribute('data-cancel-req'), btn); }); });
    document.querySelectorAll('[data-print-req]').forEach(function (btn) { btn.addEventListener('click', function () { if (TWP.HrView && TWP.HrView.openA4Preview) TWP.HrView.openA4Preview(btn.getAttribute('data-print-req')); }); });
  }

  function loadRequestIntoForm(reqId) {
    var req = (TWP.App.state.requests || []).find(function (r) { return r.request_id === reqId; });
    if (!req) return;
    formState.editingRequestId = req.request_id;
    document.getElementById('leaveFormHeading').textContent = 'แก้ไขใบลาเลขที่ ' + req.request_id;
    document.getElementById('cancelEditLeaveBtn').classList.remove('hidden');
    document.getElementById('lvTypeSelect').value = req.leave_type_code;
    document.getElementById('lvDurationMode').value = req.duration_mode || 'FULL';
    document.getElementById('lvStartDate').value = req.start_date;
    document.getElementById('lvEndDate').value = req.end_date;
    if (req.start_time) document.getElementById('lvStartTime').value = req.start_time;
    if (req.end_time) document.getElementById('lvEndTime').value = req.end_time;
    if (req.hours_count) document.getElementById('lvHoursCount').value = req.hours_count;
    document.getElementById('lvReason').value = req.reason || '';
    recalcFormPreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleLeaveFormSubmit(ev) {
    ev.preventDefault();
    var calc = recalcFormPreview();
    if (!calc.valid) { TWP.toast(calc.message, 'error'); return; }
    var btn = document.getElementById('lvSubmitBtn');
    var mode = document.getElementById('lvDurationMode').value;
    var useSaved = document.getElementById('useSavedSigChk');
    var sigData = (formState.sigPad && !formState.sigPad.isEmpty()) ? formState.sigPad.toPngDataUrl() : '';
    if (!sigData && !(useSaved && useSaved.checked)) { TWP.toast('กรุณาเซ็นลายเซ็นดิจิทัลก่อนส่งคำขอลาหยุด', 'warn'); return; }
    var payload = {
      request_id: formState.editingRequestId || undefined,
      leave_type_code: document.getElementById('lvTypeSelect').value, duration_mode: mode,
      start_date: document.getElementById('lvStartDate').value, end_date: document.getElementById('lvEndDate').value,
      start_time: mode === 'HOURS' ? document.getElementById('lvStartTime').value : '',
      end_time: mode === 'HOURS' ? document.getElementById('lvEndTime').value : '',
      hours_count: mode === 'HOURS' ? Number(document.getElementById('lvHoursCount').value || 0) : calc.hours,
      reason: document.getElementById('lvReason').value.trim(), attachment: formState.attachment, signatureDataUrl: sigData
    };
    var action = formState.editingRequestId ? 'updateLeave' : 'submitLeave';
    var reqId = TWP.Api.generateRequestId('LV');
    btn.disabled = true;
    btn.innerHTML = '<span class="material-symbols-outlined animate-spin text-lg">progress_activity</span><span>กำลังส่งข้อมูล...</span>';
    try {
      var res = await TWP.Api.callGas(action, payload, { requestId: reqId });
      formState.editingRequestId = ''; formState.attachment = null; TWP.Api.setFormDirty(false);
      TWP.toast(res.message || 'บันทึกคำขอลาเรียบร้อยแล้ว', 'success');
      await TWP.App.refreshData(true);
    } catch (err) {
      if (err.code === 'ERR_NETWORK' || err.code === 'ERR_TIMEOUT') {
        TWP.Api.enqueueOfflineAction(action, payload, 'ใบลา ' + payload.start_date, reqId);
        TWP.Api.openSyncReminderPopup('fail');
      } else { TWP.toast((err.code ? '[' + err.code + '] ' : '') + (err.message || 'ส่งใบลาไม่สำเร็จ'), 'error'); }
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<span class="material-symbols-outlined text-lg">send</span><span>ส่งคำขอลาหยุด</span>';
    }
  }

  async function cancelMyRequest(reqId, triggerBtn) {
    if (!confirm('ยืนยันการยกเลิกใบลาเลขที่ ' + reqId + ' ใช่หรือไม่?')) return;
    await TWP.withButtonLoading(triggerBtn, 'กำลังยกเลิก...', async function () {
      try {
        var res = await TWP.Api.callGas('cancelLeave', { request_id: reqId, mode: 'CANCEL' });
        TWP.toast(res.message || 'ดำเนินการเรียบร้อยแล้ว', 'success');
        await TWP.App.refreshData(true);
      } catch (err) { TWP.toast(err.message || 'ไม่สามารถยกเลิกได้', 'error'); }
    });
  }

  TWP.EmployeeView = { render: renderEmployeeView };
  global.TWP = TWP;
})(window);
