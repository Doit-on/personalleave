/**
 * ============================================================================
 * TWP & Pedoed Leave System — Holiday Document Photo OCR (Zero-Billing Guarded)
 * Supports Google AI Studio Free-Tier Keys via x-goog-api-key + 100% Free Fallback
 * ============================================================================
 */

function handleParseHolidayPhoto(actor, payload) {
  requireAdminPrivilege(actor, 'parseHolidayPhoto');
  var apiKey = getScriptProp('GEMINI_API_KEY', '');
  if (!apiKey) {
    return buildJsonOutput(true, 'NO_FREE_OCR_KEY',
      'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Script Properties — สามารถวางข้อความจากภาพหรือกรอกเทียบข้างรูปภาพได้ทันที',
      { mode: 'MANUAL_FALLBACK', items: [] });
  }
  var validPrefix = apiKey.indexOf('AIza') === 0 || apiKey.indexOf('AQ.') === 0;
  if (!validPrefix || apiKey.length < 25) {
    appendSecurityLog('BILLING_GUARD', maskActor(actor.empId), 'parseHolidayPhoto', 'BLOCKED', 'Invalid Gemini API key format');
    return buildJsonOutput(false, 'ERR_INVALID_API_KEY',
      'รูปแบบ GEMINI_API_KEY ไม่ถูกต้อง (ต้องเป็นคีย์จาก Google AI Studio ที่ขึ้นต้นด้วย AQ. หรือ AIza...)', null);
  }

  var fileObj = payload && payload.image;
  if (!fileObj || !fileObj.base64Data) {
    return buildJsonOutput(false, 'ERR_VALIDATION', 'ไม่พบไฟล์รูปภาพเอกสารวันหยุด', null);
  }
  var validated = validateUploadFile(fileObj.fileName || 'holiday.jpg', fileObj.mimeType || 'image/jpeg', fileObj.base64Data);
  var targetYear = Number((payload && payload.defaultYear) || todayBangkokIso().slice(0, 4));

  var prompt =
    'Extract all Thai company/public holidays from this image. ' +
    'Convert Buddhist Era years (พ.ศ. e.g. 2569) to Gregorian YYYY (e.g. 2026). ' +
    'If year is omitted, assume ' + targetYear + '. ' +
    'Return ONLY a valid JSON array of objects with exact keys: ' +
    '[{"holiday_date":"YYYY-MM-DD","holiday_name":"ชื่อวันหยุดภาษาไทย"}]. ' +
    'No markdown fences, no commentary.';

  var endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
  var res = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': apiKey },
    muteHttpExceptions: true,
    payload: JSON.stringify({
      contents: [{
        parts: [
          { text: prompt },
          { inlineData: { mimeType: validated.mimeType, data: validated.cleanB64 } }
        ]
      }],
      generationConfig: { temperature: 0.1 }
    })
  });

  if (res.getResponseCode() !== 200) {
    return buildJsonOutput(true, 'OCR_FALLBACK',
      'ไม่สามารถอ่านภาพผ่าน AI ชั่วคราว (HTTP ' + res.getResponseCode() + ') — กรุณาใช้โหมดวางข้อความหรือกรอกเทียบข้างรูปภาพ',
      { mode: 'MANUAL_FALLBACK', items: [] });
  }

  var parsedBody = JSON.parse(res.getContentText() || '{}');
  var rawText = '';
  try { rawText = parsedBody.candidates[0].content.parts[0].text || ''; } catch (e) { rawText = ''; }

  var jsonMatch = /\[[\s\S]*\]/.exec(rawText);
  var items = [];
  if (jsonMatch) {
    try {
      var arr = JSON.parse(jsonMatch[0]);
      if (Array.isArray(arr)) {
        arr.forEach(function (it) {
          var d = String((it && it.holiday_date) || '').trim();
          var n = String((it && it.holiday_name) || '').trim();
          if (/^\d{4}-\d{2}-\d{2}$/.test(d) && n) items.push({ holiday_date: d, holiday_name: n.slice(0, 120) });
        });
      }
    } catch (e) { items = []; }
  }

  return buildJsonOutput(true, 'OK',
    items.length > 0 ? 'อ่านรายการวันหยุดจากภาพสำเร็จ ' + items.length + ' รายการ' : 'ไม่พบวันที่ชัดเจนในภาพ กรุณาตรวจสอบหรือกรอกเพิ่มเติม',
    { mode: 'AI_OCR', items: items });
}
