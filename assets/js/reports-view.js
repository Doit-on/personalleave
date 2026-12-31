/**
 * ============================================================================
 * TWP & Pedoed Leave System — Dedicated Reports & Export View
 * 4 Views: Executive Analytics | Employee Matrix | Department Summary | Detail Log
 * Supports Company Filtering (ALL / TWP / PEEDOO), A4 PDF, 4-Sheet .xlsx, CSV BOM
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
  ];

  var QUARTER_MONTHS = { Q1: ['01', '02', '03'], Q2: ['04', '05', '06'], Q3: ['07', '08', '09'], Q4: ['10', '11', '12'] };
  var QUARTER_LABELS = { Q1: 'ไตรมาส 1 (ม.ค.–มี.ค.)', Q2: 'ไตรมาส 2 (เม.ย.–มิ.ย.)', Q3: 'ไตรมาส 3 (ก.ค.–ก.ย.)', Q4: 'ไตรมาส 4 (ต.ค.–ธ.ค.)' };
  var curMonthNum = new Date().getMonth() + 1;

  var rptState = {
    tab: 'EXEC',
    periodMode: 'MONTH',
    year: new Date().getFullYear(),
    month: ('0' + curMonthNum).slice(-2),
    quarter: 'Q' + Math.ceil(curMonthNum / 3),
    department: 'ALL',
    statusFilter: 'APPROVED'
  };

  function getActiveLeaveTypes() {
    return (TWP.App.state.leaveTypes || [])
      .filter(function (lt) { return String(lt.is_active).toUpperCase() !== 'FALSE'; })
      .sort(function (a, b) { return Number(a.sort_order || 99) - Number(b.sort_order || 99); });
  }

  function getScopedData() {
    var st = TWP.App.state;
    var user = st.user || {};
    var priv = TWP.App.isPrivileged(user);
    var compFilter = st.companyFilter || 'ALL';

    var employees = (st.employees || []).filter(function (e) {
      if (String(e.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') return false;
      if (!priv) return String(e.emp_id) === String(user.emp_id);
      if (compFilter !== 'ALL' && TWP.normalizeCompanyCode(e.company_code) !== compFilter) return false;
      if (rptState.department !== 'ALL' && e.department !== rptState.department) return false;
      return true;
    });

    var requests = (st.requests || []).filter(function (r) {
      var stCode = String(r.status || '').toUpperCase();
      if (!priv && String(r.emp_id) !== String(user.emp_id)) return false;
      if (compFilter !== 'ALL' && TWP.normalizeCompanyCode(r.company_code) !== compFilter) return false;
      if (rptState.department !== 'ALL' && r.department !== rptState.department) return false;
      if (Number(r.leave_year || String(r.start_date || '').slice(0, 4)) !== Number(rptState.year)) return false;
      var reqMm = String(r.start_date || '').slice(5, 7);
      if (rptState.periodMode === 'MONTH' && reqMm !== rptState.month) return false;
      if (rptState.periodMode === 'QUARTER' && (QUARTER_MONTHS[rptState.quarter] || []).indexOf(reqMm) === -1) return false;

      if (rptState.statusFilter === 'APPROVED') return stCode === 'APPROVED';
      if (rptState.statusFilter === 'ACTIVE') return stCode === 'APPROVED' || stCode === 'PENDING' || stCode === 'CANCEL_REQUESTED';
      return stCode !== 'CANCELLED';
    }).sort(function (a, b) {
      return String(b.start_date || '').localeCompare(String(a.start_date || ''));
    });

    var leaveTypes = getActiveLeaveTypes();
    var matrix = employees.map(function (emp) {
      var empReqs = requests.filter(function (r) { return String(r.emp_id) === String(emp.emp_id); });
      var byType = {};
      leaveTypes.forEach(function (lt) { byType[lt.type_code] = 0; });
      var totalDays = 0;
      empReqs.forEach(function (r) {
        var code = String(r.leave_type_code || '').toUpperCase();
        var d = Number(r.total_days || 0);
        byType[code] = Math.round(((byType[code] || 0) + d) * 100) / 100;
        totalDays = Math.round((totalDays + d) * 100) / 100;
      });
      return {
        emp_id: emp.emp_id,
        full_name: emp.full_name,
        company_short: TWP.getCompanyMeta(emp.company_code).shortTh,
        department: emp.department || 'ไม่ระบุแผนก',
        byType: byType,
        totalDays: totalDays,
        leaveCount: empReqs.length
      };
    });

    var deptBucket = {};
    employees.forEach(function (e) {
      var dp = e.department || 'ไม่ระบุแผนก';
      if (!deptBucket[dp]) deptBucket[dp] = { department: dp, empCount: 0, leaveCount: 0, totalDays: 0 };
      deptBucket[dp].empCount++;
    });
    requests.forEach(function (r) {
      var dp = r.department || 'ไม่ระบุแผนก';
      if (!deptBucket[dp]) deptBucket[dp] = { department: dp, empCount: 0, leaveCount: 0, totalDays: 0 };
      deptBucket[dp].leaveCount++;
      deptBucket[dp].totalDays = Math.round((deptBucket[dp].totalDays + Number(r.total_days || 0)) * 100) / 100;
    });
    var grandDays = Object.keys(deptBucket).reduce(function (acc, k) { return acc + deptBucket[k].totalDays; }, 0);
    var deptRows = Object.keys(deptBucket).map(function (k) {
      var item = deptBucket[k];
      item.avgDays = item.empCount > 0 ? Math.round((item.totalDays / item.empCount) * 100) / 100 : 0;
      item.sharePct = grandDays > 0 ? Math.round((item.totalDays / grandDays) * 1000) / 10 : 0;
      return item;
    }).sort(function (a, b) { return b.totalDays - a.totalDays; });

    return { leaveTypes: leaveTypes, employees: employees, requests: requests, matrix: matrix, deptRows: deptRows, grandDays: Math.round(grandDays * 100) / 100 };
  }

  function getPeriodLabel() {
    var beYear = Number(rptState.year) + 543;
    if (rptState.periodMode === 'YEAR') return 'ประจำปี พ.ศ. ' + beYear + ' (ทั้งปี)';
    if (rptState.periodMode === 'QUARTER') return 'ประจำ' + (QUARTER_LABELS[rptState.quarter] || rptState.quarter) + ' พ.ศ. ' + beYear;
    var mIdx = parseInt(rptState.month, 10) - 1;
    return 'ประจำเดือน ' + (THAI_MONTHS[mIdx] || rptState.month) + ' พ.ศ. ' + beYear;
  }

  function renderReportsView(container) {
    var st = TWP.App.state;
    var user = st.user || {};
    var priv = TWP.App.isPrivileged(user);
    if (!priv && (rptState.tab === 'EXEC' || rptState.tab === 'DEPT')) rptState.tab = 'MATRIX';
    var data = getScopedData();
    var execAnalysis = (priv && TWP.ExecutiveReport) ? TWP.ExecutiveReport.analyze({
      data: data, periodMode: rptState.periodMode, year: rptState.year,
      companyFilter: st.companyFilter, settings: st.settings, holidays: st.holidays, allRequests: st.requests
    }) : null;

    var depts = [];
    (st.employees || []).forEach(function (e) { if (e.department && depts.indexOf(e.department) === -1) depts.push(e.department); });
    var years = [new Date().getFullYear(), new Date().getFullYear() - 1, new Date().getFullYear() + 1];
    (st.requests || []).forEach(function (r) { var y = Number(r.leave_year || String(r.start_date || '').slice(0, 4)); if (y && years.indexOf(y) === -1) years.push(y); });
    years.sort(function (a, b) { return b - a; });

    var tabBtn = function (id, label, icon) {
      return '<button type="button" data-rpt-tab="' + id + '" class="px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ' +
        (rptState.tab === id ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : 'twp-btn-secondary') + '"><span class="material-symbols-outlined text-base">' + icon + '</span><span>' + label + '</span></button>';
    };

    var subPeriodHtml = rptState.periodMode === 'MONTH'
      ? '<div><label class="block text-xs font-semibold mb-1" for="rptMonthSel">เลือกเดือน</label><select id="rptMonthSel" class="twp-input">' +
          THAI_MONTHS.map(function (mName, i) { var mm = ('0' + (i + 1)).slice(-2); return '<option value="' + mm + '" ' + (rptState.month === mm ? 'selected' : '') + '>' + mName + '</option>'; }).join('') + '</select></div>'
      : (rptState.periodMode === 'QUARTER'
        ? '<div><label class="block text-xs font-semibold mb-1" for="rptQuarterSel">เลือกไตรมาส</label><select id="rptQuarterSel" class="twp-input">' +
            Object.keys(QUARTER_LABELS).map(function (q) { return '<option value="' + q + '" ' + (rptState.quarter === q ? 'selected' : '') + '>' + QUARTER_LABELS[q] + '</option>'; }).join('') + '</select></div>'
        : '<div><label class="block text-xs font-semibold mb-1">ช่วงเวลา</label><input type="text" class="twp-input opacity-75" value="ทั้งปี (ม.ค.–ธ.ค.)" readonly /></div>');

    var bodyContent = '';
    if (rptState.tab === 'EXEC' && execAnalysis) bodyContent = TWP.ExecutiveReport.renderHtml(execAnalysis, getPeriodLabel());
    else if (rptState.tab === 'MATRIX') bodyContent = '<div class="twp-card p-4 overflow-x-auto">' + renderMatrixTableHtml(data, false) + '</div>';
    else if (rptState.tab === 'DEPT') bodyContent = '<div class="twp-card p-4 overflow-x-auto">' + renderDeptTableHtml(data, false) + '</div>';
    else bodyContent = '<div class="twp-card p-4 overflow-x-auto">' + renderDetailTableHtml(data, false) + '</div>';

    var compTitle = st.companyFilter === 'ALL' ? 'ทุกบริษัท (ทวพ + พีดูเอ็ด)' : TWP.getCompanyMeta(st.companyFilter).nameTh;

    container.innerHTML =
      '<div class="space-y-4 twp-reveal">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div><h2 class="text-xl font-bold m-0">รายงานและการส่งออกข้อมูลการลา</h2>' +
          '<p class="text-xs text-[var(--muted)] m-0">' + TWP.escHtml(compTitle) + ' • ' + TWP.escHtml(getPeriodLabel()) + ' • พบคำขอ ' + TWP.fmtNum(data.requests.length, 0) + ' รายการ (' + TWP.fmtNum(data.grandDays) + ' วัน)</p></div>' +
          '<div class="flex flex-wrap gap-2">' +
            '<button type="button" id="rptPrintA4Btn" class="twp-btn-primary !text-xs"><span class="material-symbols-outlined text-base">print</span><span>พิมพ์ / PDF A4</span></button>' +
            '<button type="button" id="rptExportXlsxBtn" class="twp-btn-secondary !text-xs"><span class="material-symbols-outlined text-base">table_view</span><span>Excel (.xlsx)</span></button>' +
            '<button type="button" id="rptExportCsvBtn" class="twp-btn-secondary !text-xs"><span class="material-symbols-outlined text-base">csv</span><span>CSV (BOM)</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="twp-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">' +
          '<div><label class="block text-xs font-semibold mb-1" for="rptPeriodModeSel">รูปแบบช่วงเวลา</label>' +
            '<select id="rptPeriodModeSel" class="twp-input font-semibold">' +
              '<option value="MONTH" ' + (rptState.periodMode === 'MONTH' ? 'selected' : '') + '>รายเดือน (1 เดือน)</option>' +
              '<option value="QUARTER" ' + (rptState.periodMode === 'QUARTER' ? 'selected' : '') + '>รายไตรมาส (Q1–Q4)</option>' +
              '<option value="YEAR" ' + (rptState.periodMode === 'YEAR' ? 'selected' : '') + '>รายปี (ทั้งปี)</option>' +
            '</select></div>' +
          '<div><label class="block text-xs font-semibold mb-1" for="rptYearSel">ปี พ.ศ.</label><select id="rptYearSel" class="twp-input">' +
            years.map(function (y) { return '<option value="' + y + '" ' + (Number(rptState.year) === y ? 'selected' : '') + '>พ.ศ. ' + (y + 543) + '</option>'; }).join('') + '</select></div>' +
          subPeriodHtml +
          '<div><label class="block text-xs font-semibold mb-1" for="rptDeptSel">แผนก</label><select id="rptDeptSel" class="twp-input" ' + (!priv ? 'disabled' : '') + '>' +
            (priv ? '<option value="ALL">ทุกแผนก</option>' + depts.map(function (d) { return '<option value="' + TWP.escHtml(d) + '" ' + (rptState.department === d ? 'selected' : '') + '>' + TWP.escHtml(d) + '</option>'; }).join('') : '<option value="SELF">ข้อมูลส่วนตัว</option>') + '</select></div>' +
          '<div><label class="block text-xs font-semibold mb-1" for="rptStatusSel">สถานะ</label><select id="rptStatusSel" class="twp-input">' +
            '<option value="APPROVED" ' + (rptState.statusFilter === 'APPROVED' ? 'selected' : '') + '>เฉพาะอนุมัติแล้ว</option>' +
            '<option value="ACTIVE" ' + (rptState.statusFilter === 'ACTIVE' ? 'selected' : '') + '>อนุมัติ + รออนุมัติ</option>' +
            '<option value="ALL_NON_CANCEL" ' + (rptState.statusFilter === 'ALL_NON_CANCEL' ? 'selected' : '') + '>ทั้งหมด (ไม่รวมยกเลิก)</option></select></div>' +
        '</div>' +
        '<div class="flex flex-wrap gap-2">' +
          (priv ? tabBtn('EXEC', 'สรุปผู้บริหาร & วิเคราะห์พฤติกรรม', 'psychology') : '') +
          tabBtn('MATRIX', 'สรุปรายบุคคล', 'person_search') +
          (priv ? tabBtn('DEPT', 'สรุปตามแผนก', 'domain') : '') +
          tabBtn('DETAIL', 'รายละเอียดใบลา', 'list_alt') +
        '</div>' +
        bodyContent +
      '</div>';

    if (rptState.tab === 'EXEC' && execAnalysis) TWP.ExecutiveReport.drawTrendChart(execAnalysis);
    bindReportEvents(container, data, execAnalysis);
  }

  function renderMatrixTableHtml(data, isPrint) {
    var tblCls = isPrint ? 'a4-table' : 'w-full text-left border-collapse text-sm';
    var thCls = isPrint ? '' : 'py-2 px-2 border-b border-[var(--outline)] text-xs text-[var(--muted)]';
    var tdCls = isPrint ? '' : 'py-2.5 px-2 border-b border-[var(--outline-soft)]';
    var numCls = isPrint ? 'a4-num' : 'py-2.5 px-2 border-b border-[var(--outline-soft)] text-right font-mono-num';

    var typeHeaders = data.leaveTypes.map(function (lt) {
      return '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">' + TWP.escHtml(lt.type_name_th) + '</th>';
    }).join('');

    var colTotals = {};
    data.leaveTypes.forEach(function (lt) { colTotals[lt.type_code] = 0; });
    var grandCount = 0;

    var bodyRows = data.matrix.map(function (row) {
      grandCount += row.leaveCount;
      var typeCells = data.leaveTypes.map(function (lt) {
        var v = Number(row.byType[lt.type_code] || 0);
        colTotals[lt.type_code] = Math.round((colTotals[lt.type_code] + v) * 100) / 100;
        return '<td class="' + numCls + '">' + (v > 0 ? TWP.fmtNum(v) : '-') + '</td>';
      }).join('');
      return (
        '<tr>' +
          '<td class="' + tdCls + (isPrint ? '' : ' font-mono-num text-xs') + '">' + TWP.escHtml(row.emp_id) + '</td>' +
          '<td class="' + tdCls + ' font-semibold">' + TWP.escHtml(row.full_name) + '<div class="text-[10px] text-[var(--muted)]">' + TWP.escHtml(row.company_short) + '</div></td>' +
          '<td class="' + tdCls + (isPrint ? '' : ' text-xs') + '">' + TWP.escHtml(row.department) + '</td>' +
          typeCells +
          '<td class="' + numCls + ' font-bold">' + TWP.fmtNum(row.totalDays) + '</td>' +
          '<td class="' + numCls + '">' + TWP.fmtNum(row.leaveCount, 0) + '</td>' +
        '</tr>'
      );
    }).join('');

    var footCells = data.leaveTypes.map(function (lt) {
      return '<th class="' + (isPrint ? 'a4-num' : 'py-2 px-2 text-right font-mono-num text-xs') + '">' + TWP.fmtNum(colTotals[lt.type_code]) + '</th>';
    }).join('');

    return (
      '<table class="' + tblCls + '">' +
        '<thead><tr>' +
          '<th class="' + thCls + '">รหัส</th><th class="' + thCls + '">ชื่อ-นามสกุล</th><th class="' + thCls + '">แผนก</th>' +
          typeHeaders +
          '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">รวม (วัน)</th>' +
          '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">ครั้ง</th>' +
        '</tr></thead>' +
        '<tbody>' + (bodyRows || '<tr><td colspan="12" class="p-6 text-center text-[var(--muted)]">ไม่มีข้อมูลพนักงาน</td></tr>') + '</tbody>' +
        '<tfoot><tr class="' + (isPrint ? '' : 'bg-[var(--sidebar)] font-bold') + '">' +
          '<th colspan="3" class="' + (isPrint ? '' : 'py-2 px-2 text-right text-xs') + '">รวมทั้งหมด (' + data.matrix.length + ' คน)</th>' +
          footCells +
          '<th class="' + (isPrint ? 'a4-num' : 'py-2 px-2 text-right font-mono-num text-xs') + '">' + TWP.fmtNum(data.grandDays) + '</th>' +
          '<th class="' + (isPrint ? 'a4-num' : 'py-2 px-2 text-right font-mono-num text-xs') + '">' + TWP.fmtNum(grandCount, 0) + '</th>' +
        '</tr></tfoot>' +
      '</table>'
    );
  }

  function renderDeptTableHtml(data, isPrint) {
    var tblCls = isPrint ? 'a4-table' : 'w-full text-left border-collapse text-sm';
    var thCls = isPrint ? '' : 'py-2 px-2 border-b border-[var(--outline)] text-xs text-[var(--muted)]';
    var tdCls = isPrint ? '' : 'py-2.5 px-2 border-b border-[var(--outline-soft)]';
    var numCls = isPrint ? 'a4-num' : 'py-2.5 px-2 border-b border-[var(--outline-soft)] text-right font-mono-num';
    var totalEmp = 0; var totalCnt = 0;
    var rows = data.deptRows.map(function (d) {
      totalEmp += d.empCount; totalCnt += d.leaveCount;
      return (
        '<tr>' +
          '<td class="' + tdCls + ' font-semibold">' + TWP.escHtml(d.department) + '</td>' +
          '<td class="' + numCls + '">' + TWP.fmtNum(d.empCount, 0) + '</td>' +
          '<td class="' + numCls + '">' + TWP.fmtNum(d.leaveCount, 0) + '</td>' +
          '<td class="' + numCls + ' font-bold">' + TWP.fmtNum(d.totalDays) + '</td>' +
          '<td class="' + numCls + '">' + TWP.fmtNum(d.avgDays) + '</td>' +
          '<td class="' + numCls + '">' + TWP.fmtNum(d.sharePct, 1) + '%</td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<table class="' + tblCls + '">' +
        '<thead><tr>' +
          '<th class="' + thCls + '">แผนก</th>' +
          '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">พนักงาน (คน)</th>' +
          '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">จำนวนใบลา (ครั้ง)</th>' +
          '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">รวมวันลา (วัน)</th>' +
          '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">เฉลี่ย/คน (วัน)</th>' +
          '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">สัดส่วน</th>' +
        '</tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="6" class="p-6 text-center text-[var(--muted)]">ยังไม่มีข้อมูล</td></tr>') + '</tbody>' +
        '<tfoot><tr class="' + (isPrint ? '' : 'bg-[var(--sidebar)] font-bold') + '">' +
          '<th class="' + (isPrint ? '' : 'py-2 px-2 text-xs') + '">รวมทั้งหมด</th>' +
          '<th class="' + (isPrint ? 'a4-num' : 'py-2 px-2 text-right font-mono-num text-xs') + '">' + TWP.fmtNum(totalEmp, 0) + '</th>' +
          '<th class="' + (isPrint ? 'a4-num' : 'py-2 px-2 text-right font-mono-num text-xs') + '">' + TWP.fmtNum(totalCnt, 0) + '</th>' +
          '<th class="' + (isPrint ? 'a4-num' : 'py-2 px-2 text-right font-mono-num text-xs') + '">' + TWP.fmtNum(data.grandDays) + '</th>' +
          '<th class="' + (isPrint ? 'a4-num' : 'py-2 px-2 text-right font-mono-num text-xs') + '">' + (totalEmp > 0 ? TWP.fmtNum(data.grandDays / totalEmp) : '0') + '</th>' +
          '<th class="' + (isPrint ? 'a4-num' : 'py-2 px-2 text-right font-mono-num text-xs') + '">100%</th>' +
        '</tr></tfoot>' +
      '</table>'
    );
  }

  function renderDetailTableHtml(data, isPrint) {
    var tblCls = isPrint ? 'a4-table' : 'w-full text-left border-collapse text-sm';
    var thCls = isPrint ? '' : 'py-2 px-2 border-b border-[var(--outline)] text-xs text-[var(--muted)]';
    var tdCls = isPrint ? '' : 'py-2.5 px-2 border-b border-[var(--outline-soft)]';
    var numCls = isPrint ? 'a4-num' : 'py-2.5 px-2 border-b border-[var(--outline-soft)] text-right font-mono-num';
    var rows = data.requests.map(function (r) {
      var stMeta = TWP.CONFIG.STATUS_META[r.status] || { label: r.status, pill: 'pill-butter' };
      var dur = TWP.CONFIG.DURATION_LABELS[r.duration_mode] || 'เต็มวัน';
      if (r.duration_mode === 'HOURS') dur += ' (' + TWP.fmtNum(r.hours_count) + ' ชม.)';
      return (
        '<tr>' +
          '<td class="' + tdCls + (isPrint ? '' : ' font-mono-num text-xs') + '">' + TWP.escHtml(r.request_id) + '</td>' +
          '<td class="' + tdCls + ' font-semibold">' + TWP.escHtml(r.emp_name) + '<div class="text-[10px] text-[var(--muted)]">' + TWP.escHtml(TWP.getCompanyMeta(r.company_code).shortTh) + '</div></td>' +
          '<td class="' + tdCls + (isPrint ? '' : ' text-xs') + '">' + TWP.escHtml(r.department) + '</td>' +
          '<td class="' + tdCls + '">' + TWP.escHtml(r.leave_type_name) + ' (' + TWP.escHtml(dur) + ')</td>' +
          '<td class="' + tdCls + ' whitespace-nowrap">' + TWP.fmtThaiDate(r.start_date) + (r.end_date !== r.start_date ? ' – ' + TWP.fmtThaiDate(r.end_date) : '') + '</td>' +
          '<td class="' + numCls + ' font-bold">' + TWP.fmtNum(r.total_days) + '</td>' +
          '<td class="' + tdCls + '">' + (isPrint ? TWP.escHtml(stMeta.label) : '<span class="px-2 py-0.5 rounded-full text-xs font-semibold ' + stMeta.pill + '">' + TWP.escHtml(stMeta.label) + '</span>') + '</td>' +
          (!isPrint ? '<td class="' + tdCls + ' text-right"><button type="button" data-rpt-slip="' + TWP.escHtml(r.request_id) + '" class="twp-btn-secondary !px-2.5 !text-xs">ใบลา A4</button></td>' : '') +
        '</tr>'
      );
    }).join('');

    return (
      '<table class="' + tblCls + '">' +
        '<thead><tr>' +
          '<th class="' + thCls + '">เลขที่ใบลา</th><th class="' + thCls + '">พนักงาน</th><th class="' + thCls + '">แผนก</th>' +
          '<th class="' + thCls + '">ประเภท</th><th class="' + thCls + '">ช่วงวันที่</th>' +
          '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">วันสุทธิ</th><th class="' + thCls + '">สถานะ</th>' +
          (!isPrint ? '<th class="' + thCls + ' text-right">ใบลา</th>' : '') +
        '</tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="8" class="p-6 text-center text-[var(--muted)]">ไม่มีรายการใบลาในช่วงเวลาที่เลือก</td></tr>') + '</tbody>' +
      '</table>'
    );
  }

  function openReportA4Modal(data, execAnalysis) {
    var compCode = TWP.App.resolveActiveThemeCompany();
    var comp = TWP.getCompanyMeta(compCode);
    var isAll = TWP.App.state.companyFilter === 'ALL';
    var headerTh = isAll ? 'บริษัท สำนักพิมพ์ไทยวัฒนาพานิช จำกัด และ บริษัท พีดูเอ็ด จำกัด' : comp.nameTh;
    var headerEn = isAll ? 'Thai Watana Panich Press Co., Ltd. & Pedoed Co.,Ltd.' : comp.nameEn;

    var isLandscape = rptState.tab === 'MATRIX' || rptState.tab === 'EXEC';
    var titleMap = {
      EXEC: 'รายงานผู้บริหาร: สรุปและวิเคราะห์พฤติกรรมการลาพนักงาน',
      MATRIX: 'รายงานสรุปวันลาหยุดพนักงานรายบุคคล',
      DEPT: 'รายงานสรุปสถิติการลาแยกตามแผนก',
      DETAIL: 'รายงานรายละเอียดคำขอลาหยุดพนักงาน'
    };
    var bodyTable = (rptState.tab === 'EXEC' && execAnalysis)
      ? TWP.ExecutiveReport.buildA4Body(execAnalysis)
      : (rptState.tab === 'MATRIX' ? renderMatrixTableHtml(data, true)
        : (rptState.tab === 'DEPT' ? renderDeptTableHtml(data, true) : renderDetailTableHtml(data, true)));

    var a4Html =
      '<div class="a4-sheet ' + (isLandscape ? 'a4-sheet-landscape' : '') + '" id="rptA4Content">' +
        '<table class="a4-table-plain">' +
          '<tr>' +
            '<td style="width:34%;">' + TWP.getBrandLogoHtml(compCode, 40, { isPrint: true }) + '</td>' +
            '<td style="width:66%;text-align:right;">' +
              '<div style="font-size:13.5pt;font-weight:700;">' + TWP.escHtml(headerTh) + '</div>' +
              '<div style="font-size:9.5pt;color:#444;">' + TWP.escHtml(headerEn) + '</div>' +
              '<div style="font-size:13pt;font-weight:700;margin-top:2pt;">' + titleMap[rptState.tab] + '</div>' +
              '<div style="font-size:10pt;">' + TWP.escHtml(getPeriodLabel()) + ' • พิมพ์เมื่อ ' + TWP.fmtThaiDate(TWP.todayIso()) + '</div>' +
            '</td>' +
          '</tr>' +
        '</table>' +
        bodyTable +
        '<table class="a4-sig-table">' +
          '<tr>' +
            '<td><div class="a4-sig-line"></div><div><strong>ผู้จัดทำรายงาน</strong></div><div>(........................................)</div><div style="font-size:9pt;">วันที่ ....../....../......</div></td>' +
            '<td><div class="a4-sig-line"></div><div><strong>ผู้จัดการ / หัวหน้าแผนก</strong></div><div>(........................................)</div><div style="font-size:9pt;">วันที่ ....../....../......</div></td>' +
            '<td><div class="a4-sig-line"></div><div><strong>ฝ่ายบุคคล (HR)</strong></div><div>(........................................)</div><div style="font-size:9pt;">วันที่ ....../....../......</div></td>' +
            '<td><div class="a4-sig-line"></div><div><strong>กรรมการผู้จัดการ (MD)</strong></div><div>(........................................)</div><div style="font-size:9pt;">วันที่ ....../....../......</div></td>' +
          '</tr>' +
        '</table>' +
      '</div>';

    document.getElementById('a4PrintRoot').innerHTML = a4Html;

    TWP.openModal(
      'ตัวอย่างรายงาน A4 — ' + titleMap[rptState.tab],
      '<div class="flex flex-wrap justify-between items-center gap-2 mb-3">' +
        '<span class="text-xs text-[var(--muted)]">แนะนำตั้งค่าหน้ากระดาษ: A4 ' + (isLandscape ? 'แนวนอน (Landscape)' : 'แนวตั้ง (Portrait)') + '</span>' +
        '<div class="flex gap-2">' +
          '<button type="button" id="rptDoPrintBtn" class="twp-btn-primary">พิมพ์รายงาน A4</button>' +
          '<button type="button" id="rptDoPdfBtn" class="twp-btn-secondary">ดาวน์โหลด PDF</button>' +
        '</div>' +
      '</div>' +
      '<div class="overflow-x-auto border rounded-xl bg-slate-100 p-3">' + a4Html + '</div>',
      'max-w-5xl'
    );

    document.getElementById('rptDoPrintBtn').addEventListener('click', function () { window.print(); });
    document.getElementById('rptDoPdfBtn').addEventListener('click', async function () {
      if (typeof html2pdf === 'undefined') { window.print(); return; }
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      var el = document.querySelector('#modalRoot #rptA4Content');
      html2pdf().set({
        margin: 8,
        filename: 'TWP_Leave_Report_' + rptState.tab + '_' + rptState.year + '.pdf',
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: isLandscape ? 'landscape' : 'portrait' }
      }).from(el).save();
    });
  }

  function exportMultiSheetXlsx(data, execAnalysis) {
    if (typeof XLSX === 'undefined') { TWP.toast('ไม่พบไลบรารี SheetJS', 'error'); return; }
    var wb = XLSX.utils.book_new();
    if (execAnalysis && TWP.ExecutiveReport) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(TWP.ExecutiveReport.buildExcelRows(execAnalysis).map(TWP.sanitizeExportRow)), '1_วิเคราะห์ผู้บริหาร');
    }
    var matrixSheetRows = data.matrix.map(function (row) {
      var obj = { 'รหัสพนักงาน': String(row.emp_id), 'ชื่อ-นามสกุล': row.full_name, 'บริษัทสังกัด': row.company_short, 'แผนก': row.department };
      data.leaveTypes.forEach(function (lt) { obj[lt.type_name_th] = Number(row.byType[lt.type_code] || 0); });
      obj['รวมวันลา (วัน)'] = Number(row.totalDays);
      obj['จำนวนครั้ง'] = Number(row.leaveCount);
      return TWP.sanitizeExportRow(obj);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(matrixSheetRows), '2_สรุปรายบุคคล');
    var deptSheetRows = data.deptRows.map(function (d) {
      return TWP.sanitizeExportRow({ 'แผนก': d.department, 'จำนวนพนักงาน': Number(d.empCount), 'จำนวนใบลา (ครั้ง)': Number(d.leaveCount), 'รวมวันลา (วัน)': Number(d.totalDays), 'เฉลี่ยวันลา/คน': Number(d.avgDays), 'สัดส่วน (%)': Number(d.sharePct) });
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(deptSheetRows), '3_สรุปตามแผนก');
    var detailSheetRows = data.requests.map(function (r) {
      return TWP.sanitizeExportRow({ 'เลขที่ใบลา': r.request_id, 'บริษัทสังกัด': TWP.getCompanyMeta(r.company_code).nameTh, 'รหัสพนักงาน': String(r.emp_id), 'ชื่อ-นามสกุล': r.emp_name, 'แผนก': r.department, 'ประเภทการลา': r.leave_type_name, 'วันที่เริ่ม': r.start_date, 'วันที่สิ้นสุด': r.end_date, 'จำนวนวันสุทธิ': Number(r.total_days || 0), 'สถานะ': (TWP.CONFIG.STATUS_META[r.status] || { label: r.status }).label, 'ผู้อนุมัติ': r.approver_name || '', 'เหตุผล': r.reason || '' });
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailSheetRows), '4_รายละเอียดใบลา');

    var suffix = rptState.periodMode === 'MONTH' ? rptState.month : (rptState.periodMode === 'QUARTER' ? rptState.quarter : 'YEAR');
    XLSX.writeFile(wb, 'TWP_Executive_Leave_' + rptState.year + '_' + suffix + '.xlsx');
    TWP.toast('ส่งออกไฟล์ Excel ครบทุกชีตเรียบร้อยแล้ว', 'success');
  }

  function exportActiveCsvBom(data, execAnalysis) {
    var esc = function (v) { return '"' + String(TWP.sanitizeExportCell(v === null || v === undefined ? '' : v)).replace(/"/g, '""') + '"'; };
    var lines = [];
    if (rptState.tab === 'EXEC' && execAnalysis) {
      lines.push(['รหัสพนักงาน', 'ชื่อ-นามสกุล', 'บริษัท', 'แผนก', 'ครั้ง', 'รวมวัน', 'Bradford', 'ระดับความเสี่ยง', 'สัญญาณที่พบ', 'ข้อแนะนำ'].map(esc).join(','));
      execAnalysis.employeeAnalytics.forEach(function (e) {
        lines.push([e.emp_id, e.full_name, e.company_short, e.department, e.spells, e.totalDays, e.bradford, e.riskLevel, e.flags.join(' | '), e.advice].map(esc).join(','));
      });
    } else if (rptState.tab === 'MATRIX') {
      lines.push(['รหัสพนักงาน', 'ชื่อ-นามสกุล', 'บริษัท', 'แผนก'].concat(data.leaveTypes.map(function (lt) { return lt.type_name_th; })).concat(['รวมวันลา', 'จำนวนครั้ง']).map(esc).join(','));
      data.matrix.forEach(function (r) { lines.push([r.emp_id, r.full_name, r.company_short, r.department].concat(data.leaveTypes.map(function (lt) { return Number(r.byType[lt.type_code] || 0); })).concat([r.totalDays, r.leaveCount]).map(esc).join(',')); });
    } else if (rptState.tab === 'DEPT') {
      lines.push(['แผนก', 'จำนวนพนักงาน', 'จำนวนใบลา', 'รวมวันลา', 'เฉลี่ย/คน', 'สัดส่วน (%)'].map(esc).join(','));
      data.deptRows.forEach(function (d) { lines.push([d.department, d.empCount, d.leaveCount, d.totalDays, d.avgDays, d.sharePct].map(esc).join(',')); });
    } else {
      lines.push(['เลขที่ใบลา', 'บริษัท', 'รหัสพนักงาน', 'ชื่อ-นามสกุล', 'แผนก', 'ประเภทการลา', 'วันที่เริ่ม', 'วันที่สิ้นสุด', 'วันสุทธิ', 'สถานะ', 'ผู้อนุมัติ', 'เหตุผล'].map(esc).join(','));
      data.requests.forEach(function (r) { lines.push([r.request_id, TWP.getCompanyMeta(r.company_code).nameTh, r.emp_id, r.emp_name, r.department, r.leave_type_name, r.start_date, r.end_date, Number(r.total_days || 0), (TWP.CONFIG.STATUS_META[r.status] || { label: r.status }).label, r.approver_name || '', r.reason || ''].map(esc).join(',')); });
    }
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'TWP_Report_' + rptState.tab + '_' + rptState.year + '.csv'; a.click();
    TWP.toast('ส่งออกไฟล์ CSV (UTF-8 BOM) เรียบร้อยแล้ว', 'success');
  }

  function bindReportEvents(container, data, execAnalysis) {
    document.getElementById('rptPeriodModeSel').addEventListener('change', function (e) { rptState.periodMode = e.target.value; renderReportsView(container); });
    document.getElementById('rptYearSel').addEventListener('change', function (e) { rptState.year = Number(e.target.value); renderReportsView(container); });
    var mSel = document.getElementById('rptMonthSel');
    if (mSel) mSel.addEventListener('change', function (e) { rptState.month = e.target.value; renderReportsView(container); });
    var qSel = document.getElementById('rptQuarterSel');
    if (qSel) qSel.addEventListener('change', function (e) { rptState.quarter = e.target.value; renderReportsView(container); });
    document.getElementById('rptDeptSel').addEventListener('change', function (e) { rptState.department = e.target.value; renderReportsView(container); });
    document.getElementById('rptStatusSel').addEventListener('change', function (e) { rptState.statusFilter = e.target.value; renderReportsView(container); });
    document.querySelectorAll('[data-rpt-tab]').forEach(function (btn) { btn.addEventListener('click', function () { rptState.tab = btn.getAttribute('data-rpt-tab'); renderReportsView(container); }); });
    document.getElementById('rptPrintA4Btn').addEventListener('click', function () { openReportA4Modal(data, execAnalysis); });
    document.getElementById('rptExportXlsxBtn').addEventListener('click', function () { exportMultiSheetXlsx(data, execAnalysis); });
    document.getElementById('rptExportCsvBtn').addEventListener('click', function () { exportActiveCsvBom(data, execAnalysis); });
    document.querySelectorAll('[data-rpt-slip]').forEach(function (btn) { btn.addEventListener('click', function () { if (TWP.HrView && TWP.HrView.openA4Preview) TWP.HrView.openA4Preview(btn.getAttribute('data-rpt-slip')); }); });
  }

  TWP.ReportsView = { render: renderReportsView };
  global.TWP = TWP;
})(window);
