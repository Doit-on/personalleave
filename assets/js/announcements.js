/**
 * ============================================================================
 * TWP & Pedoed Leave System — Admin Announcements, Login Popup & Personal Bell
 * Features: Auto Login Popup, Bell History Inbox, Per-User Soft Dismiss, Admin Read KPI
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var popupShownIds = {};
  var inboxFilter = 'ALL'; // ALL | UNREAD
  var adminEditingId = '';

  function priorityMeta(code) {
    var p = String(code || 'INFO').toUpperCase();
    if (p === 'URGENT') return { label: 'ด่วนมาก', pill: 'pill-error', icon: 'campaign' };
    if (p === 'IMPORTANT') return { label: 'สำคัญ', pill: 'pill-butter', icon: 'priority_high' };
    return { label: 'ประกาศ', pill: 'pill-brand', icon: 'notifications' };
  }

  function targetCompanyLabel(code) {
    var c = String(code || 'ALL').toUpperCase();
    if (c === 'TWP') return 'ไทยวัฒนาพานิช';
    if (c === 'PEEDOO') return 'พีดูเอ็ด (TWPnex)';
    return 'ทั้ง 2 บริษัท';
  }

  function formatBodyHtml(text) {
    return TWP.escHtml(text || '').replace(/\r?\n/g, '<br/>');
  }

  function getMyList() {
    return (TWP.App && TWP.App.state && TWP.App.state.announcements) || [];
  }

  function resetSessionFlag() {
    popupShownIds = {};
    inboxFilter = 'ALL';
    adminEditingId = '';
  }

  function updateBellBadge() {
    var btn = document.getElementById('announcementBellBtn');
    var badge = document.getElementById('announcementBellBadge');
    if (!btn || !badge) return;
    var unread = getMyList().filter(function (a) { return !a.is_read && !a.is_dismissed; }).length;
    if (unread > 0) {
      badge.textContent = unread > 9 ? '9+' : String(unread);
      badge.classList.remove('hidden');
      btn.setAttribute('aria-label', 'ประกาศจากผู้ดูแลระบบ (ยังไม่อ่าน ' + unread + ' รายการ)');
    } else {
      badge.classList.add('hidden');
      btn.setAttribute('aria-label', 'ประกาศจากผู้ดูแลระบบ');
    }
  }

  function maybeShowLoginPopup() {
    var unreadPopups = getMyList().filter(function (a) {
      return a.show_popup && !a.is_read && !a.is_dismissed && !popupShownIds[a.ann_id];
    });
    if (!unreadPopups.length) return;
    unreadPopups.forEach(function (a) { popupShownIds[a.ann_id] = true; });

    var cardsHtml = unreadPopups.map(function (a) {
      var pm = priorityMeta(a.priority);
      return (
        '<div class="p-4 rounded-2xl bg-[var(--sidebar)] space-y-2">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<span class="px-2.5 py-0.5 rounded-full text-xs font-bold ' + pm.pill + '">' + pm.label + '</span>' +
            '<span class="text-[11px] text-[var(--muted)] font-mono-num">' + TWP.fmtThaiDate(String(a.created_at || '').slice(0, 10)) + '</span>' +
          '</div>' +
          '<div class="font-bold text-base">' + TWP.escHtml(a.title) + '</div>' +
          '<div class="text-sm leading-relaxed">' + formatBodyHtml(a.body) + '</div>' +
          '<div class="text-[11px] text-[var(--muted)]">ประกาศโดย: ' + TWP.escHtml(a.created_by || 'ผู้ดูแลระบบ') + ' • ' + TWP.escHtml(targetCompanyLabel(a.target_company)) + '</div>' +
        '</div>'
      );
    }).join('');

    TWP.openModal(
      '📢 ประกาศสำคัญจากผู้ดูแลระบบ (' + unreadPopups.length + ' รายการ)',
      '<div class="space-y-3">' +
        '<div class="space-y-3 max-h-[55vh] overflow-y-auto pr-1">' + cardsHtml + '</div>' +
        '<div class="flex flex-wrap items-center justify-between gap-2 pt-2">' +
          '<button type="button" id="annPopupOpenInboxBtn" class="twp-btn-secondary !text-xs">เปิดดูในกล่องประกาศ (กระดิ่ง)</button>' +
          '<button type="button" id="annPopupAckAllBtn" class="twp-btn-primary">รับทราบทั้งหมด</button>' +
        '</div>' +
      '</div>',
      'max-w-lg'
    );

    var ackBtn = document.getElementById('annPopupAckAllBtn');
    if (ackBtn) {
      ackBtn.addEventListener('click', function () {
        var ids = unreadPopups.map(function (a) { return a.ann_id; });
        TWP.withButtonLoading(ackBtn, 'กำลังบันทึก...', async function () {
          try {
            await TWP.Api.callGas('markAnnouncementState', { mode: 'READ', ann_ids: ids });
            getMyList().forEach(function (item) {
              if (ids.indexOf(item.ann_id) !== -1) item.is_read = true;
            });
            updateBellBadge();
            TWP.closeModal();
            TWP.toast('บันทึกการรับทราบประกาศแล้ว (ดูย้อนหลังได้ที่ไอคอนกระดิ่ง)', 'success');
          } catch (err) { TWP.toast(err.message || 'บันทึกไม่สำเร็จ', 'error'); }
        });
      });
    }
    var inboxBtn = document.getElementById('annPopupOpenInboxBtn');
    if (inboxBtn) inboxBtn.addEventListener('click', function () { openInboxModal(); });
  }

  function openInboxModal() {
    var all = getMyList().filter(function (a) { return !a.is_dismissed; });
    var unreadList = all.filter(function (a) { return !a.is_read; });
    var readList = all.filter(function (a) { return a.is_read; });
    var shown = inboxFilter === 'UNREAD' ? unreadList : all;

    var tabBtn = function (id, label) {
      return '<button type="button" data-inbox-tab="' + id + '" class="px-3.5 py-1.5 rounded-full text-xs font-bold ' +
        (inboxFilter === id ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : 'twp-btn-secondary') + '">' + label + '</button>';
    };

    var listHtml = shown.length ? shown.map(function (a) {
      var pm = priorityMeta(a.priority);
      return (
        '<div class="p-4 rounded-2xl ' + (a.is_read ? 'bg-[var(--sidebar)]' : 'bento-card-tint') + ' space-y-2">' +
          '<div class="flex flex-wrap items-center justify-between gap-2">' +
            '<div class="flex items-center gap-1.5">' +
              (!a.is_read ? '<span class="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" title="ยังไม่อ่าน"></span>' : '') +
              '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ' + pm.pill + '">' + pm.label + '</span>' +
              '<span class="text-[11px] text-[var(--muted)]">' + TWP.escHtml(targetCompanyLabel(a.target_company)) + '</span>' +
            '</div>' +
            '<span class="text-[11px] text-[var(--muted)] font-mono-num">' + TWP.fmtThaiDate(String(a.created_at || '').slice(0, 10)) + '</span>' +
          '</div>' +
          '<div class="font-bold text-sm">' + TWP.escHtml(a.title) + '</div>' +
          '<div class="text-xs leading-relaxed">' + formatBodyHtml(a.body) + '</div>' +
          '<div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--outline-soft)]">' +
            '<span class="text-[11px] text-[var(--muted)]">โดย: ' + TWP.escHtml(a.created_by || 'ผู้ดูแลระบบ') + '</span>' +
            '<div class="inline-flex gap-1.5">' +
              (!a.is_read ? '<button type="button" data-ann-read="' + TWP.escHtml(a.ann_id) + '" class="twp-btn-primary !min-h-[34px] !px-3 !text-xs">รับทราบแล้ว</button>' : '') +
              '<button type="button" data-ann-dismiss="' + TWP.escHtml(a.ann_id) + '" class="twp-btn-danger !min-h-[34px] !px-3 !text-xs" title="ลบออกจากกล่องของคุณคนเดียว">ลบออกจากกล่องฉัน</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('') : '<div class="p-8 rounded-2xl bg-[var(--sidebar)] text-center text-sm text-[var(--muted)]">ไม่มีประกาศในหมวดนี้ครับ</div>';

    TWP.openModal(
      '🔔 ศูนย์ประกาศจากผู้ดูแลระบบ',
      '<div class="space-y-3">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div class="flex gap-1.5">' +
            tabBtn('ALL', 'ทั้งหมด (' + all.length + ')') +
            tabBtn('UNREAD', 'ยังไม่อ่าน (' + unreadList.length + ')') +
          '</div>' +
          (readList.length > 0 ? '<button type="button" id="annClearReadBtn" class="twp-btn-secondary !min-h-[36px] !px-3 !text-xs">ล้างที่อ่านแล้ว (' + readList.length + ')</button>' : '') +
        '</div>' +
        '<div class="space-y-2.5 max-h-[58vh] overflow-y-auto pr-1">' + listHtml + '</div>' +
        '<div class="text-[11px] text-[var(--muted)]">การกด "ลบออกจากกล่องฉัน" จะซ่อนเฉพาะบัญชีของคุณคนเดียว ไม่กระทบเพื่อนร่วมงานและประวัติของ Admin</div>' +
      '</div>',
      'max-w-xl'
    );

    document.querySelectorAll('[data-inbox-tab]').forEach(function (b) {
      b.addEventListener('click', function () { inboxFilter = b.getAttribute('data-inbox-tab'); openInboxModal(); });
    });
    document.querySelectorAll('[data-ann-read]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-ann-read');
        TWP.withButtonLoading(b, 'กำลังบันทึก...', async function () {
          try {
            await TWP.Api.callGas('markAnnouncementState', { mode: 'READ', ann_id: id });
            var item = getMyList().find(function (x) { return x.ann_id === id; });
            if (item) item.is_read = true;
            updateBellBadge();
            openInboxModal();
          } catch (err) { TWP.toast(err.message || 'ดำเนินการไม่สำเร็จ', 'error'); }
        });
      });
    });
    document.querySelectorAll('[data-ann-dismiss]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-ann-dismiss');
        TWP.withButtonLoading(b, 'กำลังลบ...', async function () {
          try {
            await TWP.Api.callGas('markAnnouncementState', { mode: 'DISMISS', ann_id: id });
            var arr = getMyList();
            var idx = arr.findIndex(function (x) { return x.ann_id === id; });
            if (idx !== -1) arr.splice(idx, 1);
            updateBellBadge();
            openInboxModal();
            TWP.toast('ลบประกาศออกจากกล่องของคุณแล้ว', 'success');
          } catch (err) { TWP.toast(err.message || 'ลบไม่สำเร็จ', 'error'); }
        });
      });
    });
    var clearBtn = document.getElementById('annClearReadBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (!confirm('ยืนยันล้างประกาศที่อ่านแล้วทั้งหมด ' + readList.length + ' รายการออกจากกล่องของคุณ?')) return;
        var ids = readList.map(function (x) { return x.ann_id; });
        TWP.withButtonLoading(clearBtn, 'กำลังล้าง...', async function () {
          try {
            await TWP.Api.callGas('markAnnouncementState', { mode: 'DISMISS_BULK', ann_ids: ids });
            TWP.App.state.announcements = getMyList().filter(function (x) { return ids.indexOf(x.ann_id) === -1; });
            updateBellBadge();
            openInboxModal();
            TWP.toast('ล้างประกาศที่อ่านแล้วเรียบร้อยครับ', 'success');
          } catch (err) { TWP.toast(err.message || 'ล้างไม่สำเร็จ', 'error'); }
        });
      });
    }
  }

  function renderAdminTab(st) {
    var list = st.adminAnnouncements || [];
    var depts = [];
    try { depts = JSON.parse((st.settings || {}).departments_json || '[]'); } catch (e) { depts = []; }
    var editing = adminEditingId ? list.find(function (a) { return a.ann_id === adminEditingId; }) : null;
    var d = editing || { title: '', body: '', priority: 'INFO', target_company: 'ALL', target_dept: 'ALL', show_popup: true, expires_at: '' };

    var deptOpts = '<option value="ALL" ' + (d.target_dept === 'ALL' ? 'selected' : '') + '>ทุกแผนก</option>' + depts.map(function (dp) {
      return '<option value="' + TWP.escHtml(dp) + '" ' + (d.target_dept === dp ? 'selected' : '') + '>' + TWP.escHtml(dp) + '</option>';
    }).join('');

    var rowsHtml = list.map(function (a) {
      var pm = priorityMeta(a.priority);
      var pct = a.target_count > 0 ? Math.round((a.read_count / a.target_count) * 100) : 0;
      return (
        '<tr class="border-b border-[var(--outline-soft)] text-sm">' +
          '<td class="py-3 pr-2"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ' + pm.pill + '">' + pm.label + '</span>' +
            (a.show_popup ? ' <span class="text-[10px] font-bold text-[var(--muted)]">Popup</span>' : '') +
            '<div class="font-bold mt-1">' + TWP.escHtml(a.title) + '</div>' +
            '<div class="text-xs text-[var(--muted)] line-clamp-2">' + TWP.escHtml(a.body) + '</div></td>' +
          '<td class="py-3 px-2 text-xs whitespace-nowrap"><div>' + TWP.escHtml(targetCompanyLabel(a.target_company)) + '</div><div class="text-[var(--muted)]">' + (a.target_dept === 'ALL' ? 'ทุกแผนก' : TWP.escHtml(a.target_dept)) + '</div></td>' +
          '<td class="py-3 px-2 text-xs whitespace-nowrap font-mono-num"><div>' + TWP.fmtThaiDate(String(a.created_at || '').slice(0, 10)) + '</div>' +
            (a.expires_at ? '<div class="' + (a.is_expired ? 'text-red-600 font-bold' : 'text-[var(--muted)]') + '">หมดอายุ ' + TWP.fmtThaiDate(a.expires_at) + '</div>' : '<div class="text-[var(--muted)]">ไม่มีวันหมดอายุ</div>') + '</td>' +
          '<td class="py-3 px-2 text-right whitespace-nowrap"><span class="px-2.5 py-1 rounded-full text-xs font-bold font-mono-num pill-sage">อ่าน ' + TWP.fmtNum(a.read_count, 0) + '/' + TWP.fmtNum(a.target_count, 0) + ' (' + pct + '%)</span></td>' +
          '<td class="py-3 pl-2 text-right whitespace-nowrap"><div class="inline-flex gap-1">' +
            '<button type="button" data-admin-email-ann="' + TWP.escHtml(a.ann_id) + '" data-ann-title="' + TWP.escHtml(a.title) + '" class="twp-btn-secondary !px-2.5 !text-xs" title="ส่งอีเมลแจ้งเตือนพนักงานกลุ่มเป้าหมาย">ส่งเมล</button>' +
            '<button type="button" data-admin-edit-ann="' + TWP.escHtml(a.ann_id) + '" class="twp-btn-secondary !px-2.5 !text-xs">แก้ไข</button>' +
            '<button type="button" data-admin-del-ann="' + TWP.escHtml(a.ann_id) + '" data-ann-title="' + TWP.escHtml(a.title) + '" class="twp-btn-danger !px-2.5 !text-xs">ลบประกาศ</button>' +
          '</div></td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="grid grid-cols-1 lg:grid-cols-12 gap-4">' +
        '<form id="adminAnnForm" class="lg:col-span-5 twp-card p-5 space-y-3 h-fit">' +
          '<div class="flex items-center justify-between"><h3 class="text-base font-bold m-0">' + (editing ? 'แก้ไขประกาศ ' + TWP.escHtml(editing.ann_id) : 'สร้างประกาศใหม่ถึงพนักงาน') + '</h3>' +
            (editing ? '<button type="button" id="cancelEditAnnBtn" class="twp-btn-secondary !min-h-[34px] !px-2.5 !text-xs">ยกเลิก</button>' : '') + '</div>' +
          '<div><label class="block text-xs font-semibold mb-1" for="annTitleInp">หัวข้อประกาศ *</label><input type="text" id="annTitleInp" class="twp-input" maxlength="150" placeholder="เช่น ประกาศวันหยุดพิเศษ / รอบทำงาน จ.–พฤ." value="' + TWP.escHtml(d.title) + '" required /></div>' +
          '<div><label class="block text-xs font-semibold mb-1" for="annBodyInp">รายละเอียดประกาศ *</label><textarea id="annBodyInp" rows="4" class="twp-input" maxlength="2000" placeholder="พิมพ์ข้อความประกาศที่ต้องการแจ้งพนักงาน..." required>' + TWP.escHtml(d.body) + '</textarea></div>' +
          '<div class="grid grid-cols-2 gap-2">' +
            '<div><label class="block text-xs font-semibold mb-1" for="annPrioSel">ระดับความสำคัญ</label><select id="annPrioSel" class="twp-input text-xs">' +
              '<option value="INFO" ' + (d.priority === 'INFO' ? 'selected' : '') + '>ทั่วไป (ประกาศ)</option>' +
              '<option value="IMPORTANT" ' + (d.priority === 'IMPORTANT' ? 'selected' : '') + '>สำคัญ</option>' +
              '<option value="URGENT" ' + (d.priority === 'URGENT' ? 'selected' : '') + '>ด่วนมาก</option></select></div>' +
            '<div><label class="block text-xs font-semibold mb-1" for="annCompSel">บริษัทเป้าหมาย</label><select id="annCompSel" class="twp-input text-xs">' +
              '<option value="ALL" ' + (d.target_company === 'ALL' ? 'selected' : '') + '>ทั้ง 2 บริษัท</option>' +
              '<option value="TWP" ' + (d.target_company === 'TWP' ? 'selected' : '') + '>ไทยวัฒนาพานิช</option>' +
              '<option value="PEEDOO" ' + (d.target_company === 'PEEDOO' ? 'selected' : '') + '>พีดูเอ็ด (TWPnex)</option></select></div>' +
          '</div>' +
          '<div class="grid grid-cols-2 gap-2">' +
            '<div><label class="block text-xs font-semibold mb-1" for="annDeptSel">แผนกเป้าหมาย</label><select id="annDeptSel" class="twp-input text-xs">' + deptOpts + '</select></div>' +
            '<div><label class="block text-xs font-semibold mb-1" for="annExpInp">วันหมดอายุ (ไม่บังคับ)</label><input type="date" id="annExpInp" class="twp-input text-xs" value="' + TWP.escHtml(d.expires_at || '') + '" /></div>' +
          '</div>' +
          '<label class="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" id="annPopupChk" ' + (d.show_popup !== false ? 'checked' : '') + ' class="w-4 h-4" /> เด้ง Popup อัตโนมัติเมื่อพนักงานเข้าระบบ (จนกว่าจะกดรับทราบ)</label>' +
          '<label class="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" id="annSendEmailChk" ' + (!editing ? 'checked' : '') + ' class="w-4 h-4" /> ส่งอีเมลแจ้งเตือนพนักงานกลุ่มเป้าหมายทันที (ส่งแบบ BCC ฟรี)</label>' +
          '<button type="submit" class="twp-btn-primary w-full">' + (editing ? 'บันทึกการแก้ไขประกาศ' : 'เผยแพร่ประกาศทันที') + '</button>' +
        '</form>' +
        '<div class="lg:col-span-7 twp-card p-5 overflow-x-auto space-y-3">' +
          '<div class="flex items-center justify-between"><h3 class="text-base font-bold m-0">ประกาศทั้งหมดในระบบ (' + list.length + ' รายการ)</h3><span class="text-xs text-[var(--muted)]">ติดตามยอดการรับทราบอัตโนมัติ</span></div>' +
          '<table class="w-full text-left border-collapse"><thead><tr class="border-b border-[var(--outline)] text-xs text-[var(--muted)]"><th class="py-2">ประกาศ</th><th>กลุ่มเป้าหมาย</th><th>วันที่</th><th class="text-right">ยอดอ่าน (KPI)</th><th class="text-right">จัดการ</th></tr></thead>' +
          '<tbody>' + (rowsHtml || '<tr><td colspan="5" class="p-6 text-center text-sm text-[var(--muted)]">ยังไม่มีประกาศ — สร้างประกาศแรกจากฟอร์มด้านซ้ายได้เลย</td></tr>') + '</tbody></table>' +
        '</div>' +
      '</div>'
    );
  }

  function bindAdminEvents(rerenderAdmin) {
    var form = document.getElementById('adminAnnForm');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        TWP.withButtonLoading(form, 'กำลังเผยแพร่ประกาศ...', async function () {
          try {
            var res = await TWP.Api.callGas('saveAnnouncement', {
              ann_id: adminEditingId || undefined,
              title: document.getElementById('annTitleInp').value.trim(),
              body: document.getElementById('annBodyInp').value.trim(),
              priority: document.getElementById('annPrioSel').value,
              target_company: document.getElementById('annCompSel').value,
              target_dept: document.getElementById('annDeptSel').value,
              expires_at: document.getElementById('annExpInp').value,
              show_popup: document.getElementById('annPopupChk').checked,
              send_email: document.getElementById('annSendEmailChk').checked
            });
            adminEditingId = '';
            TWP.toast((res && res.message) || 'เผยแพร่ประกาศเรียบร้อยแล้ว', 'success');
            await TWP.App.refreshData(true);
          } catch (err) { TWP.toast(err.message || 'บันทึกประกาศไม่สำเร็จ', 'error'); }
        });
      });
    }
    var cancelBtn = document.getElementById('cancelEditAnnBtn');
    if (cancelBtn) cancelBtn.addEventListener('click', function () { adminEditingId = ''; rerenderAdmin(); });
    document.querySelectorAll('[data-admin-email-ann]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-admin-email-ann');
        if (!confirm('ยืนยันส่งอีเมลประกาศ "' + b.getAttribute('data-ann-title') + '" ถึงพนักงานกลุ่มเป้าหมายทุกคนที่มีอีเมลในระบบ?')) return;
        TWP.withButtonLoading(b, 'กำลังส่งเมล...', async function () {
          try {
            var res = await TWP.Api.callGas('resendAnnouncementEmail', { ann_id: id });
            TWP.toast((res && res.message) || 'ส่งอีเมลประกาศเรียบร้อยแล้ว', 'success');
          } catch (err) { TWP.toast(err.message || 'ส่งอีเมลไม่สำเร็จ', 'error'); }
        });
      });
    });
    document.querySelectorAll('[data-admin-edit-ann]').forEach(function (b) {
      b.addEventListener('click', function () { adminEditingId = b.getAttribute('data-admin-edit-ann'); rerenderAdmin(); });
    });
    document.querySelectorAll('[data-admin-del-ann]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-admin-del-ann');
        if (!confirm('ยืนยันปิดและลบประกาศ "' + b.getAttribute('data-ann-title') + '" ออกจากหน้าจอพนักงานทุกคน?')) return;
        TWP.withButtonLoading(b, 'กำลังลบ...', async function () {
          try {
            await TWP.Api.callGas('deleteAnnouncement', { ann_id: id });
            TWP.toast('ลบประกาศเรียบร้อยแล้ว', 'success');
            await TWP.App.refreshData(true);
          } catch (err) { TWP.toast(err.message || 'ลบไม่สำเร็จ', 'error'); }
        });
      });
    });
  }

  TWP.Announcements = {
    resetSessionFlag: resetSessionFlag,
    updateBellBadge: updateBellBadge,
    maybeShowLoginPopup: maybeShowLoginPopup,
    openInboxModal: openInboxModal,
    renderAdminTab: renderAdminTab,
    bindAdminEvents: bindAdminEvents
  };
  global.TWP = TWP;
})(window);
