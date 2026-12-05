const {test}=require('node:test'),assert=require('node:assert/strict');
async function fixture(duty='super admin'){
 const api=await import('./gen-dispatch-plant-store.js');
 let actor={user:{uid:'admin'},role:'admin',duty};
 let saved={schemaVersion:1,type:'gen-dispatch-event-plant',data:{code:'BPK',plant:'บางปะกง',contractType:'EGAT',measurementId:'00123'}};
 const writes=[];
 const cloud={db:{},doc:(_,collection,id)=>({collection,id}),serverTimestamp:()=>123,
  runTransaction:async(_,fn)=>fn({get:async()=>{await cloud.onRead?.();return {exists:()=>!!saved,data:()=>saved};},
   update:(ref,patch)=>{writes.push({ref,patch});saved={...saved,...patch};}})};
 return {...api,cloud,session:()=>actor,row:()=>api.eventPlantRow({id:'BPK',data:()=>saved}),writes,
  setActor:value=>actor=value,setSaved:value=>saved=value,getSaved:()=>saved};
}
for(const duty of ['super admin','king admin'])test(`${duty} edits original catalog, preserves metadata and starts revision on legacy rows`,async()=>{
 const f=await fixture(duty),row=f.row();assert.equal(row._revision,0);
 await f.saveEventPlant(f.cloud,f.session,row,{plant:'ชื่อใหม่',phone:'0123'},'admin');
 assert.deepEqual(f.writes[0].ref,{collection:'GenDispatchEventPlants',id:'BPK'});
 assert.equal(f.getSaved().schemaVersion,1);assert.equal(f.getSaved().data.measurementId,'00123');
 assert.equal(f.getSaved().data.contractType,'EGAT');assert.equal(f.getSaved().revision,1);
 assert.equal(f.getSaved().updatedBy,'admin');assert.equal(f.getSaved().updatedAt,123);
 assert.equal(f.row()._audit.updatedBy,'admin');
 await assert.rejects(f.saveEventPlant(f.cloud,f.session,row,{plant:'stale'},'admin'),/ถูกแก้ไข/);
 assert.equal(f.writes.length,1);
});
test('other roles cannot edit even when duty text claims super admin',async()=>{
 for(const actor of [{user:{uid:'admin'},role:'viewer',duty:'super admin'},{user:{uid:'admin'},role:'editor',duty:'cac term'},{user:{uid:'admin'},role:'admin',duty:'other'},{user:null,role:'admin',duty:'king admin'}]){
  const f=await fixture(),row=f.row();f.setActor(actor);
  await assert.rejects(f.saveEventPlant(f.cloud,f.session,row,{plant:'unauthorized'},'admin'),/สิทธิ์/);assert.equal(f.writes.length,0);
 }
});
test('account switch or revoked permission during transaction prevents writes',async()=>{
 for(const actor of [{user:{uid:'other'},role:'admin',duty:'king admin'},{user:{uid:'admin'},role:'viewer',duty:'super admin'}]){
  const f=await fixture(),row=f.row();f.cloud.onRead=()=>f.setActor(actor);
  await assert.rejects(f.saveEventPlant(f.cloud,f.session,row,{plant:'changed'},'admin'),/สิทธิ์/);assert.equal(f.writes.length,0);
 }
});
test('deleted or wrong-schema documents are never recreated',async()=>{
 for(const saved of [null,{schemaVersion:2,type:'gen-dispatch',data:{plant:'other'}}]){
  const f=await fixture(),row=f.row();f.setSaved(saved);
  await assert.rejects(f.saveEventPlant(f.cloud,f.session,row,{plant:'changed'},'admin'));assert.equal(f.writes.length,0);
 }
});
test('blank PNAME remains visible after saving because document ID identifies the row',async()=>{
 const f=await fixture();await f.saveEventPlant(f.cloud,f.session,f.row(),{code:''},'admin');
 assert.equal(f.row()._rowId,'BPK');assert.equal(f.row().code,'');
});
