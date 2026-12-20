const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const modulePromise=import('data:text/javascript;base64,'+fs.readFileSync(require.resolve('./daily-peak-store.js')).toString('base64'));
test('Top5 sorts both peak metrics independently, supports year filters and skips missing values',async()=>{const {topPeakRows}=await modulePromise;const sheets=[{year:2568,rows:[{date:'2025-01-01',mw:90,peak:900},{date:'2025-01-02',mw:null,peak:950}]},{year:2569,rows:Array.from({length:7},(_,i)=>({date:`2026-01-0${i+1}`,mw:i*10,peak:700-i*10}))}];assert.equal(topPeakRows(sheets)[0].date,'2025-01-01');assert.equal(topPeakRows(sheets,'peak')[0].date,'2025-01-02');assert.equal(topPeakRows(sheets,'mw',2569).length,5);assert.equal(topPeakRows(sheets,'mw',2569)[0].mw,60);assert.deepEqual(topPeakRows([], 'mw'),[]);});
test('daily readings reject invalid dates, absent or invalid MW and malformed times',async()=>{const {validateDailyPeak}=await modulePromise;const valid={date:'2026-12-18',eveningTime:'22:30',mw:'0',systemTime:'18:42',peak:'33000.25'};assert.equal(validateDailyPeak(valid).mw,0);for(const patch of [{date:'2026-02-30'},{date:'2569-12-18'},{mw:''},{mw:-1},{peak:Infinity},{systemTime:'24:00'},{eveningTime:''}])assert.throws(()=>validateDailyPeak({...valid,...patch}));});
test('merge replaces the same day without duplication, adds new dates and years without changing the source',async()=>{const {mergeDailyPeaks}=await modulePromise;const row={date:'2026-12-18',eveningTime:'22:30',mw:9000,systemTime:'18:42',peak:33000};const base={sheets:[{year:2569,rows:[row]}]};const book=mergeDailyPeaks(base,[{...row,mw:9500},{...row,date:'2027-01-01'}]);assert.equal(base.sheets[0].rows[0].mw,9000);assert.equal(book.sheets[0].rows.length,1);assert.equal(book.sheets[0].rows[0].mw,9500);assert.equal(book.sheets[1].year,2570);});
function cloudMock(profile={role:'editor',duty:'cac term'}){const records=new Map();let logins=0;return {records,get logins(){return logins},auth:{currentUser:null},db:{},doc:(_,collection,id)=>({collection,id}),getDoc:async()=>({data:()=>profile}),authenticate:async function(){logins++;this.auth.currentUser={uid:'editor-1'};},serverTimestamp:()=> 'server-time',runTransaction:async(_,fn)=>fn({get:async ref=>({exists:()=>records.has(ref.id),data:()=>records.get(ref.id)}),set:(ref,value)=>records.set(ref.id,value)})};}
test('Firebase save path authenticates once, writes both readings and rejects stale or unconfirmed replacements',async()=>{const {createDailyPeakStore}=await modulePromise,c=cloudMock(),store=createDailyPeakStore(c),row={date:'2026-12-16',eveningTime:'22:52',mw:9380.2,systemTime:'18:46',peak:33169.8};assert.equal(await store.save(row,{username:'123456',password:'test-only'}),1);assert.equal(c.records.get(row.date).updatedBy,'editor-1');assert.equal(c.records.get(row.date).peak,33169.8);await assert.rejects(store.save(row),/ยืนยันแทนที่/);await assert.rejects(store.save(row,{replace:true,revision:0}),/อีกหน้า/);assert.equal(await store.save({...row,mw:9380.2},{replace:true,revision:1}),2);assert.equal(c.logins,1);assert.equal(c.records.size,1);});
test('viewer cannot write peak data and invalid readings never authenticate or write',async()=>{const {createDailyPeakStore}=await modulePromise,c=cloudMock({role:'viewer',duty:'user'}),store=createDailyPeakStore(c),row={date:'2026-12-16',eveningTime:'22:52',mw:9380.2,systemTime:'18:46',peak:33169.8};await assert.rejects(store.save({...row,mw:''}),/MW/);assert.equal(c.logins,0);await assert.rejects(store.save(row,{username:'viewer'}),/ไม่มีสิทธิ์/);assert.equal(c.records.size,0);});
test('deletion records hide both source and previously added readings and allow re-adding a day',async()=>{
 const {mergeDailyPeaks,topPeakRows}=await modulePromise;
 const source={date:'2026-12-16',eveningTime:'22:52',mw:9380.2,systemTime:'18:46',peak:33169.8};
 const extra={...source,date:'2027-01-01'};
 const base={sheets:[{year:2569,rows:[source]}]};
 const removed=mergeDailyPeaks(base,[{date:source.date,deleted:true,revision:1},{date:extra.date,deleted:true,revision:2}]);
 assert.equal(base.sheets[0].rows.length,1);
 assert.deepEqual(removed.sheets[0].rows,[]);
 assert.deepEqual(topPeakRows(removed.sheets),[]);
 assert.deepEqual(topPeakRows(removed.sheets,'peak'),[]);
 assert.equal(mergeDailyPeaks(base,[{...source,mw:9500,revision:2}]).sheets[0].rows[0].mw,9500);
});
test('confirmed removal writes a revision-checked deletion marker and permits a later valid replacement',async()=>{
 const {createDailyPeakStore}=await modulePromise,c=cloudMock(),store=createDailyPeakStore(c);
 const row={date:'2026-12-16',eveningTime:'22:52',mw:9380.2,systemTime:'18:46',peak:33169.8};
 assert.equal(await store.remove(row.date,{username:'123456',password:'test-only'}),1);
 assert.deepEqual(c.records.get(row.date),{date:row.date,deleted:true,revision:1,updatedBy:'editor-1',updatedAt:'server-time'});
 await assert.rejects(store.remove(row.date,{revision:0}),/อีกหน้า/);
 await assert.rejects(store.remove(row.date,{revision:1}),/ถูกลบแล้ว/);
 assert.equal(await store.save(row,{revision:1}),2);
 assert.equal(c.records.get(row.date).mw,9380.2);
 assert.equal(await store.remove(row.date,{revision:2}),3);
 assert.equal(c.records.get(row.date).deleted,true);
 const viewer=cloudMock({role:'viewer',duty:'user'});
 await assert.rejects(createDailyPeakStore(viewer).remove(row.date,{username:'viewer'}),/ไม่มีสิทธิ์/);
 assert.equal(viewer.records.size,0);
});
