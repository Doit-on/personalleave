/**
 * ============================================================================
 * TWP & Pedoed Employee Leave System — Batch Sheet I/O, Lock & Drive Pipeline
 * Implements [GAS-LOCK-FAST], [GAS-QUOTA-BATCH], [GAS-IDEMPOTENT], [SHEET-NO-BASE64]
 * ============================================================================
 */

var TEXT_FORCE_FIELDS = {
  emp_id: true,
  approver_emp_id: true,
  actor_emp_id: true,
  start_date: true,
  end_date: true,
  holiday_date: true,
  start_time: true,
  end_time: true,
  setting_value: true,
  company_code: true
};

function withFastLock(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    throw new Error('ERR_LOCK_BUSY: ระบบกำลังประมวลผลคำขออื่นอยู่ กรุณาลองใหม่อีกครั้ง');
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function checkAndMarkIdempotency(requestId) {
  if (!requestId) return true;
  var cache = CacheService.getScriptCache();
  var key = 'IDEM_' + sha256Hex(String(requestId)).slice(0, 24);
  if (cache.get(key)) return false;
  cache.put(key, '1', 300);
  return true;
}

function getAllRecords(sheetName) {
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var results = [];

  for (var r = 1; r < values.length; r++) {
    var rowVals = values[r];
    var isEmpty = true;
    var obj = { _rowIndex: r + 1 };
    for (var c = 0; c < headers.length; c++) {
      var colName = headers[c];
      if (!colName) continue;
      var cellVal = rowVals[c];
      if (cellVal instanceof Date) {
        if (colName.indexOf('_at') !== -1 || colName === 'timestamp') {
          cellVal = Utilities.formatDate(cellVal, TWP_CONFIG.TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
        } else if (colName.indexOf('_time') !== -1) {
          cellVal = Utilities.formatDate(cellVal, TWP_CONFIG.TIMEZONE, 'HH:mm');
        } else {
          cellVal = Utilities.formatDate(cellVal, TWP_CONFIG.TIMEZONE, 'yyyy-MM-dd');
        }
      }
      if (cellVal !== '' && cellVal !== null && cellVal !== undefined) isEmpty = false;
      obj[colName] = cellVal;
    }
    if (!isEmpty) results.push(obj);
  }
  return results;
}

function formatCellForSheet(colName, val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  var str = String(val);
  if (TEXT_FORCE_FIELDS[colName] && str !== '') {
    return "'" + str.replace(/^'/, '');
  }
  return sanitizeSheetCell(str);
}

function appendRecord(sheetName, dataObj) {
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('ERR_SCHEMA_MISSING: ไม่พบแท็บ ' + sheetName);
  var headers = SHEET_SCHEMAS[sheetName] || sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var rowArr = headers.map(function (col) {
    return formatCellForSheet(col, dataObj[col]);
  });
  var nextRow = sheet.getLastRow() + 1;
  sheet.getRange(nextRow, 1, 1, rowArr.length).setValues([rowArr]);
  return nextRow;
}

function updateRecordByKey(sheetName, keyCol, keyVal, patchObj) {
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('ERR_SCHEMA_MISSING: ไม่พบแท็บ ' + sheetName);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2) return false;

  var allValues = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = allValues[0].map(function (h) { return String(h || '').trim(); });
  var keyIdx = headers.indexOf(keyCol);
  if (keyIdx === -1) return false;

  var targetKey = normalizeEmpId(keyVal);
  for (var r = 1; r < allValues.length; r++) {
    if (normalizeEmpId(allValues[r][keyIdx]) === targetKey) {
      var updatedRow = allValues[r].slice();
      for (var c = 0; c < headers.length; c++) {
        var col = headers[c];
        if (Object.prototype.hasOwnProperty.call(patchObj, col)) {
          updatedRow[c] = formatCellForSheet(col, patchObj[col]);
        } else if (TEXT_FORCE_FIELDS[col] && updatedRow[c] !== '') {
          updatedRow[c] = formatCellForSheet(col, updatedRow[c]);
        }
      }
      sheet.getRange(r + 1, 1, 1, updatedRow.length).setValues([updatedRow]);
      return true;
    }
  }
  return false;
}

function getAppSettingsMap() {
  var ss = getMasterSpreadsheet();
  var sheet = ss.getSheetByName('App_Settings');
  if (!sheet) return {};
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 2) return {};

  var displayRows = sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues();
  var headers = displayRows[0].map(function (h) { return String(h || '').trim(); });
  var keyIdx = headers.indexOf('setting_key');
  var valIdx = headers.indexOf('setting_value');
  if (keyIdx === -1 || valIdx === -1) return {};

  var map = {};
  for (var i = 1; i < displayRows.length; i++) {
    var k = String(displayRows[i][keyIdx] || '').trim();
    if (k) map[k] = String(displayRows[i][valIdx] || '').replace(/^'/, '').trim();
  }
  return map;
}

function upsertSetting(key, value, description) {
  var updated = updateRecordByKey('App_Settings', 'setting_key', key, {
    setting_value: String(value),
    updated_at: nowBangkokIso()
  });
  if (!updated) {
    appendRecord('App_Settings', {
      setting_key: key,
      setting_value: String(value),
      description: description || '',
      updated_at: nowBangkokIso()
    });
  }
}

function appendAuditLog(actor, action, targetType, targetId, detail) {
  try {
    appendRecord('Audit_Logs', {
      timestamp: nowBangkokIso(),
      actor_emp_id: actor ? actor.empId : 'SYSTEM',
      actor_name: actor ? actor.fullName : 'SYSTEM',
      action: action,
      target_type: targetType,
      target_id: targetId,
      detail: String(detail || '').slice(0, 400),
      entity_id: TWP_CONFIG.ENTITY_ID
    });
  } catch (err) {
    Logger.log('appendAuditLog error: ' + err.message);
  }
}

function getOrCreateSubFolder(parentFolder, folderName) {
  var iter = parentFolder.getFoldersByName(folderName);
  if (iter.hasNext()) return iter.next();
  return parentFolder.createFolder(folderName);
}

function uploadFileToDrive(categoryFolderName, subYear, subMonth, fileName, mimeType, base64Data) {
  var validated = validateUploadFile(fileName, mimeType, base64Data);
  var root = getWorkspaceFolder();
  var target = getOrCreateSubFolder(root, categoryFolderName);
  if (subYear) target = getOrCreateSubFolder(target, String(subYear));
  if (subMonth) target = getOrCreateSubFolder(target, String(subMonth));

  var bytes = Utilities.base64Decode(validated.cleanB64);
  var blob = Utilities.newBlob(bytes, validated.mimeType, validated.safeName);
  var file = target.createFile(blob);

  return {
    fileId: file.getId(),
    url: 'https://drive.google.com/file/d/' + file.getId() + '/view',
    thumbUrl: 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w600'
  };
}

/**
 * Idempotent, additive-only database & Drive folder setup ([GAS-ZERO-DESTRUCT]).
 */
function setupMasterHubDb() {
  var ss = getMasterSpreadsheet();
  var createdTabs = [];
  var tabNames = Object.keys(SHEET_SCHEMAS);

  for (var i = 0; i < tabNames.length; i++) {
    var name = tabNames[i];
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      createdTabs.push(name);
    }
    var cols = SHEET_SCHEMAS[name];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, cols.length).setValues([cols]);
      sheet.setFrozenRows(1);
    } else {
      // Additive right-side column migration check
      var existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) { return String(h || '').trim(); });
      for (var c = 0; c < cols.length; c++) {
        if (existingHeaders.indexOf(cols[c]) === -1) {
          sheet.getRange(1, existingHeaders.length + 1).setValue(cols[c]);
          existingHeaders.push(cols[c]);
        }
      }
    }
  }

  var root = getWorkspaceFolder();
  var folders = {};
  Object.keys(DRIVE_FOLDERS).forEach(function (k) {
    var f = getOrCreateSubFolder(root, DRIVE_FOLDERS[k]);
    folders[DRIVE_FOLDERS[k]] = f.getId();
  });

  return {
    ok: true,
    spreadsheetId: ss.getId(),
    createdTabs: createdTabs,
    folders: folders
  };
}
