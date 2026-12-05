export const repairHistoryCollection='EquipmentRepairHistory';
export const canManageRepairs=actor=>!!actor?.user&&actor.role==='admin'&&['super admin','king admin'].includes(actor.duty);
export function createEquipmentRepairStore(cloud,session){
 const assertActor=uid=>{if(!canManageRepairs(session())||session().user.uid!==uid)throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');};
 return {
  listen(next,error){return cloud.onSnapshot(cloud.collection(cloud.db,repairHistoryCollection),snapshot=>next(snapshot.docs.map(doc=>({...doc.data(),id:doc.id})).filter(row=>row.type==='equipment-repair-history')),error);},
  async complete(record,details){
   const uid=session().user?.uid;assertActor(uid);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(details.date)||Number.isNaN(Date.parse(details.date))||new Date(details.date).toISOString().slice(0,10)!==details.date)throw Error('กรุณาระบุวันที่แก้ไขเสร็จให้ถูกต้อง');
   if(typeof details.note!=='string'||details.note.length>4000)throw Error('รายละเอียดต้องไม่เกิน 4,000 ตัวอักษร');
   const source=cloud.doc(cloud.db,'equipment',record.id),id=record.id+'__'+(record.revision+1),history=cloud.doc(cloud.db,repairHistoryCollection,id);
   await cloud.runTransaction(cloud.db,async tx=>{
    const current=await tx.get(source),existing=await tx.get(history);assertActor(uid);
    if(!current.exists()||current.data().revision!==record.revision)throw Error('ข้อมูลเปลี่ยนแปลงแล้ว กรุณาปิดและเปิดรายการใหม่');
    const saved=current.data();
    if(saved.repairArchiveId||existing.exists())throw Error('รายการนี้ถูกเก็บในประวัติแล้ว');
    tx.set(history,{schemaVersion:1,type:'equipment-repair-history',sourceId:record.id,sourceRevision:saved.revision,record:saved,
     repairedDate:details.date,note:details.note.trim(),state:'archived',revision:1,
     archivedBy:uid,archivedByName:session().displayName||session().username||uid,archivedAt:cloud.serverTimestamp()});
    tx.update(source,{repairArchiveId:id,status:'resolved',revision:saved.revision+1,updatedAt:new Date().toISOString()});
   });
   return id;
  },
  async restore(record){
   const uid=session().user?.uid;assertActor(uid);
   const history=cloud.doc(cloud.db,repairHistoryCollection,record.id),source=cloud.doc(cloud.db,'equipment',record.sourceId);
   await cloud.runTransaction(cloud.db,async tx=>{
    const entry=await tx.get(history),current=await tx.get(source);assertActor(uid);
    if(!entry.exists()||entry.data().revision!==record.revision||entry.data().state!=='archived')throw Error('ประวัติเปลี่ยนแปลงแล้ว กรุณาเปิดใหม่');
    const saved=entry.data();
    if(!current.exists()||current.data().repairArchiveId!==record.id||current.data().revision!==saved.sourceRevision+1)throw Error('รายการต้นฉบับเปลี่ยนแปลง กรุณาตรวจสอบก่อนนำกลับ');
    tx.update(source,{repairArchiveId:'',status:saved.record.status,revision:current.data().revision+1,updatedAt:new Date().toISOString()});
    tx.update(history,{state:'restored',revision:saved.revision+1,restoredBy:uid,restoredAt:cloud.serverTimestamp()});
   });
  }
 };
}
