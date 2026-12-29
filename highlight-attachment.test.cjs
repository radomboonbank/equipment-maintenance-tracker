const {test}=require('node:test'),assert=require('node:assert/strict');

test('weekly highlight replaces both link text and target and preserves the New Year link',async()=>{
 const {highlightsHtml}=await import('./dashboard.js');
 const original=highlightsHtml([]);
 assert.match(original,/href="assets\/spp-weekly-2026-12-14.jpg"/);
 assert.doesNotMatch(original,/data-upload-highlight/);
 const url='https://firebasestorage.googleapis.com/v0/b/equipment-maintenance-tr-fdae3.firebasestorage.app/o/dashboard-attachments%2F123?alt=media&token=abc';
 const name='7-Days-Monitor-วัน จันทร์ ที่ 21 ธันวาคม พ.ศ. 2569_วัน อังคาร ที่ 29 ธันวาคม พ.ศ. 2569.jpg';
 const updated=highlightsHtml([],[],[],{name,url,editable:true,ready:true});
 assert.match(updated,/เอกสารเหตุการณ์ SPP ใน อปก\.<\/a> <span>ระหว่าง 21 ธค 2569 - 29 ธค 2569<\/span>/);
 assert.ok(updated.includes(url.replace('&','&amp;')));
 assert.doesNotMatch(updated,/spp-weekly-2026-12-14.jpg/);
 assert.match(updated,/data-upload-highlight\s*>\+ Upload file/);
 assert.match(updated,/newyear-plan-link/);
 assert.match(highlightsHtml([],[],[],{name,url,editable:true,busy:true}),/data-upload-highlight disabled/);
});

test('weekly attachment understands abbreviated Thai months across years',async()=>{
 const {weeklyAttachmentPeriod,highlightsHtml}=await import('./dashboard.js');
 for(const name of ['SPP 30 ธค 2569 - 5 มค 2570.pdf','SPP 30 ธ.ค. 2569 - 5 ม.ค. 2570.jpg','SPP 30 ธันวาคม 2569 - 5 มค 2570.pdf']){
  assert.equal(weeklyAttachmentPeriod(name),'30 ธค 2569 - 5 มค 2570');
  assert.match(highlightsHtml([],[],[],{name,url:'https://example.com/file'}),/ระหว่าง 30 ธค 2569 - 5 มค 2570/);
 }
});

test('ISO date filenames display Buddhist years and omit timestamp suffix',async()=>{
 const {weeklyAttachmentPeriod,highlightsHtml}=await import('./dashboard.js');
 const name='7-Days-Monitor-2026-12-21_2026-12-27_22-18.jpg';
 assert.equal(weeklyAttachmentPeriod(name),'21 ธค 2569 - 27 ธค 2569');
 assert.match(highlightsHtml([],[],[],{name}),/ระหว่าง 21 ธค 2569 - 27 ธค 2569/);
 assert.equal(weeklyAttachmentPeriod('7-Days-Monitor-2026-12-30_2027-01-05.jpg'),'30 ธค 2569 - 5 มค 2570');
 assert.equal(weeklyAttachmentPeriod('report.pdf'),'');
 assert.match(highlightsHtml([],[],[],{name:'report.pdf'}),/ไม่พบช่วงวันที่ในชื่อไฟล์/);
});
