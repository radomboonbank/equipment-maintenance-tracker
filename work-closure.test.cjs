const {test}=require('node:test'),assert=require('node:assert/strict');
const form=(date,time)=>new Map([['closure-date',date],['closure-time',time]]);
test('closure autofill uses Bangkok time and Buddhist year across midnight',async()=>{
 const {closureNow}=await import('./work-closure.js');
 assert.deepEqual(closureNow(new Date('2026-12-31T17:05:00Z')),{date:'01/01/2570',time:'00:05'});
});
test('closure saves edited date/time and preserves historical fields',async()=>{
 const {readWorkClosure}=await import('./work-closure.js');
 const previous={date:'2026-12-01',time:'10:30',reporter:'ผู้แจ้งเดิม',mobile:'01234',details:'รายละเอียดเดิม',follower:'ผู้ติดตาม'};
 assert.deepEqual(readWorkClosure(form(' 06/12/2569 ',' 14:30 '),previous),{...previous,date:'2026-12-06',time:'14:30'});
 assert.deepEqual(readWorkClosure(form('',''),previous),{...previous,date:'',time:''});
});
test('closure rejects invalid dates and times while allowing empty optional fields',async()=>{
 const {readWorkClosure}=await import('./work-closure.js');
 for(const date of ['31/02/2569','29/02/2569','06/12/2026','06/12','invalid'])assert.throws(()=>readWorkClosure(form(date,'')),/วันที่ปิดงาน/);
 for(const time of ['24:00','12:60','9:30','abc'])assert.throws(()=>readWorkClosure(form('',time)),/เวลาปิดงาน/);
 assert.equal(readWorkClosure(form('29/02/2571','23:59')).date,'2028-02-29');
 assert.equal(readWorkClosure(form('','')).date,'');
});
