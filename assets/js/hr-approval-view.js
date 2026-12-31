/**
 * ============================================================================
 * TWP & Pedoed Leave System — Approval, HR Management, A4 PDF, Excel & CSV BOM
 * 1-Step Hierarchy + Dual-Company A4 Leave Slip Branding (TWP / TWPnex Pedoed)
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var filterState = { search: '', department: 'ALL', status: 'ALL', myQueueOnly: false };

  function canCurrentUserDecide(req, actor) {
    if (!actor || !req) return false;
    var st = String(req.status || '').toUpperCase();
    if (st !== 'PENDING' && st !== 'CANCEL_REQUESTED') return false;
    var isSelf = String(req.emp_id) === String(actor.emp_id);
    var empRole = String(req.emp_role || 'EMPLOYEE').toUpperCase();
    var isAdminActor = actor.role === 'ADMIN' || actor.is_admin === true;
    var apv = TWP.resolveEmployeeApprover(req);

    if (apv.id) {
      var isAssigned = String(actor.emp_id) === apv.id;
      if (empRole === 'EMPLOYEE') return !isSelf && (isAssigned || isAdminActor);
      if (empRole === 'MANAGER' || empRole === 'GM') return !isSelf && isAssigned;
      if (empRole === 'MD') return actor.role === 'MD' || isAssigned || isAdminActor;
      return false;
    }

    var sameComp = TWP.normalizeCompanyCode(actor.company_code) === TWP.normalizeCompanyCode(req.company_code);
    var sameDept = sameComp && String(actor.department || '').trim() !== '' &&
      String(actor.department || '').trim() === String(req.department || '').trim();
    if (empRole === 'EMPLOYEE') return !isSelf && ((actor.role === 'MANAGER' && sameDept) || isAdminActor);
    if (empRole === 'MANAGER') return !isSelf && actor.role === 'GM';
    if (empRole === 'GM') return !isSelf && actor.role === 'MD';
    if (empRole === 'MD') return actor.role === 'MD' || isAdminActor;
    return false;
  }

  function getFilteredRequests() {
    var compFilter = TWP.App.state.companyFilter || 'ALL';
    var actor = TWP.App.state.user || {};
    var list = (TWP.App.state.requests || []).slice();
    return list.filter(function (r) {
      if (compFilter !== 'ALL' && TWP.normalizeCompanyCode(r.company_code) !== compFilter) return false;
      if (filterState.myQueueOnly && !canCurrentUserDecide(r, actor)) return false;
      if (filterState.department !== 'ALL' && r.department !== filterState.department) return false;
      if (filterState.status !== 'ALL' && String(r.status).toUpperCase() !== filterState.status) return false;
      if (filterState.search) {
        var q = filterState.search.toLowerCase();
        var hay = (r.request_id + ' ' + r.emp_id + ' ' + r.emp_name + ' ' + r.department + ' ' + r.leave_type_name + ' ' + r.reason).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).sort(function (a, b) {
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });
  }

  function renderHrView(container) {
    var st = TWP.App.state;
    var actor = st.user || {};
    var compFilter = st.companyFilter || 'ALL';
    var myQueueCount = (st.requests || []).filter(function (r) {
      return (compFilter === 'ALL' || TWP.normalizeCompanyCode(r.company_code) === compFilter) && canCurrentUserDecide(r, actor);
    }).length;
    var filtered = getFilteredRequests();
    var depts = [];
    (st.employees || []).forEach(function (e) {
      if (e.department && depts.indexOf(e.department) === -1) depts.push(e.department);
    });

    var deptOpts = '<option value="ALL">ทุกแผนก</option>' + depts.map(function (d) {
      return '<option value="' + TWP.escHtml(d) + '" ' + (filterState.department === d ? 'selected' : '') + '>' + TWP.escHtml(d) + '</option>';
    }).join('');

    var rowsHtml = filtered.map(function (r) {
      var meta = TWP.CONFIG.STATUS_META[r.status] || { label: r.status, pill: 'pill-butter' };
      var comp = TWP.getCompanyMeta(r.company_code);
      var allowDecide = canCurrentUserDecide(r, actor);
      var apv = TWP.resolveEmployeeApprover(r);
      var targetLabel = apv.id
        ? ('ผู้อนุมัติตรง: ' + apv.name)
        : ('ผู้อนุมัติ: ' + (r.emp_role === 'GM' ? 'กรรมการผู้จัดการ (MD)' : (r.emp_role === 'MANAGER' ? 'ผู้จัดการทั่วไป (GM)' : 'ผจก.แผนกเดียวกัน / Admin')));
      var canSoftDel = actor.is_admin || actor.role === 'ADMIN' || actor.role === 'MD' || actor.role === 'GM' ||
        (apv.id ? String(actor.emp_id) === apv.id : (actor.role === 'MANAGER' && String(actor.department || '') === String(r.department || '')));
      var durLabel = TWP.CONFIG.DURATION_LABELS[r.duration_mode] || 'เต็มวัน';
      if (r.duration_mode === 'HOURS') durLabel += ' (' + TWP.fmtNum(r.hours_count) + ' ชม.)';

      return (
        '<tr class="border-b border-[var(--outline-soft)] text-sm">' +
          '<td class="py-3 pr-2">' +
            '<div class="font-mono-num text-xs font-bold">' + TWP.escHtml(r.request_id) + '</div>' +
            '<div class="text-[11px] ' + (apv.id ? 'font-semibold' : 'text-[var(--muted)]') + '">' + TWP.escHtml(targetLabel) + '</div>' +
          '</td>' +
          '<td class="py-3 px-2">' +
            '<div class="font-semibold">' + TWP.escHtml(r.emp_name) + '</div>' +
            '<div class="text-xs text-[var(--muted)]">' + TWP.escHtml(comp.shortTh) + ' • ' + TWP.escHtml(r.department) + '</div>' +
          '</td>' +
          '<td class="py-3 px-2">' +
            '<div class="font-semibold">' + TWP.escHtml(r.leave_type_name) + '</div>' +
            '<div class="text-xs text-[var(--muted)]">' + TWP.escHtml(durLabel) + '</div>' +
          '</td>' +
          '<td class="py-3 px-2 whitespace-nowrap text-xs">' +
            TWP.fmtThaiDate(r.start_date) + (r.end_date !== r.start_date ? '<br/>ถึง ' + TWP.fmtThaiDate(r.end_date) : '') +
          '</td>' +
          '<td class="py-3 px-2 text-right font-mono-num font-bold">' + TWP.fmtNum(r.total_days) + '</td>' +
          '<td class="py-3 px-2 max-w-[200px]">' +
            '<div class="text-xs line-clamp-2">' + TWP.escHtml(r.reason || '-') + '</div>' +
            (r.attachment_url || r.attachment_file_id
              ? '<button type="button" data-view-att="' + TWP.escHtml(r.attachment_file_id || r.attachment_url) + '" data-att-title="เอกสารแนบ — ' + TWP.escHtml(r.request_id) + '" class="text-xs underline font-semibold !min-h-[32px] px-1" style="color:var(--primary)">ดูเอกสารแนบ</button>'
              : '') +
          '</td>' +
          '<td class="py-3 px-2">' +
            '<span class="px-2.5 py-1 rounded-full text-xs font-semibold ' + meta.pill + '">' + TWP.escHtml(meta.label) + '</span>' +
            (r.approver_name ? '<div class="text-[11px] text-[var(--muted)] mt-0.5">โดย: ' + TWP.escHtml(r.approver_name) + '</div>' : '') +
          '</td>' +
          '<td class="py-3 pl-2 text-right whitespace-nowrap">' +
            '<div class="inline-flex flex-wrap justify-end gap-1">' +
              (allowDecide
                ? '<button type="button" data-decide-req="' + TWP.escHtml(r.request_id) + '" class="twp-btn-primary !px-2.5 !text-xs">พิจารณาอนุมัติ</button>'
                : '') +
              '<button type="button" data-a4-req="' + TWP.escHtml(r.request_id) + '" class="twp-btn-secondary !px-2.5 !text-xs">พิมพ์ A4</button>' +
              (canSoftDel
                ? '<button type="button" data-softdel-req="' + TWP.escHtml(r.request_id) + '" class="twp-btn-danger !px-2.5 !text-xs" aria-label="ลบรายการ">ลบ</button>'
                : '') +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    container.innerHTML =
      '<div class="space-y-4 twp-reveal">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div><h2 class="text-xl font-bold m-0">ส่วนงานอนุมัติและฝ่ายบุคคล (HR)</h2>' +
          '<p class="text-xs text-[var(--muted)] m-0">สายอนุมัติทั้ง 2 บริษัท: พนักงาน → ผจก.แผนกเดียวกัน (หรือ Admin) | ผจก.แผนก → ผจก.ทั่วไป (GM) | ผจก.ทั่วไป → กรรมการผู้จัดการ (MD)</p></div>' +
          '<div class="flex flex-wrap gap-2">' +
            '<button type="button" id="exportXlsxBtn" class="twp-btn-secondary !text-xs"><span class="material-symbols-outlined text-base">table_view</span><span>Excel (.xlsx)</span></button>' +
            '<button type="button" id="exportCsvBtn" class="twp-btn-secondary !text-xs"><span class="material-symbols-outlined text-base">csv</span><span>CSV (Thai BOM)</span></button>' +
          '</div>' +
        '</div>' +

        '<div class="flex flex-wrap items-center gap-2">' +
          '<button type="button" id="hrBtnMyQueue" class="px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ' +
            (filterState.myQueueOnly ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : 'twp-btn-secondary') + '">' +
            '<span>🔔 รอฉันอนุมัติ (' + TWP.fmtNum(myQueueCount, 0) + ')</span></button>' +
          '<button type="button" id="hrBtnAllQueue" class="px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ' +
            (!filterState.myQueueOnly ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : 'twp-btn-secondary') + '">' +
            '<span>รายการทั้งหมด</span></button>' +
        '</div>' +

        '<div class="twp-card p-4 grid grid-cols-1 md:grid-cols-3 gap-3">' +
          '<input type="text" id="hrSearchInput" class="twp-input" placeholder="ค้นหาชื่อพนักงาน, รหัส, เลขที่ใบลา, เหตุผล..." value="' + TWP.escHtml(filterState.search) + '" />' +
          '<select id="hrDeptSelect" class="twp-input">' + deptOpts + '</select>' +
          '<select id="hrStatusSelect" class="twp-input">' +
            '<option value="ALL" ' + (filterState.status === 'ALL' ? 'selected' : '') + '>ทุกสถานะ</option>' +
            '<option value="PENDING" ' + (filterState.status === 'PENDING' ? 'selected' : '') + '>รออนุมัติ</option>' +
            '<option value="CANCEL_REQUESTED" ' + (filterState.status === 'CANCEL_REQUESTED' ? 'selected' : '') + '>รออนุมัติยกเลิก</option>' +
            '<option value="APPROVED" ' + (filterState.status === 'APPROVED' ? 'selected' : '') + '>อนุมัติแล้ว</option>' +
            '<option value="REJECTED" ' + (filterState.status === 'REJECTED' ? 'selected' : '') + '>ไม่อนุมัติ</option>' +
          '</select>' +
        '</div>' +

        '<div class="twp-card p-4 overflow-x-auto">' +
          (filtered.length === 0
            ? '<div class="p-8 text-center text-sm text-[var(--muted)]">ไม่พบรายการใบลาตามเงื่อนไขที่กรอง</div>'
            : '<table class="w-full text-left border-collapse">' +
                '<thead><tr class="border-b border-[var(--outline)] text-xs text-[var(--muted)]">' +
                  '<th class="py-2 pr-2">เลขที่ใบลา</th><th class="py-2 px-2">พนักงาน / บริษัท</th><th class="py-2 px-2">ประเภท</th>' +
                  '<th class="py-2 px-2">วันที่ลา</th><th class="py-2 px-2 text-right">วันสุทธิ</th>' +
                  '<th class="py-2 px-2">เหตุผล/แนบ</th><th class="py-2 px-2">สถานะ</th><th class="py-2 pl-2 text-right">จัดการ</th>' +
                '</tr></thead>' +
                '<tbody>' + rowsHtml + '</tbody>' +
              '</table>') +
        '</div>' +
      '</div>';

    document.getElementById('hrBtnMyQueue').addEventListener('click', function () {
      filterState.myQueueOnly = true; renderHrView(container);
    });
    document.getElementById('hrBtnAllQueue').addEventListener('click', function () {
      filterState.myQueueOnly = false; renderHrView(container);
    });
    document.getElementById('hrSearchInput').addEventListener('input', function (ev) {
      filterState.search = ev.target.value; renderHrView(container);
    });
    document.getElementById('hrDeptSelect').addEventListener('change', function (ev) {
      filterState.department = ev.target.value; renderHrView(container);
    });
    document.getElementById('hrStatusSelect').addEventListener('change', function (ev) {
      filterState.status = ev.target.value; renderHrView(container);
    });
    document.getElementById('exportXlsxBtn').addEventListener('click', function () { exportExcelXlsx(filtered); });
    document.getElementById('exportCsvBtn').addEventListener('click', function () { exportThaiCsvBom(filtered); });

    document.querySelectorAll('[data-decide-req]').forEach(function (btn) {
      btn.addEventListener('click', function () { openDecisionModal(btn.getAttribute('data-decide-req')); });
    });
    document.querySelectorAll('[data-a4-req]').forEach(function (btn) {
      btn.addEventListener('click', function () { openA4Preview(btn.getAttribute('data-a4-req')); });
    });
    document.querySelectorAll('[data-softdel-req]').forEach(function (btn) {
      btn.addEventListener('click', function () { softDeleteRequest(btn.getAttribute('data-softdel-req'), btn); });
    });
    document.querySelectorAll('[data-view-att]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (TWP.FileViewer) {
          TWP.FileViewer.openSecureAttachmentModal(btn.getAttribute('data-view-att'), btn.getAttribute('data-att-title'));
        }
      });
    });
  }

  function openDecisionModal(reqId) {
    var req = (TWP.App.state.requests || []).find(function (r) { return r.request_id === reqId; });
    var actor = TWP.App.state.user || {};
    if (!req) return;
    var isCancelReq = String(req.status).toUpperCase() === 'CANCEL_REQUESTED';
    var comp = TWP.getCompanyMeta(req.company_code);

    TWP.openModal(
      (isCancelReq ? 'พิจารณาคำขอยกเลิกใบลา ' : 'พิจารณาอนุมัติใบลา ') + TWP.escHtml(req.request_id),
      '<div class="space-y-3 text-sm">' +
        '<div class="p-3 rounded-xl bg-[var(--sidebar)] space-y-1">' +
          '<div><strong>ผู้ขอลา:</strong> ' + TWP.escHtml(req.emp_name) + ' (' + TWP.escHtml(req.department) + ')</div>' +
          '<div><strong>สังกัด:</strong> ' + TWP.escHtml(comp.nameTh) + '</div>' +
          '<div><strong>ประเภท:</strong> ' + TWP.escHtml(req.leave_type_name) + ' • <strong>' + TWP.fmtNum(req.total_days) + ' วัน</strong></div>' +
          '<div><strong>ช่วงวันที่:</strong> ' + TWP.fmtThaiDate(req.start_date) + ' ถึง ' + TWP.fmtThaiDate(req.end_date) + '</div>' +
          '<div><strong>เหตุผล:</strong> ' + TWP.escHtml(req.reason || '-') + '</div>' +
        '</div>' +
        '<div><label class="block font-semibold mb-1" for="decNoteInput">ความเห็นผู้อนุมัติ (บังคับระบุหากไม่อนุมัติ)</label>' +
        '<textarea id="decNoteInput" rows="2" class="twp-input" placeholder="ระบุหมายเหตุ..."></textarea></div>' +
        '<div class="p-3 rounded-xl border border-[var(--outline-soft)] space-y-2">' +
          '<div class="flex items-center justify-between"><span class="font-semibold">ลายเซ็นดิจิทัลผู้อนุมัติ</span>' +
          '<button type="button" id="clearDecSigBtn" class="text-xs underline text-[var(--muted)] !min-h-[32px]">ล้างลายเซ็น</button></div>' +
          (actor.signature_url ? '<label class="flex items-center gap-2 text-xs"><input type="checkbox" id="useSavedApvSig" checked class="w-4 h-4" /> ใช้ลายเซ็นประจำตัวที่บันทึกไว้</label>' : '') +
          '<canvas id="decSigCanvas" class="sig-canvas"></canvas>' +
        '</div>' +
        '<div class="flex flex-wrap justify-end gap-2 pt-2">' +
          (!isCancelReq
            ? '<button type="button" id="btnRejectLeave" class="twp-btn-danger">ไม่อนุมัติ</button>' +
              '<button type="button" id="btnApproveLeave" class="twp-btn-primary">อนุมัติใบลา</button>'
            : '<button type="button" id="btnApproveCancel" class="twp-btn-primary">อนุมัติยกเลิกและคืนโควตา</button>') +
        '</div>' +
      '</div>',
      'max-w-lg'
    );

    var pad = TWP.Calc.createSignaturePad(document.getElementById('decSigCanvas'));
    document.getElementById('clearDecSigBtn').addEventListener('click', function () { pad.clear(); });

    async function submitDecision(decisionType, triggerBtn) {
      var note = document.getElementById('decNoteInput').value.trim();
      if (decisionType === 'REJECT' && !note) {
        TWP.toast('กรุณาระบุเหตุผลประกอบการไม่อนุมัติ', 'warn');
        return;
      }
      var sigData = !pad.isEmpty() ? pad.toPngDataUrl() : '';
      var busyTxt = decisionType === 'APPROVE' ? 'กำลังอนุมัติ...' : (decisionType === 'REJECT' ? 'กำลังบันทึก...' : 'กำลังอนุมัติยกเลิก...');
      await TWP.withButtonLoading(triggerBtn, busyTxt, async function () {
        try {
          var res = await TWP.Api.callGas('decideLeave', {
            request_id: req.request_id,
            decision: decisionType,
            approver_note: note,
            signatureDataUrl: sigData
          });
          TWP.closeModal();
          TWP.toast(res.message || 'บันทึกผลการอนุมัติแล้ว', 'success');
          await TWP.App.refreshData(true);
        } catch (err) {
          TWP.toast(err.message || 'ไม่สามารถบันทึกผลได้', 'error');
        }
      });
    }

    var apvBtn = document.getElementById('btnApproveLeave');
    var rejBtn = document.getElementById('btnRejectLeave');
    var canBtn = document.getElementById('btnApproveCancel');
    if (apvBtn) apvBtn.addEventListener('click', function () { submitDecision('APPROVE', apvBtn); });
    if (rejBtn) rejBtn.addEventListener('click', function () { submitDecision('REJECT', rejBtn); });
    if (canBtn) canBtn.addEventListener('click', function () { submitDecision('APPROVE_CANCEL', canBtn); });
  }

  async function softDeleteRequest(reqId, triggerBtn) {
    if (!confirm('ยืนยันย้ายใบลาเลขที่ ' + reqId + ' ลงถังขยะ (Soft-Delete)?\n(ข้อมูลยังคงเก็บประวัติเพื่อตรวจสอบย้อนหลังตามมาตรฐาน)')) return;
    await TWP.withButtonLoading(triggerBtn, 'กำลังลบ...', async function () {
      try {
        var res = await TWP.Api.callGas('cancelLeave', { request_id: reqId, mode: 'SOFT_DELETE' });
        TWP.toast(res.message || 'ลบรายการแบบ Soft-Delete แล้ว', 'success');
        await TWP.App.refreshData(true);
      } catch (err) {
        TWP.toast(err.message || 'ไม่สามารถลบรายการได้', 'error');
      }
    });
  }

  /**
   * Builds Semantic HTML <table> A4 Leave Document branded automatically to requester's company.
   */
  function buildA4Html(req, resolvedSigs) {
    var sigs = resolvedSigs || {};
    var comp = TWP.getCompanyMeta(req.company_code);
    var statusTh = (TWP.CONFIG.STATUS_META[req.status] || { label: req.status }).label;
    var durTh = TWP.CONFIG.DURATION_LABELS[req.duration_mode] || 'เต็มวัน';
    if (req.duration_mode === 'HOURS') durTh += ' (' + req.start_time + '–' + req.end_time + ' / ' + TWP.fmtNum(req.hours_count) + ' ชม.)';

    var sigImg = function (url) {
      return url
        ? '<img src="' + TWP.escHtml(url) + '" alt="ลายเซ็น" class="a4-sig-img" />'
        : '<div class="a4-sig-line"></div>';
    };

    var actualApv = (TWP.App.state.employees || []).find(function (e) {
      return String(e.emp_id) === String(req.approver_emp_id || '');
    });
    var apvRole = actualApv ? String(actualApv.role || '').toUpperCase() : '';
    var isMdApproved = req.status === 'APPROVED' && (apvRole ? apvRole === 'MD' : (req.emp_role === 'GM' || req.emp_role === 'MD'));
    var isGmApproved = req.status === 'APPROVED' && !isMdApproved && (apvRole ? apvRole === 'GM' : req.emp_role === 'MANAGER');
    var isMgrApproved = req.status === 'APPROVED' && !isMdApproved && !isGmApproved;

    return (
      '<div class="a4-sheet" id="a4SheetContent">' +
        '<table class="a4-table-plain">' +
          '<tr>' +
            '<td style="width:36%;">' + TWP.getBrandLogoHtml(comp.code, 42, { isPrint: true }) + '</td>' +
            '<td style="width:64%;text-align:right;">' +
              '<div style="font-size:15pt;font-weight:700;">' + TWP.escHtml(comp.nameTh) + '</div>' +
              '<div style="font-size:10.5pt;color:#444;">' + TWP.escHtml(comp.nameEn) + '</div>' +
              '<div style="font-size:13.5pt;font-weight:700;margin-top:4pt;">แบบฟอร์มใบลาหยุดพนักงาน (Employee Leave Request)</div>' +
            '</td>' +
          '</tr>' +
        '</table>' +

        '<table class="a4-table">' +
          '<tr><th style="width:22%;">เลขที่เอกสาร</th><td style="width:28%;">' + TWP.escHtml(req.request_id) + '</td>' +
              '<th style="width:22%;">วันที่ยื่นคำขอ</th><td style="width:28%;">' + TWP.fmtThaiDate(String(req.created_at || '').slice(0, 10)) + '</td></tr>' +
          '<tr><th>ชื่อ-นามสกุล</th><td>' + TWP.escHtml(req.emp_name) + '</td>' +
              '<th>รหัสพนักงาน</th><td>' + TWP.escHtml(req.emp_id) + '</td></tr>' +
          '<tr><th>สังกัดบริษัท</th><td>' + TWP.escHtml(comp.nameTh) + '</td>' +
              '<th>แผนก / ระดับ</th><td>' + TWP.escHtml(req.department || '-') + ' (' + TWP.escHtml(TWP.CONFIG.ROLES[req.emp_role] || req.emp_role) + ')</td></tr>' +
        '</table>' +

        '<table class="a4-table">' +
          '<tr><th style="width:25%;">ประเภทการลา</th><th style="width:25%;">รูปแบบช่วงเวลา</th><th style="width:32%;">ตั้งแต่วันที่ – ถึงวันที่</th><th style="width:18%;" class="a4-num">จำนวนวันสุทธิ</th></tr>' +
          '<tr>' +
            '<td>' + TWP.escHtml(req.leave_type_name) + '</td>' +
            '<td>' + TWP.escHtml(durTh) + '</td>' +
            '<td>' + TWP.fmtThaiDate(req.start_date) + ' ถึง ' + TWP.fmtThaiDate(req.end_date) + '</td>' +
            '<td class="a4-num"><strong>' + TWP.fmtNum(req.total_days) + ' วัน</strong></td>' +
          '</tr>' +
          '<tr><th>เหตุผลการลา</th><td colspan="3">' + TWP.escHtml(req.reason || '-') + '</td></tr>' +
          '<tr><th>สถานะการพิจารณา</th><td><strong>' + TWP.escHtml(statusTh) + '</strong></td>' +
              '<th>ความเห็นผู้อนุมัติ</th><td>' + TWP.escHtml(req.approver_note || '-') + '</td></tr>' +
        '</table>' +

        '<table class="a4-sig-table">' +
          '<tr>' +
            '<td>' + sigImg(sigs.requester || '') + '<div><strong>ผู้ขอลา</strong></div><div>(' + TWP.escHtml(req.emp_name) + ')</div><div style="font-size:9.5pt;">วันที่ ' + TWP.fmtThaiDate(String(req.created_at || '').slice(0, 10)) + '</div></td>' +
            '<td>' + sigImg(isMgrApproved ? (sigs.approver || '') : '') + '<div><strong>ผู้จัดการแผนก / Admin</strong></div><div>(' + TWP.escHtml(isMgrApproved ? req.approver_name : '........................................') + ')</div><div style="font-size:9.5pt;">วันที่ ' + (isMgrApproved ? TWP.fmtThaiDate(String(req.approved_at || '').slice(0, 10)) : '....../....../......') + '</div></td>' +
            '<td>' + sigImg(isGmApproved ? (sigs.approver || '') : '') + '<div><strong>ผู้จัดการทั่วไป (GM)</strong></div><div>(' + TWP.escHtml(isGmApproved ? req.approver_name : '........................................') + ')</div><div style="font-size:9.5pt;">วันที่ ' + (isGmApproved ? TWP.fmtThaiDate(String(req.approved_at || '').slice(0, 10)) : '....../....../......') + '</div></td>' +
            '<td>' + sigImg(isMdApproved ? (sigs.approver || '') : '') + '<div><strong>กรรมการผู้จัดการ (MD)</strong></div><div>(' + TWP.escHtml(isMdApproved ? req.approver_name : '........................................') + ')</div><div style="font-size:9.5pt;">วันที่ ' + (isMdApproved ? TWP.fmtThaiDate(String(req.approved_at || '').slice(0, 10)) : '....../....../......') + '</div></td>' +
          '</tr>' +
        '</table>' +
        '<div style="margin-top:10pt;font-size:9pt;color:#555;text-align:right;">เอกสารออกจากระบบแจ้งลาหยุดพนักงาน ' + TWP.escHtml(comp.nameEn) + ' ' + TWP.CONFIG.APP_VERSION + ' (' + TWP.CONFIG.APP_UPDATED + ')</div>' +
      '</div>'
    );
  }

  async function openA4Preview(reqId) {
    var req = (TWP.App.state.requests || []).find(function (r) { return r.request_id === reqId; });
    if (!req) return;

    TWP.openModal(
      'ตัวอย่างเอกสารใบลาทางการ A4 (' + TWP.escHtml(req.request_id) + ')',
      '<div class="p-8 text-center text-sm font-semibold">กำลังโหลดลายเซ็นดิจิทัลและจัดเตรียมเอกสาร A4...</div>',
      'max-w-4xl'
    );

    var resolved = { requester: '', approver: '' };
    if (TWP.FileViewer) {
      var results = await Promise.all([
        req.requester_sig_url ? TWP.FileViewer.resolveDataUrl(req.requester_sig_url) : Promise.resolve(''),
        req.approver_sig_url ? TWP.FileViewer.resolveDataUrl(req.approver_sig_url) : Promise.resolve('')
      ]);
      resolved.requester = results[0] || '';
      resolved.approver = results[1] || '';
    }

    var a4Html = buildA4Html(req, resolved);
    document.getElementById('a4PrintRoot').innerHTML = a4Html;

    TWP.openModal(
      'ตัวอย่างเอกสารใบลาทางการ A4 (' + TWP.escHtml(req.request_id) + ')',
      '<div class="flex flex-wrap justify-end gap-2 mb-3">' +
        '<button type="button" id="a4PrintNowBtn" class="twp-btn-primary">พิมพ์เอกสาร A4</button>' +
        '<button type="button" id="a4DownloadPdfBtn" class="twp-btn-secondary">ดาวน์โหลด PDF</button>' +
      '</div>' +
      '<div class="overflow-x-auto border rounded-xl bg-slate-100 p-3">' + a4Html + '</div>',
      'max-w-4xl'
    );

    document.getElementById('a4PrintNowBtn').addEventListener('click', function () { window.print(); });
    document.getElementById('a4DownloadPdfBtn').addEventListener('click', async function () {
      if (typeof html2pdf === 'undefined') { window.print(); return; }
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      var el = document.querySelector('#modalRoot #a4SheetContent');
      html2pdf().set({
        margin: 8,
        filename: req.request_id + '_Leave.pdf',
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }).from(el).save();
    });
  }

  function exportExcelXlsx(list) {
    if (typeof XLSX === 'undefined') { TWP.toast('ไม่พบไลบรารี SheetJS', 'error'); return; }
    var rows = list.map(function (r) {
      return TWP.sanitizeExportRow({
        'เลขที่ใบลา': r.request_id,
        'บริษัทสังกัด': TWP.getCompanyMeta(r.company_code).nameTh,
        'รหัสพนักงาน': String(r.emp_id),
        'ชื่อ-นามสกุล': r.emp_name,
        'แผนก': r.department,
        'ประเภทการลา': r.leave_type_name,
        'รูปแบบ': TWP.CONFIG.DURATION_LABELS[r.duration_mode] || 'เต็มวัน',
        'วันที่เริ่ม': r.start_date,
        'วันที่สิ้นสุด': r.end_date,
        'จำนวนชั่วโมง': Number(r.hours_count || 0),
        'จำนวนวันสุทธิ': Number(r.total_days || 0),
        'สถานะ': (TWP.CONFIG.STATUS_META[r.status] || { label: r.status }).label,
        'ผู้อนุมัติ': r.approver_name || '',
        'เหตุผลการลา': r.reason || ''
      });
    });
    var ws = XLSX.utils.json_to_sheet(rows);
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'TWP_Leaves');
    XLSX.writeFile(wb, 'TWP_Leave_Report_' + TWP.todayIso() + '.xlsx');
    TWP.toast('ส่งออกไฟล์ Excel (.xlsx) เรียบร้อยแล้ว', 'success');
  }

  function exportThaiCsvBom(list) {
    var headers = ['เลขที่ใบลา', 'บริษัทสังกัด', 'รหัสพนักงาน', 'ชื่อ-นามสกุล', 'แผนก', 'ประเภทการลา', 'รูปแบบ', 'วันที่เริ่ม', 'วันที่สิ้นสุด', 'ชั่วโมง', 'วันสุทธิ', 'สถานะ', 'ผู้อนุมัติ', 'เหตุผล'];
    var escCsv = function (v) { return '"' + String(TWP.sanitizeExportCell(v === null || v === undefined ? '' : v)).replace(/"/g, '""') + '"'; };
    var lines = [headers.map(escCsv).join(',')];
    list.forEach(function (r) {
      lines.push([
        r.request_id, TWP.getCompanyMeta(r.company_code).nameTh, r.emp_id, r.emp_name, r.department, r.leave_type_name,
        TWP.CONFIG.DURATION_LABELS[r.duration_mode] || 'เต็มวัน',
        r.start_date, r.end_date, Number(r.hours_count || 0), Number(r.total_days || 0),
        (TWP.CONFIG.STATUS_META[r.status] || { label: r.status }).label,
        r.approver_name || '', r.reason || ''
      ].map(escCsv).join(','));
    });
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'TWP_Leave_Report_' + TWP.todayIso() + '.csv';
    a.click();
    TWP.toast('ส่งออกไฟล์ CSV (UTF-8 BOM) เรียบร้อยแล้ว', 'success');
  }

  TWP.HrView = { render: renderHrView, openA4Preview: openA4Preview };
  global.TWP = TWP;
})(window);
