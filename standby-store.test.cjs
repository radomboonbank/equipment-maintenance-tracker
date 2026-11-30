const {test}=require('node:test');
const assert=require('node:assert/strict');

function database(){
 const docs=new Map(),versions=new Map();let commits=0,retries=0;
 const key=ref=>ref.collection+'/'+ref.id;
 const cloud={db:{},doc:(_,collection,id)=>({collection,id}),serverTimestamp:()=>({serverTime:true}),
  async runTransaction(_,work){
   for(let attempt=0;attempt<10;attempt++){
    const reads=new Map(),writes=new Map();
    const result=await work({
     async get(ref){
      assert.equal(writes.size,0,'all reads precede writes');
      const path=key(ref),value=structuredClone(docs.get(path));reads.set(path,versions.get(path)||0);
      await cloud.onRead?.(ref);
      return {ref,exists:()=>value!==undefined,data:()=>value};
     },
     set(ref,data){writes.set(key(ref),structuredClone(data));}
    });
    if([...reads].some(([path,version])=>(versions.get(path)||0)!==version)){retries++;continue;}
    for(const [path,data]of writes){docs.set(path,data);versions.set(path,(versions.get(path)||0)+1);}
    if(writes.size){commits++;if(cloud.failAfterCommit){cloud.failAfterCommit=false;throw Error('response lost after commit');}}
    return result;
   }
   throw Error('retry limit');
  }
 };
 return {cloud,put(path,data){docs.set(path,structuredClone(data));versions.set(path,(versions.get(path)||0)+1);},
  get:path=>structuredClone(docs.get(path)),get commits(){return commits},get retries(){return retries}};
}
const row=name=>['1','123456',name,'วศ.9','กคก-ส.','','0812345678'];
async function setup(){
 const db=database(),{saveStandbyBatch}=await import('./standby-store.js');
 const context={cloud:db.cloud,user:{uid:'king'},role:'admin',duty:'king admin'};
 db.put('DatabaseLogin/king',{role:'admin',duty:'king admin'});
 for(const key of ['g1-0','g1-1','g1-2'])db.put('StandbyContacts/'+key,{row:row(key),groupIndex:1,category:'กคก-ส',affiliationMerged:true,revision:1});
 return {db,context,save:(records,operationId=crypto.randomUUID())=>saveStandbyBatch(context,{records,operationId},()=>context)};
}
const change=(key,name,extra={})=>({key,row:row(name),revision:1,...extra});

test('overlapping uploads commit one entire batch; no losing batch row is written',async()=>{
 const {db,save}=await setup();
 let readers=0,release;const bothReading=new Promise(resolve=>{release=resolve;});
 db.cloud.onRead=async ref=>{if(ref.id==='g1-0'&&readers<2){if(++readers===2)release();await bothReading;}};
 const results=await Promise.allSettled([
  save([change('g1-0','first'),change('g1-1','first-only')]),
  save([change('g1-0','second'),change('g1-2','second-only')])
 ]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(db.commits,1);assert.ok(db.retries>=1);
 const firstWon=db.get('StandbyContacts/g1-0').row[2]==='first';
 assert.equal(db.get('StandbyContacts/'+(firstWon?'g1-2':'g1-1')).revision,1);
 assert.equal(db.get('StandbyContacts/'+(firstWon?'g1-1':'g1-2')).revision,2);
});
test('an intervening single-record edit aborts every import write',async()=>{
 const {db,save}=await setup();
 db.put('StandbyContacts/g1-1',{...db.get('StandbyContacts/g1-1'),revision:2,row:row('another user')});
 await assert.rejects(save([change('g1-0','import'),change('g1-1','import')]),/ถูกแก้ไขหรือลบ/);
 assert.equal(db.commits,0);assert.equal(db.get('StandbyContacts/g1-0').revision,1);
 assert.equal(db.get('StandbyContacts/g1-1').row[2],'another user');
});
test('receipt makes retry after a lost response read-only',async()=>{
 const {db,save}=await setup(),id=crypto.randomUUID(),records=[change('g1-0','new')];
 db.cloud.failAfterCommit=true;
 await assert.rejects(save(records,id),/response lost/);
 const result=await save(records,id);
 assert.equal(result.replayed,true);assert.equal(result.count,1);
 assert.equal(db.commits,1);assert.equal(db.get('StandbyContacts/g1-0').revision,2);
 await assert.rejects(save([change('g1-0','different')],id),/รหัสการนำเข้าซ้ำ/);
});
test('disjoint uploads can both finish without overwriting either user',async()=>{
 const {db,save}=await setup();
 await Promise.all([save([change('g1-0','one')]),save([change('g1-1','two')])]);
 assert.equal(db.get('StandbyContacts/g1-0').row[2],'one');
 assert.equal(db.get('StandbyContacts/g1-1').row[2],'two');
 assert.equal(db.get('metadata/standbyImport').revision,2);
});
test('a missing record cannot be recreated by an upload',async()=>{
 const {db,save}=await setup();
 await assert.rejects(save([change('g1-0','one'),change('g1-9','deleted')]),/ถูกแก้ไขหรือลบ/);
 assert.equal(db.commits,0);assert.equal(db.get('StandbyContacts/g1-9'),undefined);
});
test('role revocation or sign-out while reading prevents the whole upload',async()=>{
 for(const revoke of ['member','session']){
  const {db,context,save}=await setup();let once=false;
  db.cloud.onRead=ref=>{if(ref.collection==='StandbyContacts'&&!once){once=true;if(revoke==='member')db.put('DatabaseLogin/king',{role:'viewer',duty:''});else context.user=null;}};
  await assert.rejects(save([change('g1-0','one')]),/บัญชีหรือสิทธิ์เปลี่ยนแปลง/);
  assert.equal(db.commits,0);
 }
});
test('invalid or duplicate rows reject before any transaction writes',async()=>{
 const {db,save}=await setup();
 for(const records of [[change('g1-0','one'),change('g1-0','two')],[change('g1-0','one',{revision:0})],[change('g1-0','one',{workGroup:'invalid'})],[change('g1-0','one',{row:['bad']})]])await assert.rejects(save(records));
 assert.equal(db.commits,0);
});
test('executive work group is atomically stored with executive category',async()=>{
 const {db,save}=await setup();
 await save([change('g1-0','executive',{workGroup:'ผู้บริหาร',category:'กคก-ส'})]);
 const stored=db.get('StandbyContacts/g1-0');
 assert.equal(stored.workGroup,'ผู้บริหาร');assert.equal(stored.category,'ผู้บริหาร อปก');assert.equal(stored.updatedBy,'king');
});
test('an oversized import rejects instead of silently splitting into partial commits',async()=>{
 const {db,save}=await setup();
 await assert.rejects(save(Array.from({length:401},(_,i)=>change('g1-'+i,'name'))),/400/);
 assert.equal(db.commits,0);
});
