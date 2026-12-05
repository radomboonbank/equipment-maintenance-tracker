export function canEditPlant(actor){
 return !!actor?.user && actor.role==='admin' && ['super admin','king admin'].includes(actor.duty);
}

export function eventPlantRow(doc){
 const saved=doc.data();
 if(saved.schemaVersion!==1||saved.type!=='gen-dispatch-event-plant'||!saved.data?.plant)return null;
 return {...saved.data,_eventPlant:true,_rowId:doc.id,_revision:saved.revision??0,
  _audit:{createdAt:saved.createdAt,createdBy:saved.createdBy,updatedAt:saved.updatedAt,updatedBy:saved.updatedBy}};
}

// Imported event plants initially have no revision or audit timestamps.
// Keep their collection and envelope intact; start revisions at the first edit.
export async function saveEventPlant(cloud,session,row,data,openedUid){
 const allowed=()=>canEditPlant(session())&&session().user.uid===openedUid;
 if(!allowed())throw Error('สิทธิ์หรือบัญชีเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
 if(!row._eventPlant||!row._rowId)throw Error('ไม่พบทะเบียนโรงไฟฟ้าที่ต้องการแก้ไข');
 const ref=cloud.doc(cloud.db,'GenDispatchEventPlants',row._rowId);
 return cloud.runTransaction(cloud.db,async transaction=>{
  const snapshot=await transaction.get(ref);
  if(!snapshot.exists())throw Error('ไม่พบรายการนี้ในฐานข้อมูล');
  const current=snapshot.data(),revision=current.revision??0;
  if(current.schemaVersion!==1||current.type!=='gen-dispatch-event-plant')throw Error('รูปแบบทะเบียนโรงไฟฟ้าไม่ถูกต้อง');
  if(!Number.isInteger(revision)||revision<0||revision!==row._revision)throw Error('ข้อมูลถูกแก้ไขจากอีกหน้าแล้ว กรุณากลับตารางและเปิดแก้ไขใหม่');
  if(!allowed())throw Error('สิทธิ์หรือบัญชีเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
  transaction.update(ref,{data:{...current.data,...data},updatedBy:openedUid,updatedAt:cloud.serverTimestamp(),revision:revision+1});
  return revision+1;
 });
}
