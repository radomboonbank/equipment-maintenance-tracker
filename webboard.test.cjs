const {test}=require('node:test');
const assert=require('node:assert/strict');

function fixture(revision=3,count=2){
 const order=[],deleted=[],replies=Array.from({length:count},(_,i)=>({ref:{id:'reply-'+i}}));
 let exists=true,onDelete=()=>{},batchError=null;
 const cloud={db:{},doc:(_,collection,id)=>({collection,id}),collection:(...parts)=>parts.slice(1),runTransaction:async(_,work)=>{
  let remove=false;
  await work({get:async()=>({exists:()=>exists,data:()=>({revision})}),delete:()=>{remove=true}});
  if(remove){onDelete();exists=false;order.push('parent-deleted');}
 },getDocs:async()=>{assert.equal(exists,false,'reply query must start after parent deletion');order.push('replies-read');return {docs:replies};},writeBatch:()=>{
  const ids=[];return {delete:ref=>ids.push(ref.id),commit:async()=>{if(batchError)throw batchError;order.push('batch-'+ids.length);deleted.push(...ids)}};
 }};
 return {cloud,order,deleted,get exists(){return exists},onDelete:fn=>{onDelete=fn},addReply:id=>replies.push({ref:{id}}),failBatch:error=>{batchError=error}};
}
test('board deletion rejects a stale thread revision before removing any data',async()=>{
 const {deleteBoardThread}=await import('./webboard.js');const f=fixture();
 await assert.rejects(deleteBoardThread(f.cloud,{id:'topic',revision:2},()=>{}),/กระทู้เปลี่ยนแปลง/);
 assert.equal(f.exists,true);assert.deepEqual(f.order,[]);
});
test('board closes reply admission before cleanup and includes replies committed just before deletion',async()=>{
 const {deleteBoardThread}=await import('./webboard.js');const f=fixture();
 f.onDelete(()=>f.addReply('late-reply'));
 await deleteBoardThread(f.cloud,{id:'topic',revision:3},()=>{});
 assert.deepEqual(f.order,['parent-deleted','replies-read','batch-3']);
 assert.ok(f.deleted.includes('late-reply'));
});
test('board cleanup splits large reply collections into bounded batches',async()=>{
 const {deleteBoardThread}=await import('./webboard.js');const f=fixture(3,801);
 await deleteBoardThread(f.cloud,{id:'topic',revision:3},()=>{});
 assert.deepEqual(f.order,['parent-deleted','replies-read','batch-400','batch-400','batch-1']);
 assert.equal(new Set(f.deleted).size,801);
});
test('board checks authorization before deleting the parent',async()=>{
 const {deleteBoardThread}=await import('./webboard.js');const f=fixture();
 await assert.rejects(deleteBoardThread(f.cloud,{id:'topic',revision:3},()=>{throw Error('signed out')}),/signed out/);
 assert.equal(f.exists,true);assert.deepEqual(f.order,[]);
});
test('board reports partial cleanup separately from successful parent deletion',async()=>{
 const {deleteBoardThread}=await import('./webboard.js');const f=fixture();f.failBatch(Error('offline'));
 await assert.rejects(deleteBoardThread(f.cloud,{id:'topic',revision:3},()=>{}),/ลบกระทู้แล้ว แต่ล้างคำตอบไม่ครบ.*offline/);
 assert.equal(f.exists,false);assert.equal(f.deleted.length,0);
});
