import {affiliationGroups,affiliationBucket,mergeAffiliation} from './standby-affiliation.js?v=20261130-merge';
export function installStandbyBridge(session) {
 const canCreate=c=>!!c.user&&(c.role==='admin'&&['king admin','super admin'].includes(c.duty)||c.role==='editor'&&c.duty==='cac term');
 const channel = new BroadcastChannel('grid-standby-v1');
 const server = crypto.randomUUID();
 const canEdit = c => !!c.user && c.role === 'admin' && ['king admin','super admin'].includes(c.duty);
 channel.onmessage = async ({data:m}) => {
  if (!m || m.kind !== 'request' || m.server && m.server !== server) return;
  if (!['session','create','save','delete','upload'].includes(m.action)) return;
  const c = session();
  if (m.action === 'session') {
   channel.postMessage({kind:'response',id:m.id,client:m.client,server,result:{canCreate:canCreate(c),canEdit:canEdit(c),canDelete:canEdit(c),canMoveCategory:canEdit(c),canMergeAffiliation:canEdit(c),canImportDirectory:true,canUpload:canEdit(c)&&c.duty==='king admin'}});
   return;
  }
  try {
   if(m.action==='create'){
    if(!canCreate(c))throw Error('บัญชีนี้ไม่มีสิทธิ์เพิ่มเบอร์ติดต่อ');
    const {row,workGroup=''}=m.payload||{};
    if(!Array.isArray(row)||row.length!==7||row.some(v=>typeof v!=='string'||v.length>2000)||!row.slice(1).some(v=>v.trim()))throw Error('กรุณากรอกอย่างน้อย 1 ช่อง');
    const parent=affiliationGroups.indexOf(affiliationBucket(row[4])),groupIndex=parent>=0?parent:0;
    if(!['','ผู้บริหาร','บสส.','Operatorสฟ.','ว.แผนก+Planner','SMU','สื่อสาร'].includes(workGroup))throw Error('กลุ่มงานไม่ถูกต้อง');
    if(row[6]&&row[6]!=='-'&&!/^0\d{9}$/.test(row[6]))throw Error('กรุณากรอกเบอร์มือถือ 10 หลัก');
    const f=c.cloud,uid=c.user.uid;
    let result=null;
    for(let attempt=0;attempt<30&&!result;attempt++){
     const slot=300+Math.floor(Math.random()*700),key='g'+groupIndex+'-'+slot;
     result=await f.runTransaction(f.db,async tx=>{
      const ref=f.doc(f.db,'StandbyContacts',key),marker=f.doc(f.db,'StandbyDeleted',key);
      const existing=await tx.get(ref),deleted=await tx.get(marker),member=await tx.get(f.doc(f.db,'DatabaseLogin',uid));
      if(!member.exists()||session().user?.uid!==uid||!canCreate(session())||!canCreate({user:{uid},...member.data()}))throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง');
      if(existing.exists()||deleted.exists())return null;
      const savedRow=[...row];savedRow[0]=String(slot+1);
      const category=workGroup==='ผู้บริหาร'?'ผู้บริหาร อปก':affiliationGroups[groupIndex];
      tx.set(ref,{row:savedRow,workGroup,category,groupIndex,affiliationMerged:true,revision:1,updatedBy:uid,updatedAt:f.serverTimestamp()});
      return {key,row:savedRow,workGroup,category,groupIndex,affiliationMerged:true,revision:1};
     });
    }
    if(!result)throw Error('ยังจัดสรรรายการใหม่ไม่ได้ กรุณาลองอีกครั้ง');
    channel.postMessage({kind:'response',id:m.id,client:m.client,server,result});return;
   }
   if (!canEdit(c)) throw Error('บัญชีนี้ไม่มีสิทธิ์แก้ไข หรือออกจากระบบแล้ว');
   const uploading=m.action==='upload';
   if(uploading && c.duty!=='king admin')throw Error('เฉพาะ King Admin เท่านั้นที่อัปโหลด Excel ได้');
   const {key,row,revision,workGroup,groupIndex,affiliationDecision,category,archived} = m.payload || {};
   if(groupIndex!==undefined&&(!Number.isInteger(groupIndex)||groupIndex<0||groupIndex>5))throw Error('หมวดที่จัดเก็บไม่ถูกต้อง');
   const workGroups=['ผู้บริหาร','บสส.','Operatorสฟ.','ว.แผนก+Planner','SMU','สื่อสาร'];
   if(workGroup!==undefined && !['',...workGroups].includes(workGroup))throw Error('กลุ่มงานไม่ถูกต้อง');
   if(category!==undefined&&(typeof category!=='string'||category.length>2000))throw Error('หมวดไม่ถูกต้อง');
   if(archived!==undefined&&typeof archived!=='boolean')throw Error('สถานะไม่ถูกต้อง');
   const deleting=m.action==='delete';
   if (!/^g[0-5]-[0-9]{1,3}$/.test(key) || !Number.isInteger(revision) || revision<(deleting?1:0)) throw Error('ข้อมูลไม่ถูกต้อง');
   if (!deleting && (!Array.isArray(row) || row.length !== 7 || row.some(v=>typeof v !== 'string' || v.length>2000) || !row.slice(1).some(v=>v.trim()) )) throw Error('ข้อมูลไม่ถูกต้อง');
   if (!deleting && row[6] && row[6] !== '-' && row[2] !== 'ว่าง' && !/^0\d{9}$/.test(row[6])) throw Error('กรุณากรอกเบอร์มือถือ 10 หลัก');
   const f=c.cloud, ref=f.doc(f.db,'StandbyContacts',key),uid=c.user.uid;
   const marker=f.doc(f.db,'StandbyDeleted',key);
   const result=await f.runTransaction(f.db,async tx=>{
    const existing=await tx.get(ref);
    const member=await tx.get(f.doc(f.db,'DatabaseLogin',uid));
    const current=session();
    if(current.user?.uid!==uid || !canEdit(current) || !member.exists() || member.data().role!=='admin' || !['king admin','super admin'].includes(member.data().duty)) throw Error('ไม่มีสิทธิ์แก้ไขข้อมูล');
    if(uploading && (current.duty!=='king admin' || member.data().duty!=='king admin'))throw Error('เฉพาะ King Admin เท่านั้นที่อัปโหลด Excel ได้');
    if((existing.exists()?existing.data().revision:0)!==revision) throw Error('ข้อมูลถูกแก้ไขจากอีกหน้าแล้ว กรุณาปิดและเปิดรายการใหม่');
    if(deleting){
     tx.set(marker,{deletedAt:f.serverTimestamp()});
     tx.delete(ref);
     return {deleted:true};
    }
    if(!existing.exists() && (await tx.get(marker)).exists())return {deleted:true};
    const savedGroup=workGroup??existing.data()?.workGroup??'';
    const previous=existing.exists()?existing.data():{row,groupIndex:Number(key.slice(1).split('-')[0])};
    if(groupIndex!==undefined&&groupIndex!==(previous.groupIndex??Number(key.slice(1).split('-')[0])))throw Error('ระบบรวมหมวดเป็นช่องสังกัดแล้ว กรุณารีเฟรชหน้าแล้วแก้ไขสังกัด');
    const merged=mergeAffiliation(key,previous,row,affiliationDecision);
    const extra={category:savedGroup==='ผู้บริหาร'?'ผู้บริหาร อปก':category??previous.category??affiliationGroups[previous.groupIndex??Number(key.slice(1).split('-')[0])],archived:archived??previous.archived??false};
    tx.set(ref,{...merged,...extra,workGroup:savedGroup,revision:revision+1,updatedBy:uid,updatedAt:f.serverTimestamp()});
    return {revision:revision+1,workGroup:savedGroup,...merged,...extra};
   });
   channel.postMessage({kind:'response',id:m.id,client:m.client,server,result});
  } catch(e) {channel.postMessage({kind:'response',id:m.id,client:m.client,server,error:e.message||'บันทึกไม่สำเร็จ'});}
 };
 return ()=>channel.close();
}


