# คู่มือการติดตั้งและ Deploy ระบบ (`Personel Leave TP`)

ระบบออกแบบเป็น **Profile A (Zero-Build HTML5 + GAS)** สามารถนำขึ้น GitHub Pages / Netlify / Cloudflare Pages ได้ทันทีโดยไม่ต้อง Compile และเชื่อมกับ Google Sheet + Google Drive ที่เตรียมไว้แล้ว

---

## ขั้นที่ 1: ติดตั้ง Google Apps Script Backend (5 นาที)

1. เปิด Google Sheet **Personel Leave TP** ใน Google Drive ส่วนตัวขององค์กร
2. ไปที่เมนู **Extensions (ส่วนขยาย) → Apps Script**
3. สร้างไฟล์ `.gs` ให้ครบทั้ง **13 ไฟล์** และคัดลอกโค้ดจากโฟลเดอร์ `gas/` มาวางให้ครบ:
   1. `Config.gs`
   2. `SecurityService.gs`
   3. `DbService.gs`
   4. `AuthService.gs`
   5. `LeaveCalcService.gs`
   6. `LeaveService.gs`
   7. `AdminService.gs`
   8. `FileProxyService.gs`
   9. `HolidayOcrService.gs`
   10. `NotifyService.gs`
   11. `Triggers.gs`
   12. `SeedService.gs`
   13. `Code.gs`
4. กด **Save (Ctrl+S)** ทั้งหมด
5. ตั้งค่า **Script Properties** (ป้องกันการฝังรหัสลับในโค้ดตาม `[PASSCODE-SERVER-ONLY]`):
   - ไปที่เมนู **Project Settings (เฟืองซ้ายล่าง) → Script Properties → Add script property** แล้วเพิ่มค่าต่อไปนี้:
     - `MASTER_SHEET_ID` = `<ID ของ Google Sheet Personel Leave TP>`
     - `WORKSPACE_FOLDER_ID` = `<ID ของโฟลเดอร์ Google Drive Personel Leave TP>`
     - `ADMIN_PASSCODE` = รหัสผู้ดูแลระบบที่กำหนดไว้ *(เมื่อ Admin ล็อกอินครั้งแรก ระบบจะแปลงเป็น `ADMIN_PASSCODE_HASH` แบบ SHA-256 และลบค่าข้อความธรรมดาทิ้งให้อัตโนมัติ)*
     - `ADMIN_EMAIL` = อีเมลผู้ดูแลระบบสำหรับรับแจ้งเตือนความปลอดภัย
   - หรือจะรันฟังก์ชัน `configureScriptProperties(sheetId, folderId, adminEmail, adminPasscode)` ใน Apps Script Editor ครั้งเดียวก็ได้
6. เลือกฟังก์ชัน **`setupMasterHubDb`** แล้วกด **Run** 1 ครั้ง (กดยินยอมสิทธิ์ Google Account) เพื่อยืนยันแท็บทั้ง 8 แท็บและโฟลเดอร์ Drive ย่อยทั้ง 4 โฟลเดอร์ (`01_Medical_Attachments`, `02_Signatures`, `03_A4_Leave_Archives`, `99_System_Backups`)
   - *(หากต้องการให้ GAS เติมพนักงานที่ยังไม่มีใน Sheet อัตโนมัติ สามารถรัน `seedTwpEmployeesAndDefaults()` ได้อย่างปลอดภัย ไม่ทับข้อมูลเดิม)*
7. เลือกฟังก์ชัน **`installSecurityAndBackupTriggers`** แล้วกด **Run** 1 ครั้ง เพื่อเปิดระบบสำรองข้อมูลอัตโนมัติรายวันเวลา 02:00 น. และ Security Watchdog เวลา 03:00 น.

---

## ขั้นที่ 2: Deploy เป็น Web App (`Execute as: Me` + `Anyone`)

1. ใน Apps Script กด **Deploy → New deployment**
2. เลือกประเภทเป็น **Web app**:
   - **Description:** `v1.0.0 TWP & Pedoed Leave System`
   - **Execute as:** `Me` (บัญชีเจ้าของไฟล์)
   - **Who has access:** `Anyone` (ทุกคน — จำเป็นสำหรับหน้าเว็บ Frontend ภายนอก โดยระบบตรวจสอบสิทธิ์ด้วย Token เข้ารหัสฝั่งเซิร์ฟเวอร์ 100%)
3. กด **Deploy** และคัดลอก **Web app URL** (ลงท้ายด้วย `/exec`)
4. ทดสอบเปิดลิงก์ `<WEB_APP_URL>?action=pingHealth` บนเบราว์เซอร์ ต้องเห็น JSON `"ok": true, "status": "healthy"`

---

## ขั้นที่ 3: เชื่อมต่อและเผยแพร่หน้าเว็บ Frontend

1. นำลิงก์ `/exec` ที่ได้ไปใส่ในช่อง **`DEFAULT_API_URL`** ในไฟล์ `assets/js/config.js` (หรือวางผ่านเมนู **ตั้งค่าการเชื่อมต่อเซิร์ฟเวอร์** บนหน้าแรกของแอปก็ได้)
2. อัปโหลดโฟลเดอร์โปรเจกต์ขึ้น **GitHub Pages** (มี `.nojekyll` พร้อมแล้ว) หรือ **Netlify Drop**
3. นำลิงก์หน้าเว็บจริงไปกรอกในหน้า **จัดการหลังบ้าน → ลิงก์เว็บไซต์สาธารณะ** เพื่อให้ปุ่มเปิดระบบในอีเมลแจ้งเตือนทำงานครบวงจร

---

## ขั้นที่ 4: การจัดการฉุกเฉินและการย้อนกลับภายใน 2 นาที

- **ย้อนเวอร์ชัน GAS:** `Deploy → Manage deployments → Edit → เลือก Version เดิม → Deploy`
- **ปลดล็อกบัญชี Admin กรณีกรอกผิดครบ 5 ครั้ง:** รัน `resetAuthLockout('admin')` ใน Apps Script
- **ปิดระบบฉุกเฉิน (Kill-Switch):** รัน `activateEmergencyLockdown('ระบุเหตุผล')` เพื่อระงับการเขียนและยกเลิก Token ทั้งหมดทันที และรัน `deactivateEmergencyLockdown()` เมื่อตรวจสอบเรียบร้อยแล้ว
