import {copyRecordData as copyData,sameRecordData as sameData,recordSaveStamp} from './utils.js?v=20261201-blue-stamp';
// Stores one independently saved alarm section per Firestore document.
const canModerate=({role,duty})=>role==='admin'&&['super admin','king admin'].includes(duty);
export function createAlarmStore(getContext){
 const writer=()=>{
  const context=getContext();
  if(!context.cloud||!context.user||!['admin','editor'].includes(context.role))throw Error('กรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์บันทึก');
  return {...context,uid:context.user.uid};
 };
 const currentWriter=uid=>{
  const context=writer();
  if(context.uid!==uid)throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
  return context;
 };
 const checkHighlight=(current,previous,data)=>{
  const previousHighlight=previous?.data?.highlight===true;
  const highlight=typeof data.highlight==='boolean'?data.highlight:previousHighlight;
  if(highlight!==previousHighlight&&!canModerate(current))throw Error('เฉพาะ Super Admin หรือ King Admin เท่านั้นที่เปลี่ยน highlight ได้');
  return {...data,highlight,eventPrimary:'Abnormal Alarm'};
 };
 const record=(context,section,data,previous,now)=>({
  schemaVersion:1,section,type:['','general','bess','winding'][section],data:{...data,saveStamp:recordSaveStamp(context.username,now)},
  createdBy:previous?.createdBy||context.uid,createdAt:previous?.createdAt||context.cloud.serverTimestamp(),
  updatedBy:context.uid,updatedByName:context.displayName||context.username,updatedByUsername:context.username,
  updatedAt:context.cloud.serverTimestamp(),revision:(previous?.revision||0)+1
 });
 // A stable ID makes retrying an acknowledged-late create safe without overwriting edits.
 const sameCreate=(previous,section,data,uid)=>{
  if(previous?.section!==section||previous.createdBy!==uid||previous.revision!==1)return false;
  const {saveStamp,...saved}=previous.data;
  return sameData(saved,data);
 };
 return {
  canHighlight(){return canModerate(getContext())},
  canDelete(){const context=getContext();return !!context.user&&canModerate(context)},
  async remove(id,revision){
   const context=writer(),{cloud,uid}=context;
   if(!canModerate(context))throw Error('เฉพาะ super admin เท่านั้นที่ลบได้');
   if(!id||id==='_schema')throw Error('รายการไม่ถูกต้อง');
   const ref=cloud.doc(cloud.db,'AbnormalAlarm',id);
   await cloud.runTransaction(cloud.db,async transaction=>{
    const snapshot=await transaction.get(ref);
    if(!canModerate(currentWriter(uid)))throw Error('เฉพาะ super admin เท่านั้นที่ลบได้');
    if(!snapshot.exists())throw Error('รายการถูกลบแล้ว');
    if(snapshot.data().revision!==revision)throw Error('ข้อมูลเปลี่ยนแปลงแล้ว กรุณาเปิดรายการใหม่ก่อนลบ');
    transaction.delete(ref);
   });
  },
  async saveMany(section,rows,ids){
   const context=writer(),{cloud,uid}=context,now=new Date();
   if(section!==2||!Array.isArray(rows)||!rows.length||rows.length>20||!Array.isArray(ids)||ids.length!==rows.length||new Set(ids).size!==ids.length)throw Error('ชุดเหตุการณ์ไม่ถูกต้อง');
   if(ids.some(id=>typeof id!=='string'||!/^[A-Za-z0-9-]{1,100}$/.test(id)))throw Error('รหัสเหตุการณ์ไม่ถูกต้อง');
   const values=rows.map(copyData),refs=ids.map(id=>cloud.doc(cloud.db,'AbnormalAlarm',id));
   await cloud.runTransaction(cloud.db,async tx=>{
    const snapshots=await Promise.all(refs.map(ref=>tx.get(ref)));
    const current=currentWriter(uid);
    const changes=snapshots.map((snapshot,i)=>{
     const previous=snapshot.exists()?snapshot.data():null;
     const data=checkHighlight(current,null,values[i]);
     if(previous&&!sameCreate(previous,section,data,uid))throw Error('รายการเปลี่ยนแปลงหรือรหัสซ้ำ กรุณาเปิดรายการใหม่ก่อนบันทึก');
     return previous?null:record(current,section,data,null,now);
    });
    changes.forEach((next,i)=>{if(next)tx.set(refs[i],next)});
   });
   return ids;
  },
  async save(section,data,id,revision=0){
   const context=writer(),{cloud,uid}=context,now=new Date();
   if(![1,2,3].includes(section)||!Number.isInteger(revision)||revision<0)throw Error('รูปแบบข้อมูลไม่ถูกต้อง');
   if(id!==undefined&&(typeof id!=='string'||!/^[A-Za-z0-9-]{1,100}$/.test(id)))throw Error('รหัสเหตุการณ์ไม่ถูกต้อง');
   if(revision>0&&!id)throw Error('กรุณาเปิดรายการใหม่ก่อนบันทึก');
   const values=copyData(data),ref=id?cloud.doc(cloud.db,'AbnormalAlarm',id):cloud.doc(cloud.collection(cloud.db,'AbnormalAlarm'));
   await cloud.runTransaction(cloud.db,async transaction=>{
    const snapshot=await transaction.get(ref),previous=snapshot.exists()?snapshot.data():null;
    const current=currentWriter(uid),nextData=checkHighlight(current,revision>0?previous:null,values);
    if(revision===0){
     if(previous){
      if(sameCreate(previous,section,nextData,uid))return;
      throw Error('รายการเปลี่ยนแปลงหรือรหัสซ้ำ กรุณาเปิดรายการใหม่ก่อนบันทึก');
     }
    }else{
     if(!previous)throw Error('รายการถูกลบแล้ว กรุณาเปิดรายการใหม่');
     if(previous.revision!==revision)throw Error('ข้อมูลเปลี่ยนแปลงแล้ว กรุณาเปิดรายการใหม่ก่อนบันทึก');
     if(!canModerate(current))throw Error('เฉพาะ Super Admin หรือ King Admin เท่านั้นที่แก้ไขได้');
     if(previous.section!==section)throw Error('ประเภทข้อมูลไม่ตรงกับรายการเดิม');
    }
    transaction.set(ref,record(current,section,nextData,previous,now));
   });
   return ref.id;
  }
 };
}
