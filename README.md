# CROD GRID CARE

เว็บติดตามอุปกรณ์ชำรุด เหตุการณ์ระบบไฟฟ้า งานก่อสร้าง และรายชื่อ Standby:
https://radomboonbank.github.io/equipment-maintenance-tracker/

## บัญชีและข้อมูล

- Firebase project: `equipment-maintenance-tr-fdae3` ใช้ Firebase Authentication และ Firestore `(default)`
- บัญชีและสิทธิ์อยู่ใน `DatabaseLogin/{Firebase Auth UID}`; Firestore rules เป็นผู้บังคับสิทธิ์จริง การซ่อนปุ่มในเว็บไม่ทดแทน rules
- Super Admin และ King Admin จัดการข้อมูลตามสิทธิ์ใน rules; ผู้มีหน้าที่ `cac term` เพิ่มข้อมูลได้ ผู้ชมอ่านได้ตามข้อกำหนดของแต่ละ collection
- การจัดการสมาชิกใช้ Apps Script และ `memberVersion` ตรวจการแก้ไขชนกัน โดยไม่มีรหัสผ่านอยู่ในเอกสาร Firestore
- Username ใช้ `<username>@equipment-maintenance-tr-fdae3.firebaseapp.com` สำหรับ Firebase Auth; credential protocol v1 คือ SHA-256 UTF-8 ของ `GRID-CARE:v1:<username>:<password>`
- วันที่ภายในเก็บ ISO ค.ศ. ส่วนหน้าจอใช้ พ.ศ. และเขตเวลา `Asia/Bangkok`
- ห้ามเพิ่มข้อมูลนำเข้า ข้อมูลสำรอง รายชื่อจริง รหัสผ่าน หรือ service-account key เข้า Git

## การบันทึกและการแก้ไขพร้อมกัน

รายการที่แก้ไขมี `revision` ของข้อมูลที่เปิดฟอร์มไว้ การบันทึกใช้ Firestore transaction ตรวจรุ่นก่อนเขียน เมื่อคนอื่นแก้ไขหรือลบไปแล้วต้องเปิดรายการใหม่ก่อนบันทึก ห้ามแก้ปัญหา conflict ด้วยการดึง revision ล่าสุดมาเขียนทับข้อมูลเก่าอัตโนมัติ

การนำเข้ารายชื่อ Standby ใช้ `standby-store.js` บันทึกข้อมูลที่มีอยู่แล้วพร้อมกันทั้งชุด ไม่เกิน 400 รายการต่อครั้ง และเก็บใบรับรายการนำเข้าใน transaction เดียวกัน หากข้อมูลแม้แต่รายการเดียวเปลี่ยนไป จะยกเลิกทั้งชุด ผู้ใช้ต้องโหลดข้อมูลล่าสุดก่อนนำเข้าใหม่ การเปิดหน้าเว็บไม่เติมรายชื่อจาก seed เดิมลง Firebase อัตโนมัติ

การบันทึกอุปกรณ์สำเร็จได้โดยไม่ต้องอ่านการตั้งค่าหรือสร้างคิว Telegram การแจ้งเตือนทำภายหลังและรายงานผลแยกกัน ข้อมูลปิดงานเดิมยังเก็บไว้ แต่ไม่มีเงื่อนไขบังคับกรอกปิดงานในฟอร์มอุปกรณ์

เว็บบอร์ดตรวจ revision ก่อนลบกระทู้และลบเอกสารกระทู้ก่อนล้างคำตอบ Rules ต้องห้ามเพิ่มคำตอบเมื่อไม่มีกระทู้แม่ เพื่อปิดช่องว่างระหว่างการลบ หากล้างคำตอบไม่ครบ ระบบแจ้งให้ผู้ดูแลตรวจสอบเอกสารคำตอบที่ค้างอยู่

## พัฒนาและตรวจสอบ

ใช้ Node.js 22 ขึ้นไป ไม่ต้องติดตั้ง npm package สำหรับชุดตรวจสอบนี้:

```sh
node scripts/check.cjs
```

คำสั่งนี้ตรวจ syntax ของ JavaScript และ Apps Script ทุกไฟล์ แล้วรันไฟล์ `*.test.cjs` ทั้งหมด รวมการป้องกันข้อมูลเก่าทับข้อมูลใหม่ การเปลี่ยนบัญชีระหว่างบันทึก การลบเว็บบอร์ด การแยกผล Telegram การจัดการสมาชิก session และข้อมูลสำรอง ชุดทดสอบใช้บริการจำลอง จึงไม่อ่านหรือเขียน Firebase จริง

เปิดเว็บในเครื่องได้ด้วย:

```sh
python -m http.server 8080
```

เปิด `http://localhost:8080` และเชื่อมต่ออินเทอร์เน็ตเมื่อต้องใช้งาน Firebase จริง

## เผยแพร่

`.github/workflows/pages.yml` ทำงานเมื่อ push เข้า `main` หรือสั่ง `workflow_dispatch` โดยตรวจ syntax และ tests ก่อนสร้าง Pages artifact เผยแพร่เฉพาะไฟล์ในรายการ `cp` ของ workflow หากเพิ่มไฟล์ที่เว็บต้องโหลด ต้องเพิ่มในรายการนั้นด้วย

GitHub Pages เผยแพร่เฉพาะส่วนเว็บ **ไม่เผยแพร่ Firestore rules หรือ Apps Script** การเปลี่ยนไฟล์ใน repository จึงยังไม่ยืนยันว่า rules หรือ Web App ที่ใช้งานจริงเปลี่ยนแล้ว

หลังตรวจสอบและเข้าสู่ระบบ Firebase CLI ด้วยโครงการที่ถูกต้อง เผยแพร่ rules แยกด้วย:

```sh
firebase deploy --only firestore:rules --project equipment-maintenance-tr-fdae3
```

ก่อนสรุปว่า protections ใช้งานจริง ต้องตรวจ rules ที่เผยแพร่และทดสอบผู้ใช้สองบัญชีแก้รายการเดียวกัน รวมถึง save ชนกับ upload โดยใช้ข้อมูลทดสอบที่ระบุชัดเจน ชุดทดสอบจำลองไม่ทดแทนการทดสอบ Firestore Rules Emulator หรือการตรวจ deployment จริง

Apps Script อยู่ใน `apps-script/` ต้องเผยแพร่ Web App แยกจาก Pages รายละเอียด Telegram อยู่ใน `TELEGRAM-SETUP.md` ให้ตรวจสถานะ deployment ปัจจุบันจากบริการจริง ไม่ใช้วันที่ในเอกสารเป็นหลักฐาน
