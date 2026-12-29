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
