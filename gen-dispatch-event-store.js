import {recordSaveStamp} from './utils.js?v=20261201-blue-stamp';

// This collection's rules permit only the existing event fields.
const saveStampSeparator='\n\u2063';
const savedStampPattern=/\n\u2063([^\r\n]+_\d{1,2}[a-z]{3}\d{4}_\d{4})$/;

export function createGenDispatchEventStore(cloud,session){
 const collection='GenDispatchEvents',keys=['date','time','plant','event','reporter','phone'];
 const canRead=()=>{const c=session();return !!c.user&&['admin','editor','viewer'].includes(c.role);};
 const canEdit=()=>{const c=session();return !!c.user&&['admin','editor'].includes(c.role);};
 const canDelete=()=>{const c=session();return !!c.user&&c.role==='admin'&&['super admin','king admin'].includes(c.duty);};
 function validateFields(data,child=false){const allowed=child?[...keys,'id']:keys;if(!data||typeof data!=='object'||Array.isArray(data)||keys.some(k=>typeof data[k]!=='string')||Object.keys(data).some(k=>!allowed.includes(k))||['date','time','plant','event'].some(k=>!data[k].trim()))throw Error('กรุณากรอกวันที่ เวลา ชื่อโรงไฟฟ้า และเหตุการณ์');if(!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time)||data.plant.length>500||data.event.length>4000||data.reporter.length>250||data.phone.length>50||child&&(typeof data.id!=='string'||!data.id.length||data.id.length>50))throw Error('รูปแบบข้อมูลเหตุการณ์ไม่ถูกต้อง');}
 function validate(data){if(!data||typeof data!=='object'||Array.isArray(data))throw Error('ข้อมูลเหตุการณ์ไม่ถูกต้อง');const {subEvents,...main}=data;validateFields(main);if(subEvents!==undefined){if(!Array.isArray(subEvents)||subEvents.length>5)throw Error('เพิ่มเหตุการณ์ย่อยได้สูงสุด 5 รายการ');subEvents.forEach(row=>validateFields(row,true));if(new Set(subEvents.map(row=>row.id)).size!==subEvents.length)throw Error('รหัสเหตุการณ์ย่อยซ้ำ');}}
 const normalize=d=>{const v=d.data(),event=v.data.event;
  const match=typeof event==='string'?event.match(savedStampPattern):null;
  return {id:d.id,...v.data,event:match?event.slice(0,match.index):event,saveStamp:match?.[1]||'',_audit:{createdAt:v.createdAt,createdBy:v.createdBy,updatedAt:v.updatedAt,updatedBy:v.updatedBy},revision:v.revision,createdAt:v.createdAt?.toDate?.().toISOString()||''};};
 return {canRead,canEdit,canDelete,
  listen(next,error){if(!cloud||!canRead()){error(Error('กรุณาเข้าสู่ระบบเพื่อดูเหตุการณ์'));return ()=>{};}const stopAuth=cloud.onAuthStateChanged?.(cloud.auth,()=>{if(!canRead())error(Error('กรุณาเข้าสู่ระบบเพื่อดูเหตุการณ์'));});const stop=cloud.onSnapshot(cloud.collection(cloud.db,collection),snapshot=>{if(!canRead()){error(Error('กรุณาเข้าสู่ระบบเพื่อดูเหตุการณ์'));return;}next(snapshot.docs.filter(d=>{const v=d.data();return d.id!=='_schema'&&v.type==='gen-dispatch-event'&&v.schemaVersion===1;}).map(normalize));},error);return ()=>{stop();stopAuth?.();};},
  async save(data,record){if(!canEdit())throw Error('บัญชีนี้ไม่มีสิทธิ์บันทึกเหตุการณ์');validate(data);const {user:{uid},username}=session();
   const saveStamp=recordSaveStamp(username);
   const storedData={...data,event:data.event+saveStampSeparator+saveStamp};
   if(storedData.event.length>4000)throw Error('กรุณาย่อข้อความเหตุการณ์เพื่อให้มีพื้นที่สำหรับรหัสบันทึก');
   const ref=record?cloud.doc(cloud.db,collection,record.id):cloud.doc(cloud.collection(cloud.db,collection));
   const revision=await cloud.runTransaction(cloud.db,async transaction=>{const snapshot=await transaction.get(ref);if(!canEdit()||session().user?.uid!==uid)throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');if(record&&(!snapshot.exists()||snapshot.data().revision!==record.revision))throw Error('เหตุการณ์นี้ถูกแก้ไขหรือลบจากอีกหน้าแล้ว กรุณาปิดและเปิดใหม่');if(!record&&snapshot.exists())throw Error('รหัสรายการซ้ำ กรุณาลองใหม่');const nextRevision=record?snapshot.data().revision+1:1;if(record)transaction.update(ref,{data:storedData,revision:nextRevision,updatedBy:uid,updatedAt:cloud.serverTimestamp()});else transaction.set(ref,{schemaVersion:1,type:'gen-dispatch-event',data:storedData,revision:1,createdBy:uid,createdAt:cloud.serverTimestamp(),updatedBy:uid,updatedAt:cloud.serverTimestamp()});return nextRevision;});return {...data,id:ref.id,revision,saveStamp,createdAt:record?.createdAt||''};
  },
  async remove(record){if(!canDelete())throw Error('เฉพาะ Super Admin เท่านั้นที่ลบเหตุการณ์ได้');if(!record?.id||record.id==='_schema')throw Error('รายการไม่ถูกต้อง');const uid=session().user.uid,ref=cloud.doc(cloud.db,collection,record.id);await cloud.runTransaction(cloud.db,async transaction=>{const snapshot=await transaction.get(ref);if(!snapshot.exists()||snapshot.data().revision!==record.revision)throw Error('เหตุการณ์นี้ถูกแก้ไขหรือลบจากอีกหน้าแล้ว กรุณาปิดและเปิดใหม่');if(!canDelete()||session().user?.uid!==uid)throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');transaction.delete(ref);});}
 };
}
