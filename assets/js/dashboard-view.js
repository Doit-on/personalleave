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

    container.innerHTML =
      '<div class="space-y-5 twp-reveal">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div><h2 class="text-xl font-bold m-0">ภาพรวมและสถิติการลา</h2>' +
          '<p class="text-xs text-[var(--muted)] m-0">' + TWP.escHtml(scopeLabel) + ' • ปี พ.ศ. ' + (Number(st.year || 2026) + 543) + '</p></div>' +
          '<div class="inline-flex rounded-xl border border-[var(--outline)] overflow-hidden">' +
            '<button type="button" id="dashChartDeptBtn" class="px-3 text-xs font-semibold ' + (chartMode === 'DEPT' ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : '') + '">ตามแผนก</button>' +
            '<button type="button" id="dashChartTypeBtn" class="px-3 text-xs font-semibold ' + (chartMode === 'TYPE' ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : '') + '">ตามประเภทลา</button>' +
            (compFilter === 'ALL' ? '<button type="button" id="dashChartCompBtn" class="px-3 text-xs font-semibold ' + (chartMode === 'COMPANY' ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : '') + '">เทียบ 2 บริษัท</button>' : '') +
          '</div>' +
        '</div>' +

        '<!-- Prominent Live System Usage Banner -->' +
        '<button type="button" id="dashPresenceCardBtn" class="w-full text-left twp-card p-4 flex flex-wrap items-center justify-between gap-3 hover:border-[var(--primary)]">' +
          '<div class="flex items-center gap-3">' +
            '<div class="w-11 h-11 rounded-xl pill-sage flex items-center justify-center shrink-0">' +
              '<span class="live-dot"></span>' +
            '</div>' +
            '<div>' +
              '<div class="text-xs text-[var(--muted)] font-semibold">จำนวนผู้เข้าใช้งานระบบขณะนี้ (Live Presence)</div>' +
              '<div class="text-base sm:text-lg font-bold">ออนไลน์ <span class="font-mono-num" style="color:var(--primary)">' + TWP.fmtNum(p.onlineCount || 1, 0) + '</span> คน' +
              ' <span class="text-xs font-normal text-[var(--muted)]">• เข้าใช้งานวันนี้ ' + TWP.fmtNum(p.todayActiveCount || p.onlineCount || 1, 0) + ' คน</span></div>' +
            '</div>' +
          '</div>' +
          '<div class="flex flex-wrap items-center gap-2 text-xs font-semibold">' +
            '<span class="px-2.5 py-1 rounded-full pill-brand">ทวพ: ' + TWP.fmtNum((p.byCompany && p.byCompany.TWP) || 0, 0) + ' คน</span>' +
            '<span class="px-2.5 py-1 rounded-full pill-butter">พีดูเอ็ด: ' + TWP.fmtNum((p.byCompany && p.byCompany.PEEDOO) || 0, 0) + ' คน</span>' +
            '<span class="text-[var(--muted)] underline">ดูรายละเอียด</span>' +
          '</div>' +
        '</button>' +

        '<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">' +
          kpiCard('พนักงานที่ลาวันนี้', TWP.fmtNum(onLeaveToday.length, 0), 'คน', 'pill-peach', 'today') +
          kpiCard('รายการรออนุมัติ', TWP.fmtNum(pendingList.length, 0), 'รายการ', 'pill-butter', 'pending_actions') +
          kpiCard('รายการที่อนุมัติแล้ว', TWP.fmtNum(approvedList.length, 0), 'รายการ', 'pill-sage', 'verified') +
          kpiCard('วันลาสะสมรวม', TWP.fmtNum(totalApprovedDays), 'วัน', 'pill-brand', 'summarize') +
        '</div>' +

        '<div class="twp-card p-5">' +
          '<h3 class="text-base font-bold m-0 mb-3">กราฟสถิติจำนวนวันลาที่อนุมัติ (' + (chartMode === 'DEPT' ? 'แยกตามแผนก' : (chartMode === 'TYPE' ? 'แยกตามประเภทการลา' : 'เปรียบเทียบ 2 บริษัท')) + ')</h3>' +
          (approvedList.length === 0
            ? '<div class="p-8 text-center rounded-xl bg-[var(--sidebar)] text-sm text-[var(--muted)]">ยังไม่มีข้อมูลวันลาที่อนุมัติสำหรับแสดงกราฟ</div>'
            : '<div class="h-72"><canvas id="leaveSummaryChart"></canvas></div>') +
        '</div>' +

        '<div class="grid grid-cols-1 lg:grid-cols-2 gap-5">' +
          '<div class="twp-card p-5">' +
            '<h3 class="text-base font-bold m-0 mb-3">พนักงานที่ลาวันนี้ (' + TWP.fmtThaiDate(today) + ')</h3>' +
            renderBriefList(onLeaveToday, 'วันนี้ไม่มีพนักงานลาหยุด ปฏิบัติงานครบทีมครับ') +
          '</div>' +
          '<div class="twp-card p-5">' +
            '<h3 class="text-base font-bold m-0 mb-3">รายการที่กำลังจะถึงกำหนดลา (14 วันข้างหน้า)</h3>' +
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
      '<div class="twp-card p-4 flex items-center justify-between gap-3">' +
        '<div>' +
          '<div class="text-xs text-[var(--muted)] font-semibold">' + TWP.escHtml(title) + '</div>' +
          '<div class="text-2xl font-bold font-mono-num mt-1">' + TWP.escHtml(value) + ' <span class="text-xs font-normal text-[var(--muted)]">' + TWP.escHtml(unit) + '</span></div>' +
        '</div>' +
        '<div class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ' + badgeClass + '">' +
          '<span class="material-symbols-outlined">' + icon + '</span>' +
        '</div>' +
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
          borderWidth: 1.5,
          borderRadius: 8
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
