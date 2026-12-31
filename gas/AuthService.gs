/**
 * ============================================================================
 * TWP & Pedoed Employee Leave System — Auth, Lockout & Live Presence Service
 * Implements [PASSCODE-SERVER-ONLY] & [GAS-PRESENCE-CACHE] (with company breakdown)
 * ============================================================================
 */

function normalizeEmpId(val) {
  return String(val === null || val === undefined ? '' : val).trim().replace(/^'/, '');
}

function normalizeUsername(val) {
  return String(val || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function stripThaiTitle(fullName) {
  return String(fullName || '').trim().replace(/^(นางสาว|นาง|นาย|ดร\.|ผศ\.|รศ\.|ศ\.)\s*/i, '').trim();
}

function toPublicUser(emp) {
  return {
    emp_id: normalizeEmpId(emp.emp_id),
    username: String(emp.username || '').trim(),
    full_name: String(emp.full_name || '').trim(),
    company_code: normalizeCompanyCodeServer(emp.company_code),
    department: String(emp.department || '').trim(),
    position: String(emp.position || '').trim(),
    role: String(emp.role || 'EMPLOYEE').toUpperCase(),
    is_admin: String(emp.is_admin).toUpperCase() === 'TRUE' || emp.is_admin === true,
    approver_emp_id: normalizeEmpId(emp.approver_emp_id),
    email: String(emp.email || '').trim(),
    signature_url: String(emp.signature_url || '').trim(),
    status: String(emp.status || 'ACTIVE').toUpperCase()
  };
}

function handleLogin(payload) {
  var loginMode = String((payload && payload.loginMode) || 'STAFF').toUpperCase();
  var usernameInput = String((payload && payload.username) || '').trim();
  var passwordInput = String((payload && payload.password) || '').trim();

  if (loginMode === 'ADMIN' || normalizeUsername(usernameInput) === 'admin') {
    return handleAdminPasscodeLogin(passwordInput);
  }

  if (!usernameInput || !passwordInput) {
    return buildJsonOutput(false, 'ERR_AUTH_REQUIRED', 'กรุณากรอกชื่อพนักงานและรหัสพนักงานให้ครบถ้วน', null);
  }

  var normUser = normalizeUsername(stripThaiTitle(usernameInput));
  var cache = CacheService.getScriptCache();
  var lockKey = 'LOCK_' + sha256Hex(normUser).slice(0, 20);
  var failKey = 'FAIL_' + sha256Hex(normUser).slice(0, 20);

  if (cache.get(lockKey)) {
    appendSecurityLog('LOGIN_FAIL', maskActor(usernameInput), 'login', 'LOCKED', 'Attempt during lockout window');
    return buildJsonOutput(false, 'ERR_AUTH_LOCKED', 'บัญชีนี้ถูกล็อกชั่วคราว 15 นาที เนื่องจากกรอกรหัสผิดเกินกำหนด กรุณาติดต่อผู้ดูแลระบบเพื่อปลดล็อก', null);
  }

  var employees = getAllRecords('Employees');
  var matched = null;
  for (var i = 0; i < employees.length; i++) {
    var row = employees[i];
    if (String(row.is_deleted).toUpperCase() === 'TRUE') continue;
    var rowUser = normalizeUsername(row.username);
    var rowStrippedFull = normalizeUsername(stripThaiTitle(row.full_name));
    var rowFirst = rowStrippedFull.split(' ')[0];
    if (rowUser === normUser || rowFirst === normUser || rowStrippedFull === normUser) {
      matched = row;
      break;
    }
  }

  if (!matched || String(matched.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
    recordLoginFailure(cache, failKey, lockKey, usernameInput, 'User not found or inactive');
    return buildJsonOutput(false, 'ERR_AUTH_INVALID', 'ชื่อพนักงานหรือรหัสพนักงานไม่ถูกต้อง กรุณาตรวจสอบและลองใหม่อีกครั้ง', null);
  }

  var storedHash = String(matched.password_hash || '').trim();
  var empCode = normalizeEmpId(matched.emp_id);
  var verified = false;
  var shouldUpgradeHash = false;

  if (storedHash.indexOf('SHA256:') === 0) {
    verified = verifyPasswordHash(passwordInput, storedHash);
  } else if (storedHash === '' && passwordInput === empCode) {
    verified = true;
    shouldUpgradeHash = true;
  }

  if (!verified) {
    var remaining = recordLoginFailure(cache, failKey, lockKey, usernameInput, 'Invalid credentials');
    var msg = remaining > 0
      ? 'ชื่อพนักงานหรือรหัสพนักงานไม่ถูกต้อง (เหลือโอกาสลองอีก ' + remaining + ' ครั้ง)'
      : 'กรอกรหัสผิดครบ 5 ครั้ง บัญชีถูกล็อกชั่วคราว 15 นาที กรุณาติดต่อผู้ดูแลระบบ';
    return buildJsonOutput(false, remaining > 0 ? 'ERR_AUTH_INVALID' : 'ERR_AUTH_LOCKED', msg, { remainingAttempts: remaining });
  }

  cache.remove(failKey);
  cache.remove(lockKey);

  if (shouldUpgradeHash) {
    withFastLock(function () {
      updateRecordByKey('Employees', 'emp_id', matched.emp_id, {
        password_hash: hashPassword(passwordInput),
        updated_at: nowBangkokIso()
      });
    });
  }

  var publicUser = toPublicUser(matched);
  publicUser.must_change_password = (passwordInput === empCode);
  var token = signSessionToken(publicUser);
  registerPresence(publicUser.emp_id, publicUser.company_code);
  var pres = scopePresenceForActor(getPresenceStats(), { role: publicUser.role, isAdmin: publicUser.is_admin, companyCode: publicUser.company_code });
  appendSecurityLog('LOGIN_OK', maskActor(publicUser.emp_id), 'login', 'SUCCESS',
    'Role=' + publicUser.role + ' Comp=' + publicUser.company_code + (publicUser.must_change_password ? ' FORCE_PW' : ''));

  return buildJsonOutput(true, 'OK',
    publicUser.must_change_password ? 'เข้าสู่ระบบครั้งแรก กรุณาตั้งรหัสผ่านส่วนตัวใหม่ก่อนใช้งาน' : 'เข้าสู่ระบบสำเร็จ', {
    token: token,
    user: publicUser,
    mustChangePassword: publicUser.must_change_password,
    onlineCount: pres.onlineCount,
    presence: pres
  });
}

function handleAdminPasscodeLogin(passwordInput) {
  if (!passwordInput) {
    return buildJsonOutput(false, 'ERR_AUTH_REQUIRED', 'กรุณากรอกรหัสผ่านผู้ดูแลระบบ', null);
  }
  var cache = CacheService.getScriptCache();
  var lockKey = 'LOCK_' + sha256Hex('admin').slice(0, 20);
  var failKey = 'FAIL_' + sha256Hex('admin').slice(0, 20);
  if (cache.get(lockKey)) {
    appendSecurityLog('LOGIN_FAIL', 'ADMIN', 'adminLogin', 'LOCKED', 'Admin attempt during lockout window');
    return buildJsonOutput(false, 'ERR_AUTH_LOCKED', 'บัญชีผู้ดูแลระบบถูกล็อกชั่วคราว 15 นาที กรุณารัน resetAuthLockout("admin") ใน Apps Script', null);
  }

  var props = PropertiesService.getScriptProperties();
  var storedHash = props.getProperty('ADMIN_PASSCODE_HASH') || '';
  var plainProp = props.getProperty('ADMIN_PASSCODE') || '';

  if (!storedHash && !plainProp) {
    return buildJsonOutput(false, 'ERR_ADMIN_NOT_CONFIGURED',
      'ยังไม่ได้ตั้งค่า ADMIN_PASSCODE ใน Script Properties ของ Google Apps Script กรุณาตั้งค่าก่อนเข้าสู่ระบบ', null);
  }

  var verified = false;
  if (storedHash.indexOf('SHA256:') === 0) {
    verified = verifyPasswordHash(passwordInput, storedHash);
  } else if (plainProp && constantTimeEquals(passwordInput, String(plainProp).trim())) {
    verified = true;
    props.setProperty('ADMIN_PASSCODE_HASH', hashPassword(passwordInput));
    props.deleteProperty('ADMIN_PASSCODE');
  }

  if (!verified) {
    var remaining = recordLoginFailure(cache, failKey, lockKey, 'admin', 'Invalid admin passcode');
    var msg = remaining > 0
      ? 'รหัสผ่านผู้ดูแลระบบไม่ถูกต้อง (เหลือโอกาสลองอีก ' + remaining + ' ครั้ง)'
      : 'กรอกรหัสผู้ดูแลระบบผิดครบ 5 ครั้ง ระบบล็อกชั่วคราว 15 นาที';
    return buildJsonOutput(false, remaining > 0 ? 'ERR_AUTH_INVALID' : 'ERR_AUTH_LOCKED', msg, { remainingAttempts: remaining });
  }

  cache.remove(failKey);
  cache.remove(lockKey);

  var adminUser = {
    emp_id: 'ADMIN',
    username: 'admin',
    full_name: 'ผู้ดูแลระบบ (System Admin)',
    company_code: 'TWP',
    department: 'แผนกบริหาร (D01)',
    position: 'System Administrator',
    role: 'ADMIN',
    is_admin: true,
    approver_emp_id: '',
    email: getScriptProp('ADMIN_EMAIL', ''),
    signature_url: '',
    status: 'ACTIVE'
  };
  var token = signSessionToken(adminUser);
  registerPresence('ADMIN', 'TWP');
  var pres = getPresenceStats();
  appendSecurityLog('LOGIN_OK', 'ADMIN', 'adminLogin', 'SUCCESS', 'System Admin authenticated');

  return buildJsonOutput(true, 'OK', 'เข้าสู่ระบบผู้ดูแลระบบสำเร็จ', {
    token: token,
    user: adminUser,
    onlineCount: pres.onlineCount,
    presence: pres
  });
}

function recordLoginFailure(cache, failKey, lockKey, usernameInput, reason) {
  var fails = Number(cache.get(failKey) || '0') + 1;
  cache.put(failKey, String(fails), TWP_CONFIG.LOCKOUT_TTL_SEC);
  if (fails >= TWP_CONFIG.MAX_LOGIN_FAILS) {
    cache.put(lockKey, '1', TWP_CONFIG.LOCKOUT_TTL_SEC);
    appendSecurityLog('LOCKOUT_TRIGGERED', maskActor(usernameInput), 'login', 'LOCKED', reason + ' (5 fails)');
    sendAdminSecurityAlert('Brute-Force Lockout Triggered', 'User: ' + maskActor(usernameInput) + ' locked for 15 min.');
    return 0;
  }
  appendSecurityLog('LOGIN_FAIL', maskActor(usernameInput), 'login', 'DENIED', reason + ' (' + fails + '/5)');
  return TWP_CONFIG.MAX_LOGIN_FAILS - fails;
}

function canViewAllCompanies(actor) {
  return Boolean(actor && (actor.role === 'GM' || actor.role === 'MD' || actor.role === 'ADMIN' || actor.isAdmin === true));
}

function scopePresenceForActor(pres, actor) {
  if (canViewAllCompanies(actor)) return pres;
  var comp = normalizeCompanyCodeServer(actor && actor.companyCode);
  var compOnline = Math.max(Number((pres && pres.byCompany && pres.byCompany[comp]) || 0), 1);
  var byCompany = {};
  byCompany[comp] = compOnline;
  return {
    onlineCount: compOnline,
    todayActiveCount: Math.max(compOnline, Number((pres && pres.todayByCompany && pres.todayByCompany[comp]) || compOnline)),
    byCompany: byCompany,
    updatedAt: (pres && pres.updatedAt) || nowBangkokIso()
  };
}

function resetAuthLockout(username) {
  if (!username) username = 'admin';
  var normUser = normalizeUsername(stripThaiTitle(username));
  var cache = CacheService.getScriptCache();
  cache.remove('LOCK_' + sha256Hex(normUser).slice(0, 20));
  cache.remove('FAIL_' + sha256Hex(normUser).slice(0, 20));
  appendSecurityLog('LOCKOUT_RESET', maskActor(username), 'resetAuthLockout', 'OK', 'Unlocked by Admin');
  return { unlocked: true, username: username };
}

function handleLogout(actor, token) {
  revokeSessionToken(token);
  if (actor && actor.empId) clearPresence(actor.empId);
  return buildJsonOutput(true, 'OK', 'ออกจากระบบเรียบร้อยแล้ว', { loggedOut: true });
}

function handleChangePassword(actor, payload, currentToken) {
  var currentPw = String((payload && payload.currentPassword) || '').trim();
  var newPw = String((payload && payload.newPassword) || '').trim();
  if (!currentPw || newPw.length < 6) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร', null);
  }
  if (newPw === normalizeEmpId(actor.empId)) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสพนักงานเดิม กรุณาตั้งรหัสส่วนตัวอื่น', null);
  }
  var employees = getAllRecords('Employees');
  var target = null;
  for (var i = 0; i < employees.length; i++) {
    if (normalizeEmpId(employees[i].emp_id) === normalizeEmpId(actor.empId)) {
      target = employees[i];
      break;
    }
  }
  if (!target || !verifyPasswordHash(currentPw, String(target.password_hash || ''))) {
    return buildJsonOutput(false, 'ERR_AUTH_INVALID', 'รหัสผ่านเดิมไม่ถูกต้อง', null);
  }
  withFastLock(function () {
    updateRecordByKey('Employees', 'emp_id', target.emp_id, {
      password_hash: hashPassword(newPw),
      updated_at: nowBangkokIso()
    });
  });
  if (currentToken) revokeSessionToken(currentToken);
  var freshPublicUser = toPublicUser(target);
  freshPublicUser.must_change_password = false;
  var newToken = signSessionToken(freshPublicUser);
  appendSecurityLog('PASSWORD_CHANGE', maskActor(actor.empId), 'changePassword', 'OK', 'Personal password updated');
  return buildJsonOutput(true, 'OK', 'เปลี่ยนรหัสผ่านส่วนตัวเรียบร้อยแล้ว', {
    token: newToken,
    user: freshPublicUser
  });
}

/**
 * Live Active Presence & Daily Unique Users strictly in CacheService (zero Sheet polling).
 */
function registerPresence(empId, companyCode) {
  var cache = CacheService.getScriptCache();
  var cleanId = normalizeEmpId(empId);
  var comp = normalizeCompanyCodeServer(companyCode);

  cache.put('PRES_U_' + cleanId, comp, 180);
  var listStr = cache.get('PRESENCE_INDEX') || '';
  var ids = listStr ? listStr.split(',').filter(Boolean) : [];
  if (ids.indexOf(cleanId) === -1) {
    ids.push(cleanId);
    cache.put('PRESENCE_INDEX', ids.join(','), 3600);
  }

  // Track unique active users today per company & overall (Bangkok date, TTL 6h sliding)
  var todayKey = 'TODAY_U_' + todayBangkokIso();
  var todayStr = cache.get(todayKey) || '';
  var todayIds = todayStr ? todayStr.split(',').filter(Boolean) : [];
  if (todayIds.indexOf(cleanId) === -1) {
    todayIds.push(cleanId);
    cache.put(todayKey, todayIds.join(','), 21600);
  }
  var compTodayKey = 'TODAY_' + comp + '_' + todayBangkokIso();
  var compTodayStr = cache.get(compTodayKey) || '';
  var compTodayIds = compTodayStr ? compTodayStr.split(',').filter(Boolean) : [];
  if (compTodayIds.indexOf(cleanId) === -1) {
    compTodayIds.push(cleanId);
    cache.put(compTodayKey, compTodayIds.join(','), 21600);
  }
}

function clearPresence(empId) {
  CacheService.getScriptCache().remove('PRES_U_' + normalizeEmpId(empId));
}

function getPresenceStats() {
  var cache = CacheService.getScriptCache();
  var listStr = cache.get('PRESENCE_INDEX') || '';
  var ids = listStr ? listStr.split(',').filter(Boolean) : [];
  var active = [];
  var byComp = { TWP: 0, PEEDOO: 0 };

  for (var i = 0; i < ids.length; i++) {
    var comp = cache.get('PRES_U_' + ids[i]);
    if (comp) {
      active.push(ids[i]);
      if (comp === 'PEEDOO') byComp.PEEDOO++;
      else byComp.TWP++;
    }
  }
  cache.put('PRESENCE_INDEX', active.join(','), 3600);

  var todayKey = 'TODAY_U_' + todayBangkokIso();
  var todayStr = cache.get(todayKey) || '';
  var todayCount = todayStr ? todayStr.split(',').filter(Boolean).length : 0;
  var twpToday = (cache.get('TODAY_TWP_' + todayBangkokIso()) || '').split(',').filter(Boolean).length;
  var pdToday = (cache.get('TODAY_PEEDOO_' + todayBangkokIso()) || '').split(',').filter(Boolean).length;

  return {
    onlineCount: active.length,
    todayActiveCount: Math.max(todayCount, active.length),
    byCompany: byComp,
    todayByCompany: { TWP: Math.max(twpToday, byComp.TWP), PEEDOO: Math.max(pdToday, byComp.PEEDOO) },
    updatedAt: nowBangkokIso()
  };
}

function handleHeartbeat(actor) {
  registerPresence(actor.empId, actor.companyCode);
  var pres = scopePresenceForActor(getPresenceStats(), actor);
  return buildJsonOutput(true, 'OK', 'alive', {
    onlineCount: Math.max(pres.onlineCount, 1),
    presence: pres,
    serverTime: nowBangkokIso()
  });
}

function resolveFreshActor(tokenPayload) {
  if (tokenPayload && tokenPayload.empId === 'ADMIN' && tokenPayload.role === 'ADMIN' && tokenPayload.isAdmin === true) {
    return {
      empId: 'ADMIN',
      username: 'admin',
      fullName: 'ผู้ดูแลระบบ (System Admin)',
      companyCode: 'TWP',
      department: 'แผนกบริหาร (D01)',
      role: 'ADMIN',
      isAdmin: true,
      approverEmpId: '',
      email: getScriptProp('ADMIN_EMAIL', ''),
      signatureUrl: ''
    };
  }
  var employees = getAllRecords('Employees');
  for (var i = 0; i < employees.length; i++) {
    var row = employees[i];
    if (String(row.is_deleted).toUpperCase() === 'TRUE') continue;
    if (normalizeEmpId(row.emp_id) === normalizeEmpId(tokenPayload.empId)) {
      if (String(row.status || 'ACTIVE').toUpperCase() !== 'ACTIVE') return null;
      return {
        empId: normalizeEmpId(row.emp_id),
        username: String(row.username || '').trim(),
        fullName: String(row.full_name || '').trim(),
        companyCode: normalizeCompanyCodeServer(row.company_code),
        department: String(row.department || '').trim(),
        role: String(row.role || 'EMPLOYEE').toUpperCase(),
        isAdmin: String(row.is_admin).toUpperCase() === 'TRUE' || row.is_admin === true,
        approverEmpId: normalizeEmpId(row.approver_emp_id),
        email: String(row.email || '').trim(),
        signatureUrl: String(row.signature_url || '').trim()
      };
    }
  }
  return null;
}
