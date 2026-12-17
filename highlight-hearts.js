// Each member owns one heart per event. Pending changes are shown immediately.
export function heartView(entry,uid){
 const saved=entry.users.has(uid),liked=entry.pending??saved;
 return {liked,count:entry.users.size+Number(liked)-Number(saved),pending:entry.pending!==null};
}
export function heartNames(entry,uid,currentName,names){
 if(!entry)return '';
 const users=new Set(entry.users);
 if(entry.pending===true)users.add(uid);
 if(entry.pending===false)users.delete(uid);
 return [...new Set([...users].map(id=>(id===uid?currentName:'')||names.get(id)||'').map(name=>name.trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'th')).join('\n');
}
export function createHighlightHearts({session,root,notify}){
 const entries=new Map(),names=new Map(),requestedNames=new Set();let epoch=0,sessionUid=null;
 const paint=()=>{
  const {user,displayName}=session();
  for(const button of root().querySelectorAll('[data-highlight-heart]')){
   const entry=entries.get(button.dataset.highlightHeart);
   const view=entry?heartView(entry,user?.uid):{liked:false,count:0,pending:false};
   button.disabled=!user||!entry?.ready||view.pending;
   button.setAttribute('aria-pressed',String(view.liked));
   button.setAttribute('aria-busy',String(view.pending));
   button.title='';
   const tooltip=button.parentElement?.querySelector('[data-heart-names]');
   if(tooltip){tooltip.textContent=heartNames(entry,user?.uid,displayName,names);tooltip.hidden=!tooltip.textContent;}
   button.setAttribute('aria-label',`${view.liked?'ยกเลิกหัวใจ':'ส่งหัวใจ'} · ${view.count} หัวใจ`);
   button.querySelector('[data-heart-count]').textContent=String(view.count);
  }
 };
 const reset=()=>{epoch++;entries.forEach(entry=>entry.stop?.());entries.clear();names.clear();requestedNames.clear();sessionUid=null;};
 const loadName=uid=>{
  if(requestedNames.has(uid))return;
  requestedNames.add(uid);const current=epoch,{cloud}=session();
  cloud.getDoc(cloud.doc(cloud.db,'publicLoginStats',uid)).then(snapshot=>{
   if(epoch!==current)return;
   const name=snapshot.exists()?snapshot.data().displayName:'';
   if(typeof name==='string')names.set(uid,name.trim());
   paint();
  }).catch(()=>{});
 };
 const sync=()=>{
  const {cloud,user,role}=session(),uid=user&&role!=='guest'?user.uid:null;
  if(sessionUid!==uid){reset();sessionUid=uid;}
  const keys=new Set([...root().querySelectorAll('[data-highlight-heart]')].map(button=>button.dataset.highlightHeart));
  for(const [key,entry] of entries)if(!keys.has(key)){entry.stop?.();entries.delete(key);}
  if(uid&&cloud)for(const key of keys)if(!entries.has(key)){
   const entry={users:new Set(),pending:null,ready:false,error:false};entries.set(key,entry);
   const current=epoch;
   entry.stop=cloud.onSnapshot(cloud.collection(cloud.db,'HighlightReactions',key,'hearts'),snapshot=>{
    if(epoch!==current||entries.get(key)!==entry)return;
    entry.users=new Set(snapshot.docs.map(doc=>doc.id));entry.users.forEach(loadName);entry.ready=true;entry.error=false;paint();
   },()=>{if(epoch!==current||entries.get(key)!==entry)return;entry.ready=false;entry.error=true;paint();});
  }
  paint();
 };
 const toggle=async key=>{
  const {cloud,user,role}=session(),entry=entries.get(key);
  if(!user||role==='guest'){notify('กรุณาเข้าสู่ระบบเพื่อกดหัวใจ');return;}
  if(!entry?.ready||entry.pending!==null)return;
  const uid=user.uid,current=epoch,liked=!entry.users.has(uid);
  const kind=key.startsWith('alarm:')?'alarm':key.startsWith('construction:')?'construction':'equipment';
  const recordId=kind==='alarm'?key.slice(6):kind==='construction'?key.slice(13):key;
  entry.pending=liked;paint();
  try{
   const ref=cloud.doc(cloud.db,'HighlightReactions',key,'hearts',uid);
   await cloud.runTransaction(cloud.db,async tx=>{
    const saved=await tx.get(ref);
    if(epoch!==current||session().user?.uid!==uid)throw Error('Session changed');
    if(liked&&!saved.exists())tx.set(ref,{kind,recordId,createdAt:cloud.serverTimestamp()});
    if(!liked&&saved.exists())tx.delete(ref);
   });
   if(epoch!==current||entries.get(key)!==entry)return;
   if(liked)entry.users.add(uid);else entry.users.delete(uid);
  }catch{
   if(epoch!==current||entries.get(key)!==entry)return;
   notify('บันทึกหัวใจไม่สำเร็จ คืนค่าเดิมแล้ว กรุณาลองอีกครั้ง');
  }finally{
   if(epoch===current&&entries.get(key)===entry){entry.pending=null;paint();}
  }
 };
 return {sync,toggle,reset};
}
