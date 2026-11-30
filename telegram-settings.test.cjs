const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function equipmentCloud(previous) {
 const writes=[],reads=[];
 return {writes,reads,db:{},runTransaction:async function(_,work){
  return work({get:async ref=>{reads.push(ref);assert.equal(ref.collection,'equipment');return {exists:()=>previous!==undefined,data:()=>previous};},set:(ref,data)=>writes.push({ref,data})});
 }};
}
test('equipment save reads and writes only equipment, independent of notification services',async()=>{
 const {saveEquipmentWithTelegram}=await import('./telegram-settings.js');
 const cloud=equipmentCloud(),ref={collection:'equipment',id:'x'},next={id:'x',revision:1};
 // No settings/outbox methods exist in this cloud: accidental coupling must fail the test.
 await saveEquipmentWithTelegram(cloud,ref,null,next,x=>({...x,encoded:true}),{uid:'admin'});
 assert.deepEqual(cloud.reads,[ref]);
 assert.deepEqual(cloud.writes,[{ref,data:{...next,encoded:true}}]);
});
test('equipment update rejects a stale revision or deleted record without writing',async()=>{
 const {saveEquipmentWithTelegram}=await import('./telegram-settings.js');
 for(const previous of [{revision:3},undefined]){
  const cloud=equipmentCloud(previous);
  await assert.rejects(saveEquipmentWithTelegram(cloud,{collection:'equipment',id:'x'},{revision:2},{id:'x',revision:3},x=>x,{uid:'admin'}),/ข้อมูลเปลี่ยนแปลง/);
  assert.equal(cloud.writes.length,0);
 }
});
test('equipment save rechecks the submitting account before transaction writes',async()=>{
 const {saveEquipmentWithTelegram}=await import('./telegram-settings.js');
 const cloud=equipmentCloud(),user={uid:'admin'},ref={collection:'equipment',id:'x'};
 await assert.rejects(saveEquipmentWithTelegram(cloud,ref,null,{id:'x',revision:1},x=>x,user,uid=>{
  assert.equal(uid,'admin');throw Error('session changed');
 }),/session changed/);
 assert.equal(cloud.writes.length,0);
});
test('equipment create rejects a duplicate ID; a current revision can be updated',async()=>{
 const {saveEquipmentWithTelegram}=await import('./telegram-settings.js');
 const ref={collection:'equipment',id:'x'},cloud=equipmentCloud({revision:2});
 await assert.rejects(saveEquipmentWithTelegram(cloud,ref,null,{id:'x',revision:1},x=>x,{uid:'admin'}),/รหัสซ้ำ/);
 assert.equal(cloud.writes.length,0);
 await saveEquipmentWithTelegram(cloud,ref,{revision:2},{id:'x',revision:3},x=>x,{uid:'admin'});
 assert.equal(cloud.writes[0].data.revision,3);
});
test('disabled notification setting does not create an outbox job',async()=>{
 const {queueEquipmentNotification}=await import('./telegram-settings.js');
 const cloud={db:{},doc:(_,collection,id)=>({collection,id}),getDocFromServer:async()=>({exists:()=>true,data:()=>({enabled:false})}),setDoc:async()=>assert.fail('disabled notifications must not write')};
 assert.equal(await queueEquipmentNotification(cloud,{id:'x',revision:1},x=>x,{uid:'admin'}),false);
});
test('enabled and missing notification settings create a revision-specific authenticated job',async()=>{
 const {queueEquipmentNotification}=await import('./telegram-settings.js');
 for(const exists of [true,false]){
  const writes=[],next={id:'x',revision:4};
  const cloud={db:{},doc:(_,collection,id)=>({collection,id}),serverTimestamp:()=>({serverTime:true}),getDocFromServer:async()=>({exists:()=>exists,data:()=>({enabled:true})}),setDoc:async(ref,data)=>writes.push({ref,data})};
  assert.equal(await queueEquipmentNotification(cloud,next,x=>x,{uid:'admin'}),true);
  assert.equal(writes.length,1);
  assert.deepEqual(writes[0].ref,{collection:'telegramOutbox',id:'x__4'});
  assert.equal(writes[0].data.createdBy,'admin');
  assert.deepEqual(writes[0].data.record,next);
 }
});
test('notification failure after equipment save leaves the committed equipment unchanged',async()=>{
 const {saveEquipmentWithTelegram,queueEquipmentNotification}=await import('./telegram-settings.js');
 const cloud=equipmentCloud(),next={id:'x',revision:1};
 await saveEquipmentWithTelegram(cloud,{collection:'equipment',id:'x'},null,next,x=>x,{uid:'admin'});
 cloud.doc=(_,collection,id)=>({collection,id});
 cloud.getDocFromServer=async()=>{throw Error('notification service unavailable');};
 await assert.rejects(queueEquipmentNotification(cloud,next,x=>x,{uid:'admin'}),/notification service unavailable/);
 assert.equal(cloud.writes.length,1);
 assert.deepEqual(cloud.writes[0].data,next);
});
function server(){const w={console,Date,Error,JSON,Object,Number,String,Math,encodeURIComponent};vm.createContext(w);vm.runInContext(fs.readFileSync(path.join(__dirname,'apps-script/Code.gs'),'utf8'),w);return w;}
test('server disabled gate stops delivery before claim and never calls Telegram',()=>{const w=server();let calls=0,state={status:'pending',attempts:0};w.decode_=()=>state;w.telegramSendingEnabled_=()=>false;w.patch_=(_,fields)=>{state.status=fields.status.stringValue};w.telegram_=()=>calls++;assert.equal(w.deliver_({fields:{}},{}).status,'disabled');assert.equal(calls,0);assert.equal(state.status,'disabled');});
test('server rechecks enabled state between message parts',()=>{const w=server();let calls=0,checks=0,state={status:'pending',attempts:0,nextPart:0,record:{},revision:1};w.decode_=()=>state;w.telegramSendingEnabled_=()=>++checks<=2;w.patch_=(_,fields)=>{for(const [k,v] of Object.entries(fields))state[k]='integerValue'in v?Number(v.integerValue):v.stringValue||v.timestampValue;return {fields:{}};};w.messages=()=>['one','two'];w.telegram_=()=>++calls;w.Utilities={sleep(){}};assert.equal(w.deliver_({fields:{}},{}).status,'disabled');assert.equal(calls,1);assert.equal(state.status,'disabled');});
test('settings read failures fail closed; missing setting keeps current behavior',()=>{const w=server();w.firestore_=()=>{const error=Error('offline');error.status=503;throw error;};assert.throws(()=>w.telegramSendingEnabled_());w.firestore_=()=>{const error=Error('missing');error.status=404;throw error;};assert.equal(w.telegramSendingEnabled_(),true);});
