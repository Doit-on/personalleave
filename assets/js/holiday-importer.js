/**
 * ============================================================================
 * TWP & Pedoed Leave System — Thai Official Holiday Presets & Multi-Format Importer
 * Supports: Auto Thai Public Holidays (2025–2030+ with Substitute Days),
 * Excel (.xlsx/.xls/.csv), Word (.docx), and Photo OCR / Side-by-Side Fallback
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};

  var LUNAR_HOLIDAYS_BY_YEAR = {
    2025: [['02-12', 'วันมาฆบูชา'], ['05-11', 'วันวิสาขบูชา'], ['07-10', 'วันอาสาฬหบูชา'], ['07-11', 'วันเข้าพรรษา']],
    2026: [['03-03', 'วันมาฆบูชา'], ['05-31', 'วันวิสาขบูชา'], ['07-29', 'วันอาสาฬหบูชา'], ['07-30', 'วันเข้าพรรษา']],
    2027: [['02-21', 'วันมาฆบูชา'], ['05-20', 'วันวิสาขบูชา'], ['07-18', 'วันอาสาฬหบูชา'], ['07-19', 'วันเข้าพรรษา']],
    2028: [['02-10', 'วันมาฆบูชา'], ['05-08', 'วันวิสาขบูชา'], ['07-06', 'วันอาสาฬหบูชา'], ['07-07', 'วันเข้าพรรษา']],
    2029: [['02-28', 'วันมาฆบูชา'], ['05-27', 'วันวิสาขบูชา'], ['07-25', 'วันอาสาฬหบูชา'], ['07-26', 'วันเข้าพรรษา']],
    2030: [['02-17', 'วันมาฆบูชา'], ['05-16', 'วันวิสาขบูชา'], ['07-14', 'วันอาสาฬหบูชา'], ['07-15', 'วันเข้าพรรษา']]
  };

  var FIXED_THAI_HOLIDAYS = [
    ['01-01', 'วันขึ้นปีใหม่'],
    ['04-06', 'วันพระบาทสมเด็จพระพุทธยอดฟ้าจุฬาโลกมหาราช (วันจักรี)'],
    ['04-13', 'วันสงกรานต์'],
    ['04-14', 'วันสงกรานต์'],
    ['04-15', 'วันสงกรานต์'],
    ['05-01', 'วันแรงงานแห่งชาติ'],
    ['05-04', 'วันฉัตรมงคล'],
    ['06-03', 'วันเฉลิมพระชนมพรรษาสมเด็จพระนางเจ้าฯ พระบรมราชินี'],
    ['07-28', 'วันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระเจ้าอยู่หัว'],
    ['08-12', 'วันเฉลิมพระชนมพรรษาสมเด็จพระบรมราชชนนีพันปีหลวง (วันแม่แห่งชาติ)'],
    ['10-13', 'วันนวมินทรมหาราช'],
    ['10-23', 'วันปิยมหาราช'],
    ['12-05', 'วันคล้ายวันพระบรมราชสมภพ ร.9 (วันพ่อแห่งชาติ)'],
    ['12-10', 'วันรัฐธรรมนูญ'],
    ['12-31', 'วันสิ้นปี']
  ];

  var THAI_MONTH_MAP = {
    'มกราคม': 1, 'ม.ค.': 1, 'มค': 1, 'jan': 1, 'january': 1,
    'กุมภาพันธ์': 2, 'ก.พ.': 2, 'กพ': 2, 'feb': 2, 'february': 2,
    'มีนาคม': 3, 'มี.ค.': 3, 'มีค': 3, 'mar': 3, 'march': 3,
    'เมษายน': 4, 'เม.ย.': 4, 'เมย': 4, 'apr': 4, 'april': 4,
    'พฤษภาคม': 5, 'พ.ค.': 5, 'พค': 5, 'may': 5,
    'มิถุนายน': 6, 'มิ.ย.': 6, 'มิย': 6, 'jun': 6, 'june': 6,
    'กรกฎาคม': 7, 'ก.ค.': 7, 'กค': 7, 'jul': 7, 'july': 7,
    'สิงหาคม': 8, 'ส.ค.': 8, 'สค': 8, 'aug': 8, 'august': 8,
    'กันยายน': 9, 'ก.ย.': 9, 'กย': 9, 'sep': 9, 'september': 9,
    'ตุลาคม': 10, 'ต.ค.': 10, 'ตค': 10, 'oct': 10, 'october': 10,
    'พฤศจิกายน': 11, 'พ.ย.': 11, 'พย': 11, 'nov': 11, 'november': 11,
    'ธันวาคม': 12, 'ธ.ค.': 12, 'ธค': 12, 'dec': 12, 'december': 12
  };

  function pad2(n) { return ('0' + n).slice(-2); }

  function normalizeYearNum(yRaw, defaultYear) {
    var y = parseInt(yRaw, 10);
    if (isNaN(y)) return defaultYear;
    if (y >= 2400) return y - 543;
    if (y < 100) return (y >= 60 ? (2500 + y - 543) : (2000 + y));
    return y;
  }

  function getThaiHolidaysForYear(year) {
    var y = Number(year) || new Date().getFullYear();
    var combined = FIXED_THAI_HOLIDAYS.concat(LUNAR_HOLIDAYS_BY_YEAR[y] || []);
    var map = {};
    combined.forEach(function (pair) { map[y + '-' + pair[0]] = pair[1]; });

    Object.keys(map).slice().forEach(function (iso) {
      var d = new Date(iso + 'T00:00:00Z');
      var dow = d.getUTCDay();
      if (dow === 0 || dow === 6) {
        var next = new Date(d.getTime());
        next.setUTCDate(next.getUTCDate() + (dow === 6 ? 2 : 1));
        var nextIso = next.getUTCFullYear() + '-' + pad2(next.getUTCMonth() + 1) + '-' + pad2(next.getUTCDate());
        if (!map[nextIso] && next.getUTCFullYear() === y) {
          map[nextIso] = 'วันหยุดชดเชย' + map[iso];
        }
      }
    });

    return Object.keys(map).sort().map(function (iso) {
      return { holiday_date: iso, holiday_name: map[iso] };
    });
  }

  function parseTextToHolidays(rawText, defaultYear) {
    var defY = Number(defaultYear) || new Date().getFullYear();
    var lines = String(rawText || '').split(/\r?\n/);
    var out = [];
    var seen = {};

    lines.forEach(function (line) {
      var clean = line.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim();
      if (clean.length < 6) return;
      var iso = '';
      var remainder = clean;

      var mIso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(clean);
      if (mIso) {
        iso = normalizeYearNum(mIso[1], defY) + '-' + pad2(Number(mIso[2])) + '-' + pad2(Number(mIso[3]));
        remainder = clean.replace(mIso[0], '').trim();
      }
      if (!iso) {
        var mSlash = /(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/.exec(clean);
        if (mSlash) {
          var mo2 = Number(mSlash[2]); var da2 = Number(mSlash[1]);
          if (mo2 >= 1 && mo2 <= 12 && da2 >= 1 && da2 <= 31) {
            iso = normalizeYearNum(mSlash[3], defY) + '-' + pad2(mo2) + '-' + pad2(da2);
            remainder = clean.replace(mSlash[0], '').trim();
          }
        }
      }
      if (!iso) {
        var mThai = /(\d{1,2})\s+([ก-๙a-zA-Z.]+)(?:\s+(\d{2,4}))?/.exec(clean);
        if (mThai) {
          var mo3 = THAI_MONTH_MAP[mThai[2].toLowerCase().trim()];
          var da3 = Number(mThai[1]);
          if (mo3 && da3 >= 1 && da3 <= 31) {
            iso = (mThai[3] ? normalizeYearNum(mThai[3], defY) : defY) + '-' + pad2(mo3) + '-' + pad2(da3);
            remainder = clean.replace(mThai[0], '').trim();
          }
        }
      }

      if (!iso || seen[iso]) return;
      var name = remainder.replace(/^[\s,|:–\-•\d.)]+/, '').replace(/^(วัน)?(จันทร์|อังคาร|พุธ|พฤหัสบดี|ศุกร์|เสาร์|อาทิตย์)\s*/i, '').trim();
      if (!name) name = 'วันหยุดประจำปี';
      seen[iso] = true;
      out.push({ holiday_date: iso, holiday_name: name.slice(0, 120) });
    });

    return out.sort(function (a, b) { return a.holiday_date.localeCompare(b.holiday_date); });
  }

  async function parseExcelOrCsvFile(file, defaultYear) {
    if (typeof XLSX === 'undefined') throw new Error('ไม่พบไลบรารี SheetJS');
    var buf = await file.arrayBuffer();
    var wb = XLSX.read(buf, { type: 'array', cellDates: true });
    var ws = wb.Sheets[wb.SheetNames[0]];
    var rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true });
    var textLines = [];
    rows.forEach(function (row) {
      if (!Array.isArray(row) || row.length === 0) return;
      var parts = row.map(function (cell) {
        if (cell instanceof Date) return cell.getFullYear() + '-' + pad2(cell.getMonth() + 1) + '-' + pad2(cell.getDate());
        return String(cell === null || cell === undefined ? '' : cell).trim();
      }).filter(Boolean);
      if (parts.length > 0) textLines.push(parts.join(' '));
    });
    return parseTextToHolidays(textLines.join('\n'), defaultYear);
  }

  async function parseDocxFile(file, defaultYear) {
    var buf = await file.arrayBuffer();
    var u8 = new Uint8Array(buf);
    var dv = new DataView(buf);
    var targetName = 'word/document.xml';
    var offset = 0;

    while (offset + 30 < u8.length) {
      if (dv.getUint32(offset, true) !== 0x04034b50) { offset++; continue; }
      var compMethod = dv.getUint16(offset + 8, true);
      var compSize = dv.getUint32(offset + 18, true);
      var nameLen = dv.getUint16(offset + 26, true);
      var extraLen = dv.getUint16(offset + 28, true);
      var nameStr = new TextDecoder('utf-8').decode(u8.slice(offset + 30, offset + 30 + nameLen));
      var dataStart = offset + 30 + nameLen + extraLen;

      if (nameStr === targetName) {
        var xmlBytes;
        if (compMethod === 0) {
          xmlBytes = u8.slice(dataStart, dataStart + compSize);
        } else if (compMethod === 8 && typeof DecompressionStream !== 'undefined') {
          var endSearch = compSize > 0 ? dataStart + compSize : u8.length;
          var ds = new DecompressionStream('deflate-raw');
          var writer = ds.writable.getWriter();
          writer.write(u8.slice(dataStart, endSearch));
          writer.close();
          var chunks = [];
          var reader = ds.readable.getReader();
          while (true) {
            var step = await reader.read();
            if (step.done) break;
            chunks.push(step.value);
          }
          var totalLen = chunks.reduce(function (s, c) { return s + c.length; }, 0);
          xmlBytes = new Uint8Array(totalLen);
          var pos = 0;
          chunks.forEach(function (c) { xmlBytes.set(c, pos); pos += c.length; });
        } else {
          throw new Error('เบราว์เซอร์ไม่รองรับการแตกไฟล์ .docx โดยตรง กรุณาคัดลอกข้อความมาวางแทน');
        }
        var xmlStr = new TextDecoder('utf-8').decode(xmlBytes);
        var plain = xmlStr.replace(/<\/w:tr>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<\/w:tc>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
        return parseTextToHolidays(plain, defaultYear);
      }
      offset = dataStart + (compSize > 0 ? compSize : 1);
    }
    throw new Error('ไม่พบเนื้อหาเอกสารภายในไฟล์ .docx กรุณาตรวจสอบไฟล์');
  }

  function openHolidayImportModal(initialMode, year) {
    var targetYear = Number(year) || new Date().getFullYear();
    var existingMap = {};
    (TWP.App.state.holidays || []).forEach(function (h) {
      if (String(h.is_active).toUpperCase() !== 'FALSE') existingMap[String(h.holiday_date).replace(/^'/, '')] = h.holiday_name || '';
    });

    var draftItems = initialMode === 'PRESET' ? getThaiHolidaysForYear(targetYear) : [];
    var previewImgUrl = '';

    function renderModalBody() {
      var rowsHtml = draftItems.map(function (it, idx) {
        var dup = Boolean(existingMap[it.holiday_date]);
        return (
          '<tr class="border-b border-[var(--outline-soft)] text-xs">' +
            '<td class="py-1.5 pr-1 text-center"><input type="checkbox" data-imp-chk="' + idx + '" ' + (dup ? '' : 'checked') + ' class="w-4 h-4" /></td>' +
            '<td class="py-1.5 px-1"><input type="date" data-imp-date="' + idx + '" class="twp-input !min-h-[36px] !py-1 text-xs font-mono-num" value="' + TWP.escHtml(it.holiday_date) + '" /></td>' +
            '<td class="py-1.5 px-1"><input type="text" data-imp-name="' + idx + '" class="twp-input !min-h-[36px] !py-1 text-xs" value="' + TWP.escHtml(it.holiday_name) + '" />' +
              (dup ? '<div class="text-[10px] text-amber-700">มีวันที่นี้ในระบบแล้ว (ข้ามอัตโนมัติ)</div>' : '') + '</td>' +
            '<td class="py-1.5 pl-1 text-right"><button type="button" data-imp-rm="' + idx + '" class="text-red-600 font-bold !min-h-[36px] px-2" aria-label="ลบแถว">✕</button></td>' +
          '</tr>'
        );
      }).join('');

      var yearOpts = [2025, 2026, 2027, 2028, 2029, 2030].map(function (y) {
        return '<option value="' + y + '" ' + (targetYear === y ? 'selected' : '') + '>พ.ศ. ' + (y + 543) + ' (' + y + ')</option>';
      }).join('');

      TWP.openModal(
        'โหลดวันหยุดราชการและนำเข้าวันหยุดแบบชุด',
        '<div class="space-y-3 text-sm">' +
          '<div class="p-3 rounded-xl bg-[var(--sidebar)] grid grid-cols-1 md:grid-cols-2 gap-3">' +
            '<div class="space-y-1.5">' +
              '<label class="block text-xs font-bold">1) ดึงวันหยุดราชการไทยประจำปี</label>' +
              '<div class="flex gap-2">' +
                '<select id="impPresetYear" class="twp-input !min-h-[40px] !py-1 text-xs">' + yearOpts + '</select>' +
                '<button type="button" id="impLoadPresetBtn" class="twp-btn-primary !text-xs whitespace-nowrap">ดึงวันหยุดปีนี้</button>' +
              '</div>' +
            '</div>' +
            '<div class="space-y-1.5">' +
              '<label class="block text-xs font-bold">2) หรืออัปโหลดไฟล์ Excel / Word (.docx) / ภาพถ่าย</label>' +
              '<input type="file" id="impHolidayFile" accept=".xlsx,.xls,.csv,.docx,image/*" capture="environment" class="twp-input !min-h-[40px] !py-1.5 text-xs" />' +
            '</div>' +
          '</div>' +
          '<details class="rounded-xl border border-[var(--outline-soft)] p-2.5">' +
            '<summary class="text-xs font-bold cursor-pointer">หรือวางข้อความประกาศวันหยุด (Copy จาก LINE / PDF)</summary>' +
            '<div class="mt-2 space-y-2">' +
              '<textarea id="impPasteBox" rows="3" class="twp-input text-xs" placeholder="ตัวอย่าง:\n1 มกราคม 2569 วันขึ้นปีใหม่\n13/04/2569 วันสงกรานต์"></textarea>' +
              '<button type="button" id="impParsePasteBtn" class="twp-btn-secondary !text-xs">แปลงข้อความเป็นตารางวันหยุด</button>' +
            '</div>' +
          '</details>' +
          '<div id="impStatusBanner" class="hidden p-2.5 rounded-xl pill-butter text-xs font-semibold"></div>' +
          (previewImgUrl ? '<div class="p-2 rounded-xl border bg-slate-50 text-center"><div class="text-[11px] text-[var(--muted)] mb-1">ภาพเอกสารต้นฉบับ</div><img src="' + previewImgUrl + '" alt="ภาพเอกสารวันหยุด" class="max-h-48 mx-auto rounded object-contain" /></div>' : '') +
          '<div class="max-h-64 overflow-y-auto border border-[var(--outline-soft)] rounded-xl p-2">' +
            '<table class="w-full text-left border-collapse">' +
              '<thead><tr class="border-b border-[var(--outline)] text-[11px] text-[var(--muted)]"><th class="w-8 text-center">เลือก</th><th class="w-36">วันที่ (ค.ศ.)</th><th>ชื่อวันหยุด</th><th class="w-8"></th></tr></thead>' +
              '<tbody>' + (rowsHtml || '<tr><td colspan="4" class="p-5 text-center text-xs text-[var(--muted)]">เลือก "ดึงวันหยุดปีนี้" หรืออัปโหลดไฟล์ด้านบน</td></tr>') + '</tbody>' +
            '</table>' +
          '</div>' +
          '<div class="flex flex-wrap items-center justify-between gap-2 pt-1">' +
            '<button type="button" id="impAddBlankRowBtn" class="twp-btn-secondary !text-xs">+ เพิ่มแถววันหยุดเอง</button>' +
            '<div class="flex gap-2">' +
              '<button type="button" onclick="TWP.closeModal()" class="twp-btn-secondary !text-xs">ยกเลิก</button>' +
              '<button type="button" id="impCommitBulkBtn" class="twp-btn-primary !text-xs">บันทึกวันหยุดที่เลือกทั้งหมด</button>' +
            '</div>' +
          '</div>' +
        '</div>',
        'max-w-3xl'
      );
      bindModalEvents();
    }

    function syncDraftFromDom() {
      draftItems.forEach(function (it, idx) {
        var dEl = document.querySelector('[data-imp-date="' + idx + '"]');
        var nEl = document.querySelector('[data-imp-name="' + idx + '"]');
        if (dEl) it.holiday_date = dEl.value;
        if (nEl) it.holiday_name = nEl.value.trim();
      });
    }

    function setBanner(msg, isErr) {
      var b = document.getElementById('impStatusBanner');
      if (!b) return;
      b.className = 'p-2.5 rounded-xl text-xs font-semibold ' + (isErr ? 'pill-error' : 'pill-sage');
      b.textContent = msg;
      b.classList.remove('hidden');
    }

    function bindModalEvents() {
      document.getElementById('impPresetYear').addEventListener('change', function (e) { targetYear = Number(e.target.value); });
      document.getElementById('impLoadPresetBtn').addEventListener('click', function () {
        targetYear = Number(document.getElementById('impPresetYear').value);
        draftItems = getThaiHolidaysForYear(targetYear);
        renderModalBody();
        setBanner('ดึงวันหยุดราชการไทย พ.ศ. ' + (targetYear + 543) + ' พร้อมวันหยุดชดเชยแล้ว ' + draftItems.length + ' วัน', false);
      });
      document.getElementById('impParsePasteBtn').addEventListener('click', function () {
        var parsed = parseTextToHolidays(document.getElementById('impPasteBox').value, targetYear);
        if (parsed.length === 0) { setBanner('ไม่พบรูปแบบวันที่ในข้อความที่วาง ลองระบุเช่น 13 เม.ย. 2569 วันสงกรานต์', true); return; }
        draftItems = parsed;
        renderModalBody();
        setBanner('แปลงข้อมูลจากข้อความสำเร็จ ' + parsed.length + ' รายการ', false);
      });
      document.getElementById('impHolidayFile').addEventListener('change', async function (ev) {
        var file = ev.target.files && ev.target.files[0];
        if (!file) return;
        var ext = (file.name.split('.').pop() || '').toLowerCase();
        setBanner('กำลังอ่านและวิเคราะห์ไฟล์ ' + file.name + '...', false);
        try {
          if (['xlsx', 'xls', 'csv'].indexOf(ext) !== -1) {
            previewImgUrl = ''; draftItems = await parseExcelOrCsvFile(file, targetYear);
            renderModalBody(); setBanner('อ่านไฟล์ Excel/CSV สำเร็จ พบวันหยุด ' + draftItems.length + ' รายการ', draftItems.length === 0);
          } else if (ext === 'docx') {
            previewImgUrl = ''; draftItems = await parseDocxFile(file, targetYear);
            renderModalBody(); setBanner('อ่านไฟล์ Word (.docx) สำเร็จ พบวันหยุด ' + draftItems.length + ' รายการ', draftItems.length === 0);
          } else if (['jpg', 'jpeg', 'png', 'webp'].indexOf(ext) !== -1) {
            var prepared = await TWP.Calc.prepareAttachmentFile(file);
            previewImgUrl = prepared.base64Data;
            var ocrRes = await TWP.Api.callGas('parseHolidayPhoto', { image: prepared, defaultYear: targetYear }, { timeoutMs: 30000 });
            var ocrItems = (ocrRes.data && ocrRes.data.items) || [];
            if (ocrItems.length > 0) draftItems = ocrItems;
            renderModalBody(); setBanner(ocrRes.message || 'โหลดภาพเอกสารเรียบร้อยแล้ว', ocrItems.length === 0);
          } else {
            setBanner('รองรับเฉพาะไฟล์ .xlsx, .xls, .csv, .docx และรูปภาพ (.jpg/.png/.webp)', true);
          }
        } catch (err) {
          setBanner('อ่านไฟล์ไม่สำเร็จ: ' + (err.message || err), true);
        }
      });
      document.getElementById('impAddBlankRowBtn').addEventListener('click', function () {
        syncDraftFromDom(); draftItems.push({ holiday_date: targetYear + '-01-01', holiday_name: '' }); renderModalBody();
      });
      document.querySelectorAll('[data-imp-rm]').forEach(function (btn) {
        btn.addEventListener('click', function () { syncDraftFromDom(); draftItems.splice(Number(btn.getAttribute('data-imp-rm')), 1); renderModalBody(); });
      });
      document.getElementById('impCommitBulkBtn').addEventListener('click', async function () {
        syncDraftFromDom();
        var selected = [];
        draftItems.forEach(function (it, idx) {
          var chk = document.querySelector('[data-imp-chk="' + idx + '"]');
          if (chk && chk.checked && it.holiday_date && it.holiday_name) selected.push(it);
        });
        if (selected.length === 0) { TWP.toast('กรุณาติ๊กเลือกอย่างน้อย 1 วันหยุดที่กรอกครบถ้วน', 'warn'); return; }
        await TWP.withButtonLoading(document.getElementById('impCommitBulkBtn'), 'กำลังบันทึกวันหยุด...', async function () {
          try {
            var res = await TWP.Api.callGas('saveHolidaysBulk', { items: selected });
            TWP.closeModal(); TWP.toast(res.message || 'นำเข้าวันหยุดเรียบร้อยแล้ว', 'success');
            await TWP.App.refreshData(true);
          } catch (err) { TWP.toast(err.message || 'บันทึกวันหยุดไม่สำเร็จ', 'error'); }
        });
      });
    }

    renderModalBody();
  }

  TWP.HolidayImporter = {
    getThaiHolidaysForYear: getThaiHolidaysForYear,
    parseTextToHolidays: parseTextToHolidays,
    openModal: openHolidayImportModal
  };

  global.TWP = TWP;
})(window);
