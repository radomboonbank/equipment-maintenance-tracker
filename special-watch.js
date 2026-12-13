const reactivePower='กำลังไฟฟ้ารีแอคทีฟ';
const necessityLevels=[
 ['T1','ด่วนที่สุด','ต้องแก้ไขด่วนที่สุด'],
 ['T2','ปานกลาง','ปานกลาง (แก้ไขใน 14 วัน)'],
 ['T3','รอได้','รอได้ (แก้ไขใน 30 วัน)'],
];
const necessityOptions=necessityLevels.map(([code,label])=>code+' : '+label);
const reactiveFields=[['cBankName','ชื่อ C-Bank'],['necessity','ความจำเป็น']];
export const specialWatchCategories=['สายส่งไฟฟ้า','สถานีไฟฟ้า','ศูนย์ควบคุม',reactivePower];
export const specialWatchCollection='SpecialWatchEquipment';
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function necessityBadge(value){
 const option=necessityOptions.indexOf(value);
 if(option<0)return escape(value||'—');
 return `<span class="watch-necessity-badge" data-level="${necessityLevels[option][0]}">${escape(value)}</span>`;
}

const impactText=row=>row?.impact??row?.location??'';

export function createSpecialWatchStore(cloud,session){
 const collection=cloud.collection(cloud.db,specialWatchCollection);
 function canManage(){
  const {user,role,duty}=session();
  return !!user&&role==='admin'&&['super admin','king admin'].includes(duty);
 }
 function canAdd(){
  const {user,role,duty}=session();
  return canManage()||!!user&&role==='editor'&&duty==='cac term';
 }
 function validate(input,category,previousNecessity){
  const equipment=input.equipment.trim(),impact=input.impact.trim(),note=input.note.trim();
  if(!equipment||equipment.length>250||impact.length>250||note.length>2000){
   throw Error('กรุณาตรวจสอบชื่ออุปกรณ์และรายละเอียดก่อนบันทึก');
  }
  const record={equipment,impact,note};
  if(category===reactivePower){
   for(const [field,label] of reactiveFields){
    const value=field==='necessity'?(input[field]??''):(input[field]??'').trim();
    if(field==='necessity'&&value&&value!==previousNecessity&&!necessityOptions.includes(value)){
     throw Error('กรุณาเลือกความจำเป็นจากรายการ');
    }
    if(value.length>250)throw Error(`${label} ต้องไม่เกิน 250 ตัวอักษร`);
    record[field]=value;
   }
  }
  return record;
 }
 async function changeExisting(row,changes){
  const uid=session().user?.uid;
  if(!canManage())throw Error('ไม่มีสิทธิ์แก้ไขหรือลบรายการ');
  if(!row?.id||row.id==='_schema'||!specialWatchCategories.includes(row.category))throw Error('ไม่พบรายการอุปกรณ์');
  const ref=cloud.doc(collection,row.id);
  return cloud.runTransaction(cloud.db,async transaction=>{
   const snapshot=await transaction.get(ref);
   if(!canManage()||session().user?.uid!==uid)throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
   if(!snapshot.exists())throw Error('รายการนี้ถูกลบแล้ว');
   const current=snapshot.data();
   const revision=current.revision??0;
   if(current.type!=='special-watch-equipment'||current.category!==row.category||revision!==(row.revision??0)){
    throw Error('รายการนี้เปลี่ยนแปลงแล้ว กรุณาเปิดรายการใหม่');
   }
   if(!changes){transaction.delete(ref);return;}
   const updated={...changes,revision:revision+1};
   const {location,...fields}=current;
   transaction.update(ref,Object.hasOwn(current,'location')?{...updated,location:cloud.deleteField()}:updated);
   return {...fields,...updated,id:row.id};
  });
 }
 return {
  canAdd,canManage,
  update:(row,input)=>changeExisting(row,validate(input,row?.category,row?.necessity)),
  remove:row=>changeExisting(row,null),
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
   const category=input.category;
   if(!specialWatchCategories.includes(category))throw Error('หมวดอุปกรณ์ไม่ถูกต้อง');
   const data=validate(input,category);
   const ref=cloud.doc(collection);
   const row={type:'special-watch-equipment',category,...data,revision:1,createdBy:uid};
   return cloud.runTransaction(cloud.db,async transaction=>{
    const existing=await transaction.get(ref);
    if(!canAdd()||session().user?.uid!==uid)throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
    if(existing.exists())throw Error('รายการนี้ถูกบันทึกแล้ว');
    transaction.set(ref,{...row,createdAt:cloud.serverTimestamp()});
    return {...row,id:ref.id};
   });
  },
 };
}

export function openSpecialWatch(doc,category,store,{onAdded,onRemoved}={}){
 if(!specialWatchCategories.includes(category))return;
 const extraFields=category===reactivePower?reactiveFields:[];
 const extraLabels=extraFields.map(([,label])=>label);
 const box=doc.createElement('dialog');
 box.className='special-watch-dialog';
 box.setAttribute('aria-labelledby','special-watch-title');
 box.innerHTML=`<header><h2 id="special-watch-title">อุปกรณ์เฝ้าระวังพิเศษ · ${escape(category)}</h2><button type="button" data-close>ปิด ×</button></header>
 <div class="special-watch-toolbar"><button type="button" class="primary" data-add>+ เพิ่มรายการ</button>
 ${category===reactivePower?`<ul class="watch-necessity-legend" aria-label="ระดับความจำเป็น">${necessityLevels.map(([code,,guide])=>
  `<li><span class="watch-necessity-badge" data-level="${code}">${code}</span> : ${guide}</li>`).join('')}</ul>`:''}
 </div>
 <form hidden><h3 data-form-title>เพิ่มรายการ</h3><label>ชื่ออุปกรณ์<input name="equipment" maxlength="250" required></label>
 ${extraFields.map(([field,label])=>`<label>${label}${field==='necessity'
  ?`<select name="necessity"><option value="">เลือกความจำเป็น</option>${necessityOptions.map(value=>`<option>${value}</option>`).join('')}</select>`
  :`<input name="${field}" maxlength="250">`}</label>`).join('')}
 <label>ผลกระทบต่อระบบไฟฟ้า<input name="impact" maxlength="250"></label>
 <label>รายละเอียด<textarea name="note" maxlength="2000"></textarea></label>
 <button type="submit" class="primary">บันทึก</button> <button type="button" data-cancel>ยกเลิก</button></form>
 ${category===reactivePower?`<label class="watch-necessity-filter">กรองความจำเป็น
 <select data-necessity-filter><option value="">ทั้งหมด</option>${necessityLevels.map(([code],index)=>
  `<option value="${necessityOptions[index]}">${code}</option>`).join('')}</select></label>`:''}
 <label>ค้นหาอุปกรณ์<input type="search" aria-label="ค้นหาอุปกรณ์" placeholder="${['ชื่ออุปกรณ์',...extraLabels,'ผลกระทบต่อระบบไฟฟ้า','รายละเอียด'].join(' · ')}"></label>
 <p role="status" data-status>กำลังโหลดรายการ…</p><p role="alert"></p><p role="status" data-feedback></p>
 <div class="table-wrap"><table><thead><tr><th scope="col">อุปกรณ์</th>${extraLabels.map(label=>`<th scope="col">${label}</th>`).join('')}<th scope="col">ผลกระทบต่อระบบไฟฟ้า</th><th scope="col">รายละเอียด</th>${store.canManage()?'<th scope="col">จัดการ</th>':''}</tr></thead><tbody></tbody></table></div>`;
 const form=box.querySelector('form'),add=box.querySelector('[data-add]'),close=box.querySelector('[data-close]'),cancel=box.querySelector('[data-cancel]');
 const status=box.querySelector('[data-status]'),error=box.querySelector('[role=alert]'),body=box.querySelector('tbody');
 const search=box.querySelector('input[type=search]'),table=box.querySelector('table'),feedback=box.querySelector('[data-feedback]');
 const necessityFilter=box.querySelector('[data-necessity-filter]');
 let saving=false,stop,editing=null,rows=[],ready=false;
 add.hidden=!store.canAdd();
 function openForm(row){
  if(saving)return;
  editing=row;
  feedback.textContent='';
  form.reset();
  form.querySelector('[data-form-title]').textContent=row?'แก้ไขรายการ':'เพิ่มรายการ';
  for(const key of ['equipment','note'])form.elements.namedItem(key).value=row?.[key]??'';
  if(category===reactivePower){
   form.elements.namedItem('cBankName').value=row?.cBankName??'';
   const select=form.elements.namedItem('necessity');
   const value=row?.necessity??'';
   select.querySelector('[data-legacy-necessity]')?.remove();
   if(value&&!necessityOptions.includes(value)){
    const option=doc.createElement('option');
    option.dataset.legacyNecessity='';
    option.value=value;
    option.textContent=value;
    select.append(option);
   }
   select.value=value;
  }
  form.elements.namedItem('impact').value=impactText(row);
  error.textContent='';
  form.hidden=false;
  form.elements.equipment.focus();
 }
 function closeForm(){
  editing=null;form.reset();form.hidden=true;
 }
 add.onclick=()=>openForm(null);
 cancel.onclick=()=>{closeForm();error.textContent='';};
 close.onclick=()=>box.close();
 box.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
 box.addEventListener('close',()=>{stop?.();box.remove();},{once:true});
 doc.body.append(box);
 box.showModal();
 const byEquipment=(a,b)=>String(a.equipment).localeCompare(String(b.equipment),'th');
 const searchKey=value=>String(value??'').normalize('NFC').toLocaleLowerCase('th').trim();
 function renderRows(){
  if(!ready)return;
  const query=searchKey(search.value);
  const necessity=necessityFilter?.value;
  const matches=rows.filter(row=>
   (!necessity||row.necessity===necessity)&&(!query||
    [row.equipment,impactText(row),row.note,...extraFields.map(([field])=>row[field])].some(value=>searchKey(value).includes(query)))
  );
  const manage=store.canManage();
  table.dataset.searchTotal=String(rows.length);
  table.dataset.searchMatched=String(matches.length);
  body.innerHTML=matches.map(row=>`<tr><td>${escape(row.equipment)}</td>${extraFields.map(([field])=>`<td>${field==='necessity'?necessityBadge(row[field]):escape(row[field]||'—')}</td>`).join('')}<td>${escape(impactText(row)||'—')}</td><td>${escape(row.note||'—')}</td>${manage?`<td class="special-watch-actions"><button type="button" data-edit-watch="${escape(row.id)}">แก้ไข</button> <button type="button" data-delete-watch="${escape(row.id)}">ลบ</button></td>`:''}</tr>`).join('')
   ||`<tr><td colspan="${3+extraFields.length+Number(manage)}">${rows.length?(necessity?'ไม่พบอุปกรณ์ที่ตรงกับตัวกรอง':'ไม่พบอุปกรณ์ที่ตรงกับคำค้นหา'):'ยังไม่มีอุปกรณ์ในหมวดนี้'}</td></tr>`;
 }
 search.addEventListener('input',renderRows);
 necessityFilter?.addEventListener('change',renderRows);
 stop=store.listen(next=>{
  rows=next.filter(row=>row.category===category).sort(byEquipment);
  ready=true;
  status.hidden=true;
  renderRows();
 },()=>{
  rows=[];
  ready=false;
  status.hidden=false;
  status.textContent='โหลดรายการไม่สำเร็จ กรุณาตรวจการเชื่อมต่อ';
  delete table.dataset.searchTotal;
  delete table.dataset.searchMatched;
  body.replaceChildren();
 });
 async function runAction(action){
  saving=true;
  box.querySelectorAll('button').forEach(button=>button.disabled=true);
  error.textContent='';
  feedback.textContent='';
  try{await action();}
  catch(err){error.textContent=err.code==='permission-denied'?'ไม่มีสิทธิ์ทำรายการนี้':err.message||'ทำรายการไม่สำเร็จ';}
  finally{
   saving=false;
   box.querySelectorAll('button').forEach(button=>button.disabled=false);
  }
 }
 body.onclick=event=>{
  const button=event.target.closest('[data-edit-watch],[data-delete-watch]');
  if(saving||!button||!store.canManage())return;
  const row=rows.find(item=>item.id===(button.dataset.editWatch??button.dataset.deleteWatch));
  if(!row)return;
  if(button.dataset.editWatch){openForm(row);return;}
  if(!doc.defaultView.confirm(`ลบอุปกรณ์ “${row.equipment}” ออกจากหมวด ${category} หรือไม่?`))return;
  void runAction(async()=>{
   await store.remove(row);
   rows=rows.filter(item=>item.id!==row.id);
   renderRows();
   if(editing?.id===row.id)closeForm();
   feedback.textContent='ลบจาก Firebase สำเร็จ';
   onRemoved?.(row.id);
  });
 };
 form.onsubmit=event=>{
  event.preventDefault();
  if(saving||!form.reportValidity())return;
  const data=Object.fromEntries(new FormData(form));
  void runAction(async()=>{
   const adding=!editing;
   const saved=adding?await store.add({category,...data}):await store.update(editing,data);
   if(adding){
    if(!rows.some(row=>row.id===saved.id))rows.push(saved);
   }else{
    rows=rows.map(row=>row.id===saved.id&&(row.revision??0)<=saved.revision?saved:row);
   }
   rows.sort(byEquipment);
   renderRows();
   closeForm();
   feedback.textContent='บันทึกลง Firebase สำเร็จ';
   if(adding)onAdded?.(saved);
  });
 };
}
