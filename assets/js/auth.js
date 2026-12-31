/**
 * ============================================================================
 * TWP & Pedoed Leave System — Auth Gate, PDPA Modal, Profile Signature & Dark Mode
 * Implements [PASSCODE-SERVER-ONLY] & [PDPA-UI-MINIMIZE]
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};
  var loginMode = 'STAFF'; // STAFF | ADMIN
  var idleTimerId = null;
  var lastActivityMs = Date.now();
  var IDLE_LIMIT_MS = 60 * 60 * 1000; // 60 minutes inactivity auto-logout

  /**
   * Enforces [GAS-CONFIG-ADMIN-ONLY]: never expose GAS URL input on Login Gate
   * unless explicitly invoked via ?setup=admin or endpoint is unconfigured.
   */
  function syncApiConfigVisibility() {
    var connBox = document.getElementById('apiConfigDetails');
    if (!connBox) return;
    var isSetupParam = /[?&]setup=admin(&|$)/i.test(window.location.search || '');
    var shouldShow = isSetupParam || !TWP.Api.getApiUrl();
    connBox.classList.toggle('hidden', !shouldShow);
    if (!shouldShow) connBox.open = false;
  }

  function touchActivity() { lastActivityMs = Date.now(); }

  function startIdleWatcher() {
    stopIdleWatcher();
    lastActivityMs = Date.now();
    ['click', 'keydown', 'touchstart', 'pointerdown'].forEach(function (ev) {
      window.addEventListener(ev, touchActivity, { passive: true });
    });
    idleTimerId = setInterval(function () {
      if (!TWP.Api.getToken()) { stopIdleWatcher(); return; }
      if (Date.now() - lastActivityMs >= IDLE_LIMIT_MS) {
        stopIdleWatcher();
        if (TWP.Api.hasPendingOrDirty()) {
          TWP.Api.openSyncReminderPopup('logout', executeLogout);
        } else {
          executeLogout();
          showLoginError('ออกจากระบบอัตโนมัติเนื่องจากไม่มีการใช้งานครบ 60 นาที (ความปลอดภัยเครื่องร่วม)');
        }
      }
    }, 60000);
  }

  function stopIdleWatcher() {
    if (idleTimerId) { clearInterval(idleTimerId); idleTimerId = null; }
    ['click', 'keydown', 'touchstart', 'pointerdown'].forEach(function (ev) {
      window.removeEventListener(ev, touchActivity);
    });
  }

  function setLoginMode(mode) {
    loginMode = mode === 'ADMIN' ? 'ADMIN' : 'STAFF';
    var isAdmin = loginMode === 'ADMIN';
    var tabStaff = document.getElementById('tabLoginStaff');
    var tabAdmin = document.getElementById('tabLoginAdmin');
    var userGrp = document.getElementById('loginUsernameGroup');
    var userInp = document.getElementById('loginUsername');
    var pwLbl = document.getElementById('loginPasswordLabel');
    var pwInp = document.getElementById('loginPassword');

    if (tabStaff && tabAdmin) {
      tabStaff.className = 'rounded-full text-xs font-bold ' + (!isAdmin ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : 'text-[var(--text)]');
      tabAdmin.className = 'rounded-full text-xs font-bold ' + (isAdmin ? 'bg-[var(--primary)] text-[var(--primary-fg)]' : 'text-[var(--text)]');
      tabStaff.setAttribute('aria-selected', String(!isAdmin));
      tabAdmin.setAttribute('aria-selected', String(isAdmin));
    }
    if (userGrp) userGrp.classList.toggle('hidden', isAdmin);
    if (userInp) userInp.required = !isAdmin;
    if (pwLbl) pwLbl.textContent = isAdmin ? 'รหัสผ่านผู้ดูแลระบบ (Admin Passcode)' : 'รหัสพนักงาน (Password)';
    if (pwInp) {
      pwInp.placeholder = isAdmin ? 'กรอกรหัสผ่านผู้ดูแลระบบ' : 'กรอกรหัสพนักงาน 5 หลัก';
      pwInp.value = '';
    }
    showLoginError('');
    syncApiConfigVisibility();
  }

  function getStoredUser() {
    try {
      var raw = sessionStorage.getItem(TWP.CONFIG.STORAGE_KEYS.SESSION_USER);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function setStoredUser(user) {
    if (user) sessionStorage.setItem(TWP.CONFIG.STORAGE_KEYS.SESSION_USER, JSON.stringify(user));
    else sessionStorage.removeItem(TWP.CONFIG.STORAGE_KEYS.SESSION_USER);
  }

  /**
   * Standard 4-Point Thai PDPA Modal ([PDPA-UI-MINIMIZE]).
   */
  function openPdpaModal() {
    var compCode = document.documentElement.getAttribute('data-company') || 'TWP';
    var compMeta = TWP.getCompanyMeta(compCode);
    var html =
      '<div class="space-y-3 text-sm leading-relaxed">' +
        '<div class="p-3 rounded-xl pill-sage font-semibold">' +
          TWP.escHtml(compMeta.nameTh) + ' (' + TWP.escHtml(compMeta.nameEn) + ') ให้ความสำคัญกับการคุ้มครองข้อมูลส่วนบุคคลและข้อมูลสุขภาพของพนักงานตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562' +
        '</div>' +
        '<ol class="list-decimal pl-5 space-y-2">' +
          '<li><strong>ข้อมูลที่จัดเก็บ:</strong> จัดเก็บเฉพาะข้อมูลเท่าที่จำเป็นต่อการยื่นและอนุมัติใบลา ได้แก่ ชื่อ-นามสกุล รหัสพนักงาน บริษัทสังกัด แผนก ประวัติวันลา ใบรับรองแพทย์ (กรณีลาป่วยตามเกณฑ์) และลายเซ็นดิจิทัล</li>' +
          '<li><strong>วัตถุประสงค์:</strong> ใช้เพื่อการบริหารจัดการวันลา การคำนวณโควตา และการออกเอกสารทางการภายในกลุ่มบริษัทเท่านั้น ไม่จำหน่ายหรือเผยแพร่ต่อบุคคลภายนอก</li>' +
          '<li><strong>ความปลอดภัยในการจัดเก็บ:</strong> จัดเก็บใน Google Workspace แบบจำกัดสิทธิ์ (Restricted) เข้าถึงได้เฉพาะผู้มีหน้าที่รับผิดชอบ ไม่บันทึกข้อมูลอ่อนไหวลง Log หรือพื้นที่สาธารณะ และยืนยันตัวตนผ่าน Token เข้ารหัสฝั่งเซิร์ฟเวอร์</li>' +
          '<li><strong>สิทธิของเจ้าของข้อมูล:</strong> พนักงานสามารถติดต่อฝ่ายกฎหมายและทรัพยากรมนุษย์ หรือผู้ดูแลระบบ (Admin/DPO) เพื่อขอตรวจสอบ แก้ไข หรือดำเนินการตามสิทธิเจ้าของข้อมูลได้ตลอดเวลา</li>' +
        '</ol>' +
        '<div class="p-3 rounded-xl pill-butter text-xs">🛡️ ระบบนี้ไม่มีนโยบายขอเลขประจำตัวประชาชน รหัสผ่านบัญชีส่วนตัว หรือเลขที่บัญชีธนาคาร โปรดหลีกเลี่ยงการกรอกข้อมูลดังกล่าว</div>' +
      '</div>';
    TWP.openModal('🔒 มาตรฐานคุ้มครองข้อมูลส่วนบุคคล (PDPA)', html, 'max-w-lg');
  }

  function initTheme() {
    var saved = localStorage.getItem(TWP.CONFIG.STORAGE_KEYS.THEME);
    if (saved === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    updateThemeIcons();

    var savedComp = localStorage.getItem(TWP.CONFIG.STORAGE_KEYS.COMPANY_PREF) || TWP.CONFIG.DEFAULT_COMPANY;
    TWP.applyCompanyTheme(savedComp);
  }

  function toggleTheme() {
    var isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem(TWP.CONFIG.STORAGE_KEYS.THEME, isDark ? 'dark' : 'light');
    updateThemeIcons();
    if (TWP.App && TWP.App.state && TWP.App.state.user && TWP.App.renderCurrentRoute) {
      TWP.App.renderCurrentRoute();
    }
  }

  function updateThemeIcons() {
    var isDark = document.documentElement.classList.contains('dark');
    document.querySelectorAll('[data-theme-icon]').forEach(function (el) {
      el.textContent = isDark ? 'light_mode' : 'dark_mode';
    });
  }

  async function runStartupHealthCheck() {
    var pill = document.getElementById('landingHealthPill');
    var onlinePill = document.getElementById('landingOnlinePill');
    var onlineText = document.getElementById('landingOnlineText');
    var connBox = document.getElementById('apiConfigDetails');
    if (!pill) return;

    pill.className = 'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold pill-butter';
    pill.textContent = 'กำลังตรวจสอบการเชื่อมต่อเซิร์ฟเวอร์...';

    var res = await TWP.Api.pingHealth();
    if (res.ok && res.data && res.data.status === 'healthy') {
      pill.className = 'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold pill-sage';
      pill.textContent = '🟢 พร้อมทำงาน (' + (res.meta ? res.meta.appVersion : TWP.CONFIG.APP_VERSION) + ')';
      if (onlinePill && onlineText && res.data.onlineCount !== undefined) {
        onlineText.textContent = 'กำลังใช้งาน ' + TWP.fmtNum(res.data.onlineCount, 0) + ' คน';
        onlinePill.classList.remove('hidden');
      }
      syncApiConfigVisibility();
    } else if (res.code === 'ERR_NO_API_URL') {
      pill.className = 'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold pill-peach';
      pill.textContent = 'ระบบยังไม่ได้ตั้งค่าการเชื่อมต่อ (ติดต่อผู้ดูแลระบบ)';
      syncApiConfigVisibility();
    } else {
      pill.className = 'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold pill-error';
      pill.textContent = '🔴 ' + (res.code || 'ERR_OFFLINE') + ' — ' + (res.message || 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้');
      syncApiConfigVisibility();
    }
  }

  function showLoginError(msg) {
    var box = document.getElementById('loginErrorBox');
    if (!box) return;
    if (!msg) {
      box.classList.add('hidden');
      box.textContent = '';
      return;
    }
    box.textContent = msg;
    box.classList.remove('hidden');
  }

  async function handleLoginSubmit(ev) {
    ev.preventDefault();
    showLoginError('');

    var userInput = document.getElementById('loginUsername');
    var passInput = document.getElementById('loginPassword');
    var btn = document.getElementById('loginSubmitBtn');
    var username = (userInput ? userInput.value : '').trim();
    var password = (passInput ? passInput.value : '').trim();

    if (loginMode === 'ADMIN') {
      if (!password) {
        showLoginError('กรุณากรอกรหัสผ่านผู้ดูแลระบบ');
        return;
      }
    } else if (!username || !password) {
      showLoginError('กรุณากรอกชื่อจริง (ไม่ต้องมีคำนำหน้า) และรหัสพนักงานให้ครบถ้วน');
      return;
    }
    if (!TWP.Api.getApiUrl()) {
      showLoginError('กรุณาตั้งค่า Google Apps Script Web App URL ในเมนูตั้งค่าการเชื่อมต่อด้านล่างก่อนครับ');
      var connBox = document.getElementById('apiConfigDetails');
      if (connBox) connBox.open = true;
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="material-symbols-outlined animate-spin text-lg">progress_activity</span><span>กำลังตรวจสอบสิทธิ์...</span>';
    }
    try {
      var res = await TWP.Api.callGas('login', {
        loginMode: loginMode,
        username: loginMode === 'ADMIN' ? 'admin' : username,
        password: password
      }, { skipAuth: true });
      TWP.Api.setToken(res.data.token);
      setStoredUser(res.data.user);
      if (passInput) passInput.value = '';
      if (res.data.mustChangePassword || (res.data.user && res.data.user.must_change_password)) {
        openForceFirstLoginPasswordModal(res.data.user, password, res.data.presence);
        return;
      }
      await TWP.App.enterAppShell(res.data.user, res.data.presence);
      TWP.toast(TWP.getThaiGreeting() + ' คุณ' + (res.data.user.username || res.data.user.full_name), 'success');
    } catch (err) {
      showLoginError((err.code ? '[' + err.code + '] ' : '') + (err.message || 'เข้าสู่ระบบไม่สำเร็จ'));
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<span class="material-symbols-outlined text-lg">login</span><span>เข้าสู่ระบบ</span>';
      }
    }
  }

  function requestLogout() {
    if (TWP.Api.hasPendingOrDirty()) {
      TWP.Api.openSyncReminderPopup('logout', executeLogout);
      return;
    }
    executeLogout();
  }

  async function executeLogout() {
    stopIdleWatcher();
    try {
      if (TWP.Api.getToken() && TWP.Api.getApiUrl()) {
        await TWP.Api.callGas('logout', {}, { timeoutMs: 8000 });
      }
    } catch (e) {
      TWP.toast('ออกจากระบบฝั่งเครื่องเรียบร้อย', 'warn');
    }
    TWP.Api.setToken('');
    setStoredUser(null);
    TWP.Api.setFormDirty(false);
    if (TWP.FileViewer) TWP.FileViewer.clearCache();
    TWP.App.showLandingGate();
  }

  function handleSessionExpired() {
    TWP.Api.setToken('');
    setStoredUser(null);
    TWP.App.showLandingGate();
    showLoginError('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
  }

  async function openProfileSignatureModal() {
    var user = TWP.App.state.user || getStoredUser();
    var existingHtml = (user && user.signature_url)
      ? '<div class="mb-3 p-3 rounded-xl bg-[var(--sidebar)] text-center" id="savedProfileSigBox">' +
          '<div class="text-xs text-[var(--muted)] mb-1">ลายเซ็นประจำตัวที่บันทึกไว้ปัจจุบัน</div>' +
          '<div class="text-xs text-[var(--muted)]" id="savedProfileSigStatus">กำลังโหลดลายเซ็นอย่างปลอดภัย...</div>' +
          '<img id="savedProfileSigImg" alt="ลายเซ็นประจำตัว" class="hidden max-h-16 mx-auto bg-white rounded p-1 border" />' +
        '</div>'
      : '';

    TWP.openModal(
      'ตั้งค่าลายเซ็นดิจิทัลประจำตัว',
      existingHtml +
      '<p class="text-xs text-[var(--muted)] mb-2">ใช้นิ้วหรือเมาส์เซ็นชื่อในกรอบด้านล่าง (บันทึกเป็น PNG โปร่งใสเก็บใน Google Drive สำหรับแสดงบนใบลา A4)</p>' +
      '<canvas id="profileSigCanvas" class="sig-canvas"></canvas>' +
      '<div class="flex flex-wrap justify-between items-center gap-2 mt-3">' +
        '<button type="button" id="clearProfileSigBtn" class="twp-btn-secondary">ล้างลายเซ็น</button>' +
        '<button type="button" id="saveProfileSigBtn" class="twp-btn-primary">บันทึกลายเซ็นประจำตัว</button>' +
      '</div>',
      'max-w-lg'
    );

    // Initialize Signature Pad immediately so user can sign without waiting for network preview
    var pad = TWP.Calc.createSignaturePad(document.getElementById('profileSigCanvas'));
    document.getElementById('clearProfileSigBtn').addEventListener('click', function () { pad.clear(); });
    document.getElementById('saveProfileSigBtn').addEventListener('click', function () {
      if (pad.isEmpty()) {
        TWP.toast('กรุณาเซ็นชื่อในกรอบก่อนบันทึก', 'warn');
        return;
      }
      TWP.withButtonLoading(document.getElementById('saveProfileSigBtn'), 'กำลังบันทึกลายเซ็น...', async function () {
        try {
          var res = await TWP.Api.callGas('saveUserSignature', { signatureDataUrl: pad.toPngDataUrl() });
          if (TWP.App.state.user) TWP.App.state.user.signature_url = res.data.signature_url;
          setStoredUser(TWP.App.state.user);
          TWP.closeModal();
          TWP.toast('บันทึกลายเซ็นประจำตัวเรียบร้อยแล้ว', 'success');
        } catch (err) {
          TWP.toast(err.message || 'บันทึกลายเซ็นไม่สำเร็จ', 'error');
        }
      });
    });

    if (user && user.signature_url && TWP.FileViewer) {
      var dataUrl = await TWP.FileViewer.resolveDataUrl(user.signature_url);
      var imgEl = document.getElementById('savedProfileSigImg');
      var stEl = document.getElementById('savedProfileSigStatus');
      if (dataUrl && imgEl && stEl) {
        imgEl.src = dataUrl;
        imgEl.classList.remove('hidden');
        stEl.classList.add('hidden');
        if (pad && pad.resize) pad.resize();
      } else if (stEl) {
        stEl.textContent = 'ยังไม่มีรูปลายเซ็นที่แสดงได้ กรุณาเซ็นใหม่ด้านล่าง';
      }
    }
  }

  /**
   * Mandatory non-dismissible modal on first login when password still equals emp_id.
   */
  function openForceFirstLoginPasswordModal(user, initialPassword, presence) {
    TWP.applyCompanyTheme(TWP.normalizeCompanyCode(user && user.company_code));
    TWP.openModal(
      '🔐 ตั้งรหัสผ่านส่วนตัวใหม่ก่อนเข้าใช้งานครั้งแรก',
      '<div class="space-y-3 text-sm">' +
        '<div class="p-3 rounded-xl pill-butter text-xs leading-relaxed">' +
          'สวัสดีคุณ<strong>' + TWP.escHtml((user && (user.username || user.full_name)) || '') + '</strong> เพื่อความปลอดภัยของข้อมูลส่วนบุคคล (PDPA) เนื่องจากบัญชีนี้ยังใช้รหัสพนักงานเป็นรหัสผ่านเริ่มต้น กรุณาตั้งรหัสผ่านส่วนตัวใหม่ก่อนเข้าใช้งานครับ' +
        '</div>' +
        '<form id="forceChangePwForm" class="space-y-3" autocomplete="off">' +
          '<div><label class="block text-sm font-semibold mb-1" for="fcpNewPw">รหัสผ่านส่วนตัวใหม่ (อย่างน้อย 6 ตัวอักษร และไม่ซ้ำรหัสพนักงาน) *</label>' +
          '<input type="password" id="fcpNewPw" class="twp-input" minlength="6" placeholder="ตั้งรหัสผ่านที่จำได้ง่ายแต่คนอื่นเดายาก" required /></div>' +
          '<div><label class="block text-sm font-semibold mb-1" for="fcpConfirmPw">ยืนยันรหัสผ่านใหม่อีกครั้ง *</label>' +
          '<input type="password" id="fcpConfirmPw" class="twp-input" minlength="6" placeholder="กรอกรหัสผ่านใหม่อีกครั้ง" required /></div>' +
          '<div id="fcpErrBox" role="alert" class="hidden p-2.5 rounded-xl pill-error text-xs font-semibold"></div>' +
          '<div class="flex flex-wrap justify-between items-center gap-2 pt-2">' +
            '<button type="button" id="fcpLogoutBtn" class="twp-btn-secondary !text-xs">ออกจากระบบ</button>' +
            '<button type="submit" id="fcpSubmitBtn" class="twp-btn-primary">บันทึกรหัสผ่านและเข้าสู่ระบบ</button>' +
          '</div>' +
        '</form>' +
      '</div>',
      'max-w-md',
      { locked: true }
    );

    document.getElementById('fcpLogoutBtn').addEventListener('click', function () {
      TWP.closeModal();
      executeLogout();
    });

    document.getElementById('forceChangePwForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var errBox = document.getElementById('fcpErrBox');
      var showErr = function (m) { errBox.textContent = m; errBox.classList.toggle('hidden', !m); };
      showErr('');

      var newPw = document.getElementById('fcpNewPw').value.trim();
      var confPw = document.getElementById('fcpConfirmPw').value.trim();
      if (newPw.length < 6) { showErr('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร'); return; }
      if (newPw === String(user.emp_id || '').trim()) { showErr('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสพนักงานเดิม'); return; }
      if (newPw !== confPw) { showErr('รหัสผ่านใหม่และการยืนยันไม่ตรงกัน'); return; }

      TWP.withButtonLoading(document.getElementById('fcpSubmitBtn'), 'กำลังบันทึกรหัสผ่านใหม่...', async function () {
        try {
          var res = await TWP.Api.callGas('changePassword', { currentPassword: initialPassword, newPassword: newPw });
          if (res.data && res.data.token) TWP.Api.setToken(res.data.token);
          var updatedUser = (res.data && res.data.user) || Object.assign({}, user, { must_change_password: false });
          setStoredUser(updatedUser);
          TWP.closeModal();
          await TWP.App.enterAppShell(updatedUser, presence);
          TWP.toast('ตั้งรหัสผ่านส่วนตัวใหม่เรียบร้อยแล้ว ยินดีต้อนรับครับ', 'success');
        } catch (err) {
          showErr((err && err.message) || 'ไม่สามารถเปลี่ยนรหัสผ่านได้ กรุณาลองใหม่');
        }
      });
    });
  }

  function openChangePasswordModal() {
    TWP.openModal(
      'เปลี่ยนรหัสผ่านส่วนตัว',
      '<form id="changePwForm" class="space-y-3">' +
        '<div><label class="block text-sm font-semibold mb-1">รหัสผ่านเดิม</label>' +
        '<input type="password" id="cpOldPw" class="twp-input" required /></div>' +
        '<div><label class="block text-sm font-semibold mb-1">รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร และไม่ซ้ำรหัสพนักงาน)</label>' +
        '<input type="password" id="cpNewPw" class="twp-input" minlength="6" required /></div>' +
        '<div><label class="block text-sm font-semibold mb-1">ยืนยันรหัสผ่านใหม่</label>' +
        '<input type="password" id="cpConfirmPw" class="twp-input" minlength="6" required /></div>' +
        '<div class="flex justify-end gap-2 pt-2">' +
          '<button type="button" onclick="TWP.closeModal()" class="twp-btn-secondary">ยกเลิก</button>' +
          '<button type="submit" id="cpSubmitBtn" class="twp-btn-primary">บันทึกรหัสผ่านใหม่</button>' +
        '</div>' +
      '</form>',
      'max-w-md'
    );

    document.getElementById('changePwForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var oldPw = document.getElementById('cpOldPw').value.trim();
      var newPw = document.getElementById('cpNewPw').value.trim();
      var confPw = document.getElementById('cpConfirmPw').value.trim();
      if (newPw.length < 6) { TWP.toast('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร', 'error'); return; }
      if (newPw !== confPw) { TWP.toast('รหัสผ่านใหม่และการยืนยันไม่ตรงกัน', 'error'); return; }
      TWP.withButtonLoading(document.getElementById('cpSubmitBtn'), 'กำลังเปลี่ยนรหัสผ่าน...', async function () {
        try {
          var res = await TWP.Api.callGas('changePassword', { currentPassword: oldPw, newPassword: newPw });
          if (res.data && res.data.token) TWP.Api.setToken(res.data.token);
          if (res.data && res.data.user) setStoredUser(res.data.user);
          TWP.closeModal();
          TWP.toast('เปลี่ยนรหัสผ่านส่วนตัวเรียบร้อยแล้ว', 'success');
        } catch (err) {
          TWP.toast(err.message || 'เปลี่ยนรหัสผ่านไม่สำเร็จ', 'error');
        }
      });
    });
  }

  TWP.Auth = {
    setLoginMode: setLoginMode,
    getStoredUser: getStoredUser,
    setStoredUser: setStoredUser,
    openPdpaModal: openPdpaModal,
    initTheme: initTheme,
    toggleTheme: toggleTheme,
    runStartupHealthCheck: runStartupHealthCheck,
    handleLoginSubmit: handleLoginSubmit,
    requestLogout: requestLogout,
    handleSessionExpired: handleSessionExpired,
    openProfileSignatureModal: openProfileSignatureModal,
    openChangePasswordModal: openChangePasswordModal,
    startIdleWatcher: startIdleWatcher,
    stopIdleWatcher: stopIdleWatcher
  };

  global.TWP = TWP;
})(window);
