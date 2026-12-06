const {test}=require('node:test'),assert=require('node:assert/strict');
async function fixture(){
 const {createEquipmentRepairStore}=await import('./equipment-repair-store.js');
 let actor={user:{uid:'admin'},role:'admin',duty:'super admin',displayName:'ผู้ดูแล'};
 const original={id:'test',code:'test',station:'สถานีทดสอบ',equipment:'หม้อแปลง',status:'pending',revision:4,history:[{note:'เดิม'}],followups:[{details:'ข้อมูลติดตาม'}],repairPlan:{approach:'แผนเดิม'},criticality:'high'};
 const docs=new Map([['equipment/test',structuredClone(original)]]),versions=new Map();let commits=0;
 const cloud={db:{},doc:(_,col,id)=>col+'/'+id,serverTimestamp:()=>123,
  async runTransaction(_,fn){for(let attempt=0;attempt<5;attempt++){
   const reads=new Map(),writes=[];
   const result=await fn({get:async ref=>{assert.equal(writes.length,0);reads.set(ref,versions.get(ref)||0);const value=structuredClone(docs.get(ref));await cloud.onRead?.(ref);return {exists:()=>value!==undefined,data:()=>value};},
    set:(ref,data)=>writes.push([ref,data]),update:(ref,patch)=>writes.push([ref,{...docs.get(ref),...patch}])});
   if([...reads].some(([ref,version])=>(versions.get(ref)||0)!==version))continue;
   for(const [ref,value]of writes){docs.set(ref,structuredClone(value));versions.set(ref,(versions.get(ref)||0)+1);}commits++;return result;
  }throw Error('retry limit');}}
 return {original,cloud,store:createEquipmentRepairStore(cloud,()=>actor),docs,get commits(){return commits},setActor:value=>actor=value,
  put(ref,value){docs.set(ref,value);versions.set(ref,(versions.get(ref)||0)+1);},entry(id='test__5'){return {...docs.get('EquipmentRepairHistory/'+id),id};}};
}
test('completion stores entire source snapshot atomically and restore retains history',async()=>{
 const f=await fixture();await f.store.complete(f.original,{date:'2026-12-06',note:'แก้ไขเสร็จ'});
 assert.deepEqual(f.entry().record,f.original);assert.equal(f.docs.get('equipment/test').repairArchiveId,'test__5');assert.equal(f.docs.get('equipment/test').status,'resolved');
 await f.store.restore(f.entry());assert.equal(f.docs.get('equipment/test').repairArchiveId,'');assert.equal(f.docs.get('equipment/test').status,'pending');assert.equal(f.docs.get('equipment/test').revision,6);
 assert.equal(f.entry().state,'restored');assert.deepEqual(f.entry().record.followups,f.original.followups);
 await f.store.complete(f.docs.get('equipment/test'),{date:'2026-12-07',note:'แก้ไขอีกครั้ง'});assert.equal(f.entry('test__7').state,'archived');assert.equal(f.entry().state,'restored');
});
test('concurrent completions commit only one snapshot and source update',async()=>{
 const f=await fixture();let reads=0,release;const both=new Promise(resolve=>release=resolve);
 f.cloud.onRead=async ref=>{if(ref==='equipment/test'&&reads<2){if(++reads===2)release();await both;}};
 const results=await Promise.allSettled([f.store.complete(f.original,{date:'2026-12-06',note:'A'}),f.store.complete(f.original,{date:'2026-12-06',note:'B'})]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(f.commits,1);assert.equal(f.docs.size,2);
});
test('stale records, deleted source and existing history fail without writes',async()=>{
 for(const scenario of ['stale','deleted','duplicate']){
  const f=await fixture();if(scenario==='stale')f.put('equipment/test',{...f.original,revision:5});if(scenario==='deleted')f.docs.delete('equipment/test');if(scenario==='duplicate')f.docs.set('EquipmentRepairHistory/test__5',{});
  await assert.rejects(f.store.complete(f.original,{date:'2026-12-06',note:''}));assert.equal(f.commits,0);
 }
});
test('only Super Admin and King Admin complete repairs; switched account fails after read',async()=>{
 for(const duty of ['super admin','king admin']){const f=await fixture();f.setActor({user:{uid:'admin'},role:'admin',duty});await f.store.complete(f.original,{date:'2026-12-06',note:''});assert.equal(f.commits,1);}
 for(const role of ['viewer','editor']){const f=await fixture();f.setActor({user:{uid:'admin'},role,duty:'super admin'});await assert.rejects(f.store.complete(f.original,{date:'2026-12-06',note:''}));assert.equal(f.commits,0);}
 const f=await fixture();f.cloud.onRead=()=>f.setActor({user:{uid:'other'},role:'admin',duty:'super admin'});await assert.rejects(f.store.complete(f.original,{date:'2026-12-06',note:''}));assert.equal(f.commits,0);
});
test('restoration refuses changed source or an already restored history',async()=>{
 const f=await fixture();await f.store.complete(f.original,{date:'2026-12-06',note:''});const entry=f.entry();await f.store.restore(entry);await assert.rejects(f.store.restore(entry));assert.equal(f.commits,2);
 const g=await fixture();await g.store.complete(g.original,{date:'2026-12-06',note:''});g.put('equipment/test',{...g.docs.get('equipment/test'),revision:20});await assert.rejects(g.store.restore(g.entry()));assert.equal(g.entry().state,'archived');
});
test('invalid repair dates and oversized notes never start a write',async()=>{
 for(const details of [{date:'2026-02-30',note:''},{date:'',note:''},{date:'2026-12-06',note:'x'.repeat(4001)}]){const f=await fixture();await assert.rejects(f.store.complete(f.original,details));assert.equal(f.commits,0);}
});
test('dashboard distinguishes unavailable history from an empty collection',async()=>{
 const {dashboardHtml}=await import('./dashboard.js');
 const html=dashboardHtml([],null,new Date(),[],'ready',[],'ready',[{state:'archived'},{state:'restored'}],'ready');
 assert.match(html,/ประวัติ อุปกรณ์ที่แก้ไขแล้ว/);assert.doesNotMatch(html,/เก็บประวัติแล้ว/);assert.match(html,/data-repair-history[^>]*data-fault-type="แก้ไขแล้ว \/ อยู่ในประวัติ"/);
 assert.match(dashboardHtml([],null,new Date(),[],'ready',[],'ready',[],'error'),/โหลดประวัติไม่สำเร็จ/);
 const {repairHistoryDetails}=await import('./equipment-repair-history.js');assert.match(repairHistoryDetails({record:{equipment:'x',cause:'<script>bad</script>'}}),/&lt;script&gt;/);
});

test('saving before completion archives the latest form values and closure timestamp',async()=>{
 const f=await fixture();
 const {saveEquipmentWithTelegram}=await import('./telegram-settings.js');
 const next={...f.original,revision:5,closure:{date:'2026-12-06',time:'09:41',reporter:'',mobile:'',details:'',follower:''},followups:[{details:'latest update'}]};
 await saveEquipmentWithTelegram(f.cloud,'equipment/test',f.original,next,value=>value,{uid:'admin'},()=>{});
 await f.store.complete(next,{date:next.closure.date,note:'completed'});
 const entry=f.entry('test__6');
 assert.deepEqual(entry.record.closure,next.closure);
 assert.deepEqual(entry.record.followups,next.followups);
 assert.equal(f.docs.get('equipment/test').repairArchiveId,'test__6');
 await f.store.restore(entry);
 assert.equal(f.docs.get('equipment/test').repairArchiveId,'');
 assert.deepEqual(f.docs.get('equipment/test').closure,next.closure);
});
