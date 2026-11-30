import {affiliationGroups,affiliationState,affiliationBucket,mergeAffiliation,legacyCategoryIndex} from './standby-affiliation.js?v=20261130-merge';
(() => {
'use strict';
const groups=affiliationGroups;
const categoryOf=r=>String(r.category??groups[storedGroupIndex(r.key||'',r)]??'').trim()||'ยังไม่ระบุ';
const storedGroupIndex=(key,record={})=>Number.isInteger(record.groupIndex)&&record.groupIndex>=0&&record.groupIndex<groups.length?record.groupIndex:Number(key.slice(1).split('-')[0]);
const parseStoredGroup=value=>{const text=String(value||'').replace(/[.\s-]/g,'');return text==='กบหกส'?5:groups.findIndex(g=>g.replace(/[.\s-]/g,'')===text)};
const channel=new BroadcastChannel('grid-standby-v1'),client=crypto.randomUUID(),pending=new Map();
const overrides=new Map();
let directoryClient=null,editorLoadVersion=0;
let group='ทั้งหมด',mayEdit=false,mayCreate=false,mayUpload=false,server='',ready=false,editing=null,saving=false,importing=false,importAttempted=false;
const $=id=>document.getElementById(id),search=$('standby-search'),body=$('standby-rows');
let buttons=[];
const dialog=$('standby-editor'),form=$('standby-edit-form');
const labels=['ลำดับที่','รหัสพนักงาน','ชื่อ - สกุล','ตำแหน่ง','สังกัด','รายละเอียด','โทรศัพท์มือถือ'];
const workGroups=['ผู้บริหาร','บสส.','Operatorสฟ.','ว.แผนก+Planner','SMU','สื่อสาร'];
const sortButtons=[...document.querySelectorAll('[data-sort-column]')];
const collator=new Intl.Collator('th',{numeric:true});
let sortColumn=0,sortDirection=1;
const visibleFields=[1,2,3,4,5,6];
const displayName=value=>value.replace(/^(?:นางสาว|น\.ส\.|นาย|นาง)\s*/,'');
const normalize=v=>v.toLocaleLowerCase('th').replace(/[\s-]/g,'');
function request(action,payload,timeout=5000) {
 return new Promise((resolve,reject)=>{
  const id=crypto.randomUUID(),timer=setTimeout(()=>{pending.delete(id);reject(Error('กรุณาเปิดแท็บหลักและเข้าสู่ระบบด้วย King Admin หรือ Super Admin'));},timeout);
  pending.set(id,{resolve,reject,timer,action,server:action==='session'?'':server});
  channel.postMessage({kind:'request',client,id,action,payload,server:action==='session'?'':server});
 });
}
channel.onmessage=({data:m})=>{
 if(m?.kind!=='response'||m.client!==client)return;
 const p=pending.get(m.id);if(!p)return;
 if(p.action==='session'&&(!(m.result?.canEdit||m.result?.canCreate)||m.result.canImportDirectory!==true))return;
 if(p.action!=='session'&&m.server!==p.server)return;
 clearTimeout(p.timer);pending.delete(m.id);
 if(m.error)p.reject(Error(m.error));else{if(p.action==='session')server=m.server;p.resolve(m.result);}
};
async function refreshAccess(){
 try{const r=await request('session');mayEdit=!!r.canEdit;mayCreate=!!r.canCreate;mayUpload=r.canUpload===true;}catch{mayEdit=false;mayCreate=false;mayUpload=false;server='';}
 if(!mayEdit&&dialog.open&&!saving)dialog.close();
 render();
 void ensureImported();
 void assignRequestedWorkGroups();
}
let assigningWorkGroups=false;
async function assignRequestedWorkGroups(){
 if(new URLSearchParams(location.search).get('assignWorkGroups')!=='20261113'||!mayEdit||!ready||importing||assigningWorkGroups)return;
 assigningWorkGroups=true;importing=true;
 let saved=0;
 try{
  const updates=[...overrides.entries()].map(([key,entry])=>({
   key,...entry,
   target: String(entry.row[5]||'').includes('สฟ.')?'Operatorสฟ.':affiliationBucket(entry.row[4])==='ผู้บริหาร อปก'?'ผู้บริหาร':''
  })).filter(entry=>entry.target&&entry.workGroup!==entry.target);
  for(const entry of updates){
   $('standby-status').textContent='กำลังบันทึกกลุ่มงานใน Firebase '+saved+' / '+updates.length+' รายการ';
   await request('save',{key:entry.key,row:entry.row,revision:entry.revision,workGroup:entry.target},30000);
   saved++;
  }
  const url=new URL(location.href);url.searchParams.delete('assignWorkGroups');history.replaceState(null,'',url);
  $('standby-status').textContent='ปรับปรุงกลุ่มงานใน Firebase สำเร็จ '+saved+' รายการ';
 }catch(error){
  $('standby-status').textContent='ปรับปรุงกลุ่มงานแล้ว '+saved+' รายการ · '+error.message+' · รีเฟรชเพื่อลองต่อ';
 }finally{importing=false;render();}
}
const executivePositionOrder=['อปก.','ช.อปก-1.','ช.อปก-2.','กคก-ส.','กถก-ส.','กสก-ส.'];
const positionKey=value=>String(value||'').replace(/[\s.]/g,'');
const isExecutiveCategory=()=>['ผู้บริหาร','ผู้บริหารอปก'].includes(positionKey(group));
const executivePositionRank=record=>{const rank=executivePositionOrder.findIndex(position=>positionKey(position)===positionKey(record.row[3]));return rank<0?executivePositionOrder.length:rank;};
const positionSortValue=record=>{
 const text=String(record.row[3]||'').trim().replace(/[๐-๙]/g,d=>String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d)));
 const number=Number(text.match(/\d+/)?.[0]||0);
 const grade=text.match(/^(วศ|วก|พช|ช|ศก)\s*\.?\s*(\d+)/);
 const letters={'อ':12,'ช':11,'ก':10,'ห':8};
 const letterLevel=letters[text[0]];
 const deputyOrder=Number(positionKey(text).match(/^ชอปก-?([12])$/)?.[1]||0);
 // Explicit professional grades are levels; department/circuit numbers are not.
 const level=grade?Number(grade[2]):letterLevel??number;
 const known=grade?(grade[1]==='วศ'?3:['ช','พช'].includes(grade[1])?1:2):letterLevel!==undefined?4:0;
 return {level,known,number,deputyOrder};
};
const comparePosition=(a,b)=>{
 const left=positionSortValue(a),right=positionSortValue(b);
 return right.level-left.level
  ||(left.deputyOrder&&right.deputyOrder?left.deputyOrder-right.deputyOrder:Number(!!right.deputyOrder)-Number(!!left.deputyOrder))
  ||right.known-left.known
  ||(isExecutiveCategory()?executivePositionRank(a)-executivePositionRank(b):0)
  ||right.number-left.number||collator.compare(a.row[3],b.row[3])
  ||collator.compare(a.row[1],b.row[1]);
};
function entries(){
 return [...overrides.entries()].filter(([key,value])=>(value.archived!==true)&&(group==='ทั้งหมด'||categoryOf({key,...value})===group))
  .sort(([,a],[,b])=>comparePosition(a,b))
  .map(([key,value])=>({key,...value,groupIndex:storedGroupIndex(key,value),workGroup:value.workGroup||''}));
}
function renderAffiliationFilters(){
 const available=[...new Set([...overrides].filter(([,r])=>r.archived!==true).map(([key,r])=>categoryOf({key,...r})))].sort(collator.compare);
 if(group!=='ทั้งหมด'&&!available.includes(group))group='ทั้งหมด';
 const target=$('standby-affiliation-filters');target.replaceChildren();
 for(const name of ['ทั้งหมด',...available]){
  const b=document.createElement('button');b.type='button';b.dataset.group=name;b.textContent=name;b.setAttribute('aria-pressed',String(group===name));target.append(b);
 }
 buttons=[...target.querySelectorAll('[data-group]')];
 const suggestions=$('standby-affiliations');suggestions.replaceChildren();
 for(const value of [...new Set([...groups,...[...overrides.values()].map(r=>r.row[4]).filter(Boolean)])].sort(collator.compare)){
  const option=document.createElement('option');option.value=value;suggestions.append(option);
 }
}
let conflictPage=0,conflictBusy=false;
function renderAffiliationConflicts(){
 const all=[...overrides].map(([key,record])=>({key,...record,state:affiliationState(key,record)})).filter(r=>r.state.conflict);
 $('standby-conflict-summary').textContent='สังกัดกับหมวดเดิมไม่ตรงกัน · รอตัดสินใจ '+all.length+' รายชื่อ';
 $('standby-conflict-review').hidden=!all.length;
 const pageSize=15;conflictPage=Math.max(0,Math.min(conflictPage,Math.ceil(all.length/pageSize)-1));
 const target=$('standby-conflict-rows');target.replaceChildren();
 for(const record of all.slice(conflictPage*pageSize,(conflictPage+1)*pageSize)){
  const tr=document.createElement('tr');
  for(const value of [record.row[1],displayName(record.row[2]),record.state.department||'เว้นว่าง',record.state.category]){
   const cell=document.createElement('td');cell.textContent=value;tr.append(cell);
  }
  const actions=document.createElement('td');
  if(mayEdit){for(const [decision,label] of [['department','บันทึกใช้สังกัดเดิม'],['category','บันทึกใช้หมวดเดิม']]){
   const button=document.createElement('button');button.type='button';button.textContent=label;button.disabled=conflictBusy||importing;button.onclick=()=>resolveAffiliationConflict(record,decision);actions.append(button);
  }}else actions.textContent='รอผู้ดูแลเลือกค่า';
  tr.append(actions);target.append(tr);
 }
 $('standby-conflict-range').textContent=all.length?((conflictPage*pageSize+1)+'–'+Math.min((conflictPage+1)*pageSize,all.length)+' จาก '+all.length+' รายชื่อ'):'';
 $('standby-conflict-prev').disabled=conflictPage===0||conflictBusy;
 $('standby-conflict-next').disabled=(conflictPage+1)*pageSize>=all.length||conflictBusy;
}
async function resolveAffiliationConflict(record,decision){
 if(conflictBusy||!mayEdit)return;
 conflictBusy=true;renderAffiliationConflicts();
 try{
  const access=await request('session');
  if(!access.canMergeAffiliation)throw Error('กรุณารีเฟรชแท็บหลักและเข้าสู่ระบบใหม่ก่อนเลือกสังกัด');
  const saved=await request('save',{key:record.key,row:record.row,workGroup:record.workGroup||'',revision:record.revision,affiliationDecision:decision},30000);
  overrides.set(record.key,{...overrides.get(record.key),...saved});
  $('standby-status').textContent='บันทึกสังกัดที่เลือกแล้ว · '+displayName(record.row[2]);
 }catch(error){$('standby-status').textContent=error.message||'บันทึกไม่สำเร็จ';}
 finally{conflictBusy=false;render();}
}
async function ensureImported(){
 if(!mayEdit||!ready||importing||importAttempted)return;
 importAttempted=true;importing=true;
 try{
  const {seedGroups}=await import('./standby-seed.js?v=20261110-gbhk');
  const missing=seedGroups.flatMap((rows,i)=>rows.map((row,index)=>({key:'g'+i+'-'+index,row}))).filter(e=>!overrides.has(e.key));
  if(!missing.length)return;
  let completed=0;
  for(let i=0;i<missing.length;i+=4){
   $('standby-status').textContent='กำลังนำเข้ารายชื่อไป Firebase '+completed+' / '+missing.length+' รายการ';
   await Promise.all(missing.slice(i,i+4).map(async entry=>{
    if(overrides.has(entry.key)){completed++;return;}
    try{
     const saved=await request('save',{...entry,revision:0},30000);
     if(!saved.deleted)overrides.set(entry.key,{row:entry.row,revision:saved.revision});completed++;
    }catch(error){
     if(!overrides.has(entry.key))throw error;
     completed++;
    }
   }));
  }
  $('standby-status').textContent='';
  render();
 }catch(error){
  $('standby-status').textContent='นำเข้ายังไม่ครบ: '+error.message+' · เปิดหน้านี้ใหม่เพื่อลองต่อจากรายการที่เหลือ';
 }finally{importing=false;render();}
}
function render(){
 renderAffiliationFilters();$('standby-conflict-review').hidden=true;
 $('standby-add').hidden=!mayCreate;
 $('standby-add').disabled=!ready||importing;
 $('standby-upload').hidden=!mayUpload;
 $('sync-web').hidden=!mayUpload;
 $('sync-web').disabled=!ready||importing;
 $('txt-upload').hidden=!mayUpload;
 $('txt-upload').disabled=!ready||importing;
 $('standby-upload').disabled=!ready||importing;
 $('standby-edit-heading').hidden=!(mayEdit&&ready);
 const source=entries(),query=normalize(search.value);
 const matches=source.filter(entry=>normalize(entry.row.join(' ')+' '+entry.workGroup+' '+categoryOf(entry)).includes(query));
 if(sortColumn){
  const value=entry=>sortColumn===8?categoryOf(entry):sortColumn===7?entry.workGroup.trim():sortColumn===2?displayName(entry.row[2]).trim():entry.row[sortColumn].trim();
  matches.sort((a,b)=>{
   const left=value(a),right=value(b);
   if(!left||!right)return Number(!left)-Number(!right);
   return sortDirection*collator.compare(left,right);
  });
 }
 $('group-title').textContent=group==='ทั้งหมด'?'รายชื่อทั้งหมด':'หมวด: '+group;
 $('standby-count').textContent='แสดง '+matches.length+' จาก '+source.length+' รายชื่อ';
 $('standby-empty').hidden=matches.length>0;
 $('standby-empty').textContent='ไม่พบรายชื่อที่ตรงกับคำค้นหา';
 body.replaceChildren();
 for(const entry of matches){
  const tr=document.createElement('tr');
  visibleFields.forEach(index=>{
   const value=entry.row[index];
   const td=document.createElement('td');
   if(index===6&&/^0\d{9}$/.test(value)&&entry.row[2]!=='ว่าง'){
    const a=document.createElement('a');a.href='tel:'+value;a.textContent=value.replace(/(\d{3})(\d{3})(\d{4})/,'$1-$2-$3');
    a.setAttribute('aria-label','โทรหา '+displayName(entry.row[2])+' '+value);td.append(a);
   }else td.textContent=(index===2?displayName(value):value)||'—';
   tr.append(td);
   if(index===4){
    const workGroupCell=document.createElement('td');
    workGroupCell.textContent=entry.workGroup;
    tr.append(workGroupCell);const categoryCell=document.createElement('td');categoryCell.textContent=categoryOf(entry);tr.append(categoryCell);
   }
  });
  if(mayEdit&&ready){
   const td=document.createElement('td'),b=document.createElement('button');
   b.type='button';b.textContent='แก้ไข';b.disabled=importing;b.setAttribute('aria-label','แก้ไข '+displayName(entry.row[2]));
   b.addEventListener('click',()=>openEditor(entry));td.append(b);tr.append(td);
  }
  body.append(tr);
 }
 buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group===group)));
}
function planDirectoryImport(rows){
 const available=[...overrides].sort((a,b)=>a[0].localeCompare(b[0],'en',{numeric:true}));
 const used=new Set(),changes=[];
 // Preserve recoverable removals on later directory imports.
 for(const cells of rows.slice(1)){
  const [name,position,department,category,workGroup,details,mobile]=cells.map(v=>String(v??'').trim());
  if(!name)continue;
  const candidates=available.filter(([key,r])=>!used.has(key)&&r.row[2].trim()===name&&r.row[6].replace(/[\s()-]/g,'')===mobile.replace(/[\s()-]/g,''));
  if(!candidates.length)throw Error('จับคู่ชื่อและเบอร์ไม่ได้: '+name);
  const [key,r]=candidates[0];used.add(key);
  const row=[...r.row];row[2]=name;row[3]=position;row[4]=department;row[5]=details;row[6]=mobile.replace(/[\s()-]/g,'');
  changes.push({key,row,revision:r.revision,workGroup,category,archived:r.archived===true,affiliationDecision:'custom'});
 }
 if(changes.length!==available.length)throw Error('ไฟล์ต้องมีรายชื่อครบ '+available.length+' รายการ พบ '+changes.length);
 return {changes,skipped:0,ambiguous:[],notices:['นำเข้าข้อมูลครบทุกช่อง ใช้หมวดกรองรายชื่อ และคงสถานะรายชื่อที่นำออก']};
}
function planImport(book, xlsx) {
 const updates=new Map(), fields=labels.slice(3,6);
 const clean=value=>String(value??'').trim();
 const header=value=>clean(value).replace(/\s+/g,'');
 for(const name of book.SheetNames){
  const rows=xlsx.utils.sheet_to_json(book.Sheets[name],{header:1,raw:false,defval:''});
  const start=rows.findIndex(row=>row.some(cell=>header(cell)===labels[1]));
  if(start<0)continue;
  const titles=rows[start].map(header);
  for(const field of [labels[1],...fields]){
   if(titles.filter(v=>v===field).length!==1)throw Error('ชีต '+name+' ต้องมีหัวคอลัมน์ '+field+' เพียงหนึ่งคอลัมน์');
  }
  const orderColumn=titles.findIndex(t=>[labels[0],'ลำดับ'].includes(t));
  const groupIndex=groups.findIndex(g=>header(g)===header(name));
  for(const cells of rows.slice(start+1)){
   const id=clean(cells[titles.indexOf(labels[1])]);
   if(!id||id===labels[1])continue;
   const values=fields.map(field=>clean(cells[titles.indexOf(field)]));
   if(values.some(v=>v.length>2000))throw Error('ข้อมูลยาวเกินกำหนดสำหรับรหัส '+id);
   if(!updates.has(id))updates.set(id,[]);
   updates.get(id).push({values,order:clean(cells[orderColumn]),groupIndex});
  }
 }
 if(!updates.size)throw Error('ไม่พบข้อมูล กรุณาใช้หัวคอลัมน์ รหัสพนักงาน ตำแหน่ง สังกัด และรายละเอียด');
 const byEmployee=new Map(),changes=[],ambiguous=[],notices=[];
 for(const [key,record] of overrides){
  const id=record.row[1].trim();
  if(!byEmployee.has(id))byEmployee.set(id,[]);
  byEmployee.get(id).push({...record,key});
 }
 let skipped=0;
 for(const [id,inputs] of updates){
  const records=byEmployee.get(id);
  if(!records){skipped++;continue;}
  const assignments=new Map();
  const sameValues=(a,b)=>a.every((v,i)=>v===b[i]);
  if(inputs.every(input=>sameValues(input.values,inputs[0].values))){
   for(const record of records)assignments.set(record,inputs[0].values);
  }else{
   // Different duties can share an employee ID. Resolve every source row before saving this ID.
   for(const input of inputs){
    const matches=records.filter(r=>(!input.order||input.order===r.row[0])&&
     (input.groupIndex<0||affiliationBucket(r.row[4])===groups[input.groupIndex]));
    const target=matches[0];
    if(matches.length!==1||(assignments.has(target)&&!sameValues(assignments.get(target),input.values))){
     ambiguous.push(id);assignments.clear();break;
    }
    assignments.set(target,input.values);
   }
  }
  const ordersByGroup=new Map();
  for(const record of records){
   const {key,row}=record;
   const groupName=affiliationBucket(record.row[4]);
   if(!ordersByGroup.has(groupName))ordersByGroup.set(groupName,[]);
   ordersByGroup.get(groupName).push(row[0]);
  }
  for(const [groupName,orders] of ordersByGroup){
   if(orders.length<2)continue;
   orders.sort((a,b)=>a.localeCompare(b,'th',{numeric:true}));
   const list=orders.slice(0,-1).join(', ')+' และ '+orders.at(-1);
   notices.push('รหัส '+id+' มี '+orders.length+' รายการในกลุ่ม '+groupName+' คือ ลำดับ '+list+
    (assignments.size?'':' · ข้ามรหัสนี้เพราะจับคู่กับแถวใน Excel ไม่ได้'));
  }
  for(const [{key,row,revision},values] of assignments){
   if(values.every((v,i)=>v===row[3+i]))continue;
   const next=[...row];next.splice(3,3,...values);
   changes.push({key,row:next,revision});
  }
 }
 if(skipped===updates.size)throw Error('ไม่พบรหัสพนักงานใน Excel ที่ตรงกับรายชื่อ Standby');
 return {changes,skipped,ambiguous,notices};
}
function planWebSync(directory, contacts){
 if(!Array.isArray(directory.rows)||!Number.isInteger(directory.pages)||directory.pages<1||
    directory.total!==directory.rows.length||!directory.total)throw Error('ข้อมูลจากเว็บไม่ครบทุกหน้า');
 const departments=value=>value.replace(/อปก\./g,'').replace(/\s+/g,' ').trim();
 const people=new Map();
 for(const row of directory.rows){
  if(!Array.isArray(row)||row.length!==4||row.some(v=>typeof v!=='string'||v.length>2000)||
     !/^\d+$/.test(row[0])||people.has(row[0]))throw Error('ข้อมูลรหัสพนักงานจากเว็บไม่ถูกต้อง');
  const [id,name,position,department]=row;
  const cleanName=displayName(name.trim()).trim();
  if(!cleanName)throw Error('ไม่พบชื่อของรหัส '+id);
  people.set(id,[id,cleanName,position.trim(),departments(department)]);
 }
 const changes=[],matched=new Set();
 for(const [key,{row,revision}] of contacts){
  const id=row[1].trim(),person=people.get(id),next=[...row];
  if(person){
   matched.add(id);
   [next[2],next[3],next[4]]=person.slice(1);
  }else{
   next[2]=displayName(row[2].trim()).trim();
   next[4]=departments(row[4]);
  }
  if(!next[2])throw Error('ตรวจชื่อใน Firebase ของรหัส '+id);
  if(next.some((v,i)=>v!==row[i]))changes.push({key,row:next,revision});
 }
 return {changes,matched:matched.size};
}
$('sync-web').addEventListener('click',async()=>{
 if(!mayUpload||!ready||importing)return;
 const status=$('standby-status');
 let saved=0;
 importing=true;$('standby-duplicates').textContent='';render();
 try{
  if(!(await request('session')).canUpload)throw Error('ต้องใช้สิทธิ์ King Admin');
  status.textContent='กำลังเปิดสารบบบุคลากร อปก. และอ่านรายชื่อทุกหน้า…';
  let response;
  try{
   response=await fetch('http://127.0.0.1:48317/directory',{method:'POST',headers:{'X-Standby-Sync':'1'},signal:AbortSignal.timeout(180000)});
  }catch{
   throw Error('ติดต่อ Sync2Web ไม่ได้ กรุณาเปิด standby-sync.py บนเครื่องที่ใช้เบราว์เซอร์ เชื่อมต่อเครือข่าย กฟผ. และอนุญาตการเข้าถึงเครือข่ายภายในของเบราว์เซอร์');
  }
  const directory=await response.json();
  if(!response.ok)throw Error(directory.error||'ตัวช่วยอ่านข้อมูลไม่สำเร็จ');
  if(!ready||!(await request('session')).canUpload)throw Error('กรุณาตรวจการเชื่อมต่อ Firebase และสิทธิ์ King Admin');
  const {changes,matched}=planWebSync(directory,overrides);
  for(const record of changes){
   status.textContent='อ่านครบ '+directory.pages+' หน้า · กำลังบันทึก '+(saved+1)+' / '+changes.length;
   await request('upload',record,30000);saved++;
  }
  status.textContent='ซิงก์สมบูรณ์ · อ่าน '+directory.pages+' หน้า '+directory.total+' รายชื่อ · รหัสตรงกัน '+matched+' · บันทึก '+saved+' รายการ';
 }catch(error){status.textContent='ซิงก์ไม่สำเร็จ · Firebase ยืนยันแล้ว '+saved+' รายการ · '+error.message;}
 finally{importing=false;render();}
});
function cleanTxtField(value){
 const cleaned=value.replace(/(?:รวส|ชสป|อปก)\./g,'');
 return cleaned===value?value:cleaned.replace(/\s+/g,' ').trim();
}
const txtInput=$('txt-file');
$('txt-upload').onclick=()=>txtInput.click();
txtInput.onchange=async()=>{
 const file=txtInput.files[0];txtInput.value='';
 if(!file||!mayUpload||!ready||importing)return;
 const status=$('standby-status');
 let saved=0;
 importing=true;render();$('standby-duplicates').textContent='';
 try{
  if(!/\.txt$/i.test(file.name))throw Error('กรุณาเลือกไฟล์ .txt');
  const lines=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()).split(/\r\n?|\n/).map(line=>line.trim());
  const header=/^(.+?)\s*\((\d+)\)$/;
  const entries=new Map();
  for(let i=0;i<lines.length;i++){
   const match=lines[i].match(header);
   if(!match)continue;
   const id=match[2],rawPosition=lines[i+1],rawDepartment=lines[i+2];
   if(!rawPosition||!rawDepartment||header.test(rawPosition)||header.test(rawDepartment))
    throw Error('ตรวจตำแหน่งและสังกัดของรหัส '+id);
   const name=cleanTxtField(match[1].trim()),position=cleanTxtField(rawPosition),department=cleanTxtField(rawDepartment);
   if(!name||Math.max(name.length,position.length,department.length)>2000)
    throw Error('ตรวจตำแหน่งและสังกัดของรหัส '+id);
   const previous=entries.get(id);
   if(previous&&(previous.name!==name||previous.position!==position||previous.department!==department))
    throw Error('พบข้อมูลขัดกันสำหรับรหัส '+id);
   entries.set(id,{name,position,department});i+=2;
  }
  if(!entries.size)throw Error('ไม่พบรหัสพนักงานในวงเล็บ');
  const matched=new Set();
  for(const [key,{row,revision}] of Array.from(overrides)){
   const id=row[1].trim(),entry=entries.get(id);
   if(!entry)continue;
   matched.add(id);
   if(row[2]===entry.name&&row[3]===entry.position&&row[4]===entry.department)continue;
   const next=[...row];next[2]=entry.name;next[3]=entry.position;next[4]=entry.department;
   status.textContent='กำลังบันทึกรหัส '+id;
   await request('upload',{key,row:next,revision},30000);saved++;
  }
  status.textContent='พบรหัสตรงกัน '+matched.size+' · บันทึก '+saved+' รายการ · ไม่พบรหัส '+(entries.size-matched.size);
 }catch(error){status.textContent='บันทึกแล้ว '+saved+' รายการ · '+error.message;}
 finally{importing=false;render();}
};
const fileInput=$('standby-file');
$('standby-upload').addEventListener('click',()=>fileInput.click());
fileInput.addEventListener('change',async()=>{
 const file=fileInput.files[0];fileInput.value='';
 if(!file||!mayUpload||!ready||importing)return;
 const status=$('standby-status'),notice=$('standby-duplicates');
 notice.textContent='';
 let saved=0;
 importing=true;render();status.textContent='กำลังอ่านไฟล์ Excel…';
 try{
  const xlsx=await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
  const book=xlsx.read(await file.arrayBuffer(),{type:'array'});
  const first=xlsx.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,raw:false,defval:''});
  const directoryFormat=first[0]?.join('|')==='ชื่อ - สกุล|ตำแหน่ง|สังกัด|หมวด|กลุ่มงาน|รายละเอียด|โทรศัพท์มือถือ';
  const {changes,skipped,ambiguous,notices}=directoryFormat?planDirectoryImport(first):planImport(book,xlsx);
  notice.textContent=notices.join('\n');
  for(const record of changes){
   status.textContent='กำลังอัปเดต Firebase '+(saved+1)+' / '+changes.length;
   await request('upload',record,30000);
   saved++;
  }
  status.textContent=(ambiguous.length?(saved?'อัปเดตได้บางส่วน':'ไม่มีรายการเปลี่ยนแปลง'):'อัปเดตสมบูรณ์')+' · บันทึก '+saved+' รายการ'+(skipped?' · ข้าม '+skipped+' รหัสที่ไม่พบในรายชื่อ':'')+
   (ambiguous.length?' · ข้ามรหัสที่จับคู่ไม่ได้: '+ambiguous.join(', ')+' · ตรวจคอลัมน์ ลำดับที่ ให้ตรงกับรายชื่อเดิม และใช้ชื่อกลุ่มเป็นชื่อชีตเมื่อมีหลายกลุ่ม':'');
 }catch(error){
  status.textContent='อัปเดตไม่สำเร็จ · Firebase ยืนยันแล้ว '+saved+' รายการ · '+error.message;
 }finally{importing=false;render();}
});
$('standby-add').onclick=()=>{
 if(!mayCreate||!ready||importing)return;
 const tab=window.open('','_blank');if(!tab){$('standby-status').textContent='กรุณาอนุญาตให้เปิดแท็บใหม่';return;}
 const fields=[[1,'รหัสพนักงาน'],[2,'ชื่อ และนามสกุล'],[3,'ตำแหน่ง'],[4,'สังกัด'],[6,'เบอร์มือถือ']];
 tab.document.open();tab.document.write('<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>เพิ่มเบอร์ติดต่อ Standby</title><style>@import url("https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&display=swap");*{box-sizing:border-box}body{margin:0;background:#f3f7fa;color:#193c50;font:16px/1.6 "Noto Sans Thai",Tahoma,sans-serif;font-synthesis:none}main{max-width:960px;margin:32px auto;padding:24px;background:white;border:1px solid #dce7ec;border-radius:14px}header{display:flex;justify-content:space-between;align-items:center;gap:16px}h1{font-size:28px;font-weight:700}form{display:grid;grid-template-columns:1fr 1fr;gap:18px}label{display:block}input,select,textarea{display:block;width:100%;font:inherit;color:inherit;margin-top:6px;border:1px solid #cbdde5;border-radius:8px;padding:10px}textarea{min-height:100px}.wide{grid-column:1/-1}button{font:inherit;padding:10px 18px;border:1px solid #b8cfd1;border-radius:9px;background:white;color:#087f83;cursor:pointer}.primary{background:#087f83;color:white;border-color:#087f83}.actions{display:flex;justify-content:flex-end;gap:10px}#message{color:#087f83;white-space:pre-wrap}@media(max-width:640px){main{margin:0;border:0;border-radius:0;padding:20px}form{grid-template-columns:1fr}.wide{grid-column:1}}</style></head><body><main><header><h1>เพิ่มเบอร์ติดต่อ Standby</h1><button type="button" id="close">ปิด ×</button></header><form>'+fields.map(([i,label])=>'<label>'+label+'<input name="field'+i+'" maxlength="2000" '+(i===6?'type="tel" inputmode="tel"':'')+'></label>').join('')+'<label>กลุ่มงาน<select name="workGroup"><option value="">ยังไม่ระบุ</option>'+workGroups.map(g=>'<option>'+g+'</option>').join('')+'</select></label><label class="wide">รายละเอียด<textarea name="field5" maxlength="2000"></textarea></label><p id="message" class="wide" role="status"></p><div class="actions wide"><button type="button" id="cancel">ยกเลิก</button><button type="submit" class="primary">บันทึกเบอร์ติดต่อ</button></div></form></main></body></html>');tab.document.close();tab.opener=null;
 const sourceFont=window.getComputedStyle(document.body),sourceHeading=window.getComputedStyle(document.getElementById('standby-title'));
 tab.document.body.style.fontFamily=sourceFont.fontFamily;tab.document.body.style.fontSize=sourceFont.fontSize;
 const contactHeading=tab.document.querySelector('h1');contactHeading.style.fontFamily=sourceHeading.fontFamily;contactHeading.style.fontSize=sourceHeading.fontSize;contactHeading.style.fontWeight=sourceHeading.fontWeight;
 const f=tab.document.querySelector('form'),message=tab.document.getElementById('message');let working=false;
 for(const name of ['workGroup','field1','field2','field3','field4','field6','field5'])f.insertBefore(f.elements.namedItem(name).closest('label'),message);

 const close=()=>{if(!working)tab.close()};tab.document.getElementById('close').onclick=close;tab.document.getElementById('cancel').onclick=close;
 f.onsubmit=async event=>{
  event.preventDefault();if(working||!f.reportValidity())return;
  const values=new tab.FormData(f),row=Array.from({length:7},(_,i)=>String(values.get('field'+i)||'').trim());row[6]=row[6].replace(/[\s()-]/g,'');
  if(!row.slice(1).some(v=>v.trim())){message.textContent='กรุณากรอกอย่างน้อย 1 ช่อง';return;}
  if(row[6]&&!/^0\d{9}$/.test(row[6])){message.textContent='กรุณากรอกเบอร์มือถือ 10 หลัก หรือเว้นว่าง';return;}
  working=true;f.querySelectorAll('button').forEach(b=>b.disabled=true);message.textContent='กำลังบันทึกลง Firebase…';
  try{
   const access=await request('session');if(!access.canCreate)throw Error('บัญชีนี้ไม่มีสิทธิ์เพิ่มเบอร์ติดต่อ');
   const saved=await request('create',{row,workGroup:String(values.get('workGroup')||'')},30000);
   overrides.set(saved.key,saved);render();$('standby-status').textContent='บันทึกเบอร์ติดต่อใน Firebase สำเร็จแล้ว';tab.close();window.focus();
  }catch(error){message.textContent=error.message||'บันทึกไม่สำเร็จ';}
  finally{working=false;if(!tab.closed)f.querySelectorAll('button').forEach(b=>b.disabled=false);}
 };tab.focus();
};
function standbyStoredValue(value){
 if(value?.toDate)return value.toDate().toISOString();
 if(Array.isArray(value))return value.map(standbyStoredValue);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,standbyStoredValue(v)]));
 return value;
}
function showStandbyStoredData(key,record){
 const source=$('standby-editor-source');source.replaceChildren();
 const section=document.createElement('section');section.className='standby-firebase-data';section.hidden=true;
 const heading=document.createElement('h3');heading.textContent='ข้อมูลทั้งหมดที่จัดเก็บใน Firebase';section.append(heading);
 const list=document.createElement('dl');
 const labels={row:'ข้อมูลรายชื่อ',groupIndex:'รหัสหมวดเดิม (ข้อมูลรองรับระบบเดิม)',affiliationPrevious:'ข้อมูลก่อนรวมสังกัด',affiliationMerged:'ตัดสินใจรวมสังกัดแล้ว',workGroup:'กลุ่มงาน',revision:'ครั้งที่แก้ไข',updatedAt:'วันเวลาบันทึกล่าสุด',updatedBy:'รหัสผู้บันทึกล่าสุด',updatedByName:'ชื่อผู้บันทึกล่าสุด',updatedByUsername:'บัญชีผู้บันทึกล่าสุด',createdAt:'วันเวลาสร้างรายการ',createdBy:'รหัสผู้สร้างรายการ',history:'ประวัติที่บันทึกไว้'};
 const add=(label,value)=>{const wrap=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;const v=standbyStoredValue(value);dd.textContent=v==null?'ไม่มีค่า':typeof v==='object'?JSON.stringify(v,null,2):String(v)===''?'เว้นว่าง':String(v);wrap.append(dt,dd);list.append(wrap)};
 add('ตำแหน่งเอกสาร','StandbyContacts/'+key);
 for(const [name,value] of Object.entries(record)){
  if(name==='row'&&Array.isArray(value)){value.forEach((v,i)=>add(labelsRow(i),v));}
  else add(labels[name]?labels[name]+' ('+name+')':name,value);
 }
 section.append(list);source.append(section);
 function labelsRow(i){return (labelsForRow[i]||'ช่อง '+i)+' (row['+i+'])'}
}
const labelsForRow=['ลำดับที่','รหัสพนักงาน','ชื่อ - สกุลที่จัดเก็บ','ตำแหน่ง','สังกัด','รายละเอียด','โทรศัพท์มือถือ'];
async function openEditor(entry){
 if(!mayEdit||!ready||importing)return;
 const loadVersion=++editorLoadVersion;
 editing=null;$('standby-edit-title').textContent='กำลังโหลดข้อมูลล่าสุดจาก Firebase…';
 $('standby-work-group-slot').replaceChildren();$('standby-edit-affiliation-note').replaceChildren();
 $('standby-edit-fields').replaceChildren();$('standby-editor-source').replaceChildren();
 $('standby-edit-content').querySelector('[data-record-history]')?.remove();
 $('standby-edit-message').textContent='';
 dialog.showModal();$('standby-save').disabled=true;$('standby-delete').disabled=true;
 try{
  if(!directoryClient)throw Error('ยังเชื่อมต่อ Firebase ไม่พร้อม');
  const {f,db}=directoryClient;
  const snapshot=await Promise.race([f.getDocFromServer(f.doc(db,'StandbyContacts',entry.key)),new Promise((_,reject)=>setTimeout(()=>reject(Error('โหลดข้อมูลล่าสุดไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตแล้วเปิดรายการใหม่')),15000))]);
  if(loadVersion!==editorLoadVersion||!dialog.open)return;
  if(!snapshot.exists())throw Error('รายการนี้ถูกลบจาก Firebase แล้ว');
  const stored=snapshot.data();
  if(!Array.isArray(stored.row)||stored.row.length!==7||stored.row.some(v=>typeof v!=='string'))throw Error('รูปแบบข้อมูลรายชื่อใน Firebase ไม่ถูกต้อง');
  if(!mayEdit)throw Error('บัญชีนี้ไม่มีสิทธิ์แก้ไขข้อมูลแล้ว');
  overrides.set(entry.key,stored);
  const latest={key:entry.key,row:[...stored.row],revision:stored.revision,workGroup:stored.workGroup||'',groupIndex:storedGroupIndex(entry.key,stored),affiliationMerged:stored.affiliationMerged===true,category:categoryOf({key:entry.key,...stored}),archived:stored.archived===true};
  editing={...latest,group};
  $('standby-edit-title').textContent='แก้ไขข้อมูล · '+affiliationBucket(stored.row[4]);
  const fields=$('standby-edit-fields');
  visibleFields.forEach(i=>{
   const wrap=document.createElement('label');wrap.textContent=labels[i];
   const input=document.createElement(i===5?'textarea':'input');
   input.name='field'+i;input.maxLength=2000;input.value=i===2?displayName(latest.row[i]):latest.row[i];
   if(i===6){input.inputMode='tel';input.maxLength=50;}
   if(i===4){input.setAttribute('list','standby-affiliations');input.addEventListener('input',()=>{editing.affiliationDecision=input.value!==stored.row[4]?'custom':undefined;});}
   wrap.append(input);fields.append(wrap);
  });
  const workGroupField=document.createElement('fieldset');workGroupField.className='standby-work-group';
  const legend=document.createElement('legend');legend.textContent='กลุ่มงาน';workGroupField.append(legend);
  const values=['',...workGroups];
  if(latest.workGroup&&!values.includes(latest.workGroup))values.push(latest.workGroup);
  for(const value of values){
   const label=document.createElement('label'),input=document.createElement('input');
   input.type='radio';input.name='workGroup';input.value=value;input.checked=latest.workGroup===value;
   label.append(input,document.createTextNode(value||'ยังไม่ระบุ'));workGroupField.append(label);
  }
  $('standby-work-group-slot').replaceChildren(workGroupField);
  const categoryLabel=document.createElement('label');categoryLabel.textContent='หมวด';const categoryInput=document.createElement('input');categoryInput.name='category';categoryInput.value=latest.category;categoryInput.maxLength=2000;categoryLabel.append(categoryInput);fields.append(categoryLabel);
  const syncExecutiveCategory=()=>{const executive=form.querySelector('input[name="workGroup"]:checked')?.value==='ผู้บริหาร';if(executive)categoryInput.value='ผู้บริหาร อปก';categoryInput.readOnly=executive;};
  workGroupField.addEventListener('change',syncExecutiveCategory);syncExecutiveCategory();
  const categoryHint=document.createElement('small');categoryHint.textContent='กลุ่มงานผู้บริหารจะบันทึกหมวดเป็น ผู้บริหาร อปก อัตโนมัติ';categoryLabel.append(categoryHint);
  const archiveLabel=document.createElement('label'),archiveInput=document.createElement('input');archiveInput.type='checkbox';archiveInput.name='archived';archiveInput.checked=latest.archived;archiveLabel.hidden=true;archiveLabel.append(archiveInput,' นำออกจากรายชื่อ (ยกเลิกเพื่อกู้คืน)');fields.append(archiveLabel);
  const state=affiliationState(entry.key,stored);
  if(false&&state.conflict){
   const note=$('standby-edit-affiliation-note'),text=document.createElement('p');
   text.textContent='สังกัดเดิม: '+(state.department||'เว้นว่าง')+' · หมวดเดิม: '+state.category+' — เลือกค่าที่ต้องการ หรือพิมพ์สังกัดใหม่ แล้วกดบันทึกออนไลน์';
   note.append(text);
   for(const [decision,label,value] of [['department','ใช้สังกัดเดิม',state.department],['category','ใช้หมวดเดิม',state.category]]){
    const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=()=>{form.querySelector('[name="field4"]').value=value;editing.affiliationDecision=decision;note.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));};note.append(button);
   }
  }
  showStandbyStoredData(entry.key,stored);
  const history=await import('./record-history.js?v=20261130-full-firebase');
  if(loadVersion!==editorLoadVersion||!dialog.open)return;
  history.mountRecordHistory($('standby-edit-content'),stored);
  $('standby-edit-content').scrollTop=0;
 }catch(error){
  if(loadVersion!==editorLoadVersion||!dialog.open)return;
  editing=null;$('standby-edit-message').textContent=error.message||'โหลดข้อมูลจาก Firebase ไม่สำเร็จ';
 }finally{
  if(loadVersion===editorLoadVersion&&dialog.open){$('standby-save').disabled=!editing;$('standby-delete').disabled=!editing;}
 }
}
form.addEventListener('submit',async e=>{
 e.preventDefault();
 if(saving)return;
 const message=$('standby-edit-message');
 if(!editing){message.textContent='ไม่พบรายการที่จะแก้ไข กรุณาปิดและเปิดรายการใหม่';return;}
 setEditorBusy(true);
 message.textContent='กำลังตรวจสิทธิ์และบันทึกออนไลน์…';
 const record={...editing,row:[...editing.row]};
 try{
  const row=[...record.row];
  visibleFields.forEach(i=>{
   const input=form.querySelector('[name="field'+i+'"]');
   if(!input)throw Error('โหลดช่องแก้ไขไม่ครบ กรุณาปิดและเปิดรายการใหม่');
   row[i]=input.value.trim();
  });
  if(row[2]===displayName(record.row[2]))row[2]=record.row[2];
  row[6]=row[6].replace(/[\s()-]/g,'')||(row[6].trim()==='-'?'-':'');
  if(!row.slice(1).some(v=>v.trim())||row[6]&&row[6]!=='-'&&row[2]!=='ว่าง'&&!/^0\d{9}$/.test(row[6]))throw Error('กรอกอย่างน้อย 1 ช่อง หากกรอกเบอร์มือถือให้ใช้ 10 หลัก');
  const workGroup=form.querySelector('input[name="workGroup"]:checked')?.value??'';
  const category=workGroup==='ผู้บริหาร'?'ผู้บริหาร อปก':form.querySelector('[name="category"]').value.trim();
  form.querySelector('[name="category"]').value=category;
  const archived=form.querySelector('[name="archived"]').checked;
  const access=await request('session');
  if(!access.canEdit)throw Error('บัญชีนี้ไม่มีสิทธิ์แก้ไขข้อมูล');
  if(!access.canMergeAffiliation)throw Error('กรุณารีเฟรชแท็บหลักและเข้าสู่ระบบใหม่เพื่อใช้ช่องสังกัดเดียว');
  const saved=await request('save',{key:record.key,row,workGroup,affiliationDecision:'custom',category,archived,revision:record.revision},30000);
  const {f,db}=directoryClient;
  const confirmed=await f.getDocFromServer(f.doc(db,'StandbyContacts',record.key));
  if(!confirmed.exists())throw Error('ไม่พบรายการหลังบันทึก');
  const actual=confirmed.data();
  if(actual.workGroup!==workGroup||actual.category!==category||actual.archived!==archived||JSON.stringify(actual.row)!==JSON.stringify(row))throw Error('ข้อมูลล่าสุดต่างจากค่าที่ส่ง กรุณาเปิดรายการเพื่อตรวจสอบอีกครั้ง');
  overrides.set(record.key,actual);
  const moved=categoryOf(actual)!==categoryOf(record);
  if(moved){group=categoryOf(actual);search.value='';}
  editing=null;
  dialog.close();
  $('standby-status').textContent='Firebase ยืนยันการบันทึกแล้ว · '+displayName(actual.row[2])+' · กลุ่มงาน: '+(actual.workGroup||'ยังไม่ระบุ')+' · หมวด: '+categoryOf(actual);
  render();
 }catch(error){
  message.textContent=error?.message||'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง';
  message.setAttribute('tabindex','-1');message.focus();
 }finally{
  setEditorBusy(false);
 }
});
function setEditorBusy(busy){
 saving=busy;
 for(const id of ['standby-save','standby-cancel','standby-delete'])$(id).disabled=busy;
}
$('standby-delete').addEventListener('click',async()=>{
 if(saving||!mayEdit||!editing)return;
 const {key,row,revision}=editing;
 const label=displayName(row[2])+' ('+row[1]+') กลุ่ม '+affiliationBucket(row[4])+' ลำดับ '+row[0];
 if(!window.confirm('ยืนยันลบ '+label+' ออกจาก Firebase?'))return;
 const message=$('standby-edit-message');
 setEditorBusy(true);message.textContent='กำลังลบรายการจาก Firebase…';
 try{
  const access=await request('session');
  if(!access.canDelete)throw Error('กรุณารีเฟรชแท็บหลักเพื่อใช้ปุ่มลบรายการ');
  const result=await request('delete',{key,revision},30000);
  if(!result.deleted)throw Error('Firebase ยังไม่ยืนยันการลบ');
  overrides.delete(key);editing=null;dialog.close();render();
  $('standby-status').textContent='ลบรายการจาก Firebase แล้ว · '+label;
 }catch(error){message.textContent='ลบรายการไม่สำเร็จ · '+error.message;}
 finally{setEditorBusy(false);}
});
$('standby-cancel').addEventListener('click',()=>{if(!saving)dialog.close();});
dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
$('standby-affiliation-filters').addEventListener('click',e=>{const button=e.target.closest('[data-group]');if(button){group=button.dataset.group;search.value='';{sortColumn=0;sortDirection=1;for(const header of sortButtons){header.parentElement.removeAttribute('aria-sort');header.querySelector('span').textContent='↕';}}render();}});
$('standby-conflict-prev').onclick=()=>{conflictPage--;renderAffiliationConflicts()};
$('standby-conflict-next').onclick=()=>{conflictPage++;renderAffiliationConflicts()};
$('standby-close').addEventListener('click',()=>{window.close();window.setTimeout(()=>window.location.assign('./'),150);});
search.addEventListener('input',render);
sortButtons.forEach(button=>button.addEventListener('click',()=>{
 const column=Number(button.dataset.sortColumn);
 sortDirection=column===sortColumn?-sortDirection:1;
 sortColumn=column;
 for(const header of sortButtons){
  const active=header===button;
  if(active)header.parentElement.setAttribute('aria-sort',sortDirection===1?'ascending':'descending');
  else header.parentElement.removeAttribute('aria-sort');
  header.querySelector('span').textContent=active?(sortDirection===1?'↑':'↓'):'↕';
 }
 render();
}));
render();void refreshAccess();const accessTimer=setInterval(refreshAccess,6000);
window.addEventListener('focus',()=>void refreshAccess());
window.addEventListener('pagehide',()=>{clearInterval(accessTimer);channel.close();},{once:true});
async function connect(){
 try{
  const base='https://www.gstatic.com/firebasejs/13.0.0/';
  const [app,f]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-firestore.js')]);
  const instance=app.initializeApp(window.GRID_FIREBASE_CONFIG,'standby-directory'),db=f.getFirestore(instance);
  directoryClient={f,db};
  f.onSnapshot(f.collection(db,'StandbyContacts'),snapshot=>{
   overrides.clear();
   snapshot.docs.forEach(doc=>{const d=doc.data();if(Array.isArray(d.row)&&d.row.length===7&&d.row.every(v=>typeof v==='string'))overrides.set(doc.id,d);});
   ready=true;if(!importing&&!overrides.size)$('standby-status').textContent='ยังไม่มีรายชื่อใน Firebase · รอ King Admin หรือ Super Admin เข้าสู่ระบบเพื่อนำเข้าข้อมูล';render();void ensureImported();
  },()=>{ready=false;$('standby-status').textContent='โหลดข้อมูลออนไลน์ไม่ได้ กรุณารีเฟรชหน้าอีกครั้ง';render();});
 }catch{ready=false;$('standby-status').textContent='เชื่อมต่อข้อมูลออนไลน์ไม่ได้ กรุณาตรวจอินเทอร์เน็ต';render();}
}
void connect();

})();


