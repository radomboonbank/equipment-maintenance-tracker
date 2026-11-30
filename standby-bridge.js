import {affiliationGroups,affiliationBucket} from './standby-affiliation.js?v=20261130-merge';
import {standbyWorkGroups,validateStandbyChange,standbyUpdate,saveStandbyBatch} from './standby-store.js?v=20261130-audit';

export function installStandbyBridge(session){
 const canCreate=c=>!!c.user&&(c.role==='admin'&&['king admin','super admin'].includes(c.duty)||c.role==='editor'&&c.duty==='cac term');
 const canEdit=c=>!!c.user&&c.role==='admin'&&['king admin','super admin'].includes(c.duty);
 const channel=new BroadcastChannel('grid-standby-v1'),server=crypto.randomUUID(),requests=new Map(),completed=[];
 async function handle(m){
  const c=session();
  if(m.action==='session')return {canCreate:canCreate(c),canEdit:canEdit(c),canDelete:canEdit(c),canMoveCategory:canEdit(c),canMergeAffiliation:canEdit(c),canImportDirectory:true,canUpload:canEdit(c)&&c.duty==='king admin',atomicUpload:true};
  if(m.action==='upload')throw Error('เปิดหน้าเบอร์ Standby รุ่นล่าสุดเพื่ออัปโหลดแบบครบชุด');
  if(m.action==='uploadBatch')return saveStandbyBatch(c,m.payload,session);
  if(m.action==='create'){
   if(!canCreate(c))throw Error('บัญชีนี้ไม่มีสิทธิ์เพิ่มเบอร์ติดต่อ');
   const {row,workGroup=''}=m.payload||{};
   if(!Array.isArray(row)||row.length!==7||row.some(v=>typeof v!=='string'||v.length>2000)||!row.slice(1).some(v=>v.trim()))throw Error('กรุณากรอกอย่างน้อย 1 ช่อง');
   if(!standbyWorkGroups.includes(workGroup))throw Error('กลุ่มงานไม่ถูกต้อง');
   if(row[6]&&row[6]!=='-'&&!/^0\d{9}$/.test(row[6]))throw Error('กรุณากรอกเบอร์มือถือ 10 หลัก');
   const parent=affiliationGroups.indexOf(affiliationBucket(row[4])),groupIndex=parent>=0?parent:0;
   const f=c.cloud,uid=c.user.uid;
   for(let attempt=0;attempt<30;attempt++){
    const slot=300+Math.floor(Math.random()*700),key='g'+groupIndex+'-'+slot;
    const result=await f.runTransaction(f.db,async tx=>{
     const ref=f.doc(f.db,'StandbyContacts',key);
     const [existing,member]=await Promise.all([tx.get(ref),tx.get(f.doc(f.db,'DatabaseLogin',uid))]);
     if(!member.exists()||session().user?.uid!==uid||!canCreate(session())||!canCreate({user:{uid},...member.data()}))throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง');
     // Firestore create rules check the deletion marker at commit; CAC editors cannot read markers.
     if(existing.exists())return null;
     const savedRow=[...row];savedRow[0]=String(slot+1);
     const next={row:savedRow,workGroup,category:workGroup==='ผู้บริหาร'?'ผู้บริหาร อปก':affiliationGroups[groupIndex],groupIndex,affiliationMerged:true,revision:1};
     tx.set(ref,{...next,updatedBy:uid,updatedAt:f.serverTimestamp()});
     return {key,...next};
    });
    if(result)return result;
   }
   throw Error('ยังจัดสรรรายการใหม่ไม่ได้ กรุณาลองอีกครั้ง');
  }
  if(!canEdit(c))throw Error('บัญชีนี้ไม่มีสิทธิ์แก้ไข หรือออกจากระบบแล้ว');
  const change=m.payload||{},deleting=m.action==='delete';
  validateStandbyChange(change,{deleting});
  const f=c.cloud,uid=c.user.uid,ref=f.doc(f.db,'StandbyContacts',change.key);
  return f.runTransaction(f.db,async tx=>{
   const [existing,member]=await Promise.all([tx.get(ref),tx.get(f.doc(f.db,'DatabaseLogin',uid))]);
   if(session().user?.uid!==uid||!canEdit(session())||!member.exists()||!canEdit({user:{uid},...member.data()}))throw Error('ไม่มีสิทธิ์แก้ไขข้อมูล');
   if(!existing.exists()||existing.data().revision!==change.revision)throw Error('ข้อมูลถูกแก้ไขหรือลบจากอีกหน้าแล้ว กรุณาเปิดรายการล่าสุด');
   if(deleting){tx.set(f.doc(f.db,'StandbyDeleted',change.key),{deletedAt:f.serverTimestamp()});tx.delete(ref);return {deleted:true};}
   const next=standbyUpdate(change,existing.data());
   tx.set(ref,{...next,updatedBy:uid,updatedAt:f.serverTimestamp()});return next;
  });
 }
 channel.onmessage=async({data:m})=>{
  if(!m||m.kind!=='request'||m.server&&m.server!==server||!['session','create','save','delete','upload','uploadBatch'].includes(m.action))return;
  const key=m.client+':'+m.id;
  let result=requests.get(key);
  if(!result){
   // Duplicate delivery shares the original operation, including in-flight creates.
   result=handle(m).then(value=>({result:value}),error=>({error:error.message||'บันทึกไม่สำเร็จ'}));
   requests.set(key,result);
   result.finally(()=>{completed.push(key);while(completed.length>100)requests.delete(completed.shift());});
  }
  channel.postMessage({kind:'response',id:m.id,client:m.client,server,...await result});
 };
 return ()=>{channel.close();requests.clear();};
}
