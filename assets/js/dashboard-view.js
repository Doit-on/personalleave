/**
 * ============================================================================
 * TWP & Pedoed Leave System — Dashboard View
 * Multi-Company Aware KPIs + Live System Usage Card + Logo-Matched Chart.js
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var chartInstance = null;
  var chartMode = 'DEPT'; // DEPT | TYPE | COMPANY

  function renderDashboardView(container) {
    var st = TWP.App.state;
    var compFilter = st.companyFilter || 'ALL';
    var reqs = (st.requests || []).filter(function (r) {
      if (String(r.status).toUpperCase() === 'CANCELLED') return false;
      if (compFilter !== 'ALL' && TWP.normalizeCompanyCode(r.company_code) !== compFilter) return false;
      return true;
    });
    var today = TWP.todayIso();

    var onLeaveToday = reqs.filter(function (r) {
      return String(r.status).toUpperCase() === 'APPROVED' && today >= r.start_date && today <= r.end_date;
    });
    var pendingList = reqs.filter(function (r) {
      return ['PENDING', 'CANCEL_REQUESTED'].indexOf(String(r.status).toUpperCase()) !== -1;
    });
    var approvedList = reqs.filter(function (r) {
      return String(r.status).toUpperCase() === 'APPROVED';
    });
    var totalApprovedDays = approvedList.reduce(function (acc, r) {
      return acc + Number(r.total_days || 0);
    }, 0);

    var upcomingCutoff = new Date();
    upcomingCutoff.setDate(upcomingCutoff.getDate() + 14);
    var cutoffIso = upcomingCutoff.toISOString().slice(0, 10);
    var upcomingList = reqs.filter(function (r) {
      return ['APPROVED', 'PENDING'].indexOf(String(r.status).toUpperCase()) !== -1 &&
        r.start_date > today && r.start_date <= cutoffIso;
    }).sort(function (a, b) {
      return String(a.start_date).localeCompare(String(b.start_date));
    });

    var p = st.presence || { onlineCount: 1, todayActiveCount: 1, byCompany: { TWP: 0, PEEDOO: 0 } };
    var scopeLabel = compFilter === 'ALL'
      ? 'รวมทั้ง 2 บริษัท (ไทยวัฒนาพานิช + พีดูเอ็ด)'
      : TWP.getCompanyMeta(compFilter).nameTh;
    var approvedPct = reqs.length > 0 ? Math.round((approvedList.length / reqs.length) * 100) : 0;

    container.innerHTML =
      '<div class="space-y-4 twp-reveal">' +
        '<div class="bento-card bento-pill flex-wrap justify-between gap-3">' +
          '<div>' +
            '<h2 class="text-xl font-bold m-0">ภาพรวมและสถิติการลา</h2>' +
            '<p class="text-xs text-[var(--muted)] m-0">' + TWP.escHtml(scopeLabel) + ' • ปี พ.ศ. ' + (Number(st.year || 2026) + 543) + '</p>' +
          '</div>' +
          '<div class="inline-flex rounded-full p-1 bg-[var(--sidebar)] gap-1">' +
            '<button type="button" id="dashChartDeptBtn" class="px-3.5 py-1.5 rounded-full text-xs font-bold ' + (chartMode === 'DEPT' ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : '') + '">ตามแผนก</button>' +
            '<button type="button" id="dashChartTypeBtn" class="px-3.5 py-1.5 rounded-full text-xs font-bold ' + (chartMode === 'TYPE' ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : '') + '">ตามประเภทลา</button>' +
            (compFilter === 'ALL' ? '<button type="button" id="dashChartCompBtn" class="px-3.5 py-1.5 rounded-full text-xs font-bold ' + (chartMode === 'COMPANY' ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : '') + '">เทียบ 2 บริษัท</button>' : '') +
          '</div>' +
        '</div>' +

        '<!-- High-Contrast 4-Column Bento Grid -->' +
        '<div class="bento-grid">' +
          '<div class="bento-card bento-card-dark bento-span-2 gap-4">' +
            '<div class="flex items-start justify-between gap-3">' +
              '<div>' +
                '<div class="text-xs font-bold uppercase tracking-wider bento-accent">TOTAL APPROVED LEAVE • พ.ศ. ' + (Number(st.year || 2026) + 543) + '</div>' +
                '<div class="flex items-baseline gap-2 mt-1">' +
                  '<span class="text-4xl sm:text-5xl font-bold font-mono-num">' + TWP.fmtNum(totalApprovedDays) + '</span>' +
                  '<span class="text-sm bento-muted">วันลาสะสมที่อนุมัติแล้ว</span>' +
                '</div>' +
              '</div>' +
              '<div class="w-12 h-12 rounded-full flex items-center justify-center shrink-0" style="background:rgba(255,255,255,0.12)">' +
                '<span class="material-symbols-outlined">summarize</span>' +
              '</div>' +
            '</div>' +
            '<div class="flex flex-wrap items-center justify-between gap-2 pt-3" style="border-top:1px solid rgba(255,255,255,0.14)">' +
              '<span class="text-xs bento-muted">อนุมัติแล้ว <strong class="font-mono-num">' + TWP.fmtNum(approvedList.length, 0) + '</strong> จาก ' + TWP.fmtNum(reqs.length, 0) + ' ใบลา (' + approvedPct + '%)</span>' +
              '<span class="px-3 py-1 rounded-full text-xs font-bold" style="background:rgba(255,255,255,0.14)">' + TWP.fmtThaiDate(today) + '</span>' +
            '</div>' +
          '</div>' +

          '<button type="button" id="dashPresenceCardBtn" class="bento-card bento-card-tint text-left gap-3 cursor-pointer">' +
            '<div class="flex items-center justify-between w-full">' +
              '<span class="text-xs font-bold text-[var(--muted)]">ผู้ใช้งานขณะนี้</span>' +
              '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold pill-sage"><span class="live-dot"></span>Live</span>' +
            '</div>' +
            '<div>' +
              '<div class="text-3xl font-bold font-mono-num">' + TWP.fmtNum(p.onlineCount || 1, 0) + ' <span class="text-xs font-normal text-[var(--muted)]">คนออนไลน์</span></div>' +
              '<div class="text-xs text-[var(--muted)] mt-0.5">วันนี้สะสม <strong class="font-mono-num">' + TWP.fmtNum(p.todayActiveCount || p.onlineCount || 1, 0) + '</strong> คน</div>' +
            '</div>' +
            '<div class="flex flex-wrap gap-1.5 text-[11px] font-bold">' +
              (TWP.App.canViewAllCompanies(st.user)
                ? '<span class="px-2.5 py-0.5 rounded-full bg-[var(--card)]">ทวพ ' + TWP.fmtNum((p.byCompany && p.byCompany.TWP) || 0, 0) + '</span>' +
                  '<span class="px-2.5 py-0.5 rounded-full bg-[var(--card)]">พีดูเอ็ด ' + TWP.fmtNum((p.byCompany && p.byCompany.PEEDOO) || 0, 0) + '</span>'
                : '<span class="px-2.5 py-0.5 rounded-full bg-[var(--card)]">' + TWP.escHtml(TWP.getCompanyMeta(st.user && st.user.company_code).shortTh) + '</span>') +
            '</div>' +
          '</button>' +

          '<div class="bento-card gap-3" style="background:var(--butter-bg);color:var(--butter-fg)">' +
            '<div class="flex items-center justify-between">' +
              '<span class="text-xs font-bold opacity-80">รายการรออนุมัติ</span>' +
              '<span class="w-10 h-10 rounded-full bg-white/60 flex items-center justify-center"><span class="material-symbols-outlined">pending_actions</span></span>' +
            '</div>' +
            '<div class="text-4xl font-bold font-mono-num">' + TWP.fmtNum(pendingList.length, 0) + '</div>' +
            '<div class="text-xs font-semibold opacity-80">ใบลาที่รอหัวหน้าพิจารณา</div>' +
          '</div>' +

          kpiCard('พนักงานที่ลาวันนี้', TWP.fmtNum(onLeaveToday.length, 0), 'คน', 'pill-peach', 'today') +
          kpiCard('อนุมัติแล้วทั้งหมด', TWP.fmtNum(approvedList.length, 0), 'รายการ', 'pill-sage', 'verified') +

          '<div class="bento-card bento-span-2 gap-3">' +
            '<div class="flex items-center justify-between gap-2">' +
              '<h3 class="text-base font-bold m-0">สถิติวันลาอนุมัติ (' + (chartMode === 'DEPT' ? 'แยกแผนก' : (chartMode === 'TYPE' ? 'แยกประเภท' : 'เทียบ 2 บริษัท')) + ')</h3>' +
              '<span class="px-3 py-1 rounded-full text-xs font-bold bg-[var(--sidebar)] font-mono-num">' + TWP.fmtNum(totalApprovedDays) + ' วัน</span>' +
            '</div>' +
            (approvedList.length === 0
              ? '<div class="p-8 text-center rounded-2xl bg-[var(--sidebar)] text-sm text-[var(--muted)]">ยังไม่มีข้อมูลวันลาที่อนุมัติสำหรับแสดงกราฟ</div>'
              : '<div class="h-60"><canvas id="leaveSummaryChart"></canvas></div>') +
          '</div>' +

          '<div class="bento-card bento-span-2 gap-3">' +
            '<div class="flex items-center justify-between"><h3 class="text-base font-bold m-0">พนักงานที่ลาวันนี้ (' + TWP.fmtThaiDate(today) + ')</h3><span class="px-2.5 py-0.5 rounded-full text-xs font-bold pill-peach font-mono-num">' + TWP.fmtNum(onLeaveToday.length, 0) + ' คน</span></div>' +
            renderBriefList(onLeaveToday, 'วันนี้ไม่มีพนักงานลาหยุด ปฏิบัติงานครบทีมครับ') +
          '</div>' +

          '<div class="bento-card bento-span-2 gap-3">' +
            '<div class="flex items-center justify-between"><h3 class="text-base font-bold m-0">กำลังจะถึงกำหนดลา (14 วันข้างหน้า)</h3><span class="px-2.5 py-0.5 rounded-full text-xs font-bold pill-brand font-mono-num">' + TWP.fmtNum(upcomingList.length, 0) + ' รายการ</span></div>' +
            renderBriefList(upcomingList, 'ยังไม่มีรายการลาที่กำลังจะถึงใน 14 วันข้างหน้า') +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('dashPresenceCardBtn').addEventListener('click', TWP.App.openPresenceDetailModal);
    document.getElementById('dashChartDeptBtn').addEventListener('click', function () {
      chartMode = 'DEPT'; renderDashboardView(container);
    });
    document.getElementById('dashChartTypeBtn').addEventListener('click', function () {
      chartMode = 'TYPE'; renderDashboardView(container);
    });
    var compBtn = document.getElementById('dashChartCompBtn');
    if (compBtn) {
      compBtn.addEventListener('click', function () {
        chartMode = 'COMPANY'; renderDashboardView(container);
      });
    }

    if (approvedList.length > 0 && typeof Chart !== 'undefined') {
      drawBarChart(approvedList);
    }
  }

  function kpiCard(title, value, unit, badgeClass, icon) {
    return (
      '<div class="bento-card gap-3">' +
        '<div class="flex items-center justify-between gap-2">' +
          '<span class="text-xs text-[var(--muted)] font-bold">' + TWP.escHtml(title) + '</span>' +
          '<span class="w-10 h-10 rounded-full flex items-center justify-center shrink-0 ' + badgeClass + '">' +
            '<span class="material-symbols-outlined text-lg">' + icon + '</span>' +
          '</span>' +
        '</div>' +
        '<div class="text-3xl font-bold font-mono-num">' + TWP.escHtml(value) + ' <span class="text-xs font-normal text-[var(--muted)]">' + TWP.escHtml(unit) + '</span></div>' +
      '</div>'
    );
  }

  function renderBriefList(items, emptyText) {
    if (!items.length) {
      return '<div class="p-5 rounded-xl bg-[var(--sidebar)] text-center text-sm text-[var(--muted)]">' + TWP.escHtml(emptyText) + '</div>';
    }
    return '<div class="space-y-2.5">' + items.map(function (r) {
      var meta = TWP.CONFIG.STATUS_META[r.status] || { label: r.status, pill: 'pill-butter' };
      var comp = TWP.getCompanyMeta(r.company_code);
      return (
        '<div class="p-3 rounded-xl border border-[var(--outline-soft)] flex items-center justify-between gap-3">' +
          '<div class="min-w-0">' +
            '<div class="font-bold text-sm truncate">' + TWP.escHtml(r.emp_name) + ' <span class="text-xs font-normal text-[var(--muted)]">(' + TWP.escHtml(comp.shortTh) + ' • ' + TWP.escHtml(r.department) + ')</span></div>' +
            '<div class="text-xs text-[var(--muted)]">' + TWP.escHtml(r.leave_type_name) + ' • ' + TWP.fmtThaiDate(r.start_date) + (r.end_date !== r.start_date ? ' – ' + TWP.fmtThaiDate(r.end_date) : '') + ' (' + TWP.fmtNum(r.total_days) + ' วัน)</div>' +
          '</div>' +
          '<span class="px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ' + meta.pill + '">' + TWP.escHtml(meta.label) + '</span>' +
        '</div>'
      );
    }).join('') + '</div>';
  }

  function drawBarChart(approvedList) {
    var canvas = document.getElementById('leaveSummaryChart');
    if (!canvas) return;
    if (chartInstance) { chartInstance.destroy(); chartInstance = null; }

    var bucket = {};
    approvedList.forEach(function (r) {
      var key = chartMode === 'DEPT'
        ? (r.department || 'ไม่ระบุแผนก')
        : (chartMode === 'TYPE'
          ? (r.leave_type_name || r.leave_type_code)
          : TWP.getCompanyMeta(r.company_code).shortTh);
      bucket[key] = Math.round(((bucket[key] || 0) + Number(r.total_days || 0)) * 100) / 100;
    });

    var labels = Object.keys(bucket);
    var values = labels.map(function (k) { return bucket[k]; });
    var activeComp = TWP.getCompanyMeta(TWP.App.resolveActiveThemeCompany());
    var isDark = document.documentElement.classList.contains('dark');
    var tickColor = isDark ? '#F5F4EE' : '#1B1D3B';

    chartInstance = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: 'จำนวนวันลาสะสม (วัน)',
          data: values,
          backgroundColor: activeComp.chartSecondary,
          borderColor: activeComp.chartPrimary,
          borderWidth: 0,
          borderRadius: 14
        }]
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

  TWP.DashboardView = { render: renderDashboardView };
  global.TWP = TWP;
})(window);
