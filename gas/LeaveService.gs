/**
 * ============================================================================
 * TWP & Pedoed Employee Leave System — Leave Mutations & 1-Step Approval RBAC
 * Hierarchy: EMPLOYEE -> MANAGER/MD | MANAGER -> MD ONLY | MD -> Auto-Approved Notice
 * ============================================================================
 */

function findActiveRequestById(reqId) {
  var allReqs = getAllRecords('Leave_Requests');
  for (var i = 0; i < allReqs.length; i++) {
    if (String(allReqs[i].request_id) === reqId && String(allReqs[i].is_deleted).toUpperCase() !== 'TRUE') {
      return allReqs[i];
    }
  }
  return null;
}

/**
 * Resolves the authoritative direct approver emp_id for a request
 * (prefers current Employees.approver_emp_id so Admin reassignments apply immediately).
 */
function resolveAssignedApproverId(req) {
  var reqEmpId = normalizeEmpId(req && req.emp_id);
  var employees = getAllRecords('Employees');
  for (var i = 0; i < employees.length; i++) {
    if (String(employees[i].is_deleted).toUpperCase() === 'TRUE') continue;
    if (normalizeEmpId(employees[i].emp_id) === reqEmpId) {
      var liveApv = normalizeEmpId(employees[i].approver_emp_id);
      return (liveApv && liveApv !== reqEmpId) ? liveApv : '';
    }
  }
  var fallbackApv = normalizeEmpId(req && req.approver_emp_id);
  return (fallbackApv && fallbackApv !== reqEmpId) ? fallbackApv : '';
}

function handleSubmitLeave(actor, payload, requestId) {
  if (!payload || !payload.leave_type_code || !payload.start_date) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'กรุณาระบุประเภทการลาและวันที่ลาให้ครบถ้วน', null);
  }
  var leaveType = getLeaveTypeByCode(payload.leave_type_code);
  if (!leaveType || String(leaveType.is_active).toUpperCase() === 'FALSE') {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่พบประเภทการลาที่เลือก หรือปิดใช้งานแล้ว', null);
  }

  var settings = getAppSettingsMap();
  var holidaySet = getHolidayDateSet();
  var calc = calculateNetLeaveDaysServer(payload, settings, holidaySet, leaveType);

  var reqDocThreshold = Number(leaveType.require_doc_after_days || 0);
  var hasUpload = Boolean(payload.attachment && payload.attachment.base64Data);
  if (reqDocThreshold > 0 && calc.totalDays >= reqDocThreshold && !hasUpload) {
    return buildJsonOutput(false, 'ERR_MED_CERT_REQUIRED',
      'การ' + leaveType.type_name_th + 'ตั้งแต่ ' + reqDocThreshold + ' วันทำงานขึ้นไป จำเป็นต้องแนบใบรับรองแพทย์/เอกสารประกอบ', null);
  }

  var yearStr = String(payload.start_date).slice(0, 4);
  var monthStr = String(payload.start_date).slice(5, 7);
  var attachRes = { fileId: '', url: '' };
  if (hasUpload) {
    attachRes = uploadFileToDrive(
      DRIVE_FOLDERS.ATTACHMENTS, yearStr, monthStr,
      actor.empId + '_' + payload.attachment.fileName,
      payload.attachment.mimeType, payload.attachment.base64Data
    );
  }

  var sigUrl = actor.signatureUrl || '';
  if (payload.signatureDataUrl && String(payload.signatureDataUrl).indexOf('data:image/png;base64,') === 0) {
    var sigRes = uploadFileToDrive(
      DRIVE_FOLDERS.SIGNATURES, null, null,
      'sig_' + actor.empId + '_' + Date.now() + '.png',
      'image/png', payload.signatureDataUrl
    );
    sigUrl = sigRes.thumbUrl;
  }

  var isMdNotice = actor.role === 'MD';
  var targetApproverRole = 'MANAGER';
  if (actor.role === 'MANAGER') targetApproverRole = 'GM';
  else if (actor.role === 'GM' || actor.role === 'MD') targetApproverRole = 'MD';
  var nowIso = nowBangkokIso();
  var compCode = normalizeCompanyCodeServer(actor.companyCode);
  var prefix = compCode === 'PEEDOO' ? 'PD-LV-' : 'TWP-LV-';
  var newReqId = prefix + yearStr + '-' + String(Date.now()).slice(-6);

  var created = withFastLock(function () {
    if (!checkAndMarkIdempotency(requestId)) {
      throw new Error('ERR_DUPLICATE_REQUEST: คำขอนี้ถูกส่งเข้าระบบเรียบร้อยแล้ว');
    }
    var existing = getAllRecords('Leave_Requests');
    var overlapId = hasDateOverlap(actor.empId, payload.start_date, payload.end_date || payload.start_date, null, existing);
    if (overlapId) {
      throw new Error('ERR_OVERLAP: มีใบลาที่ซ้ำซ้อนในช่วงวันที่ดังกล่าวแล้ว (' + overlapId + ')');
    }
    var record = {
      request_id: newReqId,
      emp_id: actor.empId,
      emp_name: actor.fullName,
      emp_role: actor.role,
      department: actor.department,
      leave_type_code: String(leaveType.type_code).toUpperCase(),
      leave_type_name: String(leaveType.type_name_th),
      start_date: payload.start_date,
      end_date: payload.end_date || payload.start_date,
      duration_mode: String(payload.duration_mode || 'FULL').toUpperCase(),
      start_time: String(payload.start_time || ''),
      end_time: String(payload.end_time || ''),
      hours_count: calc.hoursCount,
      total_days: calc.totalDays,
      reason: String(payload.reason || '').trim().slice(0, 500),
      attachment_file_id: attachRes.fileId,
      attachment_url: attachRes.url,
      requester_sig_url: sigUrl,
      approver_sig_url: isMdNotice ? sigUrl : '',
      status: isMdNotice ? 'APPROVED' : 'PENDING',
      target_approver_role: targetApproverRole,
      approver_emp_id: isMdNotice ? actor.empId : ((actor.approverEmpId && actor.approverEmpId !== actor.empId) ? actor.approverEmpId : ''),
      approver_name: isMdNotice ? actor.fullName : '',
      approved_at: isMdNotice ? nowIso : '',
      approver_note: isMdNotice ? 'แจ้งหยุดเพื่อทราบโดยกรรมการผู้จัดการ (อนุมัติอัตโนมัติ)' : '',
      leave_year: Number(yearStr),
      is_deleted: 'FALSE',
      deleted_at: '',
      deleted_by: '',
      created_at: nowIso,
      updated_at: nowIso,
      company_code: compCode
    };
    appendRecord('Leave_Requests', record);
    appendAuditLog(actor, isMdNotice ? 'SUBMIT_MD_NOTICE' : 'SUBMIT_LEAVE', 'Leave_Requests', newReqId,
      '[' + compCode + '] ' + record.leave_type_name + ' ' + record.total_days + ' วัน (' + record.start_date + ' ถึง ' + record.end_date + ')');
    return record;
  });

  if (isMdNotice) notifyOnMdLeaveNotice(created);
  else notifyOnLeaveSubmitted(created);

  return buildJsonOutput(true, 'OK',
    isMdNotice
      ? 'บันทึกแจ้งวันหยุดกรรมการผู้จัดการ (อนุมัติอัตโนมัติและแจ้งผู้จัดการ/HR ทราบแล้ว) เลขที่ ' + created.request_id
      : 'ส่งใบลาเรียบร้อยแล้ว (เลขที่ ' + created.request_id + ')',
    { request: created });
}

function handleUpdateLeave(actor, payload) {
  var reqId = String((payload && payload.request_id) || '').trim();
  if (!reqId) return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่พบเลขที่ใบลา', null);

  var target = findActiveRequestById(reqId);
  if (!target) return buildJsonOutput(false, 'ERR_NOT_FOUND', 'ไม่พบข้อมูลใบลาที่ต้องการแก้ไข', null);

  var isOwner = normalizeEmpId(target.emp_id) === actor.empId;
  var canAdminEdit = actor.isAdmin || actor.role === 'ADMIN' || actor.role === 'MD' || actor.role === 'GM';
  if (!isOwner && !canAdminEdit) {
    appendSecurityLog('UNAUTHORIZED_ACCESS', maskActor(actor.empId), 'updateLeave', 'DENIED', 'Attempted edit ' + reqId);
    return buildJsonOutput(false, 'ERR_FORBIDDEN', 'คุณไม่มีสิทธิ์แก้ไขใบลารายการนี้', null);
  }
  if (isOwner && !canAdminEdit && String(target.status).toUpperCase() !== 'PENDING') {
    return buildJsonOutput(false, 'ERR_STATE_LOCKED', 'ไม่สามารถแก้ไขใบลาที่อนุมัติหรือดำเนินการแล้วได้ กรุณาใช้ปุ่มขอยกเลิกใบลาแทน', null);
  }

  var leaveType = getLeaveTypeByCode(payload.leave_type_code || target.leave_type_code);
  var settings = getAppSettingsMap();
  var holidaySet = getHolidayDateSet();
  var calc = calculateNetLeaveDaysServer(payload, settings, holidaySet, leaveType);

  var attachFileId = String(target.attachment_file_id || '');
  var attachUrl = String(target.attachment_url || '');
  if (payload.attachment && payload.attachment.base64Data) {
    var yearStr = String(payload.start_date).slice(0, 4);
    var monthStr = String(payload.start_date).slice(5, 7);
    var up = uploadFileToDrive(DRIVE_FOLDERS.ATTACHMENTS, yearStr, monthStr,
      normalizeEmpId(target.emp_id) + '_' + payload.attachment.fileName,
      payload.attachment.mimeType, payload.attachment.base64Data);
    attachFileId = up.fileId;
    attachUrl = up.url;
  }

  var reqDocThreshold = Number(leaveType.require_doc_after_days || 0);
  if (reqDocThreshold > 0 && calc.totalDays >= reqDocThreshold && !attachUrl) {
    return buildJsonOutput(false, 'ERR_MED_CERT_REQUIRED',
      'การ' + leaveType.type_name_th + 'ตั้งแต่ ' + reqDocThreshold + ' วันทำงานขึ้นไป ต้องแนบใบรับรองแพทย์', null);
  }

  var sigUrl = String(target.requester_sig_url || '');
  if (payload.signatureDataUrl && String(payload.signatureDataUrl).indexOf('data:image/png;base64,') === 0) {
    var sUp = uploadFileToDrive(DRIVE_FOLDERS.SIGNATURES, null, null,
      'sig_' + actor.empId + '_' + Date.now() + '.png', 'image/png', payload.signatureDataUrl);
    sigUrl = sUp.thumbUrl;
  }

  withFastLock(function () {
    var existing = getAllRecords('Leave_Requests');
    var overlapId = hasDateOverlap(target.emp_id, payload.start_date, payload.end_date || payload.start_date, reqId, existing);
    if (overlapId) throw new Error('ERR_OVERLAP: วันที่แก้ไขทับซ้อนกับใบลาเลขที่ ' + overlapId);

    updateRecordByKey('Leave_Requests', 'request_id', reqId, {
      leave_type_code: String(leaveType.type_code).toUpperCase(),
      leave_type_name: String(leaveType.type_name_th),
      start_date: payload.start_date,
      end_date: payload.end_date || payload.start_date,
      duration_mode: String(payload.duration_mode || 'FULL').toUpperCase(),
      start_time: String(payload.start_time || ''),
      end_time: String(payload.end_time || ''),
      hours_count: calc.hoursCount,
      total_days: calc.totalDays,
      reason: String(payload.reason || '').trim().slice(0, 500),
      attachment_file_id: attachFileId,
      attachment_url: attachUrl,
      requester_sig_url: sigUrl,
      leave_year: Number(String(payload.start_date).slice(0, 4)),
      updated_at: nowBangkokIso()
    });
    appendAuditLog(actor, 'UPDATE_LEAVE', 'Leave_Requests', reqId,
      'Updated to ' + payload.start_date + '..' + (payload.end_date || payload.start_date) + ' (' + calc.totalDays + ' วัน)');
  });

  return buildJsonOutput(true, 'OK', 'อัปเดตข้อมูลใบลาเรียบร้อยแล้ว', { request_id: reqId, total_days: calc.totalDays });
}

function handleDecisionLeave(actor, payload) {
  var reqId = String((payload && payload.request_id) || '').trim();
  var decision = String((payload && payload.decision) || '').toUpperCase();
  var note = String((payload && payload.approver_note) || '').trim().slice(0, 400);

  if (!reqId || ['APPROVE', 'REJECT', 'APPROVE_CANCEL'].indexOf(decision) === -1) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'คำสั่งอนุมัติไม่ถูกต้อง', null);
  }
  if (decision === 'REJECT' && !note) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'กรุณาระบุเหตุผลประกอบการไม่อนุมัติ', null);
  }

  var target = findActiveRequestById(reqId);
  if (!target) return buildJsonOutput(false, 'ERR_NOT_FOUND', 'ไม่พบใบลาที่ระบุ', null);

  var targetEmpRole = String(target.emp_role || 'EMPLOYEE').toUpperCase();
  var targetDept = String(target.department || '').trim();
  var actorDept = String(actor.department || '').trim();
  var isSelf = normalizeEmpId(target.emp_id) === actor.empId;
  var isAdminActor = actor.role === 'ADMIN' || actor.isAdmin === true;
  var assignedApproverId = resolveAssignedApproverId(target);
  var isAssignedApprover = Boolean(assignedApproverId && normalizeEmpId(actor.empId) === assignedApproverId);
  var permitted = false;
  var denyMsg = 'คุณไม่มีสิทธิ์อนุมัติใบลารายการนี้ (ไม่สามารถอนุมัติใบลาของตนเองได้)';

  if (assignedApproverId) {
    if (targetEmpRole === 'EMPLOYEE') {
      permitted = !isSelf && (isAssignedApprover || isAdminActor);
      if (!permitted) denyMsg = 'ใบลานี้ระบุผู้อนุมัติโดยตรงไว้แล้ว (อนุมัติได้เฉพาะผู้อนุมัติที่ระบุ หรือผู้ดูแลระบบ Admin เท่านั้น)';
    } else if (targetEmpRole === 'MANAGER' || targetEmpRole === 'GM') {
      permitted = !isSelf && isAssignedApprover;
      if (!permitted) denyMsg = 'ใบลานี้ระบุผู้อนุมัติโดยตรงไว้แล้ว (อนุมัติได้เฉพาะผู้อนุมัติตามสายงานที่ระบุไว้เท่านั้น)';
    } else if (targetEmpRole === 'MD') {
      permitted = actor.role === 'MD' || isAssignedApprover || isAdminActor;
    }
  } else if (targetEmpRole === 'EMPLOYEE') {
    var sameCompany = normalizeCompanyCodeServer(target.company_code) === normalizeCompanyCodeServer(actor.companyCode);
    var isSameDeptManager = (actor.role === 'MANAGER' && sameCompany && targetDept !== '' && actorDept === targetDept);
    permitted = !isSelf && (isSameDeptManager || isAdminActor);
    if (!permitted) {
      denyMsg = 'ใบลาของพนักงานอนุมัติได้เฉพาะผู้จัดการแผนกเดียวกันในบริษัทเดียวกัน (' + (targetDept || '-') + ') หรือผู้ดูแลระบบ (Admin) เท่านั้น';
    }
  } else if (targetEmpRole === 'MANAGER') {
    permitted = !isSelf && actor.role === 'GM';
    if (!permitted) denyMsg = 'ใบลาของผู้จัดการแผนกต้องได้รับการอนุมัติโดยผู้จัดการทั่วไป (GM) เท่านั้น';
  } else if (targetEmpRole === 'GM') {
    permitted = !isSelf && actor.role === 'MD';
    if (!permitted) denyMsg = 'ใบลาของผู้จัดการทั่วไป (GM) ต้องได้รับการอนุมัติโดยกรรมการผู้จัดการ (MD) เท่านั้น';
  } else if (targetEmpRole === 'MD') {
    permitted = actor.role === 'MD' || isAdminActor;
  }

  if (!permitted) {
    appendSecurityLog('UNAUTHORIZED_ACCESS', maskActor(actor.empId), 'decideLeave', 'DENIED',
      'Role=' + actor.role + ' tried ' + reqId + ' (targetRole=' + targetEmpRole + ', assigned=' + (assignedApproverId || 'AUTO') + ')');
    return buildJsonOutput(false, 'ERR_FORBIDDEN', denyMsg, null);
  }

  var approverSigUrl = actor.signatureUrl || '';
  if (payload.signatureDataUrl && String(payload.signatureDataUrl).indexOf('data:image/png;base64,') === 0) {
    var sigRes = uploadFileToDrive(DRIVE_FOLDERS.SIGNATURES, null, null,
      'apv_sig_' + actor.empId + '_' + Date.now() + '.png', 'image/png', payload.signatureDataUrl);
    approverSigUrl = sigRes.thumbUrl;
  }

  var nextStatus = decision === 'APPROVE' ? 'APPROVED' : (decision === 'REJECT' ? 'REJECTED' : 'CANCELLED');
  var nowIso = nowBangkokIso();

  withFastLock(function () {
    updateRecordByKey('Leave_Requests', 'request_id', reqId, {
      status: nextStatus,
      approver_emp_id: actor.empId,
      approver_name: actor.fullName,
      approved_at: nowIso,
      approver_note: note,
      approver_sig_url: approverSigUrl,
      updated_at: nowIso
    });
    appendAuditLog(actor, decision, 'Leave_Requests', reqId, 'Status -> ' + nextStatus + (note ? ' | ' + note : ''));
  });

  notifyOnLeaveDecision(target, nextStatus, actor.fullName, note);

  return buildJsonOutput(true, 'OK',
    nextStatus === 'APPROVED' ? 'อนุมัติใบลาเรียบร้อยแล้ว'
      : (nextStatus === 'REJECTED' ? 'บันทึกไม่อนุมัติเรียบร้อยแล้ว' : 'อนุมัติยกเลิกใบลาและคืนโควตาเรียบร้อยแล้ว'),
    { request_id: reqId, status: nextStatus });
}

function handleCancelOrSoftDeleteLeave(actor, payload) {
  var reqId = String((payload && payload.request_id) || '').trim();
  var mode = String((payload && payload.mode) || 'CANCEL').toUpperCase();
  if (!reqId) return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่พบเลขที่ใบลา', null);

  var target = findActiveRequestById(reqId);
  if (!target) return buildJsonOutput(false, 'ERR_NOT_FOUND', 'ไม่พบข้อมูลใบลา', null);

  var isOwner = normalizeEmpId(target.emp_id) === actor.empId;
  var nowIso = nowBangkokIso();

  if (mode === 'SOFT_DELETE') {
    var assignedId = resolveAssignedApproverId(target);
    var isAssigned = Boolean(assignedId && normalizeEmpId(actor.empId) === assignedId);
    var sameDeptMgr = !assignedId && actor.role === 'MANAGER' &&
      normalizeCompanyCodeServer(target.company_code) === normalizeCompanyCodeServer(actor.companyCode) &&
      String(actor.department || '').trim() === String(target.department || '').trim();
    if (!(actor.isAdmin || actor.role === 'ADMIN' || actor.role === 'MD' || actor.role === 'GM' || isAssigned || sameDeptMgr)) {
      return buildJsonOutput(false, 'ERR_FORBIDDEN', 'เฉพาะผู้อนุมัติที่ดูแล ผู้จัดการทั่วไป กรรมการผู้จัดการ หรือ Admin เท่านั้นที่ลบรายการได้', null);
    }
    withFastLock(function () {
      updateRecordByKey('Leave_Requests', 'request_id', reqId, {
        is_deleted: 'TRUE',
        deleted_at: nowIso,
        deleted_by: actor.empId + ' ' + actor.fullName,
        updated_at: nowIso
      });
      appendAuditLog(actor, 'SOFT_DELETE_LEAVE', 'Leave_Requests', reqId, 'Soft-deleted record');
    });
    return buildJsonOutput(true, 'OK', 'ย้ายรายการลงถังขยะ (Soft-Delete) เรียบร้อยแล้ว', { request_id: reqId });
  }

  if (!isOwner && !actor.isAdmin && actor.role !== 'MD') {
    return buildJsonOutput(false, 'ERR_FORBIDDEN', 'ไม่มีสิทธิ์ยกเลิกใบลาของผู้อื่น', null);
  }
  var curStatus = String(target.status || '').toUpperCase();
  var nextStatus = curStatus === 'APPROVED' ? 'CANCEL_REQUESTED' : 'CANCELLED';

  withFastLock(function () {
    updateRecordByKey('Leave_Requests', 'request_id', reqId, {
      status: nextStatus,
      updated_at: nowIso
    });
    appendAuditLog(actor, 'CANCEL_LEAVE', 'Leave_Requests', reqId, 'Status -> ' + nextStatus);
  });

  if (nextStatus === 'CANCEL_REQUESTED') notifyOnCancelRequested(target);

  return buildJsonOutput(true, 'OK',
    nextStatus === 'CANCEL_REQUESTED' ? 'ส่งคำขอยกเลิกใบลาให้ผู้อนุมัติเรียบร้อยแล้ว' : 'ยกเลิกใบลาเรียบร้อยแล้ว',
    { request_id: reqId, status: nextStatus });
}
