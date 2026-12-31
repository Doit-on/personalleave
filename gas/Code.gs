/**
 * ============================================================================
 * TWP & Pedoed Employee Leave System — Main CORS-Safe Gateway Router (Code.gs)
 * Deploy as: Execute as Me | Who has access: Anyone ([GAS-ACCESS-ANYONE])
 * ============================================================================
 */

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'pingHealth';
    if (action === 'pingHealth') return handlePingHealth();
    return buildJsonOutput(false, 'ERR_METHOD', 'กรุณาใช้คำขอแบบ POST สำหรับคำสั่งนี้', null);
  } catch (err) {
    return buildJsonOutput(false, 'ERR_SERVER', err.message || 'เกิดข้อผิดพลาดฝั่งเซิร์ฟเวอร์', null);
  }
}

function handlePingHealth() {
  var locked = isSystemLocked();
  var ss = getMasterSpreadsheet();
  var optionalAutoTabs = { Announcements: true, Announcement_User_State: true };
  var requiredTabs = Object.keys(SHEET_SCHEMAS);
  var missingTabs = [];
  for (var i = 0; i < requiredTabs.length; i++) {
    if (optionalAutoTabs[requiredTabs[i]]) continue;
    if (!ss.getSheetByName(requiredTabs[i])) missingTabs.push(requiredTabs[i]);
  }
  var pres = getPresenceStats();
  return buildJsonOutput(true, 'OK', locked ? 'ระบบอยู่ในโหมดล็อกฉุกเฉิน' : 'ระบบพร้อมทำงาน', {
    status: locked ? 'lockdown' : (missingTabs.length === 0 ? 'healthy' : 'needs_setup'),
    locked: locked,
    sheetReady: missingTabs.length === 0,
    missingTabs: missingTabs,
    onlineCount: pres.onlineCount,
    todayActiveCount: pres.todayActiveCount,
    entityId: TWP_CONFIG.ENTITY_ID,
    appVersion: TWP_CONFIG.APP_VERSION,
    releaseDate: TWP_CONFIG.RELEASE_DATE
  });
}

function doPost(e) {
  try {
    if (isSystemLocked()) {
      return buildJsonOutput(false, 'ERR_SYSTEM_LOCKDOWN',
        'ระบบปิดปรับปรุงความปลอดภัยชั่วคราว (Emergency Lockdown) กรุณาติดต่อผู้ดูแลระบบ', null);
    }

    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var req = JSON.parse(rawBody);
    var action = String((req && req.action) || '').trim();
    var token = String((req && req.token) || '').trim();
    var requestId = String((req && req.requestId) || '').trim();
    var payload = (req && req.payload) || {};

    if (!action) return buildJsonOutput(false, 'ERR_BAD_REQUEST', 'ไม่ระบุ action ที่ต้องการ', null);
    if (action === 'pingHealth') return handlePingHealth();

    if (action === 'login') {
      if (!checkRateLimit('LOGIN_' + normalizeUsername(payload.username || 'anon'), 15, 60)) {
        appendSecurityLog('RATE_LIMIT_HIT', maskActor(payload.username), 'login', 'THROTTLED', 'Excessive login calls');
        return buildJsonOutput(false, 'ERR_RATE_LIMIT', 'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่', null);
      }
      return handleLogin(payload);
    }

    var tokenPayload = verifySessionToken(token);
    if (!tokenPayload) {
      return buildJsonOutput(false, 'ERR_AUTH_EXPIRED', 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่อีกครั้ง', null);
    }

    var actor = resolveFreshActor(tokenPayload);
    if (!actor) {
      return buildJsonOutput(false, 'ERR_AUTH_INACTIVE', 'บัญชีผู้ใช้งานถูกระงับหรือไม่พบในระบบ', null);
    }

    // Server-side enforcement: block normal API actions until first-login password is changed
    if (tokenPayload.mustChangePassword === true && ['changePassword', 'logout', 'heartbeat'].indexOf(action) === -1) {
      return buildJsonOutput(false, 'ERR_PASSWORD_CHANGE_REQUIRED',
        'บัญชีนี้ยังใช้รหัสผ่านเริ่มต้น กรุณาตั้งรหัสผ่านส่วนตัวใหม่ก่อนเข้าใช้งานระบบ', null);
    }

    var isWriteAction = ['bootstrap', 'heartbeat', 'logout', 'getAuthorizedFile'].indexOf(action) === -1;
    if (isWriteAction && !checkRateLimit('WR_' + actor.empId, TWP_CONFIG.RATE_LIMIT_WRITE_PER_MIN, 60)) {
      appendSecurityLog('RATE_LIMIT_HIT', maskActor(actor.empId), action, 'THROTTLED', 'Exceeded write limit');
      sendAdminSecurityAlert('Rate Limit Spike', 'Actor: ' + maskActor(actor.empId) + ' action: ' + action);
      return buildJsonOutput(false, 'ERR_RATE_LIMIT', 'คุณทำรายการถี่เกินไป กรุณารอ 1 นาทีแล้วลองใหม่', null);
    }

    switch (action) {
      case 'logout': return handleLogout(actor, token);
      case 'heartbeat': return handleHeartbeat(actor);
      case 'bootstrap': return handleGetBootstrap(actor, payload);
      case 'changePassword': return handleChangePassword(actor, payload, token);
      case 'submitLeave': return handleSubmitLeave(actor, payload, requestId);
      case 'updateLeave': return handleUpdateLeave(actor, payload);
      case 'decideLeave': return handleDecisionLeave(actor, payload);
      case 'cancelLeave': return handleCancelOrSoftDeleteLeave(actor, payload);
      case 'saveSettings': return handleSaveSettings(actor, payload);
      case 'saveHoliday': return handleSaveHoliday(actor, payload);
      case 'saveHolidaysBulk': return handleSaveHolidaysBulk(actor, payload);
      case 'parseHolidayPhoto': return handleParseHolidayPhoto(actor, payload);
      case 'saveLeaveType': return handleSaveLeaveType(actor, payload);
      case 'saveEmployee': return handleSaveEmployee(actor, payload);
      case 'saveQuotaOverride': return handleSaveQuotaOverride(actor, payload);
      case 'getAuthorizedFile': return handleGetAuthorizedFile(actor, payload);
      case 'saveUserSignature': return handleSaveUserSignature(actor, payload);
      case 'archiveA4Pdf': return handleArchiveA4Pdf(actor, payload);
      case 'unlockUser': return handleAdminUnlockUser(actor, payload);
      case 'saveAnnouncement': return handleSaveAnnouncement(actor, payload);
      case 'resendAnnouncementEmail': return handleResendAnnouncementEmail(actor, payload);
      case 'deleteAnnouncement': return handleDeleteAnnouncement(actor, payload);
      case 'markAnnouncementState': return handleMarkAnnouncementState(actor, payload);
      default:
        return buildJsonOutput(false, 'ERR_UNKNOWN_ACTION', 'ไม่รู้จักคำสั่ง: ' + action, null);
    }
  } catch (err) {
    var msg = (err && err.message) ? String(err.message) : 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ';
    var codeMatch = /^(ERR_[A-Z0-9_]+):\s*(.*)$/.exec(msg);
    if (codeMatch) return buildJsonOutput(false, codeMatch[1], codeMatch[2], null);
    return buildJsonOutput(false, 'ERR_SERVER', msg, null);
  }
}
