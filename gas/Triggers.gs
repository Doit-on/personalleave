/**
 * ============================================================================
 * TWP & Pedoed Employee Leave System — Nightly Backup & Security Watchdog
 * Implements Step 2 & Step 3 of [SEC-ALERT-RECOVER]
 * ============================================================================
 */

function installSecurityAndBackupTriggers() {
  var existing = ScriptApp.getProjectTriggers();
  var hasBackup = false;
  var hasWatchdog = false;

  for (var i = 0; i < existing.length; i++) {
    var fn = existing[i].getHandlerFunction();
    if (fn === 'nightlyBackupSheets') hasBackup = true;
    if (fn === 'nightlySecurityWatchdog') hasWatchdog = true;
  }

  if (!hasBackup) {
    ScriptApp.newTrigger('nightlyBackupSheets')
      .timeBased().everyDays(1).atHour(2).inTimezone(TWP_CONFIG.TIMEZONE).create();
  }
  if (!hasWatchdog) {
    ScriptApp.newTrigger('nightlySecurityWatchdog')
      .timeBased().everyDays(1).atHour(3).inTimezone(TWP_CONFIG.TIMEZONE).create();
  }
  return { backupTriggerInstalled: true, watchdogTriggerInstalled: true };
}

function nightlyBackupSheets() {
  try {
    var ss = getMasterSpreadsheet();
    var root = getWorkspaceFolder();
    var backupRoot = getOrCreateSubFolder(root, DRIVE_FOLDERS.BACKUPS);
    var ym = Utilities.formatDate(new Date(), TWP_CONFIG.TIMEZONE, 'yyyy-MM');
    var stamp = Utilities.formatDate(new Date(), TWP_CONFIG.TIMEZONE, 'yyyyMMdd_HHmm');
    var monthFolder = getOrCreateSubFolder(backupRoot, ym);

    var srcFile = DriveApp.getFileById(ss.getId());
    var copyName = ss.getName() + '_BAK_' + stamp;
    var copyFile = srcFile.makeCopy(copyName, monthFolder);

    if (copyFile && copyFile.getSize() >= 0) {
      appendSecurityLog('NIGHTLY_BACKUP', 'SYSTEM', 'nightlyBackupSheets', 'OK', 'Created ' + copyName);
    }
    return { ok: true, backupFileId: copyFile.getId(), backupName: copyName };
  } catch (err) {
    appendSecurityLog('NIGHTLY_BACKUP', 'SYSTEM', 'nightlyBackupSheets', 'ERROR', err.message);
    sendAdminSecurityAlert('Nightly Backup Failed', 'Error: ' + err.message);
    throw err;
  }
}

function nightlySecurityWatchdog() {
  var findings = [];
  try {
    var ss = getMasterSpreadsheet();
    var sheetFile = DriveApp.getFileById(ss.getId());
    if (sheetFile.getSharingAccess() !== DriveApp.Access.PRIVATE) {
      sheetFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
      findings.push('Sheet sharing drifted from PRIVATE — auto-reverted to PRIVATE.');
    }

    var rootFolder = getWorkspaceFolder();
    if (rootFolder.getSharingAccess() !== DriveApp.Access.PRIVATE) {
      rootFolder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
      findings.push('Drive folder sharing drifted from PRIVATE — auto-reverted to PRIVATE.');
    }

    var props = PropertiesService.getScriptProperties();
    var watchedTabs = ['Employees', 'Leave_Requests'];
    for (var i = 0; i < watchedTabs.length; i++) {
      var tab = watchedTabs[i];
      var sh = ss.getSheetByName(tab);
      if (!sh) continue;
      var curRows = Math.max(sh.getLastRow() - 1, 0);
      var prevKey = 'WATCH_ROWS_' + tab;
      var prevRows = Number(props.getProperty(prevKey) || '0');
      if (prevRows > 0 && curRows < prevRows) {
        var dropped = prevRows - curRows;
        if (dropped > 20 || (dropped / prevRows) > 0.1) {
          findings.push('Row-drop anomaly in ' + tab + ': ' + prevRows + ' -> ' + curRows);
        }
      }
      props.setProperty(prevKey, String(curRows));
    }

    if (findings.length > 0) {
      var summary = findings.join(' | ');
      appendSecurityLog('PERMISSION_DRIFT', 'SYSTEM', 'nightlySecurityWatchdog', 'ALERT', summary);
      sendAdminSecurityAlert('CRITICAL: Nightly Security Watchdog Findings', summary);
    } else {
      appendSecurityLog('WATCHDOG_CHECK', 'SYSTEM', 'nightlySecurityWatchdog', 'OK', 'All permissions PRIVATE & row counts healthy');
    }
    return { ok: true, findings: findings };
  } catch (err) {
    appendSecurityLog('WATCHDOG_CHECK', 'SYSTEM', 'nightlySecurityWatchdog', 'ERROR', err.message);
    sendAdminSecurityAlert('Nightly Watchdog Error', err.message);
    throw err;
  }
}
