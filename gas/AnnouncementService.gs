/**
 * ============================================================================
 * TWP & Pedoed Employee Leave System — Admin Announcements & Personal Bell
 * Supports: Login Popup, Bell History Inbox, Per-User Dismiss (Soft), Read KPI
 * Zero-downtime auto-tab creation inside LockService ([GAS-LOCK-FAST])
 * ============================================================================
 */

function ensureAnnouncementTabs() {
  var ss = getMasterSpreadsheet();
  ['Announcements', 'Announcement_User_State'].forEach(function (tabName) {
    var sheet = ss.getSheetByName(tabName);
    if (!sheet) {
      sheet = ss.insertSheet(tabName);
      var cols = SHEET_SCHEMAS[tabName];
      sheet.getRange(1, 1, 1, cols.length).setValues([cols]);
      sheet.setFrozenRows(1);
    }
  });
}

function isAnnouncementMatchingTarget(ann, empCompany, empDept) {
  var tComp = String(ann.target_company || 'ALL').trim().toUpperCase();
  var tDept = String(ann.target_dept || 'ALL').trim();
  if (tComp !== 'ALL' && tComp !== normalizeCompanyCodeServer(empCompany)) return false;
  if (tDept && tDept.toUpperCase() !== 'ALL' && tDept !== String(empDept || '').trim()) return false;
  return true;
}

function getBootstrapAnnouncements(actor, allEmployees) {
  var rawAnns = getAllRecords('Announcements').filter(function (a) {
    return String(a.is_deleted).toUpperCase() !== 'TRUE';
  });
  var rawStates = getAllRecords('Announcement_User_State');
  var today = todayBangkokIso();
  var actorId = normalizeEmpId(actor.empId);
  var isAdminActor = actor.role === 'ADMIN' || actor.isAdmin === true;

  var myStateMap = {};
  var readEmpSetByAnn = {};
  for (var s = 0; s < rawStates.length; s++) {
    var st = rawStates[s];
    var aid = String(st.ann_id || '').trim();
    var eid = normalizeEmpId(st.emp_id);
    if (!aid || !eid) continue;
    if (String(st.is_read).toUpperCase() === 'TRUE') {
      if (!readEmpSetByAnn[aid]) readEmpSetByAnn[aid] = {};
      readEmpSetByAnn[aid][eid] = true;
    }
    if (eid === actorId) {
      myStateMap[aid] = {
        is_read: String(st.is_read).toUpperCase() === 'TRUE',
        is_dismissed: String(st.is_dismissed).toUpperCase() === 'TRUE',
        read_at: String(st.read_at || '')
      };
    }
  }

  var activeEmps = (allEmployees || []).filter(function (e) {
    return String(e.is_deleted).toUpperCase() !== 'TRUE' && String(e.status || 'ACTIVE').toUpperCase() === 'ACTIVE';
  });

  var sorted = rawAnns.slice().sort(function (a, b) {
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });

  var myAnnouncements = [];
  var adminAnnouncements = [];

  for (var i = 0; i < sorted.length; i++) {
    var a = sorted[i];
    var id = String(a.ann_id || '').trim();
    var exp = String(a.expires_at || '').replace(/^'/, '').trim();
    var isExpired = Boolean(exp && /^\d{4}-\d{2}-\d{2}$/.test(exp) && today > exp);
    var mySt = myStateMap[id] || { is_read: false, is_dismissed: false, read_at: '' };

    var baseItem = {
      ann_id: id,
      title: String(a.title || ''),
      body: String(a.body || ''),
      priority: String(a.priority || 'INFO').toUpperCase(),
      target_company: String(a.target_company || 'ALL').toUpperCase(),
      target_dept: String(a.target_dept || 'ALL'),
      show_popup: String(a.show_popup).toUpperCase() !== 'FALSE',
      expires_at: exp,
      is_expired: isExpired,
      created_by: String(a.created_by || ''),
      created_at: String(a.created_at || ''),
      updated_at: String(a.updated_at || ''),
      is_read: mySt.is_read,
      is_dismissed: mySt.is_dismissed
    };

    if (isAdminActor) {
      var readMap = readEmpSetByAnn[id] || {};
      var targetCount = 0;
      var readCount = 0;
      for (var k = 0; k < activeEmps.length; k++) {
        if (isAnnouncementMatchingTarget(baseItem, activeEmps[k].company_code, activeEmps[k].department)) {
          targetCount++;
          if (readMap[normalizeEmpId(activeEmps[k].emp_id)]) readCount++;
        }
      }
      var adminCopy = Object.assign({}, baseItem, { read_count: readCount, target_count: targetCount });
      adminAnnouncements.push(adminCopy);
    }

    if (!mySt.is_dismissed && !isExpired) {
      if (isAdminActor || isAnnouncementMatchingTarget(baseItem, actor.companyCode, actor.department)) {
        myAnnouncements.push(baseItem);
      }
    }
  }

  return {
    announcements: myAnnouncements,
    adminAnnouncements: isAdminActor ? adminAnnouncements : []
  };
}

function handleSaveAnnouncement(actor, payload) {
  requireAdminPrivilege(actor, 'saveAnnouncement');
  var title = String((payload && payload.title) || '').trim().slice(0, 150);
  var body = String((payload && payload.body) || '').trim().slice(0, 2000);
  if (!title || !body) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'กรุณาระบุหัวข้อและเนื้อหาประกาศให้ครบถ้วน', null);
  }
  var priority = String((payload && payload.priority) || 'INFO').toUpperCase();
  if (['INFO', 'IMPORTANT', 'URGENT'].indexOf(priority) === -1) priority = 'INFO';
  var targetComp = String((payload && payload.target_company) || 'ALL').toUpperCase();
  if (['ALL', 'TWP', 'PEEDOO'].indexOf(targetComp) === -1) targetComp = 'ALL';
  var targetDept = String((payload && payload.target_dept) || 'ALL').trim() || 'ALL';
  var showPopup = (payload.show_popup === false || String(payload.show_popup).toUpperCase() === 'FALSE') ? 'FALSE' : 'TRUE';
  var expiresAt = String((payload && payload.expires_at) || '').trim();
  if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'รูปแบบวันหมดอายุต้องเป็น YYYY-MM-DD', null);
  }

  var nowIso = nowBangkokIso();
  var annId = String((payload && payload.ann_id) || '').trim() || ('ANN-' + todayBangkokIso().slice(0, 4) + '-' + String(Date.now()).slice(-6));

  var savedRecord = withFastLock(function () {
    ensureAnnouncementTabs();
    var patch = {
      title: title,
      body: body,
      priority: priority,
      target_company: targetComp,
      target_dept: targetDept,
      show_popup: showPopup,
      expires_at: expiresAt,
      updated_at: nowIso
    };
    var updated = updateRecordByKey('Announcements', 'ann_id', annId, patch);
    if (!updated) {
      patch.ann_id = annId;
      patch.created_by = actor.fullName || actor.username || 'Admin';
      patch.is_deleted = 'FALSE';
      patch.created_at = nowIso;
      appendRecord('Announcements', patch);
    }
    appendAuditLog(actor, 'SAVE_ANNOUNCEMENT', 'Announcements', annId, '[' + targetComp + '/' + priority + '] ' + title);
    return Object.assign({ ann_id: annId, created_by: actor.fullName || actor.username || 'Admin', created_at: nowIso }, patch);
  });

  var sendEmail = payload && (payload.send_email === true || String(payload.send_email).toUpperCase() === 'TRUE');
  var emailSummary = null;
  var msg = 'เผยแพร่ประกาศเรียบร้อยแล้ว';
  if (sendEmail && typeof notifyOnAnnouncementPublished === 'function') {
    emailSummary = notifyOnAnnouncementPublished(savedRecord);
    if (emailSummary.sent > 0) {
      msg += ' • ส่งอีเมลแจ้งเตือนแล้ว ' + emailSummary.sent + '/' + emailSummary.totalTargets + ' คน' +
        (emailSummary.missingEmail > 0 ? ' (ยังไม่มีอีเมล ' + emailSummary.missingEmail + ' คน)' : '');
    } else {
      msg += ' (ไม่ได้ส่งอีเมลเนื่องจากพนักงานกลุ่มเป้าหมายยังไม่ได้กรอกอีเมลในระบบ)';
    }
  }

  return buildJsonOutput(true, 'OK', msg, { ann_id: annId, emailSummary: emailSummary });
}

function handleResendAnnouncementEmail(actor, payload) {
  requireAdminPrivilege(actor, 'resendAnnouncementEmail');
  var annId = String((payload && payload.ann_id) || '').trim();
  if (!annId) return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่พบรหัสประกาศ', null);

  var all = getAllRecords('Announcements');
  var found = null;
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].ann_id) === annId && String(all[i].is_deleted).toUpperCase() !== 'TRUE') {
      found = all[i];
      break;
    }
  }
  if (!found) return buildJsonOutput(false, 'ERR_NOT_FOUND', 'ไม่พบประกาศที่ต้องการส่งอีเมล', null);

  var summary = notifyOnAnnouncementPublished(found);
  appendAuditLog(actor, 'EMAIL_ANNOUNCEMENT', 'Announcements', annId, 'Sent=' + summary.sent + '/' + summary.totalTargets);
  var msg = summary.sent > 0
    ? ('ส่งอีเมลประกาศถึงพนักงานแล้ว ' + summary.sent + '/' + summary.totalTargets + ' คน' + (summary.missingEmail > 0 ? ' (ไม่มีอีเมล ' + summary.missingEmail + ' คน)' : ''))
    : 'ไม่พบอีเมลของพนักงานในกลุ่มเป้าหมาย กรุณาตรวจสอบอีเมลในแท็บรายชื่อพนักงาน';
  return buildJsonOutput(summary.sent > 0, summary.sent > 0 ? 'OK' : 'ERR_NO_EMAILS', msg, { ann_id: annId, emailSummary: summary });
}

function handleDeleteAnnouncement(actor, payload) {
  requireAdminPrivilege(actor, 'deleteAnnouncement');
  var annId = String((payload && payload.ann_id) || '').trim();
  if (!annId) return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่พบรหัสประกาศ', null);

  withFastLock(function () {
    ensureAnnouncementTabs();
    var updated = updateRecordByKey('Announcements', 'ann_id', annId, {
      is_deleted: 'TRUE',
      updated_at: nowBangkokIso()
    });
    if (!updated) throw new Error('ERR_NOT_FOUND: ไม่พบประกาศที่ระบุ');
    appendAuditLog(actor, 'DELETE_ANNOUNCEMENT', 'Announcements', annId, 'Soft-deleted announcement');
  });

  return buildJsonOutput(true, 'OK', 'ปิดและลบประกาศออกจากระบบเรียบร้อยแล้ว', { ann_id: annId });
}

/**
 * Marks read or per-user dismiss (soft personal delete) strictly for actor.empId.
 */
function handleMarkAnnouncementState(actor, payload) {
  var mode = String((payload && payload.mode) || 'READ').toUpperCase();
  if (['READ', 'DISMISS', 'DISMISS_BULK'].indexOf(mode) === -1) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'รูปแบบคำสั่งไม่ถูกต้อง', null);
  }
  var ids = [];
  if (Array.isArray(payload && payload.ann_ids)) {
    ids = payload.ann_ids.map(function (x) { return String(x || '').trim(); }).filter(Boolean);
  } else if (payload && payload.ann_id) {
    ids = [String(payload.ann_id).trim()];
  }
  if (ids.length === 0) return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่พบรหัสประกาศที่ต้องการอัปเดต', null);
  if (ids.length > 50) ids = ids.slice(0, 50);

  var empId = normalizeEmpId(actor.empId);
  var nowIso = nowBangkokIso();
  var isDismiss = (mode === 'DISMISS' || mode === 'DISMISS_BULK');

  withFastLock(function () {
    ensureAnnouncementTabs();
    var ss = getMasterSpreadsheet();
    var sheet = ss.getSheetByName('Announcement_User_State');
    var headers = SHEET_SCHEMAS.Announcement_User_State;
    var lastRow = sheet.getLastRow();
    var existingMap = {};
    if (lastRow >= 2) {
      var data = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
      for (var i = 0; i < data.length; i++) {
        var sk = String(data[i][0] || '').trim();
        if (sk) existingMap[sk] = { rowIdx: i + 2, rowVals: data[i] };
      }
    }

    var toAppend = [];
    for (var k = 0; k < ids.length; k++) {
      var aid = ids[k];
      var stateKey = aid + '_' + empId;
      var ex = existingMap[stateKey];
      if (ex) {
        var readAt = ex.rowVals[4] || nowIso;
        var disVal = isDismiss ? 'TRUE' : String(ex.rowVals[5] || 'FALSE');
        var disAt = isDismiss ? nowIso : String(ex.rowVals[6] || '');
        sheet.getRange(ex.rowIdx, 1, 1, headers.length).setValues([[
          stateKey, aid, formatCellForSheet('emp_id', empId), 'TRUE', readAt, disVal, disAt, nowIso
        ]]);
      } else {
        toAppend.push([
          stateKey, aid, formatCellForSheet('emp_id', empId), 'TRUE', nowIso,
          isDismiss ? 'TRUE' : 'FALSE', isDismiss ? nowIso : '', nowIso
        ]);
      }
    }
    if (toAppend.length > 0) {
      sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, headers.length).setValues(toAppend);
    }
  });

  return buildJsonOutput(true, 'OK',
    isDismiss ? 'ลบประกาศออกจากกล่องข้อความของคุณแล้ว' : 'บันทึกการรับทราบประกาศแล้ว',
    { count: ids.length, mode: mode });
}
