/**
 * ============================================================================
 * TWP & Pedoed Leave System — Zero-Trust Authorized Drive File Proxy
 * Keeps Google Drive folders 100% Restricted ([SEC-API-SHIELD])
 * ============================================================================
 */

function extractDriveFileId(rawInput) {
  var str = String(rawInput || '').trim();
  if (!str) return '';
  if (/^[a-zA-Z0-9_-]{20,}$/.test(str)) return str;
  var m1 = /\/d\/([a-zA-Z0-9_-]{20,})/.exec(str);
  if (m1) return m1[1];
  var m2 = /[?&]id=([a-zA-Z0-9_-]{20,})/.exec(str);
  if (m2) return m2[1];
  return '';
}

function checkFileReadAuthorization(actor, fileId) {
  var allowCross = canViewAllCompanies(actor);
  var actorComp = normalizeCompanyCodeServer(actor.companyCode);

  var employees = getAllRecords('Employees');
  for (var i = 0; i < employees.length; i++) {
    var emp = employees[i];
    var sigId = String(emp.signature_file_id || '').trim() || extractDriveFileId(emp.signature_url);
    if (sigId && sigId === fileId) {
      var sameCompEmp = normalizeCompanyCodeServer(emp.company_code) === actorComp;
      if (allowCross || normalizeEmpId(emp.emp_id) === actor.empId || (actor.role === 'MANAGER' && sameCompEmp)) {
        return { allowed: true, kind: 'SIGNATURE' };
      }
      return { allowed: false, reason: 'Signature belongs to another employee/company' };
    }
  }

  var requests = getAllRecords('Leave_Requests');
  for (var r = 0; r < requests.length; r++) {
    var req = requests[r];
    if (String(req.is_deleted).toUpperCase() === 'TRUE') continue;
    var isOwner = normalizeEmpId(req.emp_id) === actor.empId;
    var isMgrSameComp = actor.role === 'MANAGER' && (
      normalizeCompanyCodeServer(req.company_code) === actorComp ||
      normalizeEmpId(req.approver_emp_id) === actor.empId
    );
    var canReadReq = allowCross || isOwner || isMgrSameComp;

    var attId = String(req.attachment_file_id || '').trim() || extractDriveFileId(req.attachment_url);
    if (attId && attId === fileId) {
      if (canReadReq) return { allowed: true, kind: 'ATTACHMENT' };
      return { allowed: false, reason: 'Medical attachment is private (PDPA)' };
    }

    var reqSigId = extractDriveFileId(req.requester_sig_url);
    var apvSigId = extractDriveFileId(req.approver_sig_url);
    if ((reqSigId && reqSigId === fileId) || (apvSigId && apvSigId === fileId)) {
      if (canReadReq) return { allowed: true, kind: 'SIGNATURE' };
      return { allowed: false, reason: 'Leave signature is private' };
    }
  }

  return { allowed: false, reason: 'File ID not registered in TWP Leave System' };
}

function handleGetAuthorizedFile(actor, payload) {
  var fileId = extractDriveFileId((payload && (payload.fileId || payload.url)) || '');
  if (!fileId) return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่พบรหัสไฟล์เอกสาร', null);

  var authz = checkFileReadAuthorization(actor, fileId);
  if (!authz.allowed) {
    appendSecurityLog('UNAUTHORIZED_ACCESS', maskActor(actor.empId), 'getAuthorizedFile', 'DENIED',
      'FileId=' + fileId.slice(0, 8) + '... (' + authz.reason + ')');
    return buildJsonOutput(false, 'ERR_FORBIDDEN', 'คุณไม่มีสิทธิ์เข้าถึงไฟล์เอกสารนี้', null);
  }

  var cache = CacheService.getScriptCache();
  var cacheKey = 'FPROXY_' + fileId;
  if (authz.kind === 'SIGNATURE') {
    var cached = cache.get(cacheKey);
    if (cached) return buildJsonOutput(true, 'OK', 'โหลดลายเซ็นจากแคชสำเร็จ', JSON.parse(cached));
  }

  var file = DriveApp.getFileById(fileId);
  var size = file.getSize();
  if (size > TWP_CONFIG.MAX_UPLOAD_BYTES) {
    return buildJsonOutput(false, 'ERR_FILE_TOO_LARGE', 'ไฟล์มีขนาดใหญ่เกิน 5 MB', null);
  }

  var blob = file.getBlob();
  var mime = blob.getContentType() || 'application/octet-stream';
  if (TWP_CONFIG.ALLOWED_MIMES.indexOf(mime.toLowerCase()) === -1) {
    return buildJsonOutput(false, 'ERR_FILE_TYPE', 'ชนิดไฟล์ไม่อยู่ในรายการที่อนุญาตให้แสดงผล', null);
  }

  var result = {
    fileId: fileId,
    fileName: file.getName(),
    mimeType: mime,
    sizeBytes: size,
    dataUrl: 'data:' + mime + ';base64,' + Utilities.base64Encode(blob.getBytes())
  };

  if (authz.kind === 'SIGNATURE' && result.dataUrl.length < 75000) {
    try { cache.put(cacheKey, JSON.stringify(result), 1800); } catch (e) { Logger.log('Sig cache skip: ' + e.message); }
  }

  return buildJsonOutput(true, 'OK', 'โหลดไฟล์สำเร็จ', result);
}
