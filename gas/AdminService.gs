/**
 * ============================================================================
 * TWP & Pedoed Employee Leave System — Admin & Profile Management Service
 * Manages: Mon-Fri/Mon-Thu Schedule, Holidays, Leave Types, Employees & Company
 * ============================================================================
 */

function requireAdminPrivilege(actor, actionName) {
  if (!(actor && (actor.role === 'ADMIN' || actor.isAdmin === true))) {
    appendSecurityLog('UNAUTHORIZED_ACCESS', maskActor(actor ? actor.empId : 'unknown'), actionName, 'DENIED', 'Admin privilege required');
    throw new Error('ERR_FORBIDDEN: ฟังก์ชันนี้สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น');
  }
}

function handleSaveSettings(actor, payload) {
  requireAdminPrivilege(actor, 'saveSettings');
  if (!payload || typeof payload !== 'object') {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'ข้อมูลการตั้งค่าไม่ถูกต้อง', null);
  }

  var allowedKeys = {
    entity_id: 'รหัสองค์กร (Entity Isolation)',
    webapp_public_url: 'ลิงก์หน้าเว็บสำหรับใส่อีเมลแจ้งเตือน',
    notify_email_enabled: 'เปิดแจ้งเตือนทางอีเมลอัตโนมัติ (TRUE/FALSE)',
    saturday_is_working: 'ทำงานวันเสาร์ (FALSE=จันทร์-ศุกร์, TRUE=จันทร์-เสาร์)',
    mon_thu_months_json: 'รายการเดือนทำงาน จ.-พฤ. (หยุดวันศุกร์) รูปแบบ JSON ["YYYY-MM"]',
    mon_thu_ranges_json: 'ช่วงวันที่ทำงาน จ.-พฤ. เฉพาะช่วงเวลา รูปแบบ JSON',
    work_hours_per_day: 'ชั่วโมงทำงานมาตรฐานต่อวัน',
    work_start_time: 'เวลาเริ่มงาน',
    work_end_time: 'เวลาเลิกงาน',
    lunch_start_time: 'เวลาเริ่มพักกลางวัน',
    lunch_end_time: 'เวลาสิ้นสุดพักกลางวัน',
    departments_json: 'รายชื่อแผนกของกลุ่มบริษัท'
  };

  withFastLock(function () {
    Object.keys(allowedKeys).forEach(function (k) {
      if (Object.prototype.hasOwnProperty.call(payload, k)) {
        var val = payload[k];
        if (k === 'saturday_is_working' || k === 'notify_email_enabled') {
          val = (val === true || String(val).toUpperCase() === 'TRUE') ? 'TRUE' : 'FALSE';
        } else if (k === 'work_hours_per_day') {
          var n = Number(val);
          if (isNaN(n) || n < 4 || n > 12) throw new Error('ERR_VALIDATION: ชั่วโมงทำงานต่อวันต้องอยู่ระหว่าง 4-12 ชม.');
          val = String(n);
        } else if (k === 'mon_thu_months_json' || k === 'mon_thu_ranges_json') {
          var parsedArr = parseJsonArrayServer(val);
          val = JSON.stringify(parsedArr);
        }
        upsertSetting(k, val, allowedKeys[k]);
      }
    });
    appendAuditLog(actor, 'UPDATE_SETTINGS', 'App_Settings', 'GLOBAL', JSON.stringify(payload).slice(0, 300));
  });

  return buildJsonOutput(true, 'OK', 'บันทึกการตั้งค่าระบบเรียบร้อยแล้ว', { settings: getAppSettingsMap() });
}

function handleSaveHoliday(actor, payload) {
  requireAdminPrivilege(actor, 'saveHoliday');
  var dateStr = String((payload && payload.holiday_date) || '').trim();
  var nameStr = String((payload && payload.holiday_name) || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !nameStr) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'กรุณาระบุวันที่ (YYYY-MM-DD) และชื่อวันหยุดให้ครบถ้วน', null);
  }

  var nowIso = nowBangkokIso();
  var holId = String(payload.holiday_id || '').trim() || ('HOL-' + dateStr.slice(0, 4) + '-' + String(Date.now()).slice(-5));
  var isActive = payload.is_active === false || String(payload.is_active).toUpperCase() === 'FALSE' ? 'FALSE' : 'TRUE';

  withFastLock(function () {
    var updated = updateRecordByKey('Company_Holidays', 'holiday_id', holId, {
      holiday_date: dateStr,
      holiday_name: nameStr,
      holiday_year: Number(dateStr.slice(0, 4)),
      is_active: isActive,
      updated_at: nowIso
    });
    if (!updated) {
      appendRecord('Company_Holidays', {
        holiday_id: holId,
        holiday_date: dateStr,
        holiday_name: nameStr,
        holiday_year: Number(dateStr.slice(0, 4)),
        is_active: isActive,
        created_at: nowIso,
        updated_at: nowIso
      });
    }
    appendAuditLog(actor, 'SAVE_HOLIDAY', 'Company_Holidays', holId, dateStr + ' ' + nameStr + ' active=' + isActive);
  });

  return buildJsonOutput(true, 'OK', 'บันทึกปฏิทินวันหยุดเรียบร้อยแล้ว', { holiday_id: holId });
}

function handleSaveHolidaysBulk(actor, payload) {
  requireAdminPrivilege(actor, 'saveHolidaysBulk');
  var items = (payload && Array.isArray(payload.items)) ? payload.items : [];
  if (items.length === 0) return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่มีรายการวันหยุดที่ต้องการบันทึก', null);
  if (items.length > 60) return buildJsonOutput(false, 'ERR_VALIDATION', 'นำเข้าได้สูงสุดครั้งละ 60 รายการ', null);

  var cleanItems = [];
  var seenInput = {};
  for (var i = 0; i < items.length; i++) {
    var dStr = String((items[i] && items[i].holiday_date) || '').trim();
    var nStr = String((items[i] && items[i].holiday_name) || '').trim().slice(0, 140);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr) || !nStr || seenInput[dStr]) continue;
    seenInput[dStr] = true;
    cleanItems.push({ holiday_date: dStr, holiday_name: nStr });
  }
  if (cleanItems.length === 0) return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่พบรายการวันที่ถูกต้อง (YYYY-MM-DD)', null);

  var nowIso = nowBangkokIso();
  var summary = withFastLock(function () {
    var ss = getMasterSpreadsheet();
    var sheet = ss.getSheetByName('Company_Holidays');
    if (!sheet) throw new Error('ERR_SCHEMA_MISSING: ไม่พบแท็บ Company_Holidays');

    var existing = getAllRecords('Company_Holidays');
    var existingDateMap = {};
    for (var e = 0; e < existing.length; e++) {
      var ed = String(existing[e].holiday_date || '').replace(/^'/, '').trim();
      if (ed && String(existing[e].is_active).toUpperCase() !== 'FALSE') existingDateMap[ed] = existing[e];
    }

    var toAppend = [];
    var skipped = 0;
    var baseTs = Date.now();
    for (var k = 0; k < cleanItems.length; k++) {
      var item = cleanItems[k];
      if (existingDateMap[item.holiday_date]) { skipped++; continue; }
      var holId = 'HOL-' + item.holiday_date.slice(0, 4) + '-' + String(baseTs + k).slice(-6);
      toAppend.push([
        holId,
        formatCellForSheet('holiday_date', item.holiday_date),
        sanitizeSheetCell(item.holiday_name),
        Number(item.holiday_date.slice(0, 4)),
        'TRUE',
        nowIso,
        nowIso
      ]);
    }
    if (toAppend.length > 0) {
      sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, 7).setValues(toAppend);
    }
    appendAuditLog(actor, 'BULK_SAVE_HOLIDAYS', 'Company_Holidays', 'BULK', 'Added=' + toAppend.length + ', Skipped=' + skipped);
    return { added: toAppend.length, skipped: skipped };
  });

  return buildJsonOutput(true, 'OK',
    'นำเข้าวันหยุดสำเร็จ ' + summary.added + ' วัน' + (summary.skipped > 0 ? ' (ข้ามวันที่ซ้ำ ' + summary.skipped + ' วัน)' : ''),
    summary);
}

function handleSaveLeaveType(actor, payload) {
  requireAdminPrivilege(actor, 'saveLeaveType');
  var code = String((payload && payload.type_code) || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
  var nameTh = String((payload && payload.type_name_th) || '').trim();
  var quota = Number(payload && payload.default_quota_days);
  if (!code || !nameTh || isNaN(quota) || quota < 0 || quota > 365) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'กรุณาระบุรหัสประเภท ชื่อภาษาไทย และโควตา (0-365 วัน) ให้ถูกต้อง', null);
  }

  var nowIso = nowBangkokIso();
  var patch = {
    type_code: code,
    type_name_th: nameTh,
    default_quota_days: quota,
    require_doc_after_days: Math.max(0, Number(payload.require_doc_after_days || 0)),
    count_weekends: (payload.count_weekends === true || String(payload.count_weekends).toUpperCase() === 'TRUE') ? 'TRUE' : 'FALSE',
    is_active: (payload.is_active === false || String(payload.is_active).toUpperCase() === 'FALSE') ? 'FALSE' : 'TRUE',
    color_hex: String(payload.color_hex || '#3A36B6'),
    sort_order: Number(payload.sort_order || 10),
    updated_at: nowIso
  };

  withFastLock(function () {
    var updated = updateRecordByKey('Leave_Types', 'type_code', code, patch);
    if (!updated) appendRecord('Leave_Types', patch);
    appendAuditLog(actor, 'SAVE_LEAVE_TYPE', 'Leave_Types', code, nameTh + ' quota=' + quota);
  });

  return buildJsonOutput(true, 'OK', 'บันทึกประเภทการลาเรียบร้อยแล้ว', { type_code: code });
}

function handleSaveEmployee(actor, payload) {
  requireAdminPrivilege(actor, 'saveEmployee');
  var empId = normalizeEmpId(payload && payload.emp_id);
  var username = String((payload && payload.username) || '').trim();
  var fullName = String((payload && payload.full_name) || '').trim();
  var role = String((payload && payload.role) || 'EMPLOYEE').toUpperCase();
  var compCode = normalizeCompanyCodeServer(payload && payload.company_code);

  if (!empId || !username || !fullName) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'กรุณาระบุรหัสพนักงาน Username และชื่อ-นามสกุลให้ครบถ้วน', null);
  }
  if (['EMPLOYEE', 'MANAGER', 'GM', 'MD'].indexOf(role) === -1) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'บทบาทต้องเป็น EMPLOYEE, MANAGER, GM หรือ MD เท่านั้น', null);
  }

  var nowIso = nowBangkokIso();
  var isAdmin = (payload.is_admin === true || String(payload.is_admin).toUpperCase() === 'TRUE') ? 'TRUE' : 'FALSE';
  var status = String(payload.status || 'ACTIVE').toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
  var isDeleted = (payload.is_deleted === true || String(payload.is_deleted).toUpperCase() === 'TRUE') ? 'TRUE' : 'FALSE';
  var resetPassword = String(payload.reset_password || '').trim();

  var approverId = normalizeEmpId(payload.approver_emp_id);
  if (approverId && approverId === empId) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่สามารถกำหนดให้พนักงานเป็นผู้อนุมัติของตนเองได้', null);
  }

  withFastLock(function () {
    var patch = {
      username: username,
      full_name: fullName,
      company_code: compCode,
      department: String(payload.department || '').trim(),
      position: String(payload.position || '').trim(),
      role: role,
      is_admin: isAdmin,
      approver_emp_id: approverId,
      email: String(payload.email || '').trim(),
      status: status,
      is_deleted: isDeleted,
      updated_at: nowIso
    };
    if (resetPassword) patch.password_hash = hashPassword(resetPassword);

    var updated = updateRecordByKey('Employees', 'emp_id', empId, patch);
    if (!updated) {
      patch.emp_id = empId;
      patch.password_hash = hashPassword(resetPassword || empId);
      patch.signature_file_id = '';
      patch.signature_url = '';
      patch.created_at = nowIso;
      appendRecord('Employees', patch);
    }
    appendAuditLog(actor, 'SAVE_EMPLOYEE', 'Employees', empId, fullName + ' comp=' + compCode + ' role=' + role);
    appendSecurityLog('ROLE_CHANGE', maskActor(actor.empId), 'saveEmployee', 'OK', 'Target=' + maskActor(empId) + ' comp=' + compCode + ' role=' + role);
  });

  return buildJsonOutput(true, 'OK', 'บันทึกข้อมูลพนักงานเรียบร้อยแล้ว', { emp_id: empId, company_code: compCode });
}

function handleSaveUserSignature(actor, payload) {
  var dataUrl = String((payload && payload.signatureDataUrl) || '');
  if (dataUrl.indexOf('data:image/png;base64,') !== 0) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'รูปแบบไฟล์ลายเซ็นต้องเป็น PNG เท่านั้น', null);
  }
  var uploaded = uploadFileToDrive(
    DRIVE_FOLDERS.SIGNATURES, null, null,
    'profile_sig_' + actor.empId + '_' + Date.now() + '.png',
    'image/png', dataUrl
  );
  withFastLock(function () {
    updateRecordByKey('Employees', 'emp_id', actor.empId, {
      signature_file_id: uploaded.fileId,
      signature_url: uploaded.thumbUrl,
      updated_at: nowBangkokIso()
    });
  });
  return buildJsonOutput(true, 'OK', 'บันทึกลายเซ็นดิจิทัลประจำตัวเรียบร้อยแล้ว', {
    signature_url: uploaded.thumbUrl,
    signature_file_id: uploaded.fileId
  });
}

function handleArchiveA4Pdf(actor, payload) {
  var reqId = String((payload && payload.request_id) || 'TWP_LEAVE').replace(/[^A-Z0-9_-]/gi, '');
  var b64 = String((payload && payload.pdfBase64) || '');
  if (!b64) return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่พบข้อมูลไฟล์ PDF', null);
  var today = todayBangkokIso();
  var up = uploadFileToDrive(
    DRIVE_FOLDERS.A4_ARCHIVES, today.slice(0, 4), today.slice(5, 7),
    reqId + '_' + today + '.pdf', 'application/pdf', b64
  );
  appendAuditLog(actor, 'ARCHIVE_PDF', 'Leave_Requests', reqId, 'Archived A4 PDF to Drive');
  return buildJsonOutput(true, 'OK', 'จัดเก็บใบลา PDF ลง Google Drive เรียบร้อยแล้ว', up);
}

function handleAdminUnlockUser(actor, payload) {
  requireAdminPrivilege(actor, 'unlockUser');
  var username = String((payload && payload.username) || '').trim();
  if (!username) return buildJsonOutput(false, 'ERR_VALIDATION', 'กรุณาระบุชื่อพนักงานที่ต้องการปลดล็อก', null);
  return buildJsonOutput(true, 'OK', 'ปลดล็อกบัญชี ' + username + ' เรียบร้อยแล้ว', resetAuthLockout(username));
}

function handleSaveQuotaOverride(actor, payload) {
  requireAdminPrivilege(actor, 'saveQuotaOverride');
  var empId = normalizeEmpId(payload && payload.emp_id);
  var leaveYear = Number(payload && payload.leave_year);
  var typeCode = String((payload && payload.type_code) || '').trim().toUpperCase();
  var customQuota = (payload.custom_quota_days !== '' && payload.custom_quota_days !== null && payload.custom_quota_days !== undefined)
    ? Number(payload.custom_quota_days) : '';
  var carried = Number(payload.carried_over_days || 0);
  var note = String((payload && payload.note) || '').trim().slice(0, 200);

  if (!empId || !typeCode || isNaN(leaveYear) || leaveYear < 2020 || leaveYear > 2100) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'กรุณาระบุพนักงาน ปี และประเภทการลาให้ถูกต้อง', null);
  }
  if (customQuota !== '' && (isNaN(customQuota) || customQuota < 0 || customQuota > 365)) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'โควตาเฉพาะบุคคลต้องอยู่ระหว่าง 0–365 วัน', null);
  }
  if (isNaN(carried) || carried < -30 || carried > 100) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'วันลายกยอดไม่ถูกต้อง', null);
  }

  var nowIso = nowBangkokIso();
  withFastLock(function () {
    var ss = getMasterSpreadsheet();
    var sheet = ss.getSheetByName('Leave_Quota_Overrides');
    if (!sheet) throw new Error('ERR_SCHEMA_MISSING: ไม่พบแท็บ Leave_Quota_Overrides');
    var lastRow = sheet.getLastRow();
    var headers = SHEET_SCHEMAS.Leave_Quota_Overrides;
    var rowVals = [formatCellForSheet('emp_id', empId), leaveYear, typeCode, customQuota, carried, sanitizeSheetCell(note), nowIso];

    var foundRow = -1;
    if (lastRow >= 2) {
      var data = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
      for (var i = 0; i < data.length; i++) {
        if (normalizeEmpId(data[i][0]) === empId && Number(data[i][1]) === leaveYear && String(data[i][2]).toUpperCase() === typeCode) {
          foundRow = i + 2;
          break;
        }
      }
    }
    if (foundRow > 0) sheet.getRange(foundRow, 1, 1, rowVals.length).setValues([rowVals]);
    else sheet.getRange(lastRow + 1, 1, 1, rowVals.length).setValues([rowVals]);
    appendAuditLog(actor, 'SAVE_QUOTA_OVERRIDE', 'Leave_Quota_Overrides', empId + ':' + leaveYear + ':' + typeCode, 'custom=' + customQuota + ' carried=' + carried);
  });

  return buildJsonOutput(true, 'OK', 'บันทึกโควตาเฉพาะบุคคลเรียบร้อยแล้ว', { emp_id: empId, leave_year: leaveYear, type_code: typeCode });
}
