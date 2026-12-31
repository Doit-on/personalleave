/**
 * ============================================================================
 * TWP & Pedoed Leave System — Main Application Shell Controller & Router
 * Handles Dual-Company Context, Live Presence Breakdown, Sidebar & 3 UI States
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};

  var state = {
    user: null,
    year: new Date().getFullYear(),
    settings: {},
    leaveTypes: [],
    holidays: [],
    quotas: [],
    quotaOverrides: [],
    requests: [],
    employees: [],
    announcements: [],
    adminAnnouncements: [],
    companyFilter: 'ALL', // ALL | TWP | PEEDOO (for privileged users; regular staff locked to own company)
    presence: {
      onlineCount: 1,
      todayActiveCount: 1,
      byCompany: { TWP: 1, PEEDOO: 0 }
    },
    activeRoute: 'EMPLOYEE', // EMPLOYEE | DASHBOARD | HR | REPORTS | ADMIN
    heartbeatTimer: null
  };

  function isPrivileged(u) {
    return Boolean(u && (u.role === 'MANAGER' || u.role === 'GM' || u.role === 'MD' || u.role === 'ADMIN' || u.is_admin));
  }

  function canViewAllCompanies(u) {
    return Boolean(u && (u.role === 'GM' || u.role === 'MD' || u.role === 'ADMIN' || u.is_admin === true));
  }

  function resolveActiveThemeCompany() {
    if (state.companyFilter === 'TWP' || state.companyFilter === 'PEEDOO') {
      return state.companyFilter;
    }
    var userComp = state.user && state.user.company_code;
    if (userComp === 'TWP' || userComp === 'PEEDOO') return userComp;
    return localStorage.getItem(TWP.CONFIG.STORAGE_KEYS.COMPANY_PREF) || 'TWP';
  }

  function showLandingGate() {
    stopHeartbeat();
    if (TWP.Auth && TWP.Auth.stopIdleWatcher) TWP.Auth.stopIdleWatcher();
    if (TWP.Announcements) TWP.Announcements.resetSessionFlag();
    document.getElementById('appShellScreen').classList.add('screen-hidden');
    document.getElementById('landingGateScreen').classList.remove('screen-hidden');
    var urlInput = document.getElementById('gasApiUrlInput');
    if (urlInput) urlInput.value = TWP.Api.getApiUrl();
    var pref = localStorage.getItem(TWP.CONFIG.STORAGE_KEYS.COMPANY_PREF) || 'TWP';
    TWP.applyCompanyTheme(pref);
    TWP.Auth.runStartupHealthCheck();
  }

  async function enterAppShell(user, initialPresence) {
    state.user = user;
    if (initialPresence) state.presence = initialPresence;

    var allowAllComp = canViewAllCompanies(user);
    state.companyFilter = allowAllComp ? 'ALL' : TWP.normalizeCompanyCode(user && user.company_code);
    TWP.applyCompanyTheme(resolveActiveThemeCompany());

    document.getElementById('landingGateScreen').classList.add('screen-hidden');
    document.getElementById('appShellScreen').classList.remove('screen-hidden');
    if (user && user.role === 'ADMIN') {
      state.activeRoute = 'ADMIN';
    } else if (state.activeRoute === 'ADMIN' && !(user && (user.role === 'ADMIN' || user.is_admin))) {
      state.activeRoute = 'EMPLOYEE';
    }

    renderSidebarProfile();
    renderNavVisibility();
    syncCompanySwitcherUi();
    updatePresenceUi();
    document.querySelectorAll('[data-route]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-route') === state.activeRoute);
    });
    TWP.Api.renderSyncPill();
    await refreshData(false);
    startHeartbeat();
    if (TWP.Auth && TWP.Auth.startIdleWatcher) TWP.Auth.startIdleWatcher();
    if (TWP.Api.getOfflineQueue().length > 0) {
      TWP.Api.openSyncReminderPopup('startup');
    }
  }

  function renderSidebarProfile() {
    var u = state.user || {};
    var greetEl = document.getElementById('sidebarUserGreeting');
    var nameEl = document.getElementById('sidebarUserName');
    var roleEl = document.getElementById('sidebarUserRole');
    var compTagEl = document.getElementById('sidebarCompanyTag');
    var comp = TWP.getCompanyMeta(u.company_code);

    if (greetEl) greetEl.textContent = TWP.getThaiGreeting();
    if (nameEl) nameEl.textContent = u.full_name || u.username || '-';
    if (roleEl) {
      var roleTh = TWP.CONFIG.ROLES[u.role] || u.role || 'พนักงาน';
      roleEl.textContent = roleTh + (u.department ? ' • ' + u.department : '') + (u.is_admin ? ' (Admin)' : '');
    }
    if (compTagEl) {
      compTagEl.textContent = u.role === 'ADMIN' ? 'ผู้ดูแลกลุ่มบริษัท (ทวพ + พีดูเอ็ด)' : comp.shortTh;
    }
  }

  function syncCompanySwitcherUi() {
    var sel = document.getElementById('topbarCompanySwitcher');
    if (!sel) return;
    var allowAll = canViewAllCompanies(state.user);
    sel.classList.toggle('hidden', !allowAll);
    sel.value = state.companyFilter;
  }

  function setCompanyFilter(nextCode) {
    if (!canViewAllCompanies(state.user)) return;
    state.companyFilter = (nextCode === 'TWP' || nextCode === 'PEEDOO') ? nextCode : 'ALL';
    if (state.companyFilter !== 'ALL') {
      localStorage.setItem(TWP.CONFIG.STORAGE_KEYS.COMPANY_PREF, state.companyFilter);
    }
    TWP.applyCompanyTheme(resolveActiveThemeCompany());
    syncCompanySwitcherUi();
    renderCurrentRoute();
  }

  function renderNavVisibility() {
    var u = state.user || {};
    var isSystemAdmin = u.role === 'ADMIN';
    var canApprove = u.role === 'MANAGER' || u.role === 'GM' || u.role === 'MD' || isSystemAdmin || u.is_admin;
    var canAdmin = isSystemAdmin || u.is_admin === true;
    var empNav = document.getElementById('navBtnEmployee');
    var hrNav = document.getElementById('navBtnHr');
    var adminNav = document.getElementById('navBtnAdmin');
    var pwBtn = document.getElementById('openChangePwBtn');
    if (empNav) empNav.classList.toggle('hidden', isSystemAdmin);
    if (hrNav) hrNav.classList.toggle('hidden', !canApprove);
    if (adminNav) adminNav.classList.toggle('hidden', !canAdmin);
    if (pwBtn) pwBtn.classList.toggle('hidden', isSystemAdmin);
  }

  function setRoute(route) {
    state.activeRoute = route;
    document.querySelectorAll('[data-route]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-route') === route);
    });
    closeMobileSidebar();
    renderCurrentRoute();
  }

  function renderCurrentRoute() {
    var container = document.getElementById('mainViewContainer');
    if (!container) return;
    if (state.activeRoute === 'EMPLOYEE') TWP.EmployeeView.render(container);
    else if (state.activeRoute === 'DASHBOARD') TWP.DashboardView.render(container);
    else if (state.activeRoute === 'HR') TWP.HrView.render(container);
    else if (state.activeRoute === 'REPORTS') TWP.ReportsView.render(container);
    else if (state.activeRoute === 'ADMIN') TWP.AdminView.render(container);
  }

  function renderLoadingState() {
    var container = document.getElementById('mainViewContainer');
    if (!container) return;
    container.innerHTML =
      '<div class="twp-card p-10 text-center space-y-3">' +
        '<span class="material-symbols-outlined text-4xl animate-spin" style="color:var(--primary)">progress_activity</span>' +
        '<div class="font-bold">กำลังโหลดข้อมูลล่าสุดจากฐานข้อมูลกลาง...</div>' +
        '<div class="text-xs text-[var(--muted)]">โปรดรอสักครู่</div>' +
      '</div>';
  }

  function renderErrorState(err) {
    var container = document.getElementById('mainViewContainer');
    if (!container) return;
    container.innerHTML =
      '<div class="twp-card p-8 text-center space-y-3">' +
        '<div class="inline-flex w-12 h-12 rounded-full pill-error items-center justify-center">' +
          '<span class="material-symbols-outlined">cloud_off</span>' +
        '</div>' +
        '<div class="font-bold text-base">ไม่สามารถโหลดข้อมูลได้ (' + TWP.escHtml(err.code || 'ERR_LOAD') + ')</div>' +
        '<p class="text-sm text-[var(--muted)] m-0">' + TWP.escHtml(err.message || 'กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต') + '</p>' +
        '<button type="button" id="retryBootstrapBtn" class="twp-btn-primary">ลองโหลดข้อมูลใหม่</button>' +
      '</div>';
    document.getElementById('retryBootstrapBtn').addEventListener('click', function () { refreshData(false); });
  }

  async function refreshData(silent) {
    if (!silent) renderLoadingState();
    try {
      var res = await TWP.Api.callGas('bootstrap', { year: state.year });
      var d = res.data || {};
      state.user = d.user || state.user;
      state.year = d.year || state.year;
      state.settings = d.settings || {};
      state.leaveTypes = d.leaveTypes || [];
      state.holidays = d.holidays || [];
      state.quotas = d.quotas || [];
      state.quotaOverrides = d.quotaOverrides || [];
      state.requests = d.requests || [];
      state.employees = d.employees || [];
      state.announcements = d.announcements || [];
      state.adminAnnouncements = d.adminAnnouncements || [];
      if (d.presence) {
        state.presence = d.presence;
      } else if (d.onlineCount !== undefined) {
        state.presence.onlineCount = d.onlineCount;
      }

      if (!canViewAllCompanies(state.user)) {
        state.companyFilter = TWP.normalizeCompanyCode(state.user && state.user.company_code);
      }
      TWP.applyCompanyTheme(resolveActiveThemeCompany());
      var activeMeta = TWP.getCompanyMeta(resolveActiveThemeCompany());
      document.title = TWP.CONFIG.APP_NAME_TH + ' — ' + activeMeta.shortTh;

      TWP.Auth.setStoredUser(state.user);
      renderSidebarProfile();
      renderNavVisibility();
      syncCompanySwitcherUi();
      updatePresenceUi();
      if (TWP.Announcements) TWP.Announcements.updateBellBadge();
      renderCurrentRoute();
      if (!silent && TWP.Announcements) TWP.Announcements.maybeShowLoginPopup();
    } catch (err) {
      if (!silent) renderErrorState(err);
      else TWP.toast(err.message || 'ดึงข้อมูลล่าสุดไม่สำเร็จ', 'error');
    }
  }

  function updatePresenceUi() {
    var txtEl = document.getElementById('presenceCountText');
    var p = state.presence || { onlineCount: 1, todayActiveCount: 1, byCompany: { TWP: 0, PEEDOO: 0 } };
    if (txtEl) {
      txtEl.textContent = 'ออนไลน์ ' + TWP.fmtNum(p.onlineCount || 1, 0) + ' คน • วันนี้ ' + TWP.fmtNum(p.todayActiveCount || p.onlineCount || 1, 0) + ' คน';
    }
  }

  function openPresenceDetailModal() {
    var p = state.presence || { onlineCount: 1, todayActiveCount: 1, byCompany: { TWP: 0, PEEDOO: 0 } };
    var byC = p.byCompany || { TWP: 0, PEEDOO: 0 };
    var totalStaff = (state.employees || []).length;
    var twpStaff = (state.employees || []).filter(function (e) { return TWP.normalizeCompanyCode(e.company_code) === 'TWP'; }).length;
    var peedooStaff = (state.employees || []).filter(function (e) { return TWP.normalizeCompanyCode(e.company_code) === 'PEEDOO'; }).length;

    var allowAll = canViewAllCompanies(state.user);
    var myComp = TWP.normalizeCompanyCode(state.user && state.user.company_code);
    var breakdownHtml = allowAll
      ? '<div class="flex justify-between items-center py-1 border-b border-[var(--outline-soft)]"><span>บริษัท สำนักพิมพ์ไทยวัฒนาพานิช จำกัด (ทวพ)</span><span class="font-mono-num font-bold">' + TWP.fmtNum(byC.TWP || 0, 0) + ' / ' + TWP.fmtNum(twpStaff, 0) + ' คน</span></div>' +
        '<div class="flex justify-between items-center py-1 border-b border-[var(--outline-soft)]"><span>บริษัท พีดูเอ็ด จำกัด (TWPnex)</span><span class="font-mono-num font-bold">' + TWP.fmtNum(byC.PEEDOO || 0, 0) + ' / ' + TWP.fmtNum(peedooStaff, 0) + ' คน</span></div>' +
        '<div class="flex justify-between items-center pt-1 text-[var(--muted)]"><span>พนักงานในฐานข้อมูลรวม</span><span class="font-mono-num font-semibold">' + TWP.fmtNum(totalStaff, 0) + ' คน</span></div>'
      : '<div class="flex justify-between items-center py-1"><span>' + TWP.escHtml(TWP.getCompanyMeta(myComp).nameTh) + '</span><span class="font-mono-num font-bold">' + TWP.fmtNum(byC[myComp] || p.onlineCount || 1, 0) + ' / ' + TWP.fmtNum(myComp === 'PEEDOO' ? peedooStaff : twpStaff, 0) + ' คน</span></div>';

    TWP.openModal(
      'สถิติผู้เข้าใช้งานระบบแบบเรียลไทม์',
      '<div class="space-y-4 text-sm">' +
        '<div class="grid grid-cols-2 gap-3">' +
          '<div class="p-4 rounded-xl pill-sage text-center">' +
            '<div class="text-xs font-semibold">กำลังออนไลน์ขณะนี้</div>' +
            '<div class="text-3xl font-bold font-mono-num mt-1">' + TWP.fmtNum(p.onlineCount || 1, 0) + '</div>' +
            '<div class="text-[11px] mt-0.5">อัปเดตทุก 45 วินาที</div>' +
          '</div>' +
          '<div class="p-4 rounded-xl pill-brand text-center">' +
            '<div class="text-xs font-semibold">เข้าใช้งานสะสมวันนี้</div>' +
            '<div class="text-3xl font-bold font-mono-num mt-1">' + TWP.fmtNum(p.todayActiveCount || p.onlineCount || 1, 0) + '</div>' +
            '<div class="text-[11px] mt-0.5">นับจำนวนผู้ใช้ไม่ซ้ำรายวัน</div>' +
          '</div>' +
        '</div>' +
        '<div class="p-3.5 rounded-xl bg-[var(--sidebar)] space-y-2 text-xs">' +
          '<div class="font-bold text-sm">' + (allowAll ? 'แยกตามสังกัดบริษัท (ออนไลน์ขณะนี้ / พนักงานทั้งหมด)' : 'สังกัดบริษัทของคุณ (ออนไลน์ขณะนี้ / พนักงานในบริษัท)') + '</div>' +
          breakdownHtml +
        '</div>' +
        '<p class="text-[11px] text-[var(--muted)] m-0">ระบบเก็บสถานะออนไลน์ชั่วคราวใน CacheService ตามมาตรฐาน PDPA โดยไม่เปิดเผยข้อมูลส่วนบุคคลของพนักงานอื่น</p>' +
      '</div>',
      'max-w-md'
    );
  }

  function startHeartbeat() {
    stopHeartbeat();
    state.heartbeatTimer = setInterval(async function () {
      if (document.hidden || !TWP.Api.getToken()) return;
      try {
        var res = await TWP.Api.callGas('heartbeat', {}, { timeoutMs: 10000 });
        if (res.data && res.data.presence) {
          state.presence = res.data.presence;
          updatePresenceUi();
        } else if (res.data && res.data.onlineCount) {
          state.presence.onlineCount = res.data.onlineCount;
          updatePresenceUi();
        }
      } catch (e) {
        /* non-blocking heartbeat */
      }
    }, TWP.CONFIG.HEARTBEAT_MS);
  }

  function stopHeartbeat() {
    if (state.heartbeatTimer) {
      clearInterval(state.heartbeatTimer);
      state.heartbeatTimer = null;
    }
  }

  function updateSidebarToggleVisual() {
    var shell = document.getElementById('appShellScreen');
    var icon = document.getElementById('sidebarToggleIcon');
    var btn = document.getElementById('mobileMenuBtn');
    if (!shell || !btn) return;
    if (window.innerWidth >= 1024) {
      var collapsed = shell.classList.contains('sidebar-collapsed');
      if (icon) icon.textContent = collapsed ? 'menu' : 'menu_open';
      btn.setAttribute('aria-expanded', String(!collapsed));
    } else {
      var sb = document.getElementById('appSidebar');
      var isOpen = sb && !sb.classList.contains('-translate-x-full');
      if (icon) icon.textContent = isOpen ? 'menu_open' : 'menu';
      btn.setAttribute('aria-expanded', String(Boolean(isOpen)));
    }
  }

  function initDesktopSidebarPref() {
    var shell = document.getElementById('appShellScreen');
    if (!shell) return;
    if (localStorage.getItem(TWP.CONFIG.STORAGE_KEYS.SIDEBAR_COLLAPSED) === '1') {
      shell.classList.add('sidebar-collapsed');
    }
    updateSidebarToggleVisual();
  }

  function toggleMobileSidebar() {
    var shell = document.getElementById('appShellScreen');
    if (window.innerWidth >= 1024 && shell) {
      var collapsed = shell.classList.toggle('sidebar-collapsed');
      localStorage.setItem(TWP.CONFIG.STORAGE_KEYS.SIDEBAR_COLLAPSED, collapsed ? '1' : '0');
      updateSidebarToggleVisual();
      return;
    }
    var sb = document.getElementById('appSidebar');
    var bd = document.getElementById('mobileSidebarBackdrop');
    if (!sb || !bd) return;
    var open = sb.classList.contains('-translate-x-full');
    sb.classList.toggle('-translate-x-full', !open);
    bd.classList.toggle('hidden', !open);
    updateSidebarToggleVisual();
  }

  function closeMobileSidebar() {
    var sb = document.getElementById('appSidebar');
    var bd = document.getElementById('mobileSidebarBackdrop');
    if (sb) sb.classList.add('-translate-x-full');
    if (bd) bd.classList.add('hidden');
    updateSidebarToggleVisual();
  }

  function bindGlobalEvents() {
    var verText = TWP.CONFIG.APP_VERSION + ' (' + TWP.CONFIG.APP_UPDATED + ')';
    document.querySelectorAll('[data-app-version]').forEach(function (el) { el.textContent = verText; });

    document.querySelectorAll('[data-preview-company]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var code = btn.getAttribute('data-preview-company');
        localStorage.setItem(TWP.CONFIG.STORAGE_KEYS.COMPANY_PREF, code);
        TWP.applyCompanyTheme(code);
      });
    });

    document.getElementById('tabLoginStaff').addEventListener('click', function () { TWP.Auth.setLoginMode('STAFF'); });
    document.getElementById('tabLoginAdmin').addEventListener('click', function () { TWP.Auth.setLoginMode('ADMIN'); });
    document.getElementById('loginForm').addEventListener('submit', TWP.Auth.handleLoginSubmit);
    document.getElementById('saveApiUrlBtn').addEventListener('click', function () {
      var btn = document.getElementById('saveApiUrlBtn');
      TWP.withButtonLoading(btn, 'กำลังทดสอบการเชื่อมต่อ...', async function () {
        try {
          var val = document.getElementById('gasApiUrlInput').value.trim();
          TWP.Api.setApiUrl(val);
          await TWP.Auth.runStartupHealthCheck();
          TWP.toast('บันทึกและทดสอบการเชื่อมต่อเรียบร้อยแล้ว', 'success');
        } catch (err) {
          TWP.toast(err.message || 'รูปแบบลิงก์ไม่ถูกต้อง', 'error');
        }
      });
    });
    var resetApiBtn = document.getElementById('resetApiUrlBtn');
    if (resetApiBtn) {
      resetApiBtn.addEventListener('click', function () {
        TWP.withButtonLoading(resetApiBtn, 'กำลังรีเซ็ต...', async function () {
          var defUrl = TWP.Api.resetApiUrl();
          var inp = document.getElementById('gasApiUrlInput');
          if (inp) inp.value = defUrl;
          await TWP.Auth.runStartupHealthCheck();
          TWP.toast('รีเซ็ตกลับไปใช้เซิร์ฟเวอร์หลักเรียบร้อยแล้ว', 'success');
        });
      });
    }

    document.getElementById('topbarCompanySwitcher').addEventListener('change', function (ev) {
      setCompanyFilter(ev.target.value);
    });
    document.getElementById('presenceCountPill').addEventListener('click', openPresenceDetailModal);

    document.querySelectorAll('[data-route]').forEach(function (btn) {
      btn.addEventListener('click', function () { setRoute(btn.getAttribute('data-route')); });
    });
    document.getElementById('mobileMenuBtn').addEventListener('click', toggleMobileSidebar);
    var closeMobBtn = document.getElementById('sidebarCloseMobileBtn');
    if (closeMobBtn) closeMobBtn.addEventListener('click', closeMobileSidebar);
    document.getElementById('mobileSidebarBackdrop').addEventListener('click', closeMobileSidebar);
    window.addEventListener('resize', updateSidebarToggleVisual);
    initDesktopSidebarPref();

    document.getElementById('manualPullBtn').addEventListener('click', function () {
      var btn = document.getElementById('manualPullBtn');
      if (TWP.Api.hasPendingOrDirty()) {
        TWP.Api.openSyncReminderPopup('pull', function () { refreshData(false); });
        return;
      }
      TWP.withButtonLoading(btn, 'กำลังดึงข้อมูล...', function () { return refreshData(false); });
    });
    document.getElementById('syncStatusPill').addEventListener('click', function () {
      if (TWP.Api.getOfflineQueue().length > 0) TWP.Api.flushOfflineQueue();
      else refreshData(true);
    });
    var bellBtn = document.getElementById('announcementBellBtn');
    if (bellBtn) bellBtn.addEventListener('click', function () { if (TWP.Announcements) TWP.Announcements.openInboxModal(); });

    document.querySelectorAll('[data-toggle-theme]').forEach(function (btn) {
      btn.addEventListener('click', TWP.Auth.toggleTheme);
    });
    document.querySelectorAll('[data-open-pdpa]').forEach(function (btn) {
      btn.addEventListener('click', TWP.Auth.openPdpaModal);
    });
    document.querySelectorAll('[data-open-manual]').forEach(function (btn) {
      btn.addEventListener('click', TWP.Manual.open);
    });

    document.getElementById('openProfileSigBtn').addEventListener('click', TWP.Auth.openProfileSignatureModal);
    document.getElementById('openChangePwBtn').addEventListener('click', TWP.Auth.openChangePasswordModal);
    document.getElementById('logoutBtn').addEventListener('click', TWP.Auth.requestLogout);
    document.getElementById('versionRefreshBtn').addEventListener('click', function () { window.location.reload(); });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !(TWP.isModalLocked && TWP.isModalLocked())) TWP.closeModal();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    TWP.Auth.initTheme();
    bindGlobalEvents();

    var token = TWP.Api.getToken();
    var user = TWP.Auth.getStoredUser();
    if (token && user && !user.must_change_password && TWP.Api.getApiUrl()) {
      enterAppShell(user);
    } else {
      if (user && user.must_change_password) {
        TWP.Api.setToken('');
        TWP.Auth.setStoredUser(null);
      }
      showLandingGate();
    }
  });

  TWP.App = {
    state: state,
    isPrivileged: isPrivileged,
    canViewAllCompanies: canViewAllCompanies,
    resolveActiveThemeCompany: resolveActiveThemeCompany,
    setCompanyFilter: setCompanyFilter,
    showLandingGate: showLandingGate,
    enterAppShell: enterAppShell,
    refreshData: refreshData,
    setRoute: setRoute,
    renderCurrentRoute: renderCurrentRoute,
    openPresenceDetailModal: openPresenceDetailModal
  };

  global.TWP = TWP;
})(window);
