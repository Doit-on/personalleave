/**
 * ============================================================================
 * TWP & Pedoed Leave System — In-App Thai User Manual (7-Part Standard + A4 Print)
 * Implements [USER-MANUAL-REQUIRED] & Humanizer writing standard
 * ============================================================================
 */
(function (global) {
  'use strict';

  var TWP = global.TWP || {};

  function buildManualSectionsHtml() {
    var ver = TWP.CONFIG.APP_VERSION + ' (' + TWP.CONFIG.APP_UPDATED + ')';
    return (
      '<div class="space-y-4 text-sm leading-relaxed">' +
        '<div class="p-3 rounded-xl pill-brand flex flex-wrap items-center justify-between gap-2">' +
          '<div><strong>คู่มือการใช้งานระบบแจ้งลาหยุดพนักงาน (ไทยวัฒนาพานิช &amp; พีดูเอ็ด)</strong> • เวอร์ชัน <span class="font-mono-num">' + ver + '</span></div>' +
          '<button type="button" id="printManualA4Btn" class="twp-btn-primary !text-xs !px-3 no-print">พิมพ์ / บันทึกคู่มือ (A4)</button>' +
        '</div>' +

        '<section>' +
          '<h4 class="font-bold text-base mb-1">1. ภาพรวมระบบและสิทธิ์ผู้ใช้งาน</h4>' +
          '<p>ระบบนี้ใช้สำหรับยื่นใบลา ตรวจสอบโควตา และออกรายงานสรุปวันลาของ <strong>บริษัท สำนักพิมพ์ไทยวัฒนาพานิช จำกัด</strong> และ <strong>บริษัท พีดูเอ็ด จำกัด (Pedoed Co.,Ltd. — โลโก้ TWPnex)</strong> โทนสีและโลโก้หน้าจอจะปรับตามสังกัดบริษัทของพนักงานแต่ละคนโดยอัตโนมัติ พร้อมระบบ <strong>กำหนดผู้อนุมัติโดยตรง (หัวหน้าสายตรง)</strong> เป็นรายบุคคลได้ทุกระดับ (หากไม่ได้ระบุไว้ ระบบจะใช้สายอนุมัติ 4 ระดับอัตโนมัติ):</p>' +
          '<table class="a4-table mt-2 text-xs">' +
            '<thead><tr><th>บทบาท</th><th>การยื่นและแก้ไขใบลา</th><th>สิทธิ์การอนุมัติ</th><th>การจัดการหลังบ้าน</th></tr></thead>' +
            '<tbody>' +
              '<tr><td><strong>พนักงาน</strong></td><td>ยื่นใบลา / แก้ไขตอนรออนุมัติ / ขอยกเลิก</td><td><strong>ผู้จัดการแผนกเดียวกัน</strong> หรือ <strong>ผู้ดูแลระบบ (Admin)</strong></td><td>-</td></tr>' +
              '<tr><td><strong>ผู้จัดการแผนก</strong></td><td>ยื่นใบลา / ดูภาพรวมและรายงาน</td><td>อนุมัติพนักงานใน <strong>แผนกเดียวกัน</strong> • ใบลาตนเองส่ง <strong>ผู้จัดการทั่วไป (GM)</strong></td><td>เฉพาะผู้ที่ได้รับสิทธิ์ Admin</td></tr>' +
              '<tr><td><strong>ผู้จัดการทั่วไป (GM)</strong></td><td>ยื่นใบลา / ดูรายงานทั้ง 2 บริษัท</td><td>อนุมัติใบลา <strong>ผู้จัดการแผนก</strong> • ใบลาตนเองส่ง <strong>กรรมการผู้จัดการ (MD)</strong></td><td>ดูภาพรวมและรายงานทั้ง 2 บริษัท</td></tr>' +
              '<tr><td><strong>กรรมการผู้จัดการ (MD)</strong></td><td>แจ้งวันหยุด (อนุมัติอัตโนมัติเพื่อทราบ) / ดูรายงานทั้ง 2 บริษัท</td><td>อนุมัติใบลา <strong>ผู้จัดการทั่วไป (GM)</strong></td><td>ดูรายงานและภาพรวมทั้ง 2 บริษัท</td></tr>' +
              '<tr><td><strong>ผู้ดูแลระบบ (Admin)</strong></td><td>จัดการโครงสร้างระบบและรายชื่อพนักงาน</td><td>อนุมัติใบลาพนักงานแทนได้ / สลับสังกัดบริษัท / ตั้งรอบทำงาน จ.–พฤ.</td><td>เข้าถึงได้เต็มสิทธิ์</td></tr>' +
            '</tbody>' +
          '</table>' +
        '</section>' +

        '<section>' +
          '<h4 class="font-bold text-base mb-1">2. การเข้าสู่ระบบและป้ายสถานะ</h4>' +
          '<ol class="list-decimal pl-5 space-y-1">' +
            '<li>เปิดหน้าเว็บไซต์แล้วดูป้ายสถานะด้านบนให้ขึ้น <strong>🟢 พร้อมทำงาน</strong> (หากยังไม่เชื่อมต่อ กดหัวข้อ <strong>ตั้งค่าการเชื่อมต่อเซิร์ฟเวอร์</strong> ด้านล่างแล้ววางลิงก์ GAS Web App URL ที่ได้รับจากผู้ดูแลระบบ)</li>' +
            '<li><strong>สำหรับพนักงานและผู้บริหาร:</strong> เลือกแท็บ <strong>พนักงาน / ผู้บริหาร</strong> → กรอก <strong>ชื่อจริง (ไม่ต้องมีคำนำหน้า)</strong> → กรอก <strong>รหัสพนักงาน 5 หลัก</strong> → กดปุ่ม <strong>[เข้าสู่ระบบ]</strong> <em>(ในการเข้าใช้งานครั้งแรก ระบบจะให้ตั้งรหัสผ่านส่วนตัวใหม่อย่างน้อย 6 ตัวอักษรเพื่อความปลอดภัย)</em></li>' +
            '<li><strong>สำหรับผู้ดูแลระบบ:</strong> เลือกแท็บ <strong>ผู้ดูแลระบบ (Admin)</strong> แล้วกรอกรหัสผ่านผู้ดูแลระบบ</li>' +
          '</ol>' +
          '<p class="text-xs text-[var(--muted)] mt-1">ป้ายบนแถบด้านบน: <strong>ออนไลน์ N คน</strong> (คลิกดูยอดผู้ใช้งานแยกตามบริษัทและยอดสะสมวันนี้) | <strong>🟢 ซิงค์ล่าสุด</strong> (ข้อมูลตรงกับฐานข้อมูลกลาง) | <strong>🟠 รอซิงค์</strong> (มีรายการสำรองไว้ในเครื่อง) | <strong>🔴 ซิงค์ไม่สำเร็จ</strong> (คลิกเพื่อส่งใหม่)</p>' +
        '</section>' +

        '<section>' +
          '<h4 class="font-bold text-base mb-1">3. วิธีใช้งานหลักทีละขั้นตอน</h4>' +
          '<ol class="list-decimal pl-5 space-y-1">' +
            '<li><strong>บันทึกลายเซ็นประจำตัว:</strong> กดเมนู <strong>[ลายเซ็นดิจิทัลของฉัน]</strong> ทางซ้ายมือ เซ็นชื่อในกรอบแล้วกด <strong>[บันทึกลายเซ็นประจำตัว]</strong> ระบบจะดึงลายเซ็นไปวางบนใบลา A4 ให้โดยอัตโนมัติ</li>' +
            '<li><strong>ยื่นคำขอลาหยุด:</strong> ไปที่ <strong>[ยื่นใบลา &amp; ปฏิทิน]</strong> → เลือกประเภทการลาและรูปแบบ (<strong>เต็มวัน / ครึ่งวันเช้า / ครึ่งวันบ่าย / รายชั่วโมง</strong>) → เลือกวันที่ (ระบบหักวันหยุดเสาร์–อาทิตย์ วันหยุดบริษัท และวันศุกร์ในเดือนที่เป็นรอบ จ.–พฤ. ให้อัตโนมัติ) → กรอกเหตุผล แนบใบรับรองแพทย์ถ้าลาป่วยตั้งแต่ 3 วันขึ้นไป → กด <strong>[ส่งคำขอลาหยุด]</strong></li>' +
            '<li><strong>อนุมัติและพิมพ์ใบลา A4:</strong> ผู้จัดการ/GM/MD เข้าเมนู <strong>[อนุมัติ &amp; ฝ่ายบุคคล]</strong> → กดปุ่ม <strong>[🔔 รอฉันอนุมัติ]</strong> เพื่อกรองเฉพาะใบลาของลูกน้องในความดูแล → กด <strong>[พิจารณาอนุมัติ]</strong> เพื่อลงลายเซ็น → กด <strong>[พิมพ์ A4]</strong> ระบบจะใส่โลโก้บริษัทและจัดลายเซ็นลงช่องตรงตามตำแหน่งผู้อนุมัติ</li>' +
            '<li><strong>ดูรายงานและส่งออก:</strong> เข้าเมนู <strong>[รายงาน &amp; ส่งออก]</strong> เลือกช่วงเวลา (รายเดือน / รายไตรมาส / รายปี) และสลับบริษัทจากแถบด้านบนเพื่อดูสรุปผู้บริหาร รายบุคคล รายแผนก หรือกดส่งออกเป็น <strong>พิมพ์ / PDF A4</strong>, <strong>Excel (.xlsx)</strong> และ <strong>CSV (BOM)</strong></li>' +
            '<li><strong>ตั้งค่ารอบทำงาน จ.–พฤ. สลับบริษัท และระบุหัวหน้าสายตรง (Admin):</strong> เข้าเมนู <strong>[จัดการหลังบ้าน]</strong> → แท็บ <strong>[ตั้งค่าวันทำงาน / รอบ จ.–พฤ.]</strong> เพื่อเลือกเดือนที่หยุดวันศุกร์ หรือไปที่แท็บ <strong>[รายชื่อพนักงาน &amp; สังกัดบริษัท]</strong> เพื่อเปลี่ยนสังกัดบริษัทและระบุ <strong>ผู้อนุมัติโดยตรง</strong> ให้พนักงานแต่ละคนได้ทันที</li>' +
          '</ol>' +
        '</section>' +

        '<section>' +
          '<h4 class="font-bold text-base mb-1">4. การซิงค์ข้อมูลและกรณีอินเทอร์เน็ตขัดข้อง</h4>' +
          '<p>หากสัญญาณเน็ตหลุดระหว่างส่งใบลา ระบบจะเก็บข้อมูลร่างไว้ในเครื่องชั่วคราวและขึ้นป้าย <strong>🟠 รอซิงค์</strong> พร้อมหน้าต่างแจ้งเตือน เมื่อเน็ตกลับมาให้กดปุ่ม <strong>[ซิงค์ข้อมูลเข้าสู่ระบบตอนนี้]</strong> และรอให้ขึ้น <strong>🟢 ซิงค์ล่าสุด</strong> ก่อนปิดหน้าเว็บหรือกดออกจากระบบ</p>' +
        '</section>' +

        '<section>' +
          '<h4 class="font-bold text-base mb-1">5. คำถามที่พบบ่อยและการแก้ปัญหาเบื้องต้น</h4>' +
          '<table class="a4-table mt-1 text-xs">' +
            '<thead><tr><th>อาการที่พบ</th><th>สาเหตุที่เป็นไปได้</th><th>วิธีแก้ไขเบื้องต้น</th></tr></thead>' +
            '<tbody>' +
              '<tr><td>บัญชีถูกล็อก 15 นาที</td><td>กรอกรหัสผ่านผิดติดต่อกัน 5 ครั้ง</td><td>รอครบ 15 นาที หรือแจ้ง Admin กดปุ่ม <strong>[ปลดล็อก]</strong> ในหน้าจัดการพนักงาน</td></tr>' +
              '<tr><td>ขึ้นรหัส ERR_TIMEOUT</td><td>เซิร์ฟเวอร์เริ่มปลุกระบบใหม่หรือเน็ตช้า</td><td>รอประมาณ 5 วินาทีแล้วกด <strong>[ลองซิงค์ใหม่]</strong></td></tr>' +
              '<tr><td>วันศุกร์เลือกไม่คิดวันลา</td><td>เดือนนั้นถูกตั้งเป็นรอบทำงาน จ.–พฤ.</td><td>ตรวจสอบป้ายเดือน จ.–พฤ. บนหน้ายื่นลา หรือให้ Admin ปรับในหน้าตั้งค่า</td></tr>' +
              '<tr><td>อัปโหลดใบรับรองแพทย์ไม่ผ่าน</td><td>ไฟล์ใหญ่เกิน 5 MB หรือนามสกุลไม่รองรับ</td><td>ใช้ภาพถ่าย JPG/PNG/WEBP หรือไฟล์ PDF ขนาดไม่เกิน 5 MB</td></tr>' +
            '</tbody>' +
          '</table>' +
        '</section>' +

        '<section>' +
          '<h4 class="font-bold text-base mb-1">6. ความปลอดภัย ข้อมูลส่วนบุคคล (PDPA) และช่องทางติดต่อ</h4>' +
          '<p>กรุณาเก็บรักษารหัสผ่านส่วนตัวเป็นความลับ ข้อมูลใบลาและใบรับรองแพทย์ทั้งหมดเก็บใน Google Workspace แบบจำกัดสิทธิ์ (Restricted) และ <strong>ระบบนี้ไม่มีนโยบายขอเลขประจำตัวประชาชนหรือเลขที่บัญชีธนาคาร</strong> หากพบปัญหาหรือรหัสข้อผิดพลาด (ERR_...) กรุณาแจ้งฝ่ายกฎหมายและทรัพยากรมนุษย์ หรือผู้ดูแลระบบ</p>' +
        '</section>' +

        '<section>' +
          '<h4 class="font-bold text-base mb-1">7. เวอร์ชันและประวัติการอัปเดต</h4>' +
          '<p><strong>' + ver + ':</strong> อัปเกรดมาตรฐาน RD v2.2.10 เต็มรูปแบบ: ซ่อนการตั้งค่าเซิร์ฟเวอร์ออกจากหน้า Login 100% (ย้ายเข้าหน้าจัดการหลังบ้าน Admin), เพิ่มระบบป้องกันสูตรอันตรายตอนส่งออก Excel/CSV + ออกจากระบบอัตโนมัติเมื่อไม่ใช้งานครบ 60 นาที, และเพิ่ม <strong>Data-Backed SWOT + ตารางแผนปรับปรุง + ตัวชี้วัด SLA อนุมัติเฉลี่ย</strong> ในรายงานผู้บริหารและเอกสาร A4</p>' +
        '</section>' +
      '</div>'
    );
  }

  function openManualModal() {
    var html = buildManualSectionsHtml();
    var compCode = TWP.App ? TWP.App.resolveActiveThemeCompany() : 'TWP';
    TWP.openModal('❓ คู่มือการใช้งานระบบแจ้งลาหยุดพนักงาน', html, 'max-w-3xl');
    var printBtn = document.getElementById('printManualA4Btn');
    if (printBtn) {
      printBtn.addEventListener('click', function () {
        document.getElementById('a4PrintRoot').innerHTML =
          '<div class="a4-sheet">' +
            '<div style="margin-bottom:10pt;">' + TWP.getBrandLogoHtml(compCode, 38, { isPrint: true }) + '</div>' +
            html +
          '</div>';
        window.print();
      });
    }
  }

  TWP.Manual = { open: openManualModal };
  global.TWP = TWP;
})(window);
