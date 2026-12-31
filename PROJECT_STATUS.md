# PROJECT_STATUS — TWP & Pedoed Employee Leave Request System (`Personel Leave TP`)

- **Entity:** `ENT-TWP` — บริษัท สำนักพิมพ์ไทยวัฒนาพานิช จำกัด (`TWP`) & บริษัท พีดูเอ็ด จำกัด (`Pedoed Co.,Ltd.` / `TWPnex`)
- **Architecture Profile:** Profile A (Zero-Build Modular HTML5 + Tailwind CDN + Vanilla ES6 + Google Apps Script)
- **Current Version:** `v2.4.0 (2026-12-31)`
- **Target Google Sheet:** `Personel Leave TP` *(stored privately in GAS ScriptProperties `MASTER_SHEET_ID`)* — Restricted (Owner Only) • ✅ Seeded 8 Tabs + 31 Employees + 7 Leave Types + 18 Thai Holidays 2026 + Mon-Fri Settings
- **Target Google Drive Folder:** `Personel Leave TP` *(stored privately in GAS ScriptProperties `WORKSPACE_FOLDER_ID`)* — Restricted (Owner Only) • ✅ Created 4 Subfolders (`01_Medical_Attachments`, `02_Signatures`, `03_A4_Leave_Archives`, `99_System_Backups`)

---

## 1. Locked Sheet Schema Contract (8 Tabs — Append Columns on Right Only)

1. `Employees`: `emp_id | username | password_hash | full_name | department | position | role | is_admin | approver_emp_id | email | signature_file_id | signature_url | status | is_deleted | created_at | updated_at | company_code`
2. `Leave_Requests`: `request_id | emp_id | emp_name | emp_role | department | leave_type_code | leave_type_name | start_date | end_date | duration_mode | start_time | end_time | hours_count | total_days | reason | attachment_file_id | attachment_url | requester_sig_url | approver_sig_url | status | target_approver_role | approver_emp_id | approver_name | approved_at | approver_note | leave_year | is_deleted | deleted_at | deleted_by | created_at | updated_at | company_code`
3. `Leave_Types`: `type_code | type_name_th | default_quota_days | require_doc_after_days | count_weekends | is_active | color_hex | sort_order | updated_at`
4. `Leave_Quota_Overrides`: `emp_id | leave_year | type_code | custom_quota_days | carried_over_days | note | updated_at`
5. `Company_Holidays`: `holiday_id | holiday_date | holiday_name | holiday_year | is_active | created_at | updated_at`
6. `App_Settings`: `setting_key | setting_value | description | updated_at`
7. `Audit_Logs`: `timestamp | actor_emp_id | actor_name | action | target_type | target_id | detail | entity_id`
8. `Security_Audit_Log`: `timestamp | event_type | actor_masked | entity_id | action | status | detail`
9. `Announcements` *(auto-created on first publish)*: `ann_id | title | body | priority | target_company | target_dept | show_popup | expires_at | created_by | is_deleted | created_at | updated_at`
10. `Announcement_User_State` *(auto-created on first read/dismiss)*: `state_key | ann_id | emp_id | is_read | read_at | is_dismissed | dismissed_at | updated_at`

---

## 2. Deployment Location Map & 2-Minute Rollback Playbook (`[DEPLOY-LOCATION-MAP]`, `[ROLLBACK-PLAYBOOK]`)

| Layer | Location / Target (Zero Secrets) | Deploy / Update Method |
| :--- | :--- | :--- |
| **Local Workspace** | `OneDrive/Test app/Personel Leave TP` | Edit modular HTML/CSS/JS + run `node verify_standards.js` |
| **GitHub Repo & Hosting** | `https://github.com/Doit-on/personalleave` (`main`) → GitHub Pages `https://doit-on.github.io/personalleave/` *(Kept on GitHub Pages per owner directive; zero PII/secrets in repo)* | `git add/commit/tag/push origin main --tags` (auto-publishes in 1–2 min) |
| **GAS Web App Backend** | Standalone Apps Script Web App (`Execute as: Me`, `Anyone` + Server HMAC Token) → `.../AKfycbzOIog1XN6OBmnfhW4cGGtYsIMMfoR1RzHwZj1ltEvOwVudsMFIpn7J4Ee5DZUJp5Ls/exec` | Paste changed `gas/*.gs` → `Deploy > Manage deployments > Edit > New version` |
| **Database & Drive Storage** | Google Sheet `Personel Leave TP` (8 Tabs) + Drive Folder `Personel Leave TP` (4 Subfolders) — Restricted Owner-Only; IDs stored strictly in GAS `ScriptProperties` | Zero direct client access; automated nightly 3-2-1 backup to `99_System_Backups` |

- **Stable Production GAS Deployment Version:** `Version 4 (v1.3.0 — 2026-12-26)` → อัปเดตเป็น `Version 5 (v2.4.0 — 2026-12-31)` หลังเพิ่ม `gas/AnnouncementService.gs` และอัปเดต `gas/{Config,Code,AuthService,LeaveCalcService,LeaveService,FileProxyService,NotifyService}.gs` แล้ว Deploy New Version
- **Current Release Tag:** `v2.4.0` (Branch: `main`)
- **2-Minute Rollback:** Apps Script → `Deploy > Manage deployments > Edit > Version: <prior stable>` + `git revert` ฝั่ง Frontend
- **Emergency Kill-Switch:** รัน `activateEmergencyLockdown('reason')` ใน Apps Script เพื่อระงับการเขียนและหมุน `SESSION_SECRET` บังคับออกจากระบบทุกเครื่องทันที

---

## 3. Handover Status

### [DONE]
- **`v2.4.0 (2026-12-31)`**:
  - เพิ่มระบบ **ส่งอีเมลประกาศแจ้งเตือนพนักงานอัตโนมัติ (BCC ฟรีผ่าน GAS `MailApp`)** (`gas/NotifyService.gs`, `gas/AnnouncementService.gs`, `gas/Code.gs`, `assets/js/announcements.js`):
    - ส่งตรงเฉพาะกลุ่มเป้าหมาย (`target_company` / `target_dept`) แบบ BCC นอก `LockService` พร้อมธีมสีอีเมลตามบริษัทและปุ่มลิงก์เข้าสู่ระบบ
    - Admin ควบคุมได้ผ่านช่องติ๊ก **ส่งอีเมลแจ้งเตือนพนักงานกลุ่มเป้าหมายทันที** (ค่าเริ่มต้นเปิดเมื่อสร้างใหม่ / ปิดเมื่อแก้ไขเพื่อกันส่งซ้ำ) + ปุ่ม **[ส่งเมล]** รายฉบับ พร้อมรายงานยอดส่งสำเร็จและจำนวนพนักงานที่ยังไม่มีอีเมล
- **`v2.3.1 (2026-12-31)`**:
  - **Strict Company Isolation (`canViewAllCompanies`):** แยกข้อมูล 2 บริษัทเด็ดขาดตั้งแต่ฝั่ง GAS Server (`gas/AuthService.gs`, `gas/LeaveCalcService.gs`, `gas/LeaveService.gs`, `gas/FileProxyService.gs`) และหน้าเว็บ (`assets/js/app.js`, `assets/js/dashboard-view.js`, `assets/js/hr-approval-view.js`): `EMPLOYEE` และ `MANAGER` เห็นเฉพาะบริษัทที่สังกัด (รายชื่อ, ใบลา, ปฏิทิน, รายงาน, ไฟล์แนบ, ยอดออนไลน์) ส่วน `GM / MD / ADMIN` เห็นและสลับดูทั้ง 2 บริษัทได้ครบ
  - ปรับ `resetAuthLockout()` ใน `gas/AuthService.gs` ให้ default เป็น `'admin'` เมื่อรันตรงจาก Apps Script Editor
- **`v2.3.0 (2026-12-31)`**:
  - เพิ่มระบบ **กระดิ่งประกาศและ Popup แจ้งเตือนจาก Admin** (`gas/AnnouncementService.gs`, `gas/{Config,Code,LeaveCalcService}.gs`, `assets/js/announcements.js`, `assets/js/{app,admin-view}.js`, `index.html`):
    - Admin สร้าง/แก้ไข/ลบประกาศได้ในแท็บ **ประกาศแจ้งเตือน** (เลือกบริษัทเป้าหมาย, แผนก, ระดับความสำคัญ, เด้ง Popup, วันหมดอายุ) พร้อม KPI แสดง **ยอดอ่าน (X/Y คน %)**
    - พนักงานเห็น **Popup ประกาศอัตโนมัติเมื่อเข้าระบบ** (กด *รับทราบทั้งหมด* ไม่เด้งซ้ำ) + กดปุ่มกระดิ่ง `🔔` (มีป้ายตัวเลขสีแดง) ดูประกาศย้อนหลัง และกด **ลบออกจากกล่องฉัน** หรือ **ล้างที่อ่านแล้วทั้งหมด** ได้เฉพาะบุคคลแบบซิงค์ข้ามเครื่อง (ไม่กระทบผู้อื่นและไม่ลบต้นฉบับของ Admin)
    - สร้างแท็บ `Announcements` และ `Announcement_User_State` อัตโนมัติแบบ Zero-Downtime ไม่กระทบ 8 แท็บเดิม
- **`v2.2.0 (2026-12-31)`**:
  - **RD v2.2.10 Full Compliance Upgrade (Frontend + Docs — GitHub Pages retained per owner directive, zero GAS redeploy required):**
    1. `[GAS-CONFIG-ADMIN-ONLY]`: ซ่อนช่องตั้งค่า GAS URL ออกจากหน้า Login ทั้งหมด (`assets/js/auth.js` แสดงเฉพาะ `?setup=admin` กรณีฉุกเฉิน) และย้ายการจัดการ Endpoint พร้อมปุ่มทดสอบ `pingHealth` เข้าไปไว้ในหน้า *จัดการหลังบ้าน* สำหรับ Admin หลังเข้าสู่ระบบเท่านั้น (`assets/js/admin-schedule.js`)
    2. `cyber-security-shield` v2.2.10: เพิ่ม `TWP.sanitizeExportCell` / `TWP.sanitizeExportRow` ป้องกัน Formula Injection (`=+-@`) บนการส่งออก Excel/CSV ทุกหน้า (`assets/js/config.js`, `hr-approval-view.js`, `reports-view.js`) และเพิ่ม **Idle Auto-Logout 60 นาที** (`assets/js/auth.js`, `app.js`)
    3. `data-analytics-reporting`: เพิ่ม **Data-Backed SWOT (S/W/O/T จากตัวเลขจริง)**, **ตารางข้อเสนอแนะปรับปรุง**, และ **KPI ระยะเวลาอนุมัติเฉลี่ย (SLA)** ทั้งบนหน้าจอและในรายงาน A4 (`assets/js/executive-report.js`)
    4. `[DEPLOY-LOCATION-MAP]`: เพิ่มตาราง Deployment Location Map ใน `PROJECT_STATUS.md` และเพิ่มชุดตรวจอัตโนมัติ RD v2.2.10 ใน `verify_standards.js`
- **`v2.1.0 (2026-12-28)`**:
  - แยกโมดูลปฏิทินใหม่ **`assets/js/leave-calendar.js`** ตามสกิล `bento-grid-ui` (ลดขนาด `employee-view.js` ลงเหลือ ~445 บรรทัด): ปฏิทินไทล์ Bento โค้งมนไร้กรอบแยกสีชัด (วันนี้สีเข้มประจำบริษัท, ช่วงที่เลือกในฟอร์ม, วันหยุดบริษัท, วันศุกร์หยุดรอบ จ.–พฤ.), แถบสรุปสถิติประจำเดือน, ปุ่ม **[วันนี้]**, สลับมุมมอง *ของฉัน / แผนก / ทั้งบริษัท*, และ **การ์ดสรุปรายวันใต้ปฏิทิน** ที่กดดูรายชื่อคนลาและจิ้มตั้งวันเริ่ม–สิ้นสุดลาลงฟอร์มได้ทันที *(Frontend-only — ไม่ต้อง Deploy GAS ใหม่)*
- **`v2.0.0 (2026-12-28)`**:
  - ปรับโฉม UI ทั้งแอปเป็นสไตล์ **Bento Grid UI (High-Contrast Flat Widgets)** ตามสกิล `bento-grid-ui`: พื้นหลัง Bento Canvas (`#DFE3EE` ทวพ / `#E2E1DC` พีดูเอ็ด) + การ์ดสีเข้มประจำแบรนด์ (`#1C1A6B` Royal Indigo / `#121210` Obsidian + `#FFD200` TWPnex Gold) + การ์ดขาวมุมโค้ง 28px ไร้เงา ไร้เส้นขอบ + ปุ่มทรงแคปซูล Pill + ลบจุดกระพริบ idle pulse (`assets/css/theme.css`, `index.html`, `assets/js/auth.js`)
  - ยกระดับหน้าพนักงาน (`assets/js/employee-view.js`, `assets/js/config.js`) ด้วย **Bento Hero Card สรุปวันลาหลัก + วงแหวน SVG Progress Ring** (`TWP.svgRingHtml`) + ปุ่มกางสิทธิ์ลาอื่น (`+ สิทธิ์อื่น`) และปรับหน้าภาพรวม (`assets/js/dashboard-view.js`) เป็น **4-Column Bento Grid** เต็มรูปแบบ *(Frontend-only — ไม่ต้อง Deploy GAS ใหม่)*
- **`v1.3.3 (2026-12-26)`**:
  - ซ่อนกล่อง **ตั้งค่าการเชื่อมต่อเซิร์ฟเวอร์** (`#apiConfigDetails`) จากหน้าเข้าสู่ระบบพนักงานทั่วไป แสดงเฉพาะเมื่อสลับไปแท็บ **ผู้ดูแลระบบ (Admin)** หรือกรณีเชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ พร้อมล็อกโดเมนปลายทางเฉพาะ `https://script.google.com/macros/s/.../exec` (`TWP.Api.isValidGasUrl`) ป้องกันลิงก์ปลอม และเพิ่มปุ่ม **[ใช้ค่าหลัก]** (`#resetApiUrlBtn`) *(Frontend-only — ไม่ต้อง Deploy GAS ใหม่)*
- **`v1.3.2 (2026-12-26)`**:
  - เพิ่มปุ่มรูปดวงตา **แสดง/ซ่อนรหัสผ่าน** (`TWP.enhancePasswordInputs` ใน `assets/js/config.js` + `.pw-field-wrap`/`.pw-toggle-btn` ขนาด `44x44px` ใน `assets/css/theme.css`) ครอบคลุมช่องรหัสผ่านทุกจุดอัตโนมัติ: หน้าเข้าสู่ระบบ, หน้าต่างตั้งรหัสผ่านครั้งแรก, เปลี่ยนรหัสผ่านส่วนตัว และ Admin รีเซ็ตรหัสผ่าน *(Frontend-only — ไม่ต้อง Deploy GAS ใหม่)*
- **`v1.3.1 (2026-12-26)`**:
  - เพิ่มแถบกรอง **ปี พ.ศ.** ในหน้า *ปฏิทินวันหยุดบริษัท* (`assets/js/admin-view.js`): แสดงเฉพาะปีปัจจุบันโดยอัตโนมัติ (ขึ้นปีใหม่ 2570/2571 ตารางจะสลับไปปีใหม่เองโดยไม่ลบประวัติปีเก่า), แสดงจำนวนวันหยุดแต่ละปีในปุ่มเลือก (`พ.ศ. 2569`, `พ.ศ. 2570`, `ทั้งหมด`), และเชื่อมปีที่เลือกเข้ากับปุ่ม *โหลดวันหยุดราชการประจำปี* และ *นำเข้าไฟล์* *(Frontend-only — ไม่ต้อง Deploy GAS ใหม่)*
- **`v1.3.0 (2026-12-26)`**:
  - เพิ่มระบบ **Direct Line Approver Mapping (`approver_emp_id`)** ครบทุกระดับ (`EMPLOYEE → MANAGER`, `MANAGER → GM`, `GM → MD`) ทั้งสองบริษัทโดยไม่ต้องเปลี่ยน Schema Google Sheet (ใช้คอลัมน์ `approver_emp_id` ที่มีอยู่แล้ว)
  - อัปเดต GAS Backend 4 ไฟล์ (`gas/Config.gs`, `gas/AdminService.gs`, `gas/LeaveService.gs`, `gas/NotifyService.gs`): ป้องกันกำหนดตนเองเป็นผู้อนุมัติ, ล็อกสิทธิ์อนุมัติ Priority 1 (ผู้อนุมัติโดยตรง + Admin อนุมัติแทนระดับ `EMPLOYEE` กรณีเร่งด่วน) และ Fallback Priority 2 (สายอนุมัติ 4 ระดับอัตโนมัติเมื่อไม่ได้ระบุ) พร้อมส่งอีเมลแจ้งเตือนตรงถึงผู้อนุมัติที่ระบุ
  - อัปเดต Frontend (`assets/js/config.js`, `assets/js/admin-view.js`, `assets/js/hr-approval-view.js`, `assets/js/employee-view.js`, `assets/js/user-manual.js`, `index.html`): ช่องเลือก **ผู้อนุมัติโดยตรง** ในตารางและฟอร์มแก้ไขพนักงาน, ปุ่มกรองด่วน **🔔 รอฉันอนุมัติ (N)**, แสดงชื่อหัวหน้าสายตรงบนหน้ายื่นใบลาของพนักงาน, และจัดวางลายเซ็น A4 ตรงตามบทบาทจริงของผู้อนุมัติ
- **`v1.2.1 (2026-12-26)`**:
  - อัปเกรดระบบเซ็นชื่อด้วยลายมือเป็นโมดูล `assets/js/signature-pad.js` (ตรงมาตรฐานเดียวกับ `Personal Check v1.4.1`): `ResizeObserver` + exact inner-box mapping ไม่เยื้อง 100%, Quadratic Bézier + velocity/pressure width, ป้องกันเลื่อนจอบน iOS/Android, เส้นประไกด์ไลน์, ปุ่ม **↩️ ย้อนกลับทีละเส้น**, ปุ่ม **⛶ ขยายเซ็นเต็มจอ**, และ Auto-Trim & Center PNG Export ≤ 50 KB
  - ปรับ `assets/js/auth.js` ให้เปิดกรอบเซ็นลายเซ็นประจำตัวได้ทันทีไม่ต้องรอโหลดรูปลายเซ็นเก่า *(เฉพาะ Frontend — ไม่ต้อง Deploy GAS ใหม่)*
- **`v1.2.0 (2026-12-26)`**:
  - เพิ่มระบบ **Force First-Login Password Change** บังคับทั้งฝั่ง GAS Server (`gas/AuthService.gs`, `gas/SecurityService.gs`, `gas/Code.gs`) และหน้าเว็บ (`assets/js/auth.js`, `assets/js/config.js`, `assets/js/app.js`, `assets/js/api.js`): หากพนักงานยังใช้รหัสพนักงานเป็นรหัสผ่านเริ่มต้น ระบบจะเปิดหน้าต่างบังคับตั้งรหัสผ่านส่วนตัวใหม่อย่างน้อย 6 ตัวอักษร (และห้ามซ้ำรหัสพนักงาน) พร้อมออก Token ใหม่และบล็อกทุก API อื่นจนกว่าจะเปลี่ยนรหัสเสร็จ
  - ยกระดับ **PDPA Public Repository Hardening**: ลบรายชื่อพนักงานจริง 31 คนออกจาก `gas/SeedService.gs` และลบชื่อจริง/รหัส Google Sheet-Drive ID ออกจากไฟล์เอกสารและโค้ดใน GitHub สาธารณะทั้งหมด พร้อมล้างประวัติ Commit เก่าให้สะอาด 100%
- **`v1.1.0 (2026-12-26)`**:
  - ปรับสายอนุมัติทั้ง 2 บริษัทเป็น **4 ระดับตามโครงสร้างองค์กร** ทั้งฝั่ง Frontend และ GAS Server (`gas/LeaveService.gs`, `gas/AdminService.gs`, `gas/NotifyService.gs`, `gas/LeaveCalcService.gs`, `gas/FileProxyService.gs`, `assets/js/hr-approval-view.js`, `assets/js/admin-view.js`, `assets/js/employee-view.js`, `assets/js/config.js`, `assets/js/app.js`):
    - `EMPLOYEE` → ผู้จัดการแผนกเดียวกัน (`MANAGER`, same department) หรือ `Admin`
    - `MANAGER` → ผู้จัดการทั่วไป (`GM`) เท่านั้น
    - `GM` → กรรมการผู้จัดการ (`MD`) เท่านั้น
    - `MD` → แจ้งหยุดเพื่อทราบ (อนุมัติอัตโนมัติ + ส่งอีเมลแจ้ง GM/ผู้จัดการ/Admin)
  - ปรับช่องลงนามบนใบลา A4 เป็น 4 ช่องตรงบทบาท (*ผู้ขอลา / ผู้จัดการแผนก-Admin / ผู้จัดการทั่วไป GM / กรรมการผู้จัดการ MD*) และอัปเดตคู่มือ + Cache-busting `?v=1.1.0`
- **`v1.0.0 (2026-12-26)`**:
  - สร้างระบบแจ้งลาหยุดพนักงานครบทุกฟังก์ชันจากต้นแบบ `Personal Check` v1.4.0 และยกระดับเป็น **Dual-Company System** (`TWP` สำนักพิมพ์ไทยวัฒนาพานิช โทนน้ำเงิน Indigo `#3A36B6` + `PEEDOO` พีดูเอ็ด โลโก้ `TWPnex` โทนดำ-เหลืองทอง `#1D1C19` / `#FFD200`) พร้อม Dark Mode ทั้ง 2 ธีม
  - เพิ่มระบบ **Admin สลับสังกัดบริษัทให้พนักงานได้ทันที** (Dropdown ในตารางพนักงาน + ฟอร์มแก้ไข) และตัวกรองบริษัทใน Topbar / Dashboard / HR Approval / Reports / A4 Print
  - ตั้งค่าวันทำงานเริ่มต้น **จันทร์–ศุกร์** พร้อมเพิ่มฟังก์ชัน **กำหนดรอบทำงาน จันทร์–พฤหัสบดี (หยุดวันศุกร์) เฉพาะเดือนหรือช่วงวันที่** (`mon_thu_months_json`, `mon_thu_ranges_json`) คำนวณตรงกันทั้ง Client และ Server + แสดงป้ายบนปฏิทิน
  - ยกระดับ **Live Active Presence & Usage Counter** บน Topbar และ Dashboard (`ออนไลน์ขณะนี้ / เข้าใช้งานวันนี้ / แยกตามบริษัท ทวพ-พีดูเอ็ด` เก็บใน `CacheService`)
  - เตรียมรายชื่อพนักงานเริ่มต้นครบ 31 คนใน Google Sheet แบบจำกัดสิทธิ์ (6 แผนก `D01`–`D08`, รหัสผ่านเริ่มต้นเข้ารหัส `SHA256:`) และรหัส Admin ตรวจสอบฝั่งเซิร์ฟเวอร์ผ่าน `ScriptProperties` (`[PASSCODE-SERVER-ONLY]`)
  - จัดทำคู่มือการใช้งานภาษาไทยครบ 7 หัวข้อ (`USER_MANUAL.md` + `assets/js/user-manual.js`), คู่มือการ Deploy (`DEPLOYMENT_GUIDE.md`) และสคริปต์ตรวจมาตรฐานอัตโนมัติ (`verify_standards.js`)

### [KNOWN ISSUES]
- ไม่มีปัญหาค้าง (Live `pingHealth` ผ่านแล้ว 100%, ฐานข้อมูล 8 แท็บ + พนักงาน 31 คน + โฟลเดอร์ Drive 4 โฟลเดอร์พร้อมใช้งาน)

### [NEXT STEP]
- เปิด [index.html](file:///c:/Users/nipon/OneDrive/Test%20app/Personel%20Leave%20TP/index.html) หรืออัปโหลดขึ้น GitHub Pages / Netlify แล้วเข้าแท็บ **ผู้ดูแลระบบ (Admin)** เพื่อกำหนดสังกัดบริษัท **พีดูเอ็ด (`TWPnex`)** ให้พนักงานที่เกี่ยวข้อง และตั้งบทบาทหัวหน้าแผนก (`MANAGER`) เพิ่มเติมตามโครงสร้างจริง
- กำหนดเดือนที่ต้องการทำงาน **จันทร์–พฤหัสบดี (หยุดวันศุกร์)** ในแท็บ **ตั้งค่าวันทำงาน / รอบ จ.–พฤ.** ได้ทันที
