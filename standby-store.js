import {affiliationGroups,mergeAffiliation,legacyCategoryIndex} from './standby-affiliation.js?v=20261130-merge';

export const standbyWorkGroups=['','ผู้บริหาร','บสส.','Operatorสฟ.','ว.แผนก+Planner','SMU','สื่อสาร'];
export const standbyBatchLimit=400;

export function validateStandbyChange(change,{deleting=false}={}){
 const {key,row,revision,workGroup,groupIndex,category,archived}=change||{};
 if(!/^g[0-5]-[0-9]{1,3}$/.test(key)||!Number.isInteger(revision)||revision<1)throw Error('ข้อมูลไม่ถูกต้อง กรุณาเปิดรายการล่าสุดก่อนบันทึก');
 if(deleting)return;
 if(!Array.isArray(row)||row.length!==7||row.some(v=>typeof v!=='string'||v.length>2000)||!row.slice(1).some(v=>v.trim()))throw Error('ข้อมูลไม่ถูกต้อง');
 if(row[6]&&row[6]!=='-'&&row[2]!=='ว่าง'&&!/^0\d{9}$/.test(row[6]))throw Error('กรุณากรอกเบอร์มือถือ 10 หลัก');
 if(groupIndex!==undefined&&(!Number.isInteger(groupIndex)||groupIndex<0||groupIndex>5))throw Error('หมวดที่จัดเก็บไม่ถูกต้อง');
 if(workGroup!==undefined&&!standbyWorkGroups.includes(workGroup))throw Error('กลุ่มงานไม่ถูกต้อง');
 if(category!==undefined&&(typeof category!=='string'||category.length>2000))throw Error('หมวดไม่ถูกต้อง');
 if(archived!==undefined&&typeof archived!=='boolean')throw Error('สถานะไม่ถูกต้อง');
}

export function standbyUpdate(change,previous){
 if(!previous||previous.revision!==change.revision)throw Error('ข้อมูล '+change.key+' ถูกแก้ไขหรือลบจากอีกหน้าแล้ว กรุณาเปิดรายการล่าสุด');
 const {key,row,workGroup,groupIndex,affiliationDecision,category,archived}=change;
 const previousGroup=legacyCategoryIndex(key,previous);
 if(groupIndex!==undefined&&groupIndex!==previousGroup)throw Error('กรุณาแก้ไขสังกัดและหมวดจากข้อมูลล่าสุด');
 const merged=mergeAffiliation(key,previous,row,affiliationDecision);
 const savedGroup=workGroup??previous.workGroup??'';
 return {...merged,workGroup:savedGroup,
  category:savedGroup==='ผู้บริหาร'?'ผู้บริหาร อปก':category??previous.category??affiliationGroups[previousGroup],
  archived:archived??previous.archived??false,revision:previous.revision+1};
}

// Every row and the import receipt commit together. A stale row aborts the entire import.
export async function saveStandbyBatch(context,payload,currentSession){
 const {cloud:f,user}=context,{operationId}=payload||{};let records=payload?.records;
 const allowed=c=>!!c?.user&&c.role==='admin'&&c.duty==='king admin';
 if(!f||!allowed(context))throw Error('เฉพาะ King Admin เท่านั้นที่อัปโหลดได้');
 if(!/^[a-zA-Z0-9-]{16,80}$/.test(operationId||''))throw Error('รหัสการนำเข้าไม่ถูกต้อง');
 if(!Array.isArray(records)||!records.length||records.length>standbyBatchLimit)throw Error('นำเข้าได้ครั้งละ 1–'+standbyBatchLimit+' รายการ');
 const keys=new Set();
 for(const change of records){validateStandbyChange(change);if(keys.has(change.key))throw Error('พบรายการซ้ำ: '+change.key);keys.add(change.key);}
 const serialized=JSON.stringify(records);
 if(serialized.length>2000000)throw Error('ข้อมูลนำเข้ามากเกินไป กรุณาแบ่งไฟล์');
 records=JSON.parse(serialized);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(serialized));
 const fingerprint=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 const uid=user.uid,receipt=f.doc(f.db,'metadata','standbyImport');
 return f.runTransaction(f.db,async tx=>{
  const [member,previousImport,...snapshots]=await Promise.all([
   tx.get(f.doc(f.db,'DatabaseLogin',uid)),tx.get(receipt),
   ...records.map(change=>tx.get(f.doc(f.db,'StandbyContacts',change.key)))
  ]);
  if(currentSession().user?.uid!==uid||!allowed(currentSession())||!member.exists()||member.data().role!=='admin'||member.data().duty!=='king admin')throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
  const last=previousImport.exists()?previousImport.data():null;
  if(last?.operationId===operationId){
   if(last.updatedBy!==uid||last.fingerprint!==fingerprint)throw Error('รหัสการนำเข้าซ้ำกับข้อมูลอื่น');
   return {count:last.count,replayed:true};
  }
  const updates=records.map((change,index)=>standbyUpdate(change,snapshots[index].exists()?snapshots[index].data():null));
  updates.forEach((next,index)=>tx.set(snapshots[index].ref,{...next,updatedBy:uid,updatedAt:f.serverTimestamp()}));
  tx.set(receipt,{operationId,fingerprint,count:records.length,revision:(last?.revision||0)+1,updatedBy:uid,updatedAt:f.serverTimestamp()});
  return {count:records.length,replayed:false};
 });
}
