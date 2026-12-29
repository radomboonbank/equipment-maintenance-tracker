const {test}=require('node:test'),assert=require('node:assert/strict');

test('weekly highlight replaces both link text and target and preserves the New Year link',async()=>{
 const {highlightsHtml}=await import('./dashboard.js');
 const original=highlightsHtml([]);
 assert.match(original,/href="assets\/spp-weekly-2026-12-14.jpg"/);
 assert.doesNotMatch(original,/data-upload-highlight/);
 const url='https://firebasestorage.googleapis.com/v0/b/equipment-maintenance-tr-fdae3.firebasestorage.app/o/dashboard-attachments%2F123?alt=media&token=abc';
 const name='รายงาน SPP & อปก. 21-27 ธ.ค. 2569.pdf';
 const updated=highlightsHtml([],[],[],{name,url,editable:true,ready:true});
 assert.match(updated,/รายงาน SPP &amp; อปก\. 21-27 ธ\.ค\. 2569\.pdf<\/a>/);
 assert.ok(updated.includes(url.replace('&','&amp;')));
 assert.doesNotMatch(updated,/spp-weekly-2026-12-14.jpg/);
 assert.match(updated,/data-upload-highlight\s*>\+ Upload file/);
 assert.match(updated,/newyear-plan-link/);
 assert.match(highlightsHtml([],[],[],{name,url,editable:true,busy:true}),/data-upload-highlight disabled/);
});
