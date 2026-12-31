/**
 * ============================================================================
 * TWP & Pedoed Leave System — Automated Email & Optional Webhook Notifications
 * 100% Free via GAS MailApp | Runs strictly OUTSIDE LockService ([GAS-LOCK-FAST])
 * Branded dynamically to TWP (Indigo) or Pedoed / TWPnex (Charcoal + Gold)
 * ============================================================================
 */

function isEmailNotifyEnabled(settings) {
  return String((settings && settings.notify_email_enabled) || 'TRUE').toUpperCase() === 'TRUE';
}

function getDurationLabelTh(record) {
  var mode = String(record.duration_mode || 'FULL').toUpperCase();
  if (mode === 'HALF_AM') return 'ครึ่งวันเช้า';
  if (mode === 'HALF_PM') return 'ครึ่งวันบ่าย';
  if (mode === 'HOURS') return 'รายชั่วโมง (' + record.hours_count + ' ชม.)';
  return 'เต็มวัน';
}

function buildEmailHtmlWrapper(companyCode, title, rowsHtml, publicUrl) {
  var comp = getCompanyDisplayServer(companyCode);
  var isPeedoo = comp.code === 'PEEDOO';
  var accentBg = isPeedoo ? '#1D1C19' : '#3A36B6';
  var accentFg = isPeedoo ? '#FFD200' : '#FFFFFF';
  var surfaceBg = isPeedoo ? '#FFFDF7' : '#F6F7FC';
  var borderCol = isPeedoo ? '#EFE7CE' : '#E0E3F3';

  var btnHtml = publicUrl
    ? '<p style="margin-top:16px;"><a href="' + publicUrl + '" style="display:inline-block;padding:10px 18px;background:' + accentBg + ';color:' + accentFg + ';text-decoration:none;border-radius:8px;font-weight:bold;">เปิดระบบแจ้งลาหยุดพนักงาน</a></p>'
    : '';
  return (
    '<div style="font-family:Sarabun,Tahoma,sans-serif;max-width:560px;margin:0 auto;padding:20px;background:' + surfaceBg + ';border:1px solid ' + borderCol + ';border-radius:12px;color:#1B1D3B;">' +
      '<div style="font-size:13px;color:#555;margin-bottom:4px;">' + comp.nameTh + ' (' + comp.nameEn + ')</div>' +
      '<h2 style="margin:0 0 12px 0;font-size:18px;color:' + (isPeedoo ? '#1D1C19' : '#3A36B6') + ';">' + title + '</h2>' +
      '<table style="width:100%;border-collapse:collapse;background:#FFFFFF;border:1px solid ' + borderCol + ';font-size:14px;">' +
        rowsHtml +
      '</table>' +
      btnHtml +
      '<p style="font-size:11px;color:#777;margin-top:16px;">อีเมลแจ้งเตือนอัตโนมัติจากระบบแจ้งลาหยุดพนักงาน (' + TWP_CONFIG.APP_VERSION + ')</p>' +
    '</div>'
  );
}

function makeInfoRow(label, value) {
  return '<tr><td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;font-weight:bold;width:36%;background:#F8F9FC;">' +
    label + '</td><td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">' + value + '</td></tr>';
}

function safeSendEmail(toList, subject, htmlBody) {
  try {
    var clean = (toList || []).map(function (e) { return String(e || '').trim(); })
      .filter(function (e, idx, arr) { return e && e.indexOf('@') > 0 && arr.indexOf(e) === idx; });
    if (clean.length === 0) return false;
    if (MailApp.getRemainingDailyQuota() <= 1) return false;
    MailApp.sendEmail({ to: clean.join(','), subject: subject, htmlBody: htmlBody });
    return true;
  } catch (err) {
    Logger.log('safeSendEmail error: ' + err.message);
    return false;
  }
}

function postOptionalWebhook(eventType, summaryText, record) {
  try {
    var webhookUrl = getScriptProp('NOTIFY_WEBHOOK_URL', '');
    if (!webhookUrl) return;
    UrlFetchApp.fetch(webhookUrl, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      payload: JSON.stringify({
        event: eventType,
        entityId: TWP_CONFIG.ENTITY_ID,
        company_code: normalizeCompanyCodeServer(record.company_code),
        text: summaryText,
        request_id: record.request_id,
        emp_name: record.emp_name,
        leave_type: record.leave_type_name,
        total_days: record.total_days,
        status: record.status
      })
    });
  } catch (err) {
    Logger.log('postOptionalWebhook error: ' + err.message);
  }
}

function resolveApproverEmails(record) {
  var employees = getAllRecords('Employees').filter(function (e) {
    return String(e.is_deleted).toUpperCase() !== 'TRUE' && String(e.status).toUpperCase() === 'ACTIVE';
  });
  var emails = [];
  var directApvId = resolveAssignedApproverId(record);

  // Priority 1: Direct assigned approver's email
  if (directApvId) {
    for (var d = 0; d < employees.length; d++) {
      if (normalizeEmpId(employees[d].emp_id) === directApvId && employees[d].email) {
        emails.push(employees[d].email);
        return emails;
      }
    }
  }

  // Priority 2: Automatic 4-tier role/department fallback
  var targetRole = String(record.target_approver_role || 'MANAGER').toUpperCase();
  var recDept = String(record.department || '').trim();
  if (targetRole === 'MANAGER') {
    for (var i = 0; i < employees.length; i++) {
      if (String(employees[i].role).toUpperCase() === 'MANAGER' &&
          String(employees[i].department || '').trim() === recDept && employees[i].email) {
        emails.push(employees[i].email);
      }
    }
    if (emails.length === 0) {
      var adminMail = getScriptProp('ADMIN_EMAIL', '');
      if (adminMail) emails.push(adminMail);
    }
    return emails;
  }

  for (var j = 0; j < employees.length; j++) {
    if (String(employees[j].role).toUpperCase() === targetRole && employees[j].email) {
      emails.push(employees[j].email);
    }
  }
  return emails;
}

function notifyOnLeaveSubmitted(record) {
  var settings = getAppSettingsMap();
  if (!isEmailNotifyEnabled(settings)) return;
  var recipients = resolveApproverEmails(record);
  var comp = getCompanyDisplayServer(record.company_code);
  var subject = '[แจ้งเตือนใบลาใหม่] ' + record.emp_name + ' — ' + record.leave_type_name + ' (' + record.total_days + ' วัน)';
  var rows =
    makeInfoRow('เลขที่ใบลา', record.request_id) +
    makeInfoRow('บริษัทสังกัด', comp.nameTh) +
    makeInfoRow('ผู้ขอลา', record.emp_name + ' (' + record.department + ')') +
    makeInfoRow('ประเภทการลา', record.leave_type_name + ' — ' + getDurationLabelTh(record)) +
    makeInfoRow('ช่วงวันที่', record.start_date + ' ถึง ' + record.end_date + ' (' + record.total_days + ' วัน)') +
    makeInfoRow('เหตุผล', record.reason || '-');

  safeSendEmail(recipients, subject, buildEmailHtmlWrapper(comp.code, 'มีคำขอลาหยุดใหม่รอการพิจารณา', rows, settings.webapp_public_url));
  postOptionalWebhook('LEAVE_SUBMITTED', subject, record);
}

function notifyOnLeaveDecision(record, nextStatus, approverName, note) {
  var settings = getAppSettingsMap();
  if (!isEmailNotifyEnabled(settings)) return;
  var employees = getAllRecords('Employees');
  var empEmail = '';
  for (var i = 0; i < employees.length; i++) {
    if (normalizeEmpId(employees[i].emp_id) === normalizeEmpId(record.emp_id)) {
      empEmail = String(employees[i].email || '').trim();
      break;
    }
  }
  var statusTh = nextStatus === 'APPROVED' ? 'อนุมัติแล้ว' : (nextStatus === 'REJECTED' ? 'ไม่อนุมัติ' : 'อนุมัติยกเลิกใบลาแล้ว');
  var subject = '[ผลการพิจารณาใบลา] ' + record.request_id + ' — ' + statusTh;
  var rows =
    makeInfoRow('เลขที่ใบลา', record.request_id) +
    makeInfoRow('ผลการพิจารณา', '<strong>' + statusTh + '</strong>') +
    makeInfoRow('ประเภทและวันที่', record.leave_type_name + ' (' + record.start_date + ' – ' + record.end_date + ' / ' + record.total_days + ' วัน)') +
    makeInfoRow('ผู้พิจารณา', approverName || '-') +
    makeInfoRow('ความเห็นผู้อนุมัติ', note || '-');

  safeSendEmail([empEmail], subject, buildEmailHtmlWrapper(record.company_code, 'แจ้งผลการพิจารณาใบลาหยุด', rows, settings.webapp_public_url));
  postOptionalWebhook('LEAVE_DECIDED', subject, record);
}

function notifyOnCancelRequested(record) {
  var settings = getAppSettingsMap();
  if (!isEmailNotifyEnabled(settings)) return;
  var recipients = resolveApproverEmails(record);
  var subject = '[ขอยกเลิกใบลา] ' + record.emp_name + ' (' + record.request_id + ')';
  var rows =
    makeInfoRow('เลขที่ใบลา', record.request_id) +
    makeInfoRow('ผู้ขอยกเลิก', record.emp_name + ' (' + record.department + ')') +
    makeInfoRow('รายการเดิม', record.leave_type_name + ' ' + record.start_date + ' – ' + record.end_date + ' (' + record.total_days + ' วัน)');

  safeSendEmail(recipients, subject, buildEmailHtmlWrapper(record.company_code, 'คำขอยกเลิกใบลาที่อนุมัติแล้ว', rows, settings.webapp_public_url));
  postOptionalWebhook('LEAVE_CANCEL_REQUESTED', subject, record);
}

function notifyOnMdLeaveNotice(record) {
  var settings = getAppSettingsMap();
  if (!isEmailNotifyEnabled(settings)) return;
  var employees = getAllRecords('Employees').filter(function (e) {
    return String(e.is_deleted).toUpperCase() !== 'TRUE' && String(e.status).toUpperCase() === 'ACTIVE';
  });
  var recipients = [];
  for (var i = 0; i < employees.length; i++) {
    var role = String(employees[i].role || '').toUpperCase();
    if ((role === 'MANAGER' || role === 'GM' || String(employees[i].is_admin).toUpperCase() === 'TRUE') && employees[i].email) {
      recipients.push(employees[i].email);
    }
  }
  var adminEmail = getScriptProp('ADMIN_EMAIL', '');
  if (adminEmail) recipients.push(adminEmail);

  var subject = '[แจ้งเพื่อทราบ — วันหยุดกรรมการผู้จัดการ] ' + record.emp_name + ' (' + record.start_date + ')';
  var rows =
    makeInfoRow('เลขที่เอกสาร', record.request_id) +
    makeInfoRow('ผู้แจ้งหยุด', record.emp_name + ' (กรรมการผู้จัดการ)') +
    makeInfoRow('ประเภทและช่วงเวลา', record.leave_type_name + ' — ' + getDurationLabelTh(record)) +
    makeInfoRow('ช่วงวันที่', record.start_date + ' ถึง ' + record.end_date + ' (' + record.total_days + ' วัน)') +
    makeInfoRow('สถานะ', '<strong>อนุมัติอัตโนมัติ (แจ้งเพื่อทราบ)</strong>') +
    makeInfoRow('เหตุผล/หมายเหตุ', record.reason || '-');

  safeSendEmail(recipients, subject, buildEmailHtmlWrapper(record.company_code, 'แจ้งเพื่อทราบ: กำหนดการหยุดงานกรรมการผู้จัดการ', rows, settings.webapp_public_url));
  postOptionalWebhook('MD_LEAVE_NOTICE', subject, record);
}

function escEmailHtml(val) {
  return String(val === null || val === undefined ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Sends a branded BCC email notification to target employees when Admin publishes an announcement.
 * Runs strictly OUTSIDE LockService ([GAS-LOCK-FAST]) using free GAS MailApp.
 */
function notifyOnAnnouncementPublished(annRecord) {
  var settings = getAppSettingsMap();
  var publicUrl = String(settings.webapp_public_url || '').trim() || 'https://doit-on.github.io/personalleave/';
  var employees = getAllRecords('Employees').filter(function (e) {
    return String(e.is_deleted).toUpperCase() !== 'TRUE' && String(e.status || 'ACTIVE').toUpperCase() === 'ACTIVE';
  });

  var targetCount = 0;
  var missingEmail = 0;
  var recipients = [];
  for (var i = 0; i < employees.length; i++) {
    var emp = employees[i];
    if (!isAnnouncementMatchingTarget(annRecord, emp.company_code, emp.department)) continue;
    targetCount++;
    var mail = String(emp.email || '').trim();
    if (mail && mail.indexOf('@') > 0) {
      if (recipients.indexOf(mail) === -1) recipients.push(mail);
    } else {
      missingEmail++;
    }
  }

  if (recipients.length === 0) {
    return { sent: 0, totalTargets: targetCount, missingEmail: missingEmail, reason: 'NO_EMAILS' };
  }

  var prio = String(annRecord.priority || 'INFO').toUpperCase();
  var prioTh = prio === 'URGENT' ? 'ประกาศด่วนมาก' : (prio === 'IMPORTANT' ? 'ประกาศสำคัญ' : 'ประกาศแจ้งเตือน');
  var tComp = String(annRecord.target_company || 'ALL').toUpperCase();
  var compLabel = tComp === 'TWP' ? 'บริษัท สำนักพิมพ์ไทยวัฒนาพานิช จำกัด' : (tComp === 'PEEDOO' ? 'บริษัท พีดูเอ็ด จำกัด (TWPnex)' : 'กลุ่มบริษัท ไทยวัฒนาพานิช & พีดูเอ็ด');
  var deptLabel = (!annRecord.target_dept || String(annRecord.target_dept).toUpperCase() === 'ALL') ? 'ทุกแผนก' : String(annRecord.target_dept);
  var bodyHtml = escEmailHtml(annRecord.body || '').replace(/\r?\n/g, '<br/>');

  var subject = '[' + prioTh + '] ' + String(annRecord.title || '').slice(0, 120);
  var rows =
    makeInfoRow('ระดับประกาศ', '<strong>' + prioTh + '</strong>') +
    makeInfoRow('กลุ่มเป้าหมาย', escEmailHtml(compLabel) + ' (' + escEmailHtml(deptLabel) + ')') +
    makeInfoRow('หัวข้อ', '<strong>' + escEmailHtml(annRecord.title || '') + '</strong>') +
    makeInfoRow('รายละเอียด', bodyHtml) +
    makeInfoRow('ประกาศโดย', escEmailHtml(annRecord.created_by || 'ผู้ดูแลระบบ')) +
    makeInfoRow('วันที่ประกาศ', escEmailHtml(String(annRecord.created_at || todayBangkokIso()).slice(0, 10)));

  var brandCode = tComp === 'PEEDOO' ? 'PEEDOO' : 'TWP';
  var htmlBody = buildEmailHtmlWrapper(brandCode, prioTh + ' — กรุณาเข้าสู่ระบบเพื่อตรวจสอบและกดรับทราบ', rows, publicUrl);
  var primaryTo = getScriptProp('ADMIN_EMAIL', '') || Session.getEffectiveUser().getEmail() || recipients[0];

  var sentCount = 0;
  try {
    for (var start = 0; start < recipients.length; start += 45) {
      if (MailApp.getRemainingDailyQuota() <= 0) break;
      var chunk = recipients.slice(start, start + 45);
      MailApp.sendEmail({
        to: primaryTo,
        bcc: chunk.join(','),
        subject: subject,
        htmlBody: htmlBody
      });
      sentCount += chunk.length;
    }
  } catch (err) {
    Logger.log('notifyOnAnnouncementPublished error: ' + err.message);
    return { sent: sentCount, totalTargets: targetCount, missingEmail: missingEmail, reason: err.message };
  }

  return { sent: sentCount, totalTargets: targetCount, missingEmail: missingEmail, reason: 'OK' };
}
