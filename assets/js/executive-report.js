/**
 * ============================================================================
 * TWP & Pedoed Leave System — Executive Summary & HR Behavioral Analysis
 * 100% Free Local Rule-Based Analytics ([ZERO-BILLING-AI])
 * 5 Criteria: Quota Burn | Bradford/Freq | Adjacent-Holiday | Short-Notice | Health
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var execChartInstance = null;

  function parseIsoDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return null;
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  }

  function shiftIso(iso, deltaDays) {
    var d = parseIsoDate(iso);
    if (!d) return '';
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
  }

  function isOffDay(iso, satWorking, holidaySet, settings) {
    var d = parseIsoDate(iso);
    if (!d) return false;
    var dow = d.getUTCDay();
    if (dow === 0) return true;
    if (!satWorking && dow === 6) return true;
    if (TWP.Calc && TWP.Calc.isMonThuFridayOff(iso, settings)) return true;
    return Boolean(holidaySet[iso]);
  }

  function analyzeExecutiveData(opts) {
    var data = opts.data;
    var periodMode = opts.periodMode || 'MONTH';
    var year = Number(opts.year || new Date().getFullYear());
    var settings = opts.settings || {};
    var compFilter = opts.companyFilter || 'ALL';
    var satWorking = String(settings.saturday_is_working || 'FALSE').toUpperCase() === 'TRUE';

    var holidaySet = {};
    (opts.holidays || []).forEach(function (h) {
      if (String(h.is_active).toUpperCase() === 'FALSE') return;
      holidaySet[String(h.holiday_date).replace(/^'/, '')] = h.holiday_name || '';
    });

    var quotaMap = {};
    var typeNameMap = {};
    (data.leaveTypes || []).forEach(function (lt) {
      quotaMap[lt.type_code] = Number(lt.default_quota_days || 0);
      typeNameMap[lt.type_code] = lt.type_name_th || lt.type_code;
    });

    var allYearApproved = (opts.allRequests || []).filter(function (r) {
      if (compFilter !== 'ALL' && TWP.normalizeCompanyCode(r.company_code) !== compFilter) return false;
      return String(r.status).toUpperCase() === 'APPROVED' &&
        Number(r.leave_year || String(r.start_date || '').slice(0, 4)) === year;
    });

    var freqThreshold = periodMode === 'MONTH' ? 3 : (periodMode === 'QUARTER' ? 5 : 10);

    var employeeAnalytics = (data.employees || []).map(function (emp) {
      var empReqs = (data.requests || []).filter(function (r) { return String(r.emp_id) === String(emp.emp_id); });
      var spells = empReqs.length;
      var totalDays = empReqs.reduce(function (s, r) { return s + Number(r.total_days || 0); }, 0);
      totalDays = Math.round(totalDays * 100) / 100;
      var bradford = Math.round(spells * spells * totalDays);

      var adjacentCount = 0;
      var shortNoticeCount = 0;
      var maxSingleSick = 0;
      var totalSickDays = 0;

      empReqs.forEach(function (r) {
        var prevDay = shiftIso(r.start_date, -1);
        var nextDay = shiftIso(r.end_date || r.start_date, 1);
        if (isOffDay(prevDay, satWorking, holidaySet, settings) || isOffDay(nextDay, satWorking, holidaySet, settings)) {
          adjacentCount++;
        }
        var createdDate = String(r.created_at || '').slice(0, 10);
        var isSick = String(r.leave_type_code || '').toUpperCase() === 'SICK';
        if (createdDate && r.start_date && createdDate >= r.start_date) {
          if (!(isSick && Number(r.total_days || 0) <= 1)) shortNoticeCount++;
        }
        if (isSick) {
          var d = Number(r.total_days || 0);
          totalSickDays = Math.round((totalSickDays + d) * 100) / 100;
          if (d > maxSingleSick) maxSingleSick = d;
        }
      });

      var yearUsageByType = {};
      allYearApproved.forEach(function (r) {
        if (String(r.emp_id) !== String(emp.emp_id)) return;
        var c = String(r.leave_type_code || '').toUpperCase();
        yearUsageByType[c] = (yearUsageByType[c] || 0) + Number(r.total_days || 0);
      });
      var burnedTypes = [];
      ['PERSONAL', 'ANNUAL', 'SICK', 'ADVANCE', 'OTHER'].forEach(function (c) {
        var q = quotaMap[c] || 0;
        var u = yearUsageByType[c] || 0;
        if (q > 0 && (u / q) >= 0.8) {
          burnedTypes.push((typeNameMap[c] || c) + ' ' + Math.round((u / q) * 100) + '%');
        }
      });

      var score = 0;
      var flags = [];
      if (burnedTypes.length > 0) { score += 2; flags.push('ใช้โควตาสูง (' + burnedTypes.join(', ') + ')'); }
      if (spells >= freqThreshold || bradford >= 100) { score += 2; flags.push('ลาถี่ ' + spells + ' ครั้ง (Bradford ' + bradford + ')'); }
      if (adjacentCount >= 2 && spells > 0 && (adjacentCount / spells) >= 0.5) { score += 2; flags.push('ลาติดวันหยุด ' + adjacentCount + '/' + spells + ' ครั้ง'); }
      if (shortNoticeCount >= 2) { score += 1; flags.push('ลากะทันหัน/ย้อนหลัง ' + shortNoticeCount + ' ครั้ง'); }
      if (maxSingleSick >= 3 || totalSickDays >= 6) { score += 1; flags.push('เฝ้าระวังสุขภาพ (ลาป่วย ' + TWP.fmtNum(totalSickDays) + ' วัน)'); }

      var riskLevel = score >= 3 ? 'HIGH' : (score >= 1 ? 'WATCH' : 'NORMAL');
      var advice = 'การลาอยู่ในเกณฑ์ปกติ';
      if (riskLevel === 'HIGH') advice = 'แนะนำพูดคุยแบบ 1-on-1 เพื่อสอบถามสาเหตุ ภาระงาน หรือปัญหาสุขภาพ และวางแผนงานร่วมกัน';
      else if (riskLevel === 'WATCH') advice = 'ควรติดตามแนวโน้มในรอบถัดไป และหัวหน้างานควรสอบถามความเป็นอยู่เบื้องต้น';
      else if (spells === 0) advice = 'ปฏิบัติงานสม่ำเสมอ ไม่มีการลาหยุดในช่วงเวลานี้';

      return {
        emp_id: emp.emp_id,
        full_name: emp.full_name,
        company_short: TWP.getCompanyMeta(emp.company_code).shortTh,
        department: emp.department || 'ไม่ระบุแผนก',
        spells: spells,
        totalDays: totalDays,
        bradford: bradford,
        adjacentCount: adjacentCount,
        shortNoticeCount: shortNoticeCount,
        riskScore: score,
        riskLevel: riskLevel,
        flags: flags,
        advice: advice
      };
    }).sort(function (a, b) {
      return b.riskScore - a.riskScore || b.totalDays - a.totalDays;
    });

    var monthlyTrend = [];
    for (var m = 0; m < 12; m++) {
      var mm = ('0' + (m + 1)).slice(-2);
      var mReqs = allYearApproved.filter(function (r) { return String(r.start_date || '').slice(5, 7) === mm; });
      var mDays = Math.round(mReqs.reduce(function (s, r) { return s + Number(r.total_days || 0); }, 0) * 100) / 100;
      monthlyTrend.push({ monthIdx: m, mm: mm, label: THAI_MONTHS_SHORT[m], count: mReqs.length, days: mDays });
    }

    var peakMonth = monthlyTrend.slice().sort(function (a, b) { return b.days - a.days; })[0] || { label: '-', days: 0 };
    var topDept = (data.deptRows || [])[0] || { department: '-', totalDays: 0 };
    var typeTotals = {};
    (data.requests || []).forEach(function (r) {
      var n = r.leave_type_name || r.leave_type_code;
      typeTotals[n] = Math.round(((typeTotals[n] || 0) + Number(r.total_days || 0)) * 100) / 100;
    });
    var topTypeKey = Object.keys(typeTotals).sort(function (a, b) { return typeTotals[b] - typeTotals[a]; })[0] || '-';

    // Real Approval SLA Turnaround & Pending Aging (Zero-NaN safe)
    var slaSamples = [];
    var slaOnTime = 0;
    var pendingOver2d = 0;
    var nowMs = Date.now();
    (opts.allRequests || []).forEach(function (r) {
      if (compFilter !== 'ALL' && TWP.normalizeCompanyCode(r.company_code) !== compFilter) return;
      var stUp = String(r.status || '').toUpperCase();
      var cMs = Date.parse(r.created_at || '');
      if (stUp === 'APPROVED' && String(r.emp_role || '').toUpperCase() !== 'MD') {
        var aMs = Date.parse(r.approved_at || '');
        if (!isNaN(cMs) && !isNaN(aMs) && aMs >= cMs) {
          var diffDays = (aMs - cMs) / 86400000;
          slaSamples.push(diffDays);
          if (diffDays <= 2) slaOnTime++;
        }
      } else if ((stUp === 'PENDING' || stUp === 'CANCEL_REQUESTED') && !isNaN(cMs) && (nowMs - cMs) > 2 * 86400000) {
        pendingOver2d++;
      }
    });
    var avgApprovalDays = slaSamples.length ? Math.round((slaSamples.reduce(function (a, b) { return a + b; }, 0) / slaSamples.length) * 10) / 10 : null;
    var slaOnTimePct = slaSamples.length ? Math.round((slaOnTime / slaSamples.length) * 100) : null;

    var highList = employeeAnalytics.filter(function (e) { return e.riskLevel === 'HIGH'; });
    var watchList = employeeAnalytics.filter(function (e) { return e.riskLevel === 'WATCH'; });
    var perfectList = employeeAnalytics.filter(function (e) { return e.spells === 0; });
    var totalEmp = employeeAnalytics.length;
    var grandDays = data.grandDays || 0;
    var topDeptShare = grandDays > 0 ? Math.round(((topDept.totalDays || 0) / grandDays) * 100) : 0;
    var totalAdj = employeeAnalytics.reduce(function (s, e) { return s + e.adjacentCount; }, 0);
    var totalShort = employeeAnalytics.reduce(function (s, e) { return s + e.shortNoticeCount; }, 0);

    var swot = buildDataBackedSwot({
      totalEmp: totalEmp, perfectCount: perfectList.length, highCount: highList.length, watchCount: watchList.length,
      avgApprovalDays: avgApprovalDays, slaOnTimePct: slaOnTimePct, pendingOver2d: pendingOver2d,
      topDept: topDept, topDeptShare: topDeptShare, peakMonth: peakMonth, topTypeKey: topTypeKey,
      topTypeDays: typeTotals[topTypeKey] || 0, totalAdj: totalAdj, totalShort: totalShort, grandDays: grandDays
    });

    return {
      employeeAnalytics: employeeAnalytics,
      highList: highList,
      watchList: watchList,
      perfectList: perfectList,
      monthlyTrend: monthlyTrend,
      peakMonth: peakMonth,
      topDept: topDept,
      topLeaveType: { name: topTypeKey, days: typeTotals[topTypeKey] || 0 },
      totalEmp: totalEmp,
      totalRequests: (data.requests || []).length,
      grandDays: grandDays,
      avgPerEmp: totalEmp > 0 ? Math.round((grandDays / totalEmp) * 100) / 100 : 0,
      avgApprovalDays: avgApprovalDays,
      slaOnTimePct: slaOnTimePct,
      pendingOver2d: pendingOver2d,
      swot: swot
    };
  }

  function buildDataBackedSwot(m) {
    var perfectPct = m.totalEmp > 0 ? Math.round((m.perfectCount / m.totalEmp) * 100) : 0;
    var S = [], W = [], O = [], T = [], actions = [];
    if (m.perfectCount > 0) S.push('พนักงานไม่ขาดลาเลย ' + m.perfectCount + '/' + m.totalEmp + ' คน (' + perfectPct + '%) สะท้อนวินัยการมาทำงานที่ดี');
    if (m.avgApprovalDays !== null) {
      if (m.avgApprovalDays <= 2) S.push('ระยะเวลาอนุมัติเฉลี่ย ' + TWP.fmtNum(m.avgApprovalDays) + ' วัน (ทันเกณฑ์ SLA ≤ 2 วัน ' + m.slaOnTimePct + '%)');
      else {
        W.push('ระยะเวลาอนุมัติเฉลี่ย ' + TWP.fmtNum(m.avgApprovalDays) + ' วัน ช้ากว่าเกณฑ์ SLA 2 วัน');
        actions.push(['อนุมัติเฉลี่ย ' + TWP.fmtNum(m.avgApprovalDays) + ' วัน (เกิน SLA 2 วัน)', 'พนักงานรอผลนานและวางแผนงานยาก', 'เปิดแจ้งเตือนอีเมลและใช้ปุ่ม "รอฉันอนุมัติ" ตรวจคิวทุกเช้า', 'สูง']);
      }
    } else { S.push('พร้อมเก็บสถิติความเร็วอนุมัติ (SLA) อัตโนมัติทันทีที่มีรายการอนุมัติครบงวด'); }
    if (m.pendingOver2d > 0) {
      W.push('มีใบลาค้างอนุมัติเกิน 48 ชม. จำนวน ' + m.pendingOver2d + ' รายการ');
      actions.push(['ใบลาค้างเกิน 2 วัน (' + m.pendingOver2d + ' รายการ)', 'ยอดโควตาและตารางงานทีมไม่อัปเดต', 'ติดตามหัวหน้าสายตรงหรือให้ Admin อนุมัติแทนระดับพนักงานกรณีเร่งด่วน', 'ด่วน']);
    }
    if (m.topDeptShare >= 40 && m.grandDays > 0) {
      W.push('การลากระจุกตัวที่ ' + m.topDept.department + ' สูงถึง ' + m.topDeptShare + '% (' + TWP.fmtNum(m.topDept.totalDays) + ' วัน)');
      actions.push([m.topDept.department + ' มีสัดส่วนวันลา ' + m.topDeptShare + '%', 'เสี่ยงภาระงานกระจุกตัวในแผนกเดียว', 'วางแผน Cross-Training และจัดตารางลาล่วงหน้าผ่านปฏิทินทีม', 'กลาง']);
    }
    if (m.totalShort >= 2) W.push('พบการลากะทันหัน/ย้อนหลังรวม ' + m.totalShort + ' ครั้ง ในช่วงเวลานี้');
    if (m.peakMonth && m.peakMonth.days > 0) O.push('เดือนที่มีวันลาสูงสุดคือ ' + m.peakMonth.label + ' (' + TWP.fmtNum(m.peakMonth.days) + ' วัน) — ใช้กำหนดแผนกำลังคนล่วงหน้าได้');
    O.push('นำรูปแบบการวางแผนงานของกลุ่มที่ไม่ขาดลา (' + m.perfectCount + ' คน) มาปรับใช้กับแผนกอื่น');
    if (m.highCount > 0) {
      T.push('พบพนักงานกลุ่มเสี่ยงสูง (ควรเรียกพูดคุย) ' + m.highCount + ' คน และกลุ่มติดตาม ' + m.watchCount + ' คน');
      actions.push(['กลุ่มเสี่ยงสูง ' + m.highCount + ' คน / ติดตาม ' + m.watchCount + ' คน', 'เสี่ยงกระทบความต่อเนื่องงานหรือปัญหาสุขภาพ', 'จัดสนทนา 1-on-1 โดยหัวหน้าสายตรงและ HR เพื่อหาสาเหตุและช่วยแก้ปัญหา', 'ด่วน']);
    }
    if (m.totalAdj >= 2) {
      T.push('พบการลาติดวันหยุดต่อเนื่องรวม ' + m.totalAdj + ' ครั้ง อาจกระทบการส่งมอบงานช่วงหัว-ท้ายสัปดาห์');
      actions.push(['ลาติดวันหยุดสะสม ' + m.totalAdj + ' ครั้ง', 'ลดกำลังคนช่วงก่อน/หลังวันหยุดยาว', 'กำหนดโควตาการลาทับซ้อนต่อแผนกในปฏิทินทีมล่วงหน้า', 'กลาง']);
    }
    if (!W.length) W.push('ยังไม่พบคอขวดภายในหรือใบลาค้างเกินกำหนดในช่วงเวลานี้');
    if (!T.length) T.push('ยังไม่พบสัญญาณความเสี่ยงผิดปกติในช่วงเวลานี้ (ระดับความเสี่ยงต่ำ)');
    if (!actions.length) actions.push(['ภาพรวมอยู่ในเกณฑ์ปกติ (' + TWP.fmtNum(m.grandDays) + ' วัน)', 'การปฏิบัติงานราบรื่น', 'รักษาจังหวะอนุมัติ ≤ 2 วัน และทบทวนรายงานประจำเดือนต่อเนื่อง', 'ติดตาม']);
    return { S: S, W: W, O: O, T: T, actions: actions };
  }

  function renderSwotSectionHtml(swot, isPrint) {
    if (!swot) return '';
    var listHtml = function (arr) { return '<ul class="list-disc pl-4 m-0 space-y-0.5 text-xs">' + arr.map(function (x) { return '<li>' + TWP.escHtml(x) + '</li>'; }).join('') + '</ul>'; };
    var actRows = swot.actions.map(function (a) {
      return '<tr><td><strong>' + TWP.escHtml(a[0]) + '</strong></td><td>' + TWP.escHtml(a[1]) + '</td><td>' + TWP.escHtml(a[2]) + '</td><td style="text-align:center;"><strong>' + TWP.escHtml(a[3]) + '</strong></td></tr>';
    }).join('');
    if (isPrint) {
      return (
        '<div style="font-weight:700;margin:8pt 0 3pt 0;">วิเคราะห์ SWOT จากข้อมูลจริงและแผนปรับปรุง (Data-Backed SWOT &amp; Action Plan)</div>' +
        '<table class="a4-table">' +
          '<tr><th style="width:50%;">จุดแข็ง (Strengths)</th><th style="width:50%;">จุดอ่อน / คอขวด (Weaknesses)</th></tr>' +
          '<tr><td>' + listHtml(swot.S) + '</td><td>' + listHtml(swot.W) + '</td></tr>' +
          '<tr><th>โอกาสต่อยอด (Opportunities)</th><th>จุดเสี่ยงที่ต้องป้องกัน (Threats)</th></tr>' +
          '<tr><td>' + listHtml(swot.O) + '</td><td>' + listHtml(swot.T) + '</td></tr>' +
        '</table>' +
        '<table class="a4-table"><thead><tr><th>ประเด็นและหลักฐานตัวเลข</th><th>ผลกระทบ</th><th>ข้อเสนอแนะปรับปรุง</th><th style="width:12%;text-align:center;">ความเร่งด่วน</th></tr></thead><tbody>' + actRows + '</tbody></table>'
      );
    }
    var card = function (title, badgeCls, arr) {
      return '<div class="p-4 rounded-2xl bg-[var(--sidebar)] space-y-1.5"><span class="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ' + badgeCls + '">' + title + '</span>' + listHtml(arr) + '</div>';
    };
    return (
      '<div class="twp-card p-5 space-y-4">' +
        '<div class="flex flex-wrap items-center justify-between gap-2"><h3 class="text-base font-bold m-0">วิเคราะห์ SWOT จากข้อมูลจริง &amp; แผนปรับปรุงการทำงาน</h3><span class="text-[11px] text-[var(--muted)]">คำนวณอัตโนมัติจากตัวเลขจริง (RD v2.2.10)</span></div>' +
        '<div class="grid grid-cols-1 md:grid-cols-2 gap-3">' +
          card('S — จุดแข็ง (Strengths)', 'pill-sage', swot.S) +
          card('W — จุดอ่อน / คอขวด (Weaknesses)', 'pill-butter', swot.W) +
          card('O — โอกาสต่อยอด (Opportunities)', 'pill-brand', swot.O) +
          card('T — จุดเสี่ยงที่ต้องป้องกัน (Threats)', 'pill-error', swot.T) +
        '</div>' +
        '<div class="overflow-x-auto"><table class="w-full text-left border-collapse text-xs">' +
          '<thead><tr class="border-b border-[var(--outline)] text-[var(--muted)]"><th class="py-2 pr-2">ประเด็นและหลักฐานตัวเลข</th><th class="py-2 px-2">ผลกระทบ</th><th class="py-2 px-2">ข้อเสนอแนะปรับปรุงระบบ/การทำงาน</th><th class="py-2 pl-2 text-center">ความเร่งด่วน</th></tr></thead>' +
          '<tbody>' + swot.actions.map(function (a) {
            var pCls = a[3] === 'ด่วน' || a[3] === 'สูง' ? 'pill-error' : (a[3] === 'กลาง' ? 'pill-butter' : 'pill-sage');
            return '<tr class="border-b border-[var(--outline-soft)]"><td class="py-2.5 pr-2 font-semibold">' + TWP.escHtml(a[0]) + '</td><td class="py-2.5 px-2 text-[var(--muted)]">' + TWP.escHtml(a[1]) + '</td><td class="py-2.5 px-2">' + TWP.escHtml(a[2]) + '</td><td class="py-2.5 pl-2 text-center"><span class="px-2 py-0.5 rounded-full font-bold ' + pCls + '">' + TWP.escHtml(a[3]) + '</span></td></tr>';
          }).join('') + '</tbody></table></div>' +
      '</div>'
    );
  }

  function riskBadgeHtml(level, isPrint) {
    if (level === 'HIGH') return isPrint ? '<strong>[ควรเรียกพูดคุย]</strong>' : '<span class="px-2.5 py-1 rounded-full text-xs font-bold pill-error">🔴 ควรเรียกพูดคุย</span>';
    if (level === 'WATCH') return isPrint ? '<strong>[ควรติดตาม]</strong>' : '<span class="px-2.5 py-1 rounded-full text-xs font-bold pill-butter">🟠 ควรติดตาม</span>';
    return isPrint ? 'ปกติ' : '<span class="px-2.5 py-1 rounded-full text-xs font-semibold pill-sage">🟢 ปกติ</span>';
  }

  function renderBehaviorTableHtml(list, isPrint) {
    var tblCls = isPrint ? 'a4-table' : 'w-full text-left border-collapse text-sm';
    var thCls = isPrint ? '' : 'py-2 px-2 border-b border-[var(--outline)] text-xs text-[var(--muted)]';
    var tdCls = isPrint ? '' : 'py-2.5 px-2 border-b border-[var(--outline-soft)] align-top';
    var numCls = isPrint ? 'a4-num' : 'py-2.5 px-2 border-b border-[var(--outline-soft)] text-right font-mono-num align-top';

    var rows = list.map(function (e) {
      var flagStr = e.flags.length ? e.flags.join(' • ') : 'ไม่พบพฤติกรรมเสี่ยง';
      return (
        '<tr>' +
          '<td class="' + tdCls + ' font-semibold">' + TWP.escHtml(e.full_name) + '<div class="text-[11px] text-[var(--muted)]">' + TWP.escHtml(e.company_short) + ' • ' + TWP.escHtml(e.department) + '</div></td>' +
          '<td class="' + numCls + '">' + TWP.fmtNum(e.spells, 0) + '</td>' +
          '<td class="' + numCls + ' font-bold">' + TWP.fmtNum(e.totalDays) + '</td>' +
          '<td class="' + numCls + '">' + TWP.fmtNum(e.bradford, 0) + '</td>' +
          '<td class="' + tdCls + ' whitespace-nowrap">' + riskBadgeHtml(e.riskLevel, isPrint) + '</td>' +
          '<td class="' + tdCls + ' text-xs"><div>' + TWP.escHtml(flagStr) + '</div><div class="text-[11px] text-[var(--muted)] mt-0.5">' + TWP.escHtml(e.advice) + '</div></td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<table class="' + tblCls + '">' +
        '<thead><tr>' +
          '<th class="' + thCls + '">พนักงาน / สังกัด</th>' +
          '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">ครั้ง</th>' +
          '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">รวมวัน</th>' +
          '<th class="' + (isPrint ? 'a4-num' : thCls + ' text-right') + '">Bradford</th>' +
          '<th class="' + thCls + '">ระดับความเสี่ยง</th>' +
          '<th class="' + thCls + '">สัญญาณพฤติกรรม &amp; ข้อแนะนำผู้บริหาร</th>' +
        '</tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="6" class="p-6 text-center text-[var(--muted)]">ไม่มีข้อมูลพนักงาน</td></tr>') + '</tbody>' +
      '</table>'
    );
  }

  function renderExecutiveHtml(analysis, periodLabel) {
    var perfectNames = analysis.perfectList.slice(0, 6).map(function (e) { return e.full_name; }).join(', ');
    var perfectExtra = analysis.perfectList.length > 6 ? ' และอีก ' + (analysis.perfectList.length - 6) + ' คน' : '';

    var slaLabel = analysis.avgApprovalDays !== null ? (TWP.fmtNum(analysis.avgApprovalDays) + ' วัน') : '—';
    return (
      '<div class="space-y-4">' +
        '<div class="grid grid-cols-2 lg:grid-cols-5 gap-3">' +
          execKpi('ควรเรียกพูดคุยด่วน', TWP.fmtNum(analysis.highList.length, 0) + ' คน', 'pill-error', 'record_voice_over') +
          execKpi('ควรติดตามใกล้ชิด', TWP.fmtNum(analysis.watchList.length, 0) + ' คน', 'pill-butter', 'visibility') +
          execKpi('ไม่ขาดลาเลย', TWP.fmtNum(analysis.perfectList.length, 0) + ' คน', 'pill-sage', 'workspace_premium') +
          execKpi('เฉลี่ยวันลา / คน', TWP.fmtNum(analysis.avgPerEmp) + ' วัน', 'pill-brand', 'analytics') +
          execKpi('อนุมัติเฉลี่ย (SLA)', slaLabel, analysis.avgApprovalDays !== null && analysis.avgApprovalDays > 2 ? 'pill-error' : 'pill-sage', 'speed') +
        '</div>' +

        '<div class="twp-card p-5 space-y-2 border-l-4" style="border-left-color:var(--primary)">' +
          '<h3 class="text-base font-bold m-0">บทสรุปสำหรับผู้บริหาร — ' + TWP.escHtml(periodLabel) + '</h3>' +
          '<ul class="list-disc pl-5 text-sm space-y-1 m-0">' +
            '<li>ภาพรวมมีการลาทั้งหมด <strong>' + TWP.fmtNum(analysis.totalRequests, 0) + ' ครั้ง</strong> รวม <strong>' + TWP.fmtNum(analysis.grandDays) + ' วันทำการ</strong> (เฉลี่ย <strong>' + TWP.fmtNum(analysis.avgPerEmp) + ' วัน/คน</strong> จากพนักงาน ' + analysis.totalEmp + ' คน)</li>' +
            '<li>แผนกที่มียอดลาสูงสุด: <strong>' + TWP.escHtml(analysis.topDept.department) + '</strong> (' + TWP.fmtNum(analysis.topDept.totalDays) + ' วัน) • ประเภทหลัก: <strong>' + TWP.escHtml(analysis.topLeaveType.name) + '</strong> (' + TWP.fmtNum(analysis.topLeaveType.days) + ' วัน) • เดือนที่มีการลาสูงสุด: <strong>' + TWP.escHtml(analysis.peakMonth.label) + '</strong> (' + TWP.fmtNum(analysis.peakMonth.days) + ' วัน)</li>' +
            '<li>กลุ่มที่ควรให้ความสำคัญ: <strong>🔴 ควรเรียกพูดคุย ' + analysis.highList.length + ' คน</strong> และ <strong>🟠 ควรติดตาม ' + analysis.watchList.length + ' คน</strong></li>' +
            (analysis.perfectList.length > 0 ? '<li>พนักงานที่ไม่มีวันลาเลยในช่วงนี้ (' + analysis.perfectList.length + ' คน): <span class="text-[var(--muted)]">' + TWP.escHtml(perfectNames + perfectExtra) + '</span></li>' : '') +
          '</ul>' +
        '</div>' +

        '<div class="twp-card p-5">' +
          '<h3 class="text-base font-bold m-0 mb-3">แนวโน้มวันลาสะสมรายเดือนตลอดปี (เปรียบเทียบ 12 เดือน)</h3>' +
          '<div class="h-60"><canvas id="execMonthlyTrendChart"></canvas></div>' +
        '</div>' +

        renderSwotSectionHtml(analysis.swot, false) +

        '<div class="twp-card p-5 overflow-x-auto space-y-2">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<h3 class="text-base font-bold m-0">ตารางวิเคราะห์พฤติกรรมการลารายบุคคล</h3>' +
            '<span class="text-[11px] text-[var(--muted)]">เกณฑ์: โควตา ≥ 80% • Bradford ≥ 100 • ลาติดวันหยุด • ลากะทันหัน • เฝ้าระวังสุขภาพ</span>' +
          '</div>' +
          renderBehaviorTableHtml(analysis.employeeAnalytics, false) +
        '</div>' +
      '</div>'
    );
  }

  function execKpi(label, val, cls, icon) {
    return (
      '<div class="twp-card p-4 flex items-center justify-between gap-2">' +
        '<div><div class="text-xs text-[var(--muted)] font-semibold">' + label + '</div><div class="text-xl font-bold font-mono-num mt-1">' + val + '</div></div>' +
        '<div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ' + cls + '"><span class="material-symbols-outlined">' + icon + '</span></div>' +
      '</div>'
    );
  }

  function drawExecutiveTrendChart(analysis) {
    var canvas = document.getElementById('execMonthlyTrendChart');
    if (!canvas || typeof Chart === 'undefined') return;
    if (execChartInstance) { execChartInstance.destroy(); execChartInstance = null; }
    var comp = TWP.getCompanyMeta(TWP.App.resolveActiveThemeCompany());
    var isDark = document.documentElement.classList.contains('dark');
    var tickColor = isDark ? '#F5F4EE' : '#1B1D3B';

    execChartInstance = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: analysis.monthlyTrend.map(function (m) { return m.label; }),
        datasets: [
          { label: 'วันลาสะสม (วัน)', data: analysis.monthlyTrend.map(function (m) { return m.days; }), backgroundColor: comp.chartPrimary, borderRadius: 6 },
          { label: 'จำนวนครั้งที่ลา', data: analysis.monthlyTrend.map(function (m) { return m.count; }), backgroundColor: comp.chartSecondary, borderRadius: 6 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: tickColor, font: { family: 'Sarabun' } } } },
        scales: {
          x: { ticks: { color: tickColor, font: { family: 'Sarabun' } }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: tickColor, font: { family: 'Source Code Pro' } } }
        }
      }
    });
  }

  function buildExecutiveA4Body(analysis) {
    var trendCells = analysis.monthlyTrend.map(function (m) { return '<td class="a4-num">' + TWP.fmtNum(m.days) + '</td>'; }).join('');
    var trendHeads = analysis.monthlyTrend.map(function (m) { return '<th class="a4-num">' + m.label + '</th>'; }).join('');
    return (
      '<table class="a4-table">' +
        '<tr><th>จำนวนครั้งที่ลา</th><td class="a4-num">' + TWP.fmtNum(analysis.totalRequests, 0) + ' ครั้ง</td>' +
            '<th>รวมวันลาทั้งหมด</th><td class="a4-num">' + TWP.fmtNum(analysis.grandDays) + ' วัน</td>' +
            '<th>ควรเรียกพูดคุย / ติดตาม</th><td class="a4-num"><strong>' + analysis.highList.length + ' / ' + analysis.watchList.length + ' คน</strong></td></tr>' +
        '<tr><th>แผนกที่ลาสูงสุด</th><td>' + TWP.escHtml(analysis.topDept.department) + ' (' + TWP.fmtNum(analysis.topDept.totalDays) + ' วัน)</td>' +
            '<th>ประเภทการลาหลัก</th><td>' + TWP.escHtml(analysis.topLeaveType.name) + ' (' + TWP.fmtNum(analysis.topLeaveType.days) + ' วัน)</td>' +
            '<th>ไม่ขาดลาเลย</th><td class="a4-num">' + analysis.perfectList.length + ' คน</td></tr>' +
      '</table>' +
      '<div style="font-weight:700;margin:6pt 0 3pt 0;">แนวโน้มวันลาสะสมรายเดือนตลอดปี (หน่วย: วัน)</div>' +
      '<table class="a4-table"><thead><tr>' + trendHeads + '</tr></thead><tbody><tr>' + trendCells + '</tr></tbody></table>' +
      renderSwotSectionHtml(analysis.swot, true) +
      '<div style="font-weight:700;margin:8pt 0 3pt 0;">ตารางวิเคราะห์พฤติกรรมการลาและคัดกรองพนักงาน</div>' +
      renderBehaviorTableHtml(analysis.employeeAnalytics, true)
    );
  }

  function buildExecutiveExcelRows(analysis) {
    return analysis.employeeAnalytics.map(function (e) {
      return {
        'รหัสพนักงาน': String(e.emp_id),
        'ชื่อ-นามสกุล': e.full_name,
        'บริษัทสังกัด': e.company_short,
        'แผนก': e.department,
        'จำนวนครั้ง': Number(e.spells),
        'รวมวันลา': Number(e.totalDays),
        'Bradford Factor': Number(e.bradford),
        'ลาติดวันหยุด (ครั้ง)': Number(e.adjacentCount),
        'ลากะทันหัน (ครั้ง)': Number(e.shortNoticeCount),
        'ระดับความเสี่ยง': e.riskLevel === 'HIGH' ? 'ควรเรียกพูดคุย' : (e.riskLevel === 'WATCH' ? 'ควรติดตาม' : 'ปกติ'),
        'สัญญาณที่พบ': e.flags.join(' | '),
        'ข้อแนะนำผู้บริหาร': e.advice
      };
    });
  }

  TWP.ExecutiveReport = {
    analyze: analyzeExecutiveData,
    renderHtml: renderExecutiveHtml,
    drawTrendChart: drawExecutiveTrendChart,
    buildA4Body: buildExecutiveA4Body,
    buildExcelRows: buildExecutiveExcelRows
  };

  global.TWP = TWP;
})(window);
