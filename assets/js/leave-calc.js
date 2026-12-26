/**
 * ============================================================================
 * TWP & Pedoed Leave System — Leave Day/Hour Calculator, Image Compressor & Signature Pad
 * Supports: Mon-Fri default, Admin Saturday toggle, and Specific-Month Mon-Thu (Friday Off)
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};

  function parseIso(isoStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoStr || '').trim());
    if (!m) return null;
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  }

  function toIso(d) {
    return d.getUTCFullYear() + '-' +
      ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' +
      ('0' + d.getUTCDate()).slice(-2);
  }

  function parseMinutes(hhmm) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function parseJsonArraySafe(raw) {
    if (Array.isArray(raw)) return raw;
    try {
      var parsed = JSON.parse(String(raw || '[]'));
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  /**
   * Checks whether a given YYYY-MM-DD Friday falls inside an Admin-configured Mon-Thu period
   * (either by selected YYYY-MM month or custom { start, end } date range).
   */
  function isMonThuFridayOff(isoDate, settings) {
    var d = parseIso(isoDate);
    if (!d || d.getUTCDay() !== 5) return false;
    var cfg = settings || {};
    var ym = isoDate.slice(0, 7);
    var months = parseJsonArraySafe(cfg.mon_thu_months_json);
    if (months.indexOf(ym) !== -1) return true;

    var ranges = parseJsonArraySafe(cfg.mon_thu_ranges_json);
    for (var i = 0; i < ranges.length; i++) {
      var rg = ranges[i];
      if (rg && rg.start && rg.end && isoDate >= rg.start && isoDate <= rg.end) {
        return true;
      }
    }
    return false;
  }

  /**
   * Computes net hourly duration excluding lunch break (default 12:00-13:00).
   */
  function calcHourlyFromTimes(startTime, endTime, settings) {
    var sMin = parseMinutes(startTime);
    var eMin = parseMinutes(endTime);
    if (sMin === null || eMin === null || eMin <= sMin) return 0;

    var lStart = parseMinutes((settings && settings.lunch_start_time) || '12:00');
    var lEnd = parseMinutes((settings && settings.lunch_end_time) || '13:00');
    var rawMin = eMin - sMin;
    if (lStart !== null && lEnd !== null && eMin > lStart && sMin < lEnd) {
      var overlap = Math.min(eMin, lEnd) - Math.max(sMin, lStart);
      if (overlap > 0) rawMin -= overlap;
    }
    return Math.max(0, Math.round((rawMin / 60) * 100) / 100);
  }

  /**
   * Calculates net leave days mirroring GAS LeaveCalcService.gs.
   */
  function calculateNetDays(opts) {
    var startD = parseIso(opts.startDate);
    var endD = parseIso(opts.endDate || opts.startDate);
    if (!startD || !endD) return { valid: false, message: 'กรุณาเลือกวันที่เริ่มต้นและวันที่สิ้นสุด', totalDays: 0, hours: 0 };
    if (endD.getTime() < startD.getTime()) return { valid: false, message: 'วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่มต้น', totalDays: 0, hours: 0 };

    var settings = opts.settings || {};
    var workHours = Number(settings.work_hours_per_day || 8) || 8;
    var satWorking = String(settings.saturday_is_working || 'FALSE').toUpperCase() === 'TRUE';
    var leaveType = opts.leaveType || {};
    var countWeekends = String(leaveType.count_weekends || 'FALSE').toUpperCase() === 'TRUE' || leaveType.count_weekends === true;
    var holidayMap = opts.holidayMap || {};
    var mode = String(opts.durationMode || 'FULL').toUpperCase();

    if (mode === 'HALF_AM' || mode === 'HALF_PM' || mode === 'HOURS') {
      if (toIso(startD) !== toIso(endD)) {
        return { valid: false, message: 'การลาครึ่งวันหรือรายชั่วโมงต้องเลือกเป็นวันเดียวกัน', totalDays: 0, hours: 0 };
      }
      var dowS = startD.getUTCDay();
      var isoS = toIso(startD);
      if (!countWeekends) {
        if (dowS === 0) return { valid: false, message: 'วันที่เลือกตรงกับวันอาทิตย์ (วันหยุดประจำสัปดาห์)', totalDays: 0, hours: 0 };
        if (!satWorking && dowS === 6) return { valid: false, message: 'วันที่เลือกตรงกับวันเสาร์ (วันหยุดประจำสัปดาห์)', totalDays: 0, hours: 0 };
        if (isMonThuFridayOff(isoS, settings)) return { valid: false, message: 'วันที่เลือกตรงกับวันศุกร์หยุดพิเศษตามรอบทำงาน จันทร์–พฤหัสบดี', totalDays: 0, hours: 0 };
        if (holidayMap[isoS]) return { valid: false, message: 'วันที่เลือกตรงกับวันหยุดบริษัท (' + holidayMap[isoS] + ')', totalDays: 0, hours: 0 };
      }
      if (mode === 'HALF_AM' || mode === 'HALF_PM') {
        return { valid: true, totalDays: 0.5, hours: workHours / 2, skippedHolidays: [], skippedFridays: [] };
      }
      var hrs = Number(opts.hoursCount || 0);
      if (!hrs && opts.startTime && opts.endTime) {
        hrs = calcHourlyFromTimes(opts.startTime, opts.endTime, settings);
      }
      if (hrs <= 0 || hrs > workHours) {
        return { valid: false, message: 'กรุณาระบุชั่วโมงลาระหว่าง 0.5 ถึง ' + workHours + ' ชั่วโมง', totalDays: 0, hours: 0 };
      }
      return { valid: true, totalDays: Math.round((hrs / workHours) * 100) / 100, hours: hrs, skippedHolidays: [], skippedFridays: [] };
    }

    var workingDays = 0;
    var skippedHolidays = [];
    var skippedFridays = [];
    var cursor = new Date(startD.getTime());
    var guard = 0;
    while (cursor.getTime() <= endD.getTime() && guard < 400) {
      guard++;
      var dow = cursor.getUTCDay();
      var iso = toIso(cursor);
      if (countWeekends) {
        workingDays++;
      } else if (holidayMap[iso]) {
        skippedHolidays.push(iso + ' (' + holidayMap[iso] + ')');
      } else if (isMonThuFridayOff(iso, settings)) {
        skippedFridays.push(iso);
      } else if (dow !== 0 && (satWorking || dow !== 6)) {
        workingDays++;
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    if (workingDays <= 0) {
      return { valid: false, message: 'ช่วงวันที่เลือกตรงกับวันหยุดทั้งหมด ไม่มีวันทำงาน', totalDays: 0, hours: 0 };
    }
    return {
      valid: true,
      totalDays: workingDays,
      hours: workingDays * workHours,
      skippedHolidays: skippedHolidays,
      skippedFridays: skippedFridays
    };
  }

  /**
   * Client-side Image Auto-Compression (<= 1600px, JPEG 0.78, ~200-500 KB) ([SHEET-NO-BASE64]).
   */
  function prepareAttachmentFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file) return resolve(null);
      var ext = (file.name.split('.').pop() || '').toLowerCase();
      var allowed = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];
      if (allowed.indexOf(ext) === -1) {
        return reject(new Error('รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG, WEBP) และเอกสาร PDF เท่านั้น'));
      }
      if (ext === 'pdf') {
        if (file.size > 5 * 1024 * 1024) return reject(new Error('ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MB'));
        var pdfReader = new FileReader();
        pdfReader.onload = function () {
          resolve({ fileName: file.name, mimeType: 'application/pdf', base64Data: pdfReader.result, sizeKb: Math.round(file.size / 1024) });
        };
        pdfReader.onerror = function () { reject(new Error('ไม่สามารถอ่านไฟล์ PDF ได้')); };
        pdfReader.readAsDataURL(file);
        return;
      }

      var imgReader = new FileReader();
      imgReader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var maxDim = 1600;
          var w = img.width;
          var h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          var dataUrl = canvas.toDataURL('image/jpeg', 0.78);
          var baseName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
          resolve({
            fileName: baseName,
            mimeType: 'image/jpeg',
            base64Data: dataUrl,
            sizeKb: Math.round((dataUrl.length * 0.75) / 1024)
          });
        };
        img.onerror = function () { reject(new Error('ไฟล์รูปภาพเสียหายหรือไม่รองรับ')); };
        img.src = imgReader.result;
      };
      imgReader.onerror = function () { reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้')); };
      imgReader.readAsDataURL(file);
    });
  }

  /**
   * Touch Signature Pad controller (transparent PNG <= 50 KB, touch-action: none).
   */
  function createSignaturePad(canvasEl) {
    if (!canvasEl) return null;
    var ratio = Math.max(window.devicePixelRatio || 1, 1);
    var rect = canvasEl.getBoundingClientRect();
    var cssW = rect.width || 360;
    var cssH = rect.height || 150;
    canvasEl.width = Math.round(cssW * ratio);
    canvasEl.height = Math.round(cssH * ratio);

    var ctx = canvasEl.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1B1D3B';
    ctx.lineWidth = 2.4;

    var drawing = false;
    var hasStroke = false;

    function getPos(ev) {
      var r = canvasEl.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    }

    function onDown(ev) {
      ev.preventDefault();
      drawing = true;
      var p = getPos(ev);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      if (canvasEl.setPointerCapture) {
        try { canvasEl.setPointerCapture(ev.pointerId); } catch (e) { /* pointer capture optional */ }
      }
    }

    function onMove(ev) {
      if (!drawing) return;
      ev.preventDefault();
      var p = getPos(ev);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      hasStroke = true;
    }

    function onUp() { drawing = false; }

    canvasEl.addEventListener('pointerdown', onDown);
    canvasEl.addEventListener('pointermove', onMove);
    canvasEl.addEventListener('pointerup', onUp);
    canvasEl.addEventListener('pointercancel', onUp);

    return {
      isEmpty: function () { return !hasStroke; },
      clear: function () {
        ctx.clearRect(0, 0, cssW, cssH);
        hasStroke = false;
      },
      toPngDataUrl: function () {
        if (!hasStroke) return '';
        var exportCanvas = document.createElement('canvas');
        exportCanvas.width = 360;
        exportCanvas.height = 140;
        var ectx = exportCanvas.getContext('2d');
        ectx.drawImage(canvasEl, 0, 0, 360, 140);
        return exportCanvas.toDataURL('image/png');
      }
    };
  }

  TWP.Calc = {
    parseJsonArraySafe: parseJsonArraySafe,
    isMonThuFridayOff: isMonThuFridayOff,
    calcHourlyFromTimes: calcHourlyFromTimes,
    calculateNetDays: calculateNetDays,
    prepareAttachmentFile: prepareAttachmentFile,
    createSignaturePad: createSignaturePad
  };

  global.TWP = TWP;
})(window);
