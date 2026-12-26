/**
 * ============================================================================
 * TWP & Pedoed Employee Leave System — 3-Step Cyber Security Shield
 * Implements [SEC-API-SHIELD] & [SEC-ALERT-RECOVER]
 * ============================================================================
 */

function isSystemLocked() {
  return getScriptProp('SYSTEM_LOCKDOWN', 'false') === 'true';
}

function activateEmergencyLockdown(reason) {
  var props = PropertiesService.getScriptProperties();
  props.setProperty('SYSTEM_LOCKDOWN', 'true');
  props.setProperty('SESSION_SECRET', Utilities.getUuid() + '-' + Utilities.getUuid());
  var msg = 'Emergency lockdown activated: ' + String(reason || 'manual');
  appendSecurityLog('SYSTEM_LOCKDOWN', 'ADMIN', 'activateEmergencyLockdown', 'LOCKED', msg);
  sendAdminSecurityAlert('CRITICAL: TWP Leave System Lockdown Activated', msg);
  return { locked: true, timestamp: nowBangkokIso() };
}

function deactivateEmergencyLockdown() {
  PropertiesService.getScriptProperties().setProperty('SYSTEM_LOCKDOWN', 'false');
  appendSecurityLog('SYSTEM_LOCKDOWN', 'ADMIN', 'deactivateEmergencyLockdown', 'UNLOCKED', 'System re-opened');
  return { locked: false, timestamp: nowBangkokIso() };
}

function getSessionSecret() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('SESSION_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('SESSION_SECRET', secret);
  }
  return secret;
}

function sha256Hex(text) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8);
  return raw.map(function (b) {
    var val = b < 0 ? b + 256 : b;
    return (val < 16 ? '0' : '') + val.toString(16);
  }).join('');
}

function hmacSha256Hex(data, secret) {
  var raw = Utilities.computeHmacSha256Signature(String(data), String(secret), Utilities.Charset.UTF_8);
  return raw.map(function (b) {
    var val = b < 0 ? b + 256 : b;
    return (val < 16 ? '0' : '') + val.toString(16);
  }).join('');
}

function hashPassword(plainPassword) {
  var salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  var digest = sha256Hex(salt + ':' + String(plainPassword));
  return 'SHA256:' + salt + ':' + digest;
}

function verifyPasswordHash(plainPassword, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  var parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'SHA256') return false;
  var expected = sha256Hex(parts[1] + ':' + String(plainPassword));
  return constantTimeEquals(expected, parts[2]);
}

function constantTimeEquals(a, b) {
  var s1 = String(a || '');
  var s2 = String(b || '');
  if (s1.length !== s2.length) return false;
  var diff = 0;
  for (var i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function signSessionToken(actorObj) {
  var nowSec = Math.floor(Date.now() / 1000);
  var jti = Utilities.getUuid();
  var payload = {
    jti: jti,
    empId: String(actorObj.emp_id),
    username: String(actorObj.username),
    role: String(actorObj.role || 'EMPLOYEE'),
    companyCode: normalizeCompanyCodeServer(actorObj.company_code),
    isAdmin: actorObj.is_admin === true || String(actorObj.is_admin).toUpperCase() === 'TRUE',
    mustChangePassword: actorObj.must_change_password === true,
    entityId: TWP_CONFIG.ENTITY_ID,
    iat: nowSec,
    exp: nowSec + TWP_CONFIG.SESSION_TTL_SEC
  };
  var encoded = Utilities.base64EncodeWebSafe(JSON.stringify(payload));
  var sig = hmacSha256Hex(encoded, getSessionSecret());
  CacheService.getScriptCache().put('SES_' + jti, payload.empId, Math.min(TWP_CONFIG.SESSION_TTL_SEC, 21600));
  return encoded + '.' + sig;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || token.indexOf('.') === -1) return null;
  var parts = token.split('.');
  if (parts.length !== 2) return null;
  var expectedSig = hmacSha256Hex(parts[0], getSessionSecret());
  if (!constantTimeEquals(parts[1], expectedSig)) return null;

  var decodedStr = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString('UTF-8');
  var payload = JSON.parse(decodedStr);
  var nowSec = Math.floor(Date.now() / 1000);
  if (!payload || !payload.jti || !payload.exp || payload.exp < nowSec) return null;
  if (payload.entityId !== TWP_CONFIG.ENTITY_ID) return null;
  if (CacheService.getScriptCache().get('REV_' + payload.jti)) return null;
  return payload;
}

function revokeSessionToken(token) {
  var payload = verifySessionToken(token);
  if (!payload) return;
  var cache = CacheService.getScriptCache();
  cache.remove('SES_' + payload.jti);
  cache.put('REV_' + payload.jti, '1', 21600);
}

function checkRateLimit(bucketKey, maxHits, windowSec) {
  var cache = CacheService.getScriptCache();
  var key = 'RL_' + sha256Hex(bucketKey).slice(0, 24);
  var hits = Number(cache.get(key) || '0') + 1;
  cache.put(key, String(hits), windowSec || 60);
  return hits <= maxHits;
}

function sanitizeSheetCell(value) {
  if (typeof value !== 'string') return value;
  var cleaned = value.replace(/\r/g, '');
  return /^[=+\-@\t]/.test(cleaned) ? "'" + cleaned : cleaned;
}

function validateUploadFile(fileName, mimeType, base64Data) {
  var safeName = String(fileName || 'file').replace(/[^a-zA-Z0-9._ก-๙-]/g, '_');
  var dotIdx = safeName.lastIndexOf('.');
  var ext = dotIdx >= 0 ? safeName.slice(dotIdx + 1).toLowerCase() : '';
  if (TWP_CONFIG.BLOCKED_EXTENSIONS.indexOf(ext) !== -1) {
    throw new Error('ERR_UPLOAD_BLOCKED: ชนิดไฟล์ไม่อนุญาตเพื่อความปลอดภัย');
  }
  if (TWP_CONFIG.ALLOWED_EXTENSIONS.indexOf(ext) === -1) {
    throw new Error('ERR_UPLOAD_TYPE: รองรับเฉพาะไฟล์ JPG, PNG, WEBP และ PDF เท่านั้น');
  }
  var cleanMime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  if (TWP_CONFIG.ALLOWED_MIMES.indexOf(cleanMime) === -1) {
    throw new Error('ERR_UPLOAD_MIME: ชนิด MIME ของไฟล์ไม่ถูกต้อง');
  }
  var cleanB64 = String(base64Data || '').replace(/^data:[^;]+;base64,/, '');
  var estBytes = Math.floor(cleanB64.length * 0.75);
  if (estBytes <= 0 || estBytes > TWP_CONFIG.MAX_UPLOAD_BYTES) {
    throw new Error('ERR_UPLOAD_SIZE: ขนาดไฟล์ต้องไม่เกิน 5 MB');
  }
  return { safeName: safeName, ext: ext, mimeType: cleanMime, cleanB64: cleanB64 };
}

function maskActor(text) {
  var str = String(text || 'anonymous').trim();
  if (str.length <= 2) return '***';
  return str.slice(0, 2) + '***' + str.slice(-1);
}

function appendSecurityLog(eventType, actorMasked, action, status, detail) {
  try {
    var ss = getMasterSpreadsheet();
    var sheet = ss.getSheetByName('Security_Audit_Log');
    if (!sheet) return;
    sheet.appendRow([
      nowBangkokIso(),
      sanitizeSheetCell(String(eventType || 'INFO')),
      sanitizeSheetCell(String(actorMasked || 'SYSTEM')),
      TWP_CONFIG.ENTITY_ID,
      sanitizeSheetCell(String(action || '')),
      sanitizeSheetCell(String(status || '')),
      sanitizeSheetCell(String(detail || '').slice(0, 300))
    ]);
  } catch (err) {
    Logger.log('appendSecurityLog error: ' + err.message);
  }
}

function sendAdminSecurityAlert(subject, body) {
  try {
    var adminEmail = getScriptProp('ADMIN_EMAIL', '');
    if (!adminEmail) return;
    var cache = CacheService.getScriptCache();
    var throttleKey = 'ALRT_' + sha256Hex(subject).slice(0, 16);
    if (cache.get(throttleKey)) return;
    cache.put(throttleKey, '1', 300);
    MailApp.sendEmail({
      to: adminEmail,
      subject: '[TWP Security Alert] ' + subject,
      body: body + '\n\nTimestamp: ' + nowBangkokIso() + '\nEntity: ' + TWP_CONFIG.ENTITY_ID
    });
  } catch (err) {
    Logger.log('sendAdminSecurityAlert error: ' + err.message);
  }
}
