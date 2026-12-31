/**
 * ============================================================================
 * TWP & Pedoed Employee Leave System — Leave Calculator, Quotas & Bootstrap
 * Supports: Mon-Fri default, Sat toggle, and Specific-Month Mon-Thu (Friday Off)
 * ============================================================================
 */

function parseIsoDateUtc(isoStr) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoStr || '').trim());
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function formatUtcIsoDate(d) {
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}

function parseJsonArrayServer(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    var parsed = JSON.parse(String(raw || '[]'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

/**
 * Checks whether a YYYY-MM-DD Friday falls in an Admin-configured Mon-Thu month or range.
 */
function isMonThuFridayOffServer(isoDate, settings) {
  var d = parseIsoDateUtc(isoDate);
  if (!d || d.getUTCDay() !== 5) return false;
  var cfg = settings || {};
  var ym = isoDate.slice(0, 7);
  var months = parseJsonArrayServer(cfg.mon_thu_months_json);
  if (months.indexOf(ym) !== -1) return true;

  var ranges = parseJsonArrayServer(cfg.mon_thu_ranges_json);
  for (var i = 0; i < ranges.length; i++) {
    var rg = ranges[i];
    if (rg && rg.start && rg.end && isoDate >= rg.start && isoDate <= rg.end) return true;
  }
  return false;
}

function getHolidayDateSet() {
  var rows = getAllRecords('Company_Holidays');
  var set = {};
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].is_active).toUpperCase() === 'FALSE') continue;
    var dStr = String(rows[i].holiday_date || '').replace(/^'/, '').trim();
    if (dStr) set[dStr] = String(rows[i].holiday_name || '');
  }
  return set;
}

function getLeaveTypeByCode(typeCode) {
  var types = getAllRecords('Leave_Types');
  for (var i = 0; i < types.length; i++) {
    if (String(types[i].type_code).toUpperCase() === String(typeCode || '').toUpperCase()) return types[i];
  }
  return null;
}

function calculateNetLeaveDaysServer(params, settings, holidaySet, leaveType) {
  var startD = parseIsoDateUtc(params.start_date);
  var endD = parseIsoDateUtc(params.end_date || params.start_date);
  if (!startD || !endD) throw new Error('ERR_VALIDATION: รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)');
  if (endD.getTime() < startD.getTime()) throw new Error('ERR_VALIDATION: วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่มต้น');

  var mode = String(params.duration_mode || 'FULL').toUpperCase();
  var workHoursPerDay = Number(settings.work_hours_per_day || 8) || 8;
  var satWorking = String(settings.saturday_is_working || 'FALSE').toUpperCase() === 'TRUE';
  var countWeekends = String(leaveType.count_weekends || 'FALSE').toUpperCase() === 'TRUE';

  if (mode === 'HALF_AM' || mode === 'HALF_PM' || mode === 'HOURS') {
    if (formatUtcIsoDate(startD) !== formatUtcIsoDate(endD)) {
      throw new Error('ERR_VALIDATION: การลาครึ่งวันหรือรายชั่วโมงต้องระบุเป็นวันเดียวกัน');
    }
    var dowSingle = startD.getUTCDay();
    var isoSingle = formatUtcIsoDate(startD);
    if (!countWeekends) {
      if (dowSingle === 0 || (!satWorking && dowSingle === 6) || isMonThuFridayOffServer(isoSingle, settings) || holidaySet[isoSingle]) {
        throw new Error('ERR_VALIDATION: วันที่เลือกตรงกับวันหยุดหรือไม่ใช่วันทำงาน');
      }
    }
    if (mode === 'HALF_AM' || mode === 'HALF_PM') {
      return { totalDays: 0.5, hoursCount: workHoursPerDay / 2 };
    }
    var hrs = Number(params.hours_count || 0);
    if (isNaN(hrs) || hrs <= 0 || hrs > workHoursPerDay) {
      throw new Error('ERR_VALIDATION: จำนวนชั่วโมงลาต้องอยู่ระหว่าง 0.5 ถึง ' + workHoursPerDay + ' ชั่วโมง');
    }
    return { totalDays: Math.round((hrs / workHoursPerDay) * 100) / 100, hoursCount: Math.round(hrs * 100) / 100 };
  }

  var count = 0;
  var cursor = new Date(startD.getTime());
  var safety = 0;
  while (cursor.getTime() <= endD.getTime() && safety < 400) {
    safety++;
    var dow = cursor.getUTCDay();
    var iso = formatUtcIsoDate(cursor);
    if (countWeekends) {
      count++;
    } else {
      var isSunday = dow === 0;
      var isOffSaturday = (!satWorking && dow === 6);
      var isFriOff = isMonThuFridayOffServer(iso, settings);
      var isHoliday = Boolean(holidaySet[iso]);
      if (!isSunday && !isOffSaturday && !isFriOff && !isHoliday) count++;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  if (count <= 0) {
    throw new Error('ERR_VALIDATION: ช่วงวันที่เลือกไม่มีวันทำงาน (ตรงกับวันหยุดทั้งหมด)');
  }
  return { totalDays: count, hoursCount: count * workHoursPerDay };
}

function computeEmployeeQuotas(empId, leaveYear, leaveTypes, overrides, requests) {
  var cleanId = normalizeEmpId(empId);
  var overrideMap = {};
  for (var i = 0; i < overrides.length; i++) {
    var ov = overrides[i];
    if (normalizeEmpId(ov.emp_id) === cleanId && Number(ov.leave_year) === Number(leaveYear)) {
      overrideMap[String(ov.type_code).toUpperCase()] = ov;
    }
  }

  var usedMap = {};
  var pendingMap = {};
  for (var r = 0; r < requests.length; r++) {
    var req = requests[r];
    if (String(req.is_deleted).toUpperCase() === 'TRUE') continue;
    if (normalizeEmpId(req.emp_id) !== cleanId) continue;
    if (Number(req.leave_year) !== Number(leaveYear)) continue;
    var st = String(req.status || '').toUpperCase();
    var code = String(req.leave_type_code || '').toUpperCase();
    var days = Number(req.total_days || 0);
    if (st === 'APPROVED' || st === 'CANCEL_REQUESTED') {
      usedMap[code] = Math.round(((usedMap[code] || 0) + days) * 100) / 100;
    } else if (st === 'PENDING') {
      pendingMap[code] = Math.round(((pendingMap[code] || 0) + days) * 100) / 100;
    }
  }

  return leaveTypes
    .filter(function (lt) { return String(lt.is_active).toUpperCase() !== 'FALSE'; })
    .sort(function (a, b) { return Number(a.sort_order || 99) - Number(b.sort_order || 99); })
    .map(function (lt) {
      var code = String(lt.type_code).toUpperCase();
      var ov = overrideMap[code];
      var baseQuota = ov && ov.custom_quota_days !== '' ? Number(ov.custom_quota_days) : Number(lt.default_quota_days || 0);
      var carried = ov && ov.carried_over_days !== '' ? Number(ov.carried_over_days) : 0;
      var totalQuota = Math.round((baseQuota + carried) * 100) / 100;
      var used = usedMap[code] || 0;
      var pending = pendingMap[code] || 0;
      return {
        type_code: code,
        type_name_th: String(lt.type_name_th || code),
        quota_days: totalQuota,
        used_days: used,
        pending_days: pending,
        remaining_days: Math.round((totalQuota - used) * 100) / 100,
        require_doc_after_days: Number(lt.require_doc_after_days || 0),
        count_weekends: String(lt.count_weekends).toUpperCase() === 'TRUE',
        color_hex: String(lt.color_hex || '#3A36B6')
      };
    });
}

function hasDateOverlap(empId, startIso, endIso, excludeRequestId, existingRequests) {
  var cleanId = normalizeEmpId(empId);
  for (var i = 0; i < existingRequests.length; i++) {
    var r = existingRequests[i];
    if (String(r.is_deleted).toUpperCase() === 'TRUE') continue;
    if (normalizeEmpId(r.emp_id) !== cleanId) continue;
    if (excludeRequestId && String(r.request_id) === String(excludeRequestId)) continue;
    var st = String(r.status || '').toUpperCase();
    if (st === 'REJECTED' || st === 'CANCELLED') continue;
    var rStart = String(r.start_date || '').replace(/^'/, '');
    var rEnd = String(r.end_date || '').replace(/^'/, '');
    if (startIso <= rEnd && endIso >= rStart) return r.request_id;
  }
  return null;
}

function handleGetBootstrap(actor, payload) {
  var targetYear = Number((payload && payload.year) || todayBangkokIso().slice(0, 4));
  var settings = getAppSettingsMap();
  var leaveTypes = getAllRecords('Leave_Types');
  var overrides = getAllRecords('Leave_Quota_Overrides');
  var holidays = getAllRecords('Company_Holidays').filter(function (h) {
    return String(h.is_active).toUpperCase() !== 'FALSE';
  });
  var allEmployees = getAllRecords('Employees').filter(function (e) {
    return String(e.is_deleted).toUpperCase() !== 'TRUE';
  });
  var allRequests = getAllRecords('Leave_Requests').filter(function (r) {
    return String(r.is_deleted).toUpperCase() !== 'TRUE';
  });

  var empCompMap = {};
  allEmployees.forEach(function (e) {
    empCompMap[normalizeEmpId(e.emp_id)] = normalizeCompanyCodeServer(e.company_code);
  });

  var allowCrossCompany = canViewAllCompanies(actor);
  var actorComp = normalizeCompanyCodeServer(actor.companyCode);
  var isPrivileged = actor.role === 'MANAGER' || allowCrossCompany;
  var visibleRequests = allRequests.filter(function (req) {
    var reqEmpId = normalizeEmpId(req.emp_id);
    var reqComp = normalizeCompanyCodeServer(req.company_code || empCompMap[reqEmpId]);
    if (allowCrossCompany) return true;
    if (actor.role === 'MANAGER') {
      return reqComp === actorComp || normalizeEmpId(req.approver_emp_id) === actor.empId;
    }
    return reqEmpId === actor.empId || (reqComp === actorComp && String(req.department || '') === actor.department);
  }).map(function (req) {
    var isOwner = normalizeEmpId(req.emp_id) === actor.empId;
    var copy = {};
    Object.keys(req).forEach(function (k) {
      if (k !== '_rowIndex') copy[k] = req[k];
    });
    copy.emp_id = normalizeEmpId(copy.emp_id);
    copy.approver_emp_id = normalizeEmpId(copy.approver_emp_id);
    copy.company_code = normalizeCompanyCodeServer(copy.company_code || empCompMap[copy.emp_id]);
    if (!isPrivileged && !isOwner) {
      copy.attachment_url = '';
      copy.attachment_file_id = '';
      copy.reason = '(ลาหยุด)';
    }
    return copy;
  });

  var directory = allEmployees.filter(function (e) {
    if (allowCrossCompany) return true;
    var eid = normalizeEmpId(e.emp_id);
    return normalizeCompanyCodeServer(e.company_code) === actorComp || (actor.approverEmpId && eid === actor.approverEmpId);
  }).map(function (e) {
    return {
      emp_id: normalizeEmpId(e.emp_id),
      username: String(e.username || ''),
      full_name: String(e.full_name || ''),
      company_code: normalizeCompanyCodeServer(e.company_code),
      department: String(e.department || ''),
      position: String(e.position || ''),
      role: String(e.role || 'EMPLOYEE').toUpperCase(),
      is_admin: String(e.is_admin).toUpperCase() === 'TRUE',
      approver_emp_id: normalizeEmpId(e.approver_emp_id),
      email: isPrivileged ? String(e.email || '') : '',
      signature_url: String(e.signature_url || ''),
      status: String(e.status || 'ACTIVE').toUpperCase()
    };
  });

  var myQuotas = computeEmployeeQuotas(actor.empId, targetYear, leaveTypes, overrides, allRequests);
  var adminOverrides = (actor.role === 'ADMIN' || actor.isAdmin)
    ? overrides.map(function (ov) {
        return {
          emp_id: normalizeEmpId(ov.emp_id),
          leave_year: Number(ov.leave_year),
          type_code: String(ov.type_code || '').toUpperCase(),
          custom_quota_days: ov.custom_quota_days,
          carried_over_days: Number(ov.carried_over_days || 0),
          note: String(ov.note || ''),
          updated_at: String(ov.updated_at || '')
        };
      })
    : [];

  registerPresence(actor.empId, actor.companyCode);
  var pres = scopePresenceForActor(getPresenceStats(), actor);
  var annBundle = (typeof getBootstrapAnnouncements === 'function')
    ? getBootstrapAnnouncements(actor, allEmployees)
    : { announcements: [], adminAnnouncements: [] };

  return buildJsonOutput(true, 'OK', 'โหลดข้อมูลสำเร็จ', {
    user: {
      emp_id: actor.empId,
      username: actor.username,
      full_name: actor.fullName,
      company_code: actor.companyCode,
      department: actor.department,
      role: actor.role,
      is_admin: actor.isAdmin,
      approver_emp_id: actor.approverEmpId,
      signature_url: actor.signatureUrl
    },
    year: targetYear,
    settings: settings,
    leaveTypes: leaveTypes,
    holidays: holidays,
    quotas: myQuotas,
    quotaOverrides: adminOverrides,
    requests: visibleRequests,
    employees: directory,
    announcements: annBundle.announcements,
    adminAnnouncements: annBundle.adminAnnouncements,
    onlineCount: Math.max(pres.onlineCount, 1),
    presence: pres
  });
}
