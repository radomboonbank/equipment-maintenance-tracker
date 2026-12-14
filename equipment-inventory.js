export const inventoryVoltages=['500','230','115','22'];
export const transformerVoltages=['500/230','230/115','115/22'];
export const inventoryRows=[
 ['station','สถานีไฟฟ้า',[16,20,28,null]],
 ['capacitor','คาปาซิเตอร์แบงค์',[null,12,18,16]],
 ['line','สายส่งไฟฟ้า',[16,20,28,28]],
 ['delivery','จุดจ่ายไฟ',[null,20,28,28]],
];
export const transformerRow=['transformer','หม้อแปลงไฟฟ้า',[16,20,28]];
const cells=new Map();
for(const [row,label,counts] of [...inventoryRows,transformerRow]){
 const voltages=row==='transformer'?transformerVoltages:inventoryVoltages;
 counts.forEach((count,index)=>{
  if(count===null)return;
  const voltage=voltages[index];
  const id=inventoryCellId(row,voltage);
  cells.set(id,{id,label,voltage,count});
 });
}

export function inventoryCellId(row,voltage){return row+'-'+voltage.replace('/','-');}
export function canEditInventory({user,role,duty}){
 return Boolean(user)&&role==='admin'&&['super admin','king admin'].includes(duty);
}

export function createInventoryStore(cloud,session){
 const collection=cloud.collection(cloud.db,'EquipmentInventory');
 const valid=value=>Number.isSafeInteger(value)&&value>=0;
 return {
  listen(next,error){
   return cloud.onSnapshot(collection,snapshot=>{
    const counts={};
    for(const doc of snapshot.docs){
     const {count}=doc.data();
     if(cells.has(doc.id)&&valid(count))counts[doc.id]=count;
    }
    next(counts);
   },error);
  },
  async save(id,expected,count){
   const account=session();
   if(!canEditInventory(account))throw Error('บัญชีนี้ไม่มีสิทธิ์แก้ไขจำนวนอุปกรณ์');
   if(!cells.has(id)||!valid(count))throw Error('กรุณากรอกจำนวนเต็มตั้งแต่ 0 ขึ้นไป');
   const ref=cloud.doc(collection,id);
   await cloud.runTransaction(cloud.db,async transaction=>{
    const snapshot=await transaction.get(ref);
    const current=session();
    if(current.user?.uid!==account.user.uid||!canEditInventory(current))throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
    const stored=snapshot.exists()?snapshot.data().count:cells.get(id).count;
    if(stored!==expected)throw Error('จำนวนถูกแก้ไขแล้ว กรุณาปิดและเปิดช่องนี้ใหม่');
    transaction.set(ref,{count,updatedBy:account.user.uid,updatedAt:cloud.serverTimestamp()});
   });
  }
 };
}

export function openInventoryEditor(doc,id,counts,save){
 const cell=cells.get(id);
 if(!cell)return;
 const count=counts[id]??cell.count;
 const dialog=doc.createElement('dialog');
 dialog.className='inventory-count-dialog';
 dialog.setAttribute('aria-labelledby','inventory-count-title');
 dialog.innerHTML='<h2 id="inventory-count-title">แก้ไขจำนวนอุปกรณ์</h2><p data-cell-label></p>'+
  '<form><label>จำนวนอุปกรณ์<input name="count" type="number" min="0" step="1" required autofocus></label>'+
  '<p role="alert"></p><div class="dialog-actions"><button type="button" data-cancel>ยกเลิก</button> <button type="submit" class="primary">บันทึก</button></div></form>';
 const form=dialog.querySelector('form'),input=form.elements.count;
 const cancel=dialog.querySelector('[data-cancel]'),submit=dialog.querySelector('[type=submit]');
 dialog.querySelector('[data-cell-label]').textContent=cell.label+' · '+cell.voltage+' kV';
 const error=dialog.querySelector('[role=alert]');
 input.value=String(count);
 cancel.onclick=()=>dialog.close();
 dialog.addEventListener('cancel',event=>{if(submit.disabled)event.preventDefault();});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled||!form.reportValidity())return;
  const next=input.valueAsNumber;
  cancel.disabled=submit.disabled=input.disabled=true;
  error.textContent='';
  try{await save(id,count,next);dialog.close();}
  catch(err){error.textContent=err.code==='permission-denied'?'บัญชีนี้ไม่มีสิทธิ์แก้ไขจำนวนอุปกรณ์':err.message;}
  finally{cancel.disabled=submit.disabled=input.disabled=false;}
 };
 doc.body.append(dialog);
 dialog.showModal();
}
