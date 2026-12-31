/**
 * ============================================================================
 * TWP & Pedoed Leave System — Automated Master Standard v2.2.6 Pre-Deploy QA Script
 * Usage: node verify_standards.js
 * ============================================================================
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = __dirname;
let passCount = 0;
let failCount = 0;

function check(label, condition, detail) {
  if (condition) {
    passCount++;
    console.log('[PASS] ' + label);
  } else {
    failCount++;
    console.error('[FAIL] ' + label + (detail ? ' -> ' + detail : ''));
  }
}

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function listFiles(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, exts));
    else if (exts.some(e => entry.name.endsWith(e))) out.push(full);
  }
  return out;
}

// 1. Version & Date Sync Check
const versionJson = JSON.parse(readText('version.json'));
const expectedVer = versionJson.appVersion;
const expectedNum = expectedVer.replace(/^v/, '');
const expectedDate = versionJson.updatedAt;

const indexHtml = readText('index.html');
const configJs = readText('assets/js/config.js');
const gasConfig = readText('gas/Config.gs');
const manualMd = readText('USER_MANUAL.md');
const statusMd = readText('PROJECT_STATUS.md');

check('Version sync in assets/js/config.js', configJs.includes("APP_VERSION: '" + expectedVer + "'") && configJs.includes("APP_UPDATED: '" + expectedDate + "'"));
check('Version sync in gas/Config.gs', gasConfig.includes("APP_VERSION: '" + expectedVer + "'") && gasConfig.includes("RELEASE_DATE: '" + expectedDate + "'"));
check('Version & cache-bust (?v=' + expectedNum + ') in index.html', indexHtml.includes('?v=' + expectedNum) && indexHtml.includes(expectedVer + ' (' + expectedDate + ')'));
check('Version sync in USER_MANUAL.md', manualMd.includes(expectedVer + ' (' + expectedDate + ')'));
check('Version sync in PROJECT_STATUS.md', statusMd.includes(expectedVer + ' (' + expectedDate + ')'));

// 2. Syntax & Line Budget Audit for all .js and .gs modules
const codeFiles = [
  ...listFiles(path.join(ROOT, 'assets'), ['.js']),
  ...listFiles(path.join(ROOT, 'gas'), ['.gs'])
];

for (const filePath of codeFiles) {
  const rel = path.relative(ROOT, filePath);
  const src = fs.readFileSync(filePath, 'utf8');
  const lines = src.split(/\r?\n/).length;

  let syntaxOk = true;
  let syntaxErr = '';
  try {
    new vm.Script(src, { filename: rel });
  } catch (e) {
    syntaxOk = false;
    syntaxErr = e.message;
  }
  check('Syntax OK: ' + rel, syntaxOk, syntaxErr);
  check('Line budget <= 500: ' + rel + ' (' + lines + ' lines)', lines <= 500, 'Exceeded 500 lines');

  const hasLazyPlaceholder = /\/\/\s*\.\.\.\s*(rest|existing|more)/i.test(src);
  check('Zero lazy placeholder: ' + rel, !hasLazyPlaceholder);
}

// 3. Zero Hardcoded Secrets / Sheet IDs / Admin Passcode / Employee PII in Repo
const clientFiles = [
  path.join(ROOT, 'index.html'),
  ...listFiles(path.join(ROOT, 'assets'), ['.js'])
];
const allRepoTextFiles = [
  ...clientFiles,
  ...listFiles(path.join(ROOT, 'gas'), ['.gs']),
  path.join(ROOT, 'USER_MANUAL.md'),
  path.join(ROOT, 'PROJECT_STATUS.md'),
  path.join(ROOT, 'DEPLOYMENT_GUIDE.md')
];
const secretPatterns = [
  /AIza[0-9A-Za-z_-]{20,}/,
  /\bAQ\.[0-9A-Za-z_-]{10,}/,
  /ADMIN_PASSCODE\s*[:=]\s*['"][^'"]+['"]/i,
  /docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]{25,}/
];
let repoSecretLeak = false;
for (const rf of allRepoTextFiles) {
  const txt = fs.readFileSync(rf, 'utf8');
  if (secretPatterns.some(rx => rx.test(txt))) repoSecretLeak = path.relative(ROOT, rf);
}
check('Zero hardcoded API keys/Sheet URLs/Admin Passcode in public repo files', !repoSecretLeak, 'Leak in ' + repoSecretLeak);
check('Zero real employee PII table in gas/SeedService.gs ([PDPA-DATA-GUARD])',
  !readText('gas/SeedService.gs').includes('TWP_INITIAL_EMPLOYEES'));

// 4. Zero Unguarded Destructive Calls in GAS
const gasFiles = listFiles(path.join(ROOT, 'gas'), ['.gs']);
let destructFound = false;
for (const gf of gasFiles) {
  const txt = fs.readFileSync(gf, 'utf8');
  if (/\.(clearContent|deleteRow|deleteRows|deleteSheet|setTrashed)\s*\(/.test(txt)) {
    destructFound = path.relative(ROOT, gf);
  }
}
check('Zero unguarded destructive GAS calls ([GAS-ZERO-DESTRUCT])', !destructFound, 'Found in ' + destructFound);

// 5. Dual-Company Branding, Mon-Thu Schedule, Security, PDPA, Sync Guard, A4 Print & Manual
const gasAll = gasFiles.map(f => fs.readFileSync(f, 'utf8')).join('\n');
const clientAll = clientFiles.map(f => fs.readFileSync(f, 'utf8')).join('\n');
const cssAll = listFiles(path.join(ROOT, 'assets', 'css'), ['.css']).map(f => fs.readFileSync(f, 'utf8')).join('\n');

check('Both brand logo files exist (twp-logo.png & twpnex-logo.png)',
  fs.existsSync(path.join(ROOT, 'assets', 'img', 'twp-logo.png')) && fs.existsSync(path.join(ROOT, 'assets', 'img', 'twpnex-logo.png')));
check('Dual-company themes present in theme.css (TWP Indigo + PEEDOO TWPnex)',
  cssAll.includes('[data-company="TWP"]') && cssAll.includes('[data-company="PEEDOO"]'));
check('Specific-Month Mon-Thu schedule implemented on Client & GAS Server',
  clientAll.includes('isMonThuFridayOff') && gasAll.includes('isMonThuFridayOffServer') && clientAll.includes('mon_thu_months_json'));
check('Force First-Login Password Change enforced on Client & GAS Server',
  clientAll.includes('openForceFirstLoginPasswordModal') && gasAll.includes('ERR_PASSWORD_CHANGE_REQUIRED') && gasAll.includes('must_change_password'));
check('CSP meta tag present in index.html', indexHtml.includes('Content-Security-Policy'));
check('PDPA badge & anti-sensitive-PII warning present', clientAll.includes('มาตรฐานคุ้มครองข้อมูลส่วนบุคคล (PDPA)') && clientAll.includes('ไม่มีนโยบายขอเลขประจำตัวประชาชน'));
check('No unauthorized National ID / Bank Account input fields', !/id=["'][^"']*(national.?id|citizen.?id|bank.?account)[^"']*["']/i.test(indexHtml));
check('Sync Reminder Popup & persistent status pill present', clientAll.includes('openSyncReminderPopup') && indexHtml.includes('id="syncStatusPill"'));
check('UTF-8 BOM CSV export present ([THAI-CSV-BOM])', clientAll.includes('\\uFEFF'));
check('A4 Sarabun print & Touch Signature CSS present', cssAll.includes('@media print') && cssAll.includes('touch-action: none'));
check('GAS 3-Step Cyber Shield present (Lockdown, Sanitize, LockService, Audit)',
  gasAll.includes('isSystemLocked') && gasAll.includes('sanitizeSheetCell') && gasAll.includes('LockService.getScriptLock') && gasAll.includes('Security_Audit_Log'));
check('USER_MANUAL.md has >= 30 lines and 7 sections', manualMd.split(/\r?\n/).length >= 30 && manualMd.includes('## 7.'));
check('White-Label & Hosting package present (manifest.json, .nojekyll, DEPLOYMENT_GUIDE.md)',
  fs.existsSync(path.join(ROOT, 'manifest.json')) && fs.existsSync(path.join(ROOT, '.nojekyll')) && fs.existsSync(path.join(ROOT, 'DEPLOYMENT_GUIDE.md')));
check('Zero-Trust FileProxy & Automated NotifyService present in GAS',
  gasAll.includes('handleGetAuthorizedFile') && gasAll.includes('notifyOnLeaveSubmitted') && gasAll.includes('handleSaveQuotaOverride'));
check('Strict Landing Gate isolation (screen-hidden prevents lg:grid override)',
  indexHtml.includes('id="appShellScreen" class="screen-hidden') && cssAll.includes('.screen-hidden'));
check('Admin-only GAS config hidden on Landing Gate ([GAS-CONFIG-ADMIN-ONLY])',
  indexHtml.includes('id="apiConfigDetails" class="hidden') && clientAll.includes('adminSaveGasUrlBtn') && clientAll.includes('setup=admin'));
check('Frontend CSV/Excel export formula shield & Idle Auto-Logout ([SEC-API-SHIELD])',
  clientAll.includes('sanitizeExportCell') && clientAll.includes('startIdleWatcher'));
check('Data-Backed SWOT & Approval SLA KPI present (data-analytics-reporting)',
  clientAll.includes('buildDataBackedSwot') && clientAll.includes('avgApprovalDays'));
check('Deployment Location Map present in PROJECT_STATUS.md ([DEPLOY-LOCATION-MAP])',
  statusMd.includes('Deployment Location Map'));

// 6. Cross-File Startup DOM Contract Check
const requiredDomIds = [
  'landingGateScreen', 'appShellScreen', 'landingLogoSlot', 'sidebarLogoSlot', 'landingHealthPill',
  'landingOnlinePill', 'landingOnlineText', 'loginErrorBox', 'tabLoginStaff', 'tabLoginAdmin',
  'loginUsernameGroup', 'loginPasswordLabel', 'loginForm', 'loginUsername', 'loginPassword',
  'loginSubmitBtn', 'apiConfigDetails', 'gasApiUrlInput', 'saveApiUrlBtn', 'appSidebar',
  'mobileSidebarBackdrop', 'sidebarUserGreeting', 'sidebarUserName', 'sidebarUserRole',
  'sidebarCompanyTag', 'navBtnEmployee', 'navBtnHr', 'navBtnReports', 'navBtnAdmin',
  'openProfileSigBtn', 'openChangePwBtn', 'logoutBtn', 'versionRefreshBanner', 'versionRefreshText',
  'versionRefreshBtn', 'mobileMenuBtn', 'sidebarToggleIcon', 'sidebarCloseMobileBtn', 'globalBusyBar',
  'presenceCountPill', 'presenceCountText', 'topbarCompanySwitcher', 'syncStatusPill',
  'manualPullBtn', 'announcementBellBtn', 'announcementBellBadge', 'mainViewContainer', 'modalRoot', 'toastStack', 'a4PrintRoot'
];
const missingIds = requiredDomIds.filter(id => !indexHtml.includes('id="' + id + '"'));
check('Cross-file startup DOM IDs all exist in index.html', missingIds.length === 0, 'Missing: ' + missingIds.join(', '));

console.log('\n==================================================');
console.log('SUMMARY: ' + passCount + ' PASS | ' + failCount + ' FAIL');
console.log('==================================================');
process.exit(failCount === 0 ? 0 : 1);
