const {test}=require('node:test');
const assert=require('node:assert/strict');

async function fixture(previous){
 const {createConstructionStore}=await import('./construction-store.js');
 let stored=previous,beforeRead=()=>{},writes=0;
 const context={user:{uid:'admin-a'},role:'admin',duty:'super admin',username:'a',displayName:'Admin A'};
 const cloud={db:{},collection:(_,name)=>({name}),doc:(...args)=>({id:args.length===1?'new-id':args.at(-1)}),serverTimestamp:()=>({serverTime:true}),runTransaction:async(_,work)=>{
  const pending=[];
  await work({get:async()=>{beforeRead();const value=stored;return {exists:()=>value!==undefined,data:()=>value};},set:(_,data)=>pending.push(data),delete:()=>pending.push(undefined)});
  for(const data of pending){stored=data;writes++;}
  if(pending.length&&cloud.failAfterCommit){cloud.failAfterCommit=false;throw Error('response lost after commit');}
 }};
 context.cloud=cloud;
 return {store:createConstructionStore(()=>context),context,get stored(){return stored},get writes(){return writes},beforeRead:fn=>{beforeRead=fn}};
}
const existing=()=>({revision:2,createdBy:'creator',createdAt:'original-date',data:{title:'Original',highlight:false,legacyField:'keep'}});

test('construction edits require an expected revision and do not recreate deleted records',async()=>{
 for(const [previous,revision] of [[existing(),undefined],[existing(),1],[undefined,2]]){
  const f=await fixture(previous);
  await assert.rejects(f.store.save({title:'Edited'},'x',revision));
  assert.equal(f.writes,0);
 }
});
test('two construction editors cannot overwrite each other from the same old revision',async()=>{
 const f=await fixture(existing());
 await f.store.save({title:'First edit'},'x',2);
 await assert.rejects(f.store.save({title:'Stale second edit'},'x',2),/รายการถูกแก้ไข/);
 assert.equal(f.stored.data.title,'First edit');
 assert.equal(f.stored.revision,3);
 assert.equal(f.stored.createdBy,'creator');
 assert.equal(f.stored.createdAt,'original-date');
 assert.equal(f.stored.data.legacyField,'keep');
 assert.equal(f.stored.data.eventPrimary,'งานก่อสร้าง');
});
test('construction save rechecks the user and role after reading the transaction snapshot',async()=>{
 for(const change of [c=>{c.user={uid:'admin-b'}},c=>{c.role='viewer'},c=>{c.duty='user'}]){
  const f=await fixture(existing());f.beforeRead(()=>change(f.context));
  await assert.rejects(f.store.save({title:'Edited'},'x',2),/บัญชีหรือสิทธิ์เปลี่ยนแปลง/);
  assert.equal(f.writes,0);
 }
});
test('construction save uses a submitted snapshot even if input changes while awaiting Firestore',async()=>{
 const f=await fixture(existing()),input={title:'Submitted',details:{text:'Original'}};
 f.beforeRead(()=>{input.title='Later';input.details.text='Later'});
 await f.store.save(input,'x',2);
 assert.equal(f.stored.data.title,'Submitted');
 assert.equal(f.stored.data.details.text,'Original');
});
test('construction creation does not overwrite an unexpected auto-ID collision',async()=>{
 const f=await fixture(existing());
 await assert.rejects(f.store.save({title:'New'}),/รหัสซ้ำ/);
 assert.equal(f.writes,0);
});
test('construction create initializes audit fields and preserves highlight restrictions',async()=>{
 const f=await fixture();
 assert.equal(await f.store.save({title:'New'}),'new-id');
 assert.equal(f.stored.revision,1);
 assert.equal(f.stored.createdBy,'admin-a');
 assert.equal(f.stored.data.highlight,false);
 assert.match(f.stored.data.saveStamp,/^a_\d{1,2}[a-z]{3}\d{4}_\d{4}$/);
 const restricted=await fixture(existing());restricted.context.role='editor';restricted.context.duty='cac term';
 await assert.rejects(restricted.store.save({highlight:true},'x',2),/เฉพาะ Super Admin/);
 assert.equal(restricted.writes,0);
});
test('construction stable create ID makes a retry after a lost acknowledgement read-only',async()=>{
 const f=await fixture(),data={title:'New',details:{text:'One'}};f.context.cloud.failAfterCommit=true;
 await assert.rejects(f.store.save(data,'stable-id',0),/response lost/);
 assert.equal(await f.store.save({details:{text:'One'},title:'New'},'stable-id',0),'stable-id');
 assert.equal(f.writes,1);assert.equal(f.stored.revision,1);
 await assert.rejects(f.store.save({title:'Changed'},'stable-id',0),/รหัสซ้ำ/);
 assert.equal(f.stored.data.title,'New');
});
test('construction create retries cannot replace a record edited after creation',async()=>{
 const f=await fixture(),data={title:'New'};
 await f.store.save(data,'stable-id',0);
 await f.store.save({title:'Edited'},'stable-id',1);
 await assert.rejects(f.store.save(data,'stable-id',0),/รหัสซ้ำ/);
 assert.equal(f.stored.data.title,'Edited');assert.equal(f.stored.revision,2);
});
test('construction create retries from a different author cannot claim the existing record',async()=>{
 const f=await fixture(),data={title:'New'};
 await f.store.save(data,'stable-id',0);
 f.context.user={uid:'another-admin'};
 await assert.rejects(f.store.save(data,'stable-id',0),/รหัสซ้ำ/);
 assert.equal(f.writes,1);
});
test('construction deletion rejects changed revision and account changes',async()=>{
 const f=await fixture(existing());
 await assert.rejects(f.store.remove('x',1),/ข้อมูลเปลี่ยนแปลง/);
 f.beforeRead(()=>{f.context.user=null});
 await assert.rejects(f.store.remove('x',2),/บัญชีหรือสิทธิ์เปลี่ยนแปลง/);
 assert.equal(f.writes,0);
});
