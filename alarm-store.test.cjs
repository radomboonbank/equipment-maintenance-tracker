const {test}=require('node:test');
const assert=require('node:assert/strict');

// Mimic Firestore optimistic transactions, including callback retries after a competing commit.
function database(){
 const documents=new Map(),versions=new Map();
 let sequence=0,commits=0,retries=0;
 const key=ref=>ref.collection+'/'+ref.id;
 const cloud={
  db:{},collection:(_,name)=>({collection:name}),
  doc:(parent,name,id)=>id===undefined?{collection:parent.collection,id:'generated-'+(++sequence)}:{collection:name,id},
  serverTimestamp:()=>({serverTime:true}),
  async runTransaction(_,work){
   for(let attempt=0;attempt<10;attempt++){
    const reads=new Map(),writes=new Map();
    const result=await work({
     async get(ref){
      assert.equal(writes.size,0,'all transaction reads must precede writes');
      const path=key(ref),value=structuredClone(documents.get(path));
      reads.set(path,versions.get(path)||0);
      await cloud.onRead?.(ref);
      return {exists:()=>value!==undefined,data:()=>value};
     },
     set(ref,data){writes.set(key(ref),structuredClone(data))},
     delete(ref){writes.set(key(ref),undefined)}
    });
    if([...reads].some(([path,version])=>(versions.get(path)||0)!==version)){retries++;continue;}
    for(const [path,data]of writes){
     if(data===undefined)documents.delete(path);else documents.set(path,data);
     versions.set(path,(versions.get(path)||0)+1);
    }
    if(writes.size){
     commits++;
     if(cloud.failAfterCommit){cloud.failAfterCommit=false;throw Error('connection lost after commit');}
    }
    return result;
   }
   throw Error('transaction retry limit');
  }
 };
 return {cloud,get:id=>structuredClone(documents.get('AbnormalAlarm/'+id)),get commits(){return commits},get retries(){return retries}};
}
async function setup(db=database(),overrides={}){
 const {createAlarmStore}=await import('./alarm-store.js');
 const context={cloud:db.cloud,user:{uid:'admin-1'},role:'admin',duty:'super admin',username:'admin',displayName:'Admin',...overrides};
 return {db,context,store:createAlarmStore(()=>context)};
}

test('two users editing the same revision cannot overwrite each other',async()=>{
 const first=await setup(),second=await setup(first.db,{user:{uid:'admin-2'}});
 await first.store.save(1,{alarmText:'original'},'alarm-1',0);
 const results=await Promise.allSettled([
  first.store.save(1,{alarmText:'first edit'},'alarm-1',1),
  second.store.save(1,{alarmText:'second edit'},'alarm-1',1)
 ]);
 assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
 assert.match(results.find(result=>result.status==='rejected').reason.message,/ข้อมูลเปลี่ยนแปลง/);
 assert.equal(first.db.get('alarm-1').revision,2);
 assert.equal(first.db.commits,2);
 assert.ok(first.db.retries>0,'the losing transaction must reread after the winning commit');
});

test('double create callbacks using the same ID commit only one record',async()=>{
 const first=await setup(),second=await setup(first.db);
 const results=await Promise.all([
  first.store.save(2,{highlight:false,pb:['1','2']},'stable-create-id',0),
  second.store.save(2,{pb:['1','2'],highlight:false},'stable-create-id',0)
 ]);
 assert.deepEqual(results,['stable-create-id','stable-create-id']);
 assert.equal(first.db.commits,1);
 assert.equal(first.db.get('stable-create-id').revision,1);
 assert.match(first.db.get('stable-create-id').data.saveStamp,/^admin_\d{1,2}[a-z]{3}\d{4}_\d{4}$/);
});

test('a late create acknowledgement can be retried without increasing revision',async()=>{
 const {store,db}=await setup();db.cloud.failAfterCommit=true;
 await assert.rejects(store.save(3,{windingStation:'SR1'},'retry-id',0),/connection lost/);
 assert.equal(await store.save(3,{windingStation:'SR1'},'retry-id',0),'retry-id');
 assert.equal(db.commits,1);
 assert.equal(db.get('retry-id').revision,1);
});

test('a create retry cannot replace an edited record, even from the same author',async()=>{
 const {store,db}=await setup();
 await store.save(1,{alarmText:'original'},'alarm-1',0);
 await store.save(1,{alarmText:'edited'},'alarm-1',1);
 await assert.rejects(store.save(1,{alarmText:'original'},'alarm-1',0),/รายการเปลี่ยนแปลง/);
 assert.equal(db.get('alarm-1').data.alarmText,'edited');
 assert.equal(db.get('alarm-1').revision,2);
});

test('editing a deleted record cannot recreate it',async()=>{
 const {store,db}=await setup();
 await store.save(1,{alarmText:'original'},'alarm-1',0);
 await store.remove('alarm-1',1);
 await assert.rejects(store.save(1,{alarmText:'stale edit'},'alarm-1',1),/รายการถูกลบ/);
 assert.equal(db.get('alarm-1'),undefined);
});

test('batch retry is idempotent and an ID conflict aborts the whole batch',async()=>{
 const {store,db}=await setup();
 const rows=[{pb:['1']},{pb:['2']}],ids=['batch-1','batch-2'];
 await store.saveMany(2,rows,ids);
 await store.saveMany(2,rows,ids);
 assert.equal(db.commits,1);
 assert.equal(db.get('batch-1').data.eventPrimary,'Abnormal Alarm');
 await store.save(2,{pb:['3']},'batch-2',1);
 await assert.rejects(store.saveMany(2,[{pb:['4']},{pb:['2']}],['batch-3','batch-2']),/รายการเปลี่ยนแปลง/);
 assert.equal(db.get('batch-3'),undefined);
 assert.deepEqual(db.get('batch-2').data.pb,['3']);
});

test('simultaneous BESS batch callbacks do not duplicate writes',async()=>{
 const first=await setup(),second=await setup(first.db);
 await Promise.all([first.store.saveMany(2,[{pb:['1']},{pb:['2']}],['a','b']),second.store.saveMany(2,[{pb:['1']},{pb:['2']}],['a','b'])]);
 assert.equal(first.db.commits,1);
 assert.equal(first.db.get('a').revision,1);
 assert.equal(first.db.get('b').revision,1);
});

test('role changes and user changes during a transaction prevent saving',async()=>{
 for(const change of [context=>context.user={uid:'other'},context=>context.role='viewer']){
  const {store,db,context}=await setup();
  db.cloud.onRead=()=>change(context);
  await assert.rejects(store.save(1,{alarmText:'data'},'alarm-1',0));
  assert.equal(db.commits,0);
 }
});

test('editors may create alarms but cannot change highlights or edit existing alarms',async()=>{
 const {store,db}=await setup(undefined,{role:'editor',duty:''});
 await store.save(1,{alarmText:'data'},'alarm-1',0);
 await assert.rejects(store.save(1,{alarmText:'changed'},'alarm-1',1),/เท่านั้นที่แก้ไขได้/);
 await assert.rejects(store.save(1,{highlight:true},'highlight-id',0),/เปลี่ยน highlight/);
 assert.equal(db.commits,1);
});

test('input changes while waiting cannot mutate the submitted data',async()=>{
 const {store,db}=await setup(),data={pb:['1']};
 const pending=store.save(2,data,'alarm-1',0);data.pb.push('2');
 await pending;
 assert.deepEqual(db.get('alarm-1').data.pb,['1']);
});
