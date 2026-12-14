export const inventoryPeaks={
 'peak-2569':{label:'สูงสุดปี 2569',mw:9551.9,date:'2026-12-10',time:'18:46'},
 'peak-all-time':{label:'สถิติสูงสุดตลอดกาล',mw:9800.2,date:'2024-05-02',time:'22:47'}
};
const validPeak=({mw,date,time})=>Number.isFinite(mw)&&mw>=0&&mw<=1000000
 && /^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date))
 && new Date(date).toISOString().slice(0,10)===date&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time);

export const inventoryVoltages=['500','230','115','22'];
export const transformerVoltages=['500/230','230/115','115/22'];
export const inventoryRows=[
 ['station','สถานีไฟฟ้า(แรงดัน)',[16,20,28,0]],
 ['capacitor','คาปาซิเตอร์แบงค์',[0,12,18,16]],
 ['line','สายส่งไฟฟ้า',[16,20,28,28]],
 ['delivery','จุดจ่ายไฟ',[0,20,28,28]],
];
export const transformerRow=['transformer','หม้อแปลงไฟฟ้า',[16,20,28]];
const cells=new Map();
for(const [row,label,counts] of [...inventoryRows,transformerRow]){
 const voltages=row==='transformer'?transformerVoltages:inventoryVoltages;
 counts.forEach((count,index)=>{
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
    const counts={},peaks={};
    for(const doc of snapshot.docs){
     const {count,mw,date,time}=doc.data();
     if(Object.hasOwn(inventoryPeaks,doc.id)&&validPeak({mw,date,time}))peaks[doc.id]={mw,date,time};
     if(cells.has(doc.id)&&valid(count))counts[doc.id]=count;
    }
    next(counts,peaks);
   },error);
  },
  async savePeak(id,expected,values){
   const account=session();
   if(!canEditInventory(account))throw Error('บัญชีนี้ไม่มีสิทธิ์แก้ไขสถิติโหลดไฟฟ้า');
   const {mw,date,time}=values;
   if(!Object.hasOwn(inventoryPeaks,id)||!validPeak({mw,date,time}))throw Error('กรุณาตรวจสอบค่า MW วันที่ และเวลา');
   const ref=cloud.doc(collection,id);
   await cloud.runTransaction(cloud.db,async transaction=>{
    const snapshot=await transaction.get(ref);
    const current=session();
    if(current.user?.uid!==account.user.uid||!canEditInventory(current))throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
    const stored=snapshot.exists()?snapshot.data():inventoryPeaks[id];
    if(stored.mw!==expected.mw||stored.date!==expected.date||stored.time!==expected.time){
     throw Error('สถิติถูกแก้ไขแล้ว กรุณาปิดและเปิดใหม่');
    }
    transaction.set(ref,{mw,date,time,updatedBy:account.user.uid,updatedAt:cloud.serverTimestamp()});
   });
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

export function openPeakEditor(doc,id,peaks,save){
 const preset=Object.hasOwn(inventoryPeaks,id)?inventoryPeaks[id]:null;
 if(!preset)return;
 const previous=peaks[id]??preset;
 const dialog=doc.createElement('dialog');
 dialog.className='inventory-count-dialog';
 dialog.setAttribute('aria-labelledby','inventory-peak-title');
 dialog.innerHTML='<h2 id="inventory-peak-title"></h2><form>'+
  '<label>กำลังไฟฟ้า (MW)<input name="mw" type="number" min="0" max="1000000" step="0.1" required autofocus></label>'+
  '<label>วันที่<input name="date" type="date" required></label>'+
  '<label>เวลา (เวลาไทย)<input name="time" type="time" required></label>'+
  '<p role="alert"></p><div class="dialog-actions"><button type="button" data-cancel>ยกเลิก</button> <button type="submit" class="primary">บันทึก</button></div></form>';
 dialog.querySelector('h2').textContent=preset.label;
 const form=dialog.querySelector('form'),{mw,date,time}=form.elements;
 const cancel=dialog.querySelector('[data-cancel]'),submit=dialog.querySelector('[type=submit]');
 const error=dialog.querySelector('[role=alert]');
 mw.value=String(previous.mw);date.value=previous.date;time.value=previous.time;
 cancel.onclick=()=>dialog.close();
 dialog.addEventListener('cancel',event=>{if(submit.disabled)event.preventDefault();});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled||!form.reportValidity())return;
  const values={mw:mw.valueAsNumber,date:date.value,time:time.value};
  cancel.disabled=submit.disabled=mw.disabled=date.disabled=time.disabled=true;
  error.textContent='';
  try{await save(id,previous,values);dialog.close();}
  catch(err){error.textContent=err.code==='permission-denied'?'บัญชีนี้ไม่มีสิทธิ์แก้ไขสถิติโหลดไฟฟ้า':err.message;}
  finally{cancel.disabled=submit.disabled=mw.disabled=date.disabled=time.disabled=false;}
 };
 doc.body.append(dialog);
 dialog.showModal();
}
