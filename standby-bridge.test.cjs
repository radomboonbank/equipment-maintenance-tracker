const {test}=require('node:test');
const assert=require('node:assert/strict');

const contactRow=name=>['1','123456',name,'วศ.9','กคก-ส.','','0812345678'];
async function harness(t,{role='admin',duty='king admin'}={}){
 const original=global.BroadcastChannel,channels=[];
 global.BroadcastChannel=class {
  constructor(name){this.name=name;this.messages=[];channels.push(this)}
  postMessage(message){this.messages.push(structuredClone(message))}
  close(){this.closed=true}
 };
 const docs=new Map(),versions=new Map(),reads=[];
 let transactions=0,commits=0;
 const path=ref=>ref.collection+'/'+ref.id;
 const cloud={db:{},doc:(_,collection,id)=>({collection,id}),serverTimestamp:()=>({serverTime:true}),
  async runTransaction(_,work){
   transactions++;
   for(let attempt=0;attempt<10;attempt++){
    const seen=new Map(),writes=new Map();
    const result=await work({
     async get(ref){
      assert.equal(writes.size,0,'transaction must read before writing');
      assert.notEqual(ref.collection,'StandbyDeleted','CAC editors cannot read deletion markers');
      reads.push(path(ref));const value=structuredClone(docs.get(path(ref)));
      seen.set(path(ref),versions.get(path(ref))||0);await cloud.onRead?.(ref);
      return {ref,exists:()=>value!==undefined,data:()=>value};
     },
     set(ref,data){writes.set(path(ref),structuredClone(data))},
     delete(ref){writes.set(path(ref),undefined)}
    });
    if([...seen].some(([key,version])=>(versions.get(key)||0)!==version))continue;
    // Model the existing rule that prohibits creation over a deletion marker.
    for(const [key,value]of writes)if(value&&key.startsWith('StandbyContacts/')&&!docs.has(key)&&docs.has(key.replace('StandbyContacts/','StandbyDeleted/')))throw Object.assign(Error('permission-denied'),{code:'permission-denied'});
    for(const [key,value]of writes){if(value===undefined)docs.delete(key);else docs.set(key,value);versions.set(key,(versions.get(key)||0)+1);}
    if(writes.size)commits++;
    return result;
   }
   throw Error('retry limit');
  }
 };
 const context={cloud,user:{uid:'actor'},role,duty};
 docs.set('DatabaseLogin/actor',{role,duty});
 const {installStandbyBridge}=await import('./standby-bridge.js');
 const stop=installStandbyBridge(()=>context),channel=channels[0];
 t.after(()=>{stop();global.BroadcastChannel=original;});
 return {context,cloud,reads,channel,
  get transactions(){return transactions},get commits(){return commits},
  get:key=>structuredClone(docs.get(key)),
  put(key,value){docs.set(key,structuredClone(value));versions.set(key,(versions.get(key)||0)+1)},
  async send(action,payload,extra={}){
   const id=extra.id||crypto.randomUUID();
   await channel.onmessage({data:{kind:'request',client:'test-client',id,action,payload,...extra}});
   return channel.messages.findLast(message=>message.id===id);
  }
 };
}

test('concurrent duplicate create messages share one transaction and result',async t=>{
 const h=await harness(t),id=crypto.randomUUID();
 let release,entered;
 const enteredRead=new Promise(resolve=>entered=resolve),resume=new Promise(resolve=>release=resolve);
 h.cloud.onRead=async ref=>{if(ref.collection==='StandbyContacts'){entered();await resume;}};
 const first=h.send('create',{row:contactRow('new contact')},{id});
 await enteredRead;
 const duplicate=h.send('create',{row:contactRow('new contact')},{id});
 release();const [a,b]=await Promise.all([first,duplicate]);
 assert.equal(h.transactions,1);assert.equal(h.commits,1);
 assert.equal(h.channel.messages.length,2);assert.deepEqual(a,b);
 assert.equal(h.get('StandbyContacts/'+a.result.key).row[2],'new contact');
 const replay=await h.send('create',{row:contactRow('new contact')},{id});
 assert.deepEqual(replay,a);assert.equal(h.transactions,1);
});

test('CAC create reads only contact and own membership; deletion markers are enforced at commit',async t=>{
 const h=await harness(t,{role:'editor',duty:'cac term'});
 const saved=await h.send('create',{row:contactRow('CAC contact')});
 assert.equal(saved.error,undefined);assert.equal(saved.result.revision,1);
 assert.deepEqual(new Set(h.reads.map(key=>key.split('/')[0])),new Set(['StandbyContacts','DatabaseLogin']));
 assert.equal(h.get('StandbyContacts/'+saved.result.key).updatedBy,'actor');
 h.cloud.onRead=ref=>{if(ref.collection==='StandbyContacts')h.put('StandbyDeleted/'+ref.id,{deletedAt:'earlier'});};
 const blocked=await h.send('create',{row:contactRow('must not resurrect')});
 assert.match(blocked.error,/permission-denied/);assert.equal(h.commits,1);
});

test('single saves reject stale revisions and never recreate a deleted contact',async t=>{
 const h=await harness(t),key='g1-0';
 h.put('StandbyContacts/'+key,{row:contactRow('latest'),revision:2,groupIndex:1,affiliationMerged:true,category:'กคก-ส'});
 const stale=await h.send('save',{key,row:contactRow('stale'),revision:1});
 assert.match(stale.error,/ถูกแก้ไขหรือลบ/);assert.equal(h.get('StandbyContacts/'+key).row[2],'latest');
 const missing=await h.send('save',{key:'g1-1',row:contactRow('deleted'),revision:1});
 assert.match(missing.error,/ถูกแก้ไขหรือลบ/);assert.equal(h.get('StandbyContacts/g1-1'),undefined);
 assert.equal(h.commits,0);
});

test('legacy per-row uploads are rejected before any Firestore transaction',async t=>{
 const h=await harness(t);
 const response=await h.send('upload',{key:'g1-0',row:contactRow('old import'),revision:1});
 assert.match(response.error,/ครบชุด/);assert.equal(h.transactions,0);
});

test('atomic uploads require King Admin in both current session and fresh membership',async t=>{
 const h=await harness(t,{duty:'super admin'});
 const payload={operationId:crypto.randomUUID(),records:[{key:'g1-0',row:contactRow('import'),revision:1}]};
 const denied=await h.send('uploadBatch',payload);
 assert.match(denied.error,/King Admin/);assert.equal(h.transactions,0);
 h.context.duty='king admin';
 const revoked=await h.send('uploadBatch',payload);
 assert.match(revoked.error,/บัญชีหรือสิทธิ์เปลี่ยนแปลง/);assert.equal(h.commits,0);
 h.put('DatabaseLogin/actor',{role:'admin',duty:'king admin'});
 h.put('StandbyContacts/g1-0',{row:contactRow('before'),revision:1,groupIndex:1,affiliationMerged:true,category:'กคก-ส'});
 const accepted=await h.send('uploadBatch',payload);
 assert.deepEqual(accepted.result,{count:1,replayed:false});assert.equal(h.commits,1);
 assert.equal(h.get('StandbyContacts/g1-0').row[2],'import');
 assert.equal(h.get('metadata/standbyImport').operationId,payload.operationId);
});

test('save rechecks fresh membership even when session still displays admin rights',async t=>{
 const h=await harness(t),key='g1-0';
 h.put('StandbyContacts/'+key,{row:contactRow('before'),revision:1,groupIndex:1,affiliationMerged:true,category:'กคก-ส'});
 h.put('DatabaseLogin/actor',{role:'viewer',duty:'user'});
 const response=await h.send('save',{key,row:contactRow('blocked'),revision:1});
 assert.match(response.error,/ไม่มีสิทธิ์/);assert.equal(h.commits,0);
});

test('session responses advertise atomic uploads with role-specific capabilities',async t=>{
 const h=await harness(t);
 const king=await h.send('session');
 assert.equal(king.result.atomicUpload,true);assert.equal(king.result.canUpload,true);assert.equal(king.result.canEdit,true);
 h.context.role='editor';h.context.duty='cac term';
 const editor=await h.send('session');
 assert.equal(editor.result.atomicUpload,true);assert.equal(editor.result.canUpload,false);assert.equal(editor.result.canCreate,true);assert.equal(editor.result.canEdit,false);
});
