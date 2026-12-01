// Stores a construction project with server timestamps and editor attribution.
import {copyRecordData,sameRecordData,recordSaveStamp} from './utils.js?v=20261201-blue-stamp';
export function createConstructionStore(getContext){
 const checkSession=(uid,role,duty)=>{
  const current=getContext();
  if(current.user?.uid!==uid||current.role!==role||current.duty!==duty)throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
 };
 return {
  canHighlight(){const {role,duty}=getContext();return role==='admin'&&['super admin','king admin'].includes(duty)},
  canDelete(){const {user,role,duty}=getContext();return !!user&&role==='admin'&&['super admin','king admin'].includes(duty)},
  async remove(id,revision){
   const {cloud,user,role,duty}=getContext();
   if(!cloud||!user||role!=='admin'||!['super admin','king admin'].includes(duty))throw Error('เฉพาะ super admin เท่านั้นที่ลบได้');
   if(!id||id==='_schema')throw Error('รายการไม่ถูกต้อง');
   const ref=cloud.doc(cloud.db,'ConstructionProjects',id);
   await cloud.runTransaction(cloud.db,async transaction=>{
    const snapshot=await transaction.get(ref);
    checkSession(user.uid,role,duty);
    if(!snapshot.exists())throw Error('รายการถูกลบแล้ว');
    if(snapshot.data().revision!==revision)throw Error('ข้อมูลเปลี่ยนแปลงแล้ว กรุณาเปิดรายการใหม่ก่อนลบ');
    transaction.delete(ref);
   });
  },
  async save(data,id,revision=0){
   const {cloud,user,role,duty,username,displayName}=getContext();
   if(!cloud||!user||!['admin','editor'].includes(role))throw Error('กรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์บันทึก');
   const submitted=copyRecordData(data),saveStamp=recordSaveStamp(username);
   if(!Number.isSafeInteger(revision)||revision<0||revision>0&&!id)throw Error('กรุณาเปิดรายการใหม่เพื่อโหลดรุ่นข้อมูลก่อนบันทึก');
   if(id!==undefined&&id!==null&&(typeof id!=='string'||!/^[A-Za-z0-9-]{1,100}$/.test(id)))throw Error('รหัสรายการไม่ถูกต้อง');
   const ref=id?cloud.doc(cloud.db,'ConstructionProjects',id):cloud.doc(cloud.collection(cloud.db,'ConstructionProjects'));
   await cloud.runTransaction(cloud.db,async transaction=>{
    const existing=await transaction.get(ref),previous=existing.exists()?existing.data():null;
    checkSession(user.uid,role,duty);
    if(revision>0&&(!previous||previous.revision!==revision))throw Error('รายการถูกแก้ไขหรือลบแล้ว กรุณาเปิดใหม่อีกครั้ง');
    if(revision>0&&!(role==='admin'&&['super admin','king admin'].includes(duty)))throw Error('เฉพาะ Super Admin หรือ King Admin เท่านั้นที่แก้ไขได้');
    const previousHighlight=revision>0&&previous?.data?.highlight===true;
    const highlight=typeof submitted.highlight==='boolean'?submitted.highlight:previousHighlight;
    if(highlight!==previousHighlight&&!(role==='admin'&&['super admin','king admin'].includes(duty)))throw Error('เฉพาะ Super Admin หรือ King Admin เท่านั้นที่เปลี่ยน highlight ได้');
    const savedData={...previous?.data,...submitted,highlight,saveStamp,eventPrimary:"งานก่อสร้าง"};
    if(revision===0&&previous){
     const createData={...submitted,highlight,eventPrimary:'งานก่อสร้าง'};
     if(previous.revision===1&&previous.createdBy===user.uid&&sameRecordData({...previous.data,saveStamp:undefined},createData))return;
     throw Error('รายการเปลี่ยนแปลงหรือรหัสซ้ำ กรุณาเปิดรายการใหม่ก่อนบันทึก');
    }
    const next={schemaVersion:1,type:'construction',data:savedData,
     createdBy:previous?.createdBy||user.uid,createdAt:previous?.createdAt||cloud.serverTimestamp(),
     updatedBy:user.uid,updatedByName:displayName||username,updatedByUsername:username,
     updatedAt:cloud.serverTimestamp(),revision:(previous?.revision||0)+1};
    transaction.set(ref,next);
   });
   return ref.id;
  }
 };
}
