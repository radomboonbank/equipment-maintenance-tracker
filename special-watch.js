export const specialWatchCategories=['สายส่งไฟฟ้า','สถานีไฟฟ้า','ศูนย์ควบคุม','กำลังไฟฟ้ารีแอคทีฟ'];
export const specialWatchCollection='SpecialWatchEquipment';
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function createSpecialWatchStore(cloud,session){
 const collection=cloud.collection(cloud.db,specialWatchCollection);
 function canAdd(){
  const {user,role,duty}=session();
  return !!user&&((role==='admin'&&['super admin','king admin'].includes(duty))||(role==='editor'&&duty==='cac term'));
 }
 return {
  canAdd,
  listen(next,error){
   return cloud.onSnapshot(collection,snapshot=>{
    next(snapshot.docs.map(doc=>({id:doc.id,...doc.data()})).filter(row=>
     row.type==='special-watch-equipment'&&specialWatchCategories.includes(row.category)
    ));
   },error);
  },
  async add(input){
   const uid=session().user?.uid;
   if(!canAdd())throw Error('ไม่มีสิทธิ์เพิ่มรายการอุปกรณ์เฝ้าระวังพิเศษ');
   const equipment=input.equipment.trim(),location=input.location.trim(),note=input.note.trim(),category=input.category;
   if(!specialWatchCategories.includes(category)||!equipment||equipment.length>250||location.length>250||note.length>2000){
    throw Error('กรุณาตรวจสอบชื่ออุปกรณ์และรายละเอียดก่อนบันทึก');
   }
   const ref=cloud.doc(collection);
   await cloud.runTransaction(cloud.db,async transaction=>{
    const existing=await transaction.get(ref);
    if(!canAdd()||session().user?.uid!==uid)throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
    if(existing.exists())throw Error('รายการนี้ถูกบันทึกแล้ว');
    transaction.set(ref,{type:'special-watch-equipment',category,equipment,location,note,createdBy:uid,createdAt:cloud.serverTimestamp()});
   });
  },
 };
}

export function openSpecialWatch(doc,category,store){
 if(!specialWatchCategories.includes(category))return;
 const box=doc.createElement('dialog');
 box.className='special-watch-dialog';
 box.setAttribute('aria-labelledby','special-watch-title');
 box.innerHTML=`<header><h2 id="special-watch-title">อุปกรณ์เฝ้าระวังพิเศษ · ${escape(category)}</h2><button type="button" data-close>ปิด ×</button></header>
 <button type="button" class="primary" data-add>+ เพิ่มรายการ</button>
 <form hidden><label>ชื่ออุปกรณ์<input name="equipment" maxlength="250" required></label>
 <label>สถานที่หรือจุดติดตั้ง<input name="location" maxlength="250"></label>
 <label>รายละเอียด<textarea name="note" maxlength="2000"></textarea></label>
 <button type="submit" class="primary">บันทึก</button> <button type="button" data-cancel>ยกเลิก</button></form>
 <p role="status" data-status>กำลังโหลดรายการ…</p><p role="alert"></p>
 <div class="table-wrap"><table><thead><tr><th scope="col">อุปกรณ์</th><th scope="col">สถานที่หรือจุดติดตั้ง</th><th scope="col">รายละเอียด</th></tr></thead><tbody></tbody></table></div>`;
 const form=box.querySelector('form'),add=box.querySelector('[data-add]'),close=box.querySelector('[data-close]'),cancel=box.querySelector('[data-cancel]');
 const status=box.querySelector('[data-status]'),error=box.querySelector('[role=alert]'),body=box.querySelector('tbody');
 let saving=false,stop;
 add.hidden=!store.canAdd();
 add.onclick=()=>{form.hidden=false;error.textContent='';form.elements.equipment.focus();};
 cancel.onclick=()=>{form.reset();form.hidden=true;error.textContent='';};
 close.onclick=()=>box.close();
 box.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
 box.addEventListener('close',()=>{stop?.();box.remove();},{once:true});
 doc.body.append(box);
 box.showModal();
 stop=store.listen(rows=>{
  const matches=rows.filter(row=>row.category===category).sort((a,b)=>String(a.equipment).localeCompare(String(b.equipment),'th'));
  status.textContent=`${matches.length} รายการ`;
  body.innerHTML=matches.map(row=>`<tr><td>${escape(row.equipment)}</td><td>${escape(row.location||'—')}</td><td>${escape(row.note||'—')}</td></tr>`).join('')
   ||'<tr><td colspan="3">ยังไม่มีอุปกรณ์ในหมวดนี้</td></tr>';
 },()=>{status.textContent='โหลดรายการไม่สำเร็จ กรุณาตรวจการเชื่อมต่อ';body.replaceChildren();});
 form.onsubmit=async event=>{
  event.preventDefault();
  if(saving||!form.reportValidity())return;
  const values=new FormData(form);
  saving=true;
  const buttons=box.querySelectorAll('button');
  buttons.forEach(button=>button.disabled=true);
  error.textContent='';
  try{
   await store.add({category,equipment:values.get('equipment'),location:values.get('location'),note:values.get('note')});
   form.reset();form.hidden=true;add.focus();
  }catch(err){error.textContent=err.code==='permission-denied'?'ไม่มีสิทธิ์บันทึกรายการ':err.message||'บันทึกรายการไม่สำเร็จ';}
  finally{saving=false;buttons.forEach(button=>button.disabled=false);}
 };
}
