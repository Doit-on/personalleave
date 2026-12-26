/**
 * ============================================================================
 * TWP & Pedoed Employee Leave System — Idempotent Defaults Setup (PDPA-Clean)
 * Zero real employee PII stored in source code ([PDPA-DATA-GUARD]).
 * Manage staff accounts securely via Admin UI -> Employees or Restricted Sheet.
 * ============================================================================
 */

/**
 * Idempotent 1-click setup for required Sheet tabs, Drive folders,
 * default 7 Thai leave types, and Mon-Fri App_Settings.
 * Additive ONLY — never deletes or overwrites existing rows ([GAS-ZERO-DESTRUCT]).
 */
function seedTwpEmployeesAndDefaults() {
  var dbInfo = setupMasterHubDb();
  var nowIso = nowBangkokIso();

  // Default 7 standard Thai Leave Types
  var existingTypes = getAllRecords('Leave_Types');
  var typeCodes = {};
  existingTypes.forEach(function (t) { typeCodes[String(t.type_code).toUpperCase()] = true; });

  var defaultTypes = [
    ['SICK', 'ลาป่วย', 30, 3, 'FALSE', 'TRUE', '#E11D48', 1],
    ['PERSONAL', 'ลากิจ', 6, 0, 'FALSE', 'TRUE', '#3A36B6', 2],
    ['ANNUAL', 'ลาพักร้อน', 6, 0, 'FALSE', 'TRUE', '#0D9488', 3],
    ['MATERNITY', 'ลาคลอด', 98, 1, 'TRUE', 'TRUE', '#D97706', 4],
    ['ORDINATION', 'ลาอุปสมบท', 15, 0, 'FALSE', 'TRUE', '#7C3AED', 5],
    ['TRAINING', 'ลาฝึกอบรม/สัมมนา', 10, 0, 'FALSE', 'TRUE', '#2563EB', 6],
    ['OTHER', 'ลาอื่นๆ / ไม่รับค่าจ้าง', 30, 0, 'FALSE', 'TRUE', '#64748B', 7]
  ];
  var typesAdded = 0;
  defaultTypes.forEach(function (dt) {
    if (typeCodes[dt[0]]) return;
    appendRecord('Leave_Types', {
      type_code: dt[0], type_name_th: dt[1], default_quota_days: dt[2],
      require_doc_after_days: dt[3], count_weekends: dt[4], is_active: dt[5],
      color_hex: dt[6], sort_order: dt[7], updated_at: nowIso
    });
    typesAdded++;
  });

  // Default Mon-Fri App_Settings
  var curSettings = getAppSettingsMap();
  var defaultSettings = {
    entity_id: TWP_CONFIG.ENTITY_ID,
    saturday_is_working: 'FALSE',
    mon_thu_months_json: '[]',
    mon_thu_ranges_json: '[]',
    work_hours_per_day: '8',
    work_start_time: '08:30',
    work_end_time: '17:30',
    lunch_start_time: '12:00',
    lunch_end_time: '13:00',
    notify_email_enabled: 'TRUE',
    webapp_public_url: '',
    departments_json: JSON.stringify([
      'แผนกบริหาร (D01)',
      'แผนกบัญชีและการเงิน (D04)',
      'แผนกกฎหมายและทรัพยากรมนุษย์ (D05)',
      'แผนกสำนักงานขายและธุรการขาย (D06)',
      'แผนกวิชาการและผลิต (D07)',
      'แผนกการขาย (D08)'
    ])
  };
  Object.keys(defaultSettings).forEach(function (k) {
    if (curSettings[k] === undefined) upsertSetting(k, defaultSettings[k], k);
  });

  return { ok: true, db: dbInfo, leaveTypesAdded: typesAdded };
}
