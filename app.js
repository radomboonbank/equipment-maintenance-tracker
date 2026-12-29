import {createHighlightHearts} from './highlight-hearts.js?v=20261217-heart-popover';
import {setupWorkClosure,readWorkClosure} from './work-closure.js?v=20261206-close-autofill';
import {createEquipmentRepairStore,canManageRepairs} from './equipment-repair-store.js?v=20261206-repair-history';
import {openRepairCompletion,openRepairHistory} from './equipment-repair-history.js?v=20261206-history-columns';
import {exportOnePage,canExportOnePage} from './one-page.js?v=20261126-red-headings';
import {historyNote} from './record-history.js?v=20261115-no-work-status';
import {eventClassificationHtml,setupEventClassification,serializeEventClassification,faultPrimaryChoices,backfillEventPrimary} from './event-classification.js?v=20261201-control-radio-busbar';
import {recordEditorDocument,hasRecordEditorTab,focusRecordEditorTab,openRecordEditorTab} from './record-editor-tab.js?v=20261207-capacitor-options-layout';
import {createWebBoard} from './webboard.js?v=20261130-audit';
import './page-actions.js?v=20261228-standalone-layout';
import {seedGroups} from './standby-seed.js';
import {installStandbyBridge} from './standby-bridge.js?v=20261130-audit';
import {installThaiDateTime} from './thai-datetime.js?v=20261130-audit';
installThaiDateTime(window);
import {saveEquipmentWithTelegram,queueEquipmentNotification} from './telegram-settings.js?v=20261130-audit';
import {openGenDispatchReference} from './gen-dispatch-reference.js?v=20261227-weekly-attachment';
import {encodeSeverityRecord,decodeSeverityRecord,capacitorSeverityLabels,readCapacitorSeverity,capacitorSeverityLabel} from './severity-record.js?v=20261207-capacitor-options-layout';
import {createIdleSession} from './idle-session.js?v=20261122-standby-create';
import {createVoltageBridge} from './newyear-voltage-store.js?v=1';
import {createPlanBridge} from './newyear-plan-store.js?v=delete';
import {createPeakDashboardBridge} from './daily-peak-store.js?v=20261219-dashboard-session';
import {createConstructionStore} from './construction-store.js?v=20261201-blue-stamp';
import {createAlarmStore} from './alarm-store.js?v=20261201-blue-stamp';
import {createLoginGuard,createPresence} from './presence.js?v=20261112-single-login';
import {createMembersPage} from './members.js?v=20261130-all-table-search';
import {matchesListFilters,compareEventDates,locationSearchKey,matchesEventLocation} from './table-filters.js?v=20261205-compact-location-query';
import {eventLocations} from './event-locations.js?v=20261205';
import {stationControl,setupStation,readStation} from './station-control.js?v=20261201-station-mode-toggle';
import {sixPanelSummary,equipmentEventTypes,genDispatchTablePage,dashboardHtml,constructionRecordsForType,assessmentRecordsForType,storedAlarmRecords,latestUpdatesHtml,alarmRecordsForType,faultRecordsForType,faultTablePage,constraintRecordsForType} from './dashboard.js?v=20261229-newyear-voltage';
import {canEditInventory,createInventoryStore,openInventoryEditor,openPeakEditor} from './equipment-inventory.js?v=20261214-edit-peaks';
import {createSpecialWatchStore,openSpecialWatch} from './special-watch.js?v=20261213-watch-necessity-filter';
import {equipmentTypes,parseEquipmentCategory,formatEquipmentCategory} from './equipment-types.js?v=20261201-control-radio-busbar';
import {rotateLogins,loginEntries,loginTime,publicLoginTime,nextLoginStat,rotatePublicLogins} from './login-history.js?v=20261115-logins20';
'use strict';
import {dateParts,dateText,stamp,recordSaveStamp,recordSaveStampHtml,credential,loginEmail,readDate,normalizeTime,mergedEquipment} from './utils.js?v=20261201-blue-stamp';
const $=s=>recordEditorDocument(document).querySelector(s)||document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const priorities={normal:'ปกติ',urgent:'เร่งด่วน',critical:'วิกฤต'};
const eventTypes=['อุปกรณ์ขัดข้อง','Abnormal Alarm','Winding Temp Alarm','โครงการก่อสร้าง','งานบำรุงรักษาเกินกำหนด','ข้อจำกัด ระบบส่ง','งาน Switching Order'];
const fields={code:'รหัสอุปกรณ์ชำรุด',date:'วันที่ได้รับแจ้งอุปกรณ์ชำรุด (พ.ศ.)',time:'เวลาที่ได้รับแจ้งอุปกรณ์ชำรุด',station:'สถานีไฟฟ้าแรงสูง',eventType:'ประเภทเหตุการณ์',category:'ชนิดอุปกรณ์',equipment:'อุปกรณ์ที่ชำรุด (อุปกรณ์ที่ OFF)',cause:'สาเหตุ ที่ ปลด (OFF) หรือ รายละเอียด',criticality:'ระดับความสำคัญของอุปกรณ์นี้ต่อระบบไฟฟ้า',owner:'ผู้รับผิดชอบแก้ไข',reporter:'ผู้แจ้ง',receiver:'พนักงานศูนย์ ผู้รับเรื่อง',due:'คาดการณ์กำหนดการแก้ไข (พ.ศ.)',priority:'ความเร่งด่วน'};
const retiredRecordFields=new Set(['owner','reporter','receiver','due','priority']);
let repairHistoryData=[],repairHistoryState='loading',unsubscribeRepairs=null;
let specialWatchRows=[],specialWatchState='loading',unsubscribeSpecialWatch=null,specialWatchStore=null;
let inventoryCounts=null,inventoryPeaks={},inventoryLoadError=false,unsubscribeInventory=null,inventoryStore=null;
const repairSession=()=>({user,role,duty:memberDuty,username,displayName});
let data=[],notes=[],page=1,editing=null,creationCode=null,cloud=null,unsubscribe=null,user=null,cloudReady=false,busy=false;

let role=null,username='',displayName='',generation=0;
let loginStartedAt=null;
let headerOnlineUsers=[];
const onlineLoginInfo=new Map();
function updateLoginSession(){
 const label=document.getElementById('login-session-label');if(!label)return;
 label.replaceChildren();
 const entries=headerOnlineUsers.length?headerOnlineUsers:(user?[{uid:user.uid,displayName:displayName||username}]:[]);
 for(const entry of entries){
  const own=entry.uid===user?.uid, info=onlineLoginInfo.get(entry.uid)||{};
  const started=own?loginStartedAt:info.started;
  const name=own?username:(info.username||entry.displayName);
  const item=document.createElement('span');item.className='login-session-user';
  if(own&&username==='559350'&&role==='admin'&&['super admin','king admin'].includes(memberDuty)){
   const avatar=document.createElement('img');avatar.className='login-session-avatar';avatar.src='admin-559350.ico';avatar.alt='';avatar.width=32;avatar.height=32;item.append(avatar);
  }
  const text=document.createElement('span');text.className='login-session-text';
  text.textContent=started?`${name} (${Math.max(0,Math.floor((Date.now()-started)/60000))} นาที)`:`${name} (ออนไลน์)`;
  item.append(text);label.append(item);
 }
}
function rememberLogin(uid,entry){
 const previous=onlineLoginInfo.get(uid)||{};
 const started=entry.at?.toMillis?.()??entry.lastLoginAt?.toMillis?.();
 onlineLoginInfo.set(uid,{...previous,...(entry.username?{username:entry.username}:{}),...(entry.displayName?{displayName:entry.displayName}:{}),...(started?{started:Math.max(previous.started||0,started)}:{})});
}
let memberDuty='';
installStandbyBridge(()=>({cloud,user,role,duty:memberDuty}));
const membersPage=createMembersPage({session:()=>({cloud,user,role,duty:memberDuty}),endpoint:()=>window.GRID_TELEGRAM_URL});
const webBoard=createWebBoard(()=>({cloud,user,role,duty:memberDuty,username,displayName,firestoreData:value=>Object.assign({},value)}));

let unsubscribeLogins=null;
function renderLogins(value,message='') {
 const entries=loginEntries(value).slice(0,2);
 entries.forEach(entry=>rememberLogin(entry.uid,entry));updateLoginSession();
 $('#last-logins-list').innerHTML=message?`<li class="login-empty">${esc(message)}</li>`:entries.length?entries.map((entry,i)=>`<li><span class="login-rank">0${i+1}</span><div class="login-entry"><strong>${esc(entry.displayName || entry.username)}</strong><time>${esc(loginTime(entry.at))}</time></div></li>`).join(''):'<li class="login-empty">ยังไม่มีประวัติการเข้าสู่ระบบ</li>';
}
async function recordLogin() {
 const statsRef=cloud.doc(cloud.db,'publicLoginStats',user.uid);
 try {
  await cloud.runTransaction(cloud.db,async transaction=>{
   const snapshot=await transaction.get(statsRef);
   transaction.set(statsRef,nextLoginStat(snapshot.exists()?snapshot.data():null,displayName||username,cloud.serverTimestamp()));
  });
 } catch(error){console.warn('Login statistics unavailable:',error.code)}

 const ref=cloud.doc(cloud.db,'loginHistory','recent');
 const publicRef=cloud.doc(cloud.db,'publicLoginHistory','recent');
 await cloud.runTransaction(cloud.db,async transaction=>{
  const previous=await transaction.get(ref);
  const publicPrevious=await transaction.get(publicRef);
  transaction.set(publicRef,rotatePublicLogins(publicPrevious.exists()?publicPrevious.data():null,{displayName:displayName||username,at:cloud.serverTimestamp()}));
  transaction.set(ref,rotateLogins(previous.exists()?previous.data():null,{uid:user.uid,username,displayName,at:cloud.serverTimestamp()}));
 });
}

function watchPublicLogins(){
 const list=$('#public-logins-list'),stats=cloud.collection(cloud.db,'publicLoginStats');
 let unsubscribeMore=null,version=0;
 const render=docs=>{
  docs.forEach(doc=>rememberLogin(doc.id,doc.data()));updateLoginSession();
  const entries=docs.map(doc=>doc.data());
  list.innerHTML=entries.length?entries.map((entry,i)=>`<li><span class="login-rank">${String(i+1).padStart(2,'0')}</span><div class="login-entry"><strong>${esc(entry.displayName)} (${esc(entry.count)} ครั้ง)</strong><time class="event-date">${esc(publicLoginTime(entry.lastLoginAt))}</time></div></li>`).join(''):'<li class="login-empty">ยังไม่มีสถิติการเข้าสู่ระบบ</li>';
 };
 const fail=error=>{list.innerHTML='<li class="login-empty">ยังโหลดสถิติไม่ได้ กรุณาลองใหม่ภายหลัง</li>';console.warn('Public login statistics unavailable:',error.code)};
 // Each page respects the existing ten-document query limit in Firestore rules.
 cloud.onSnapshot(cloud.query(stats,cloud.orderBy('lastLoginAt','desc'),cloud.limit(10)),snapshot=>{
  const current=++version;unsubscribeMore?.();unsubscribeMore=null;
  const first=snapshot.docs;render(first);
  if(first.length===10)unsubscribeMore=cloud.onSnapshot(cloud.query(stats,cloud.orderBy('lastLoginAt','desc'),cloud.startAfter(first.at(-1)),cloud.limit(10)),more=>{
   if(current===version)render([...first,...more.docs]);
  },error=>{if(current===version)fail(error)});
 },fail);
}
function watchLogins() {
 unsubscribeLogins?.();unsubscribeLogins=null;
 $('#last-logins-scope').textContent='รวมทุกเครื่อง · เวลาไทย (พ.ศ.)';
 renderLogins(null,'กำลังโหลดประวัติ…');
 const gen=generation;
 unsubscribeLogins=cloud.onSnapshot(cloud.doc(cloud.db,'loginHistory','recent'),snapshot=>{if(gen===generation)renderLogins(snapshot.exists()?snapshot.data():null)},error=>{
  if(gen===generation){$('#last-logins-list').replaceChildren();console.warn('Login history unavailable:',error.code)}
 });
}

let alarmData=[],alarmState='loading',unsubscribeAlarms=null;
let reportTab=null;
function showAllConstruction(existingTab){
 if(!user)return;
 if(!existingTab&&reportTab&&!reportTab.closed){reportTab.focus();void updateReportTable();return;}
 const tab=existingTab||window.open('./construction-report.html','_blank');
 if(!tab){toast('กรุณาอนุญาตให้เปิดแท็บใหม่');return;}
 if(existingTab)tab.location.replace(new URL('./construction-report.html',location.href).href);
 reportTab=tab;
 // Wait for the report document itself; the initial about:blank can also fire load.
 const timer=setInterval(()=>{
  if(tab.closed){clearInterval(timer);return;}
  try{if(tab.document.readyState==='complete'&&tab.document.querySelector('#report-table')){clearInterval(timer);updateReportTable();}}catch{clearInterval(timer);}
 },100);
}
async function updateReportTable(){
 const tab=reportTab;if(!tab||tab.closed)return;
 const {showConstructionRows}=await import('./construction-report.js?v=20261201-blue-stamp');
 if(!user||tab!==reportTab||tab.closed)return;
 try{
  if(!tab.document.querySelector('#report-table'))return;
  if(constructionState!=='ready'){tab.document.querySelector('#count').textContent=constructionState==='error'?'โหลดข้อมูล Firebase ไม่สำเร็จ':'กำลังโหลดรายการ…';return;}
  showConstructionRows(tab.document,constructionData,canEdit()?record=>{reportTab=null;window.openConstructionDraft(record,tab)}:null);
  const addConstruction=tab.document.querySelector('#add-construction');
  if(addConstruction){addConstruction.disabled=!canEdit();addConstruction.title=canEdit()?'เพิ่มงานก่อสร้าง':'เข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์เพิ่มงานก่อสร้าง';addConstruction.onclick=()=>{if(!canEdit())return;reportTab=null;window.openConstructionDraft(null,tab);};}
 }catch(error){console.warn('Construction table',error.message);}
}

window.returnToConstructionTable=tab=>{
 if(!user){tab.close();return;}
 showAllConstruction(tab);
};
async function importLinkedReport(gen){
 const key=new URLSearchParams(location.hash.slice(1)).get('report');
 if(!key||!user||!['admin','editor'].includes(role))return;
 try{
  const {readConstructionReport}=await import('./construction-report.js?v=20261201-blue-stamp');
  const records=await readConstructionReport(key);
  if(gen!==generation||!user||!['admin','editor'].includes(role))return;
  const uid=user.uid, editorName=displayName||username, editorUsername=username,saveStamp=recordSaveStamp(username);
  await cloud.runTransaction(cloud.db,async tx=>{
   const refs=records.map(r=>cloud.doc(cloud.db,'ConstructionProjects',r.id));
   const existing=await Promise.all(refs.map(ref=>tx.get(ref)));
   if(gen!==generation||user?.uid!==uid)throw Error('กรุณาเข้าสู่ระบบใหม่');
   records.forEach(({data},i)=>{
    if(existing[i].exists())return;
    const now=cloud.serverTimestamp();
    tx.set(refs[i],{schemaVersion:1,type:'construction',data:{...data,saveStamp},revision:1,createdAt:now,updatedAt:now,createdBy:uid,updatedBy:uid,updatedByName:editorName,updatedByUsername:editorUsername});
   });
  });
  history.replaceState(null,'',location.pathname+'?view=construction');
  toast('รายงาน '+records.length+' รายการพร้อมใน Firebase · เปิดตารางงานก่อสร้างทั้งหมด');
 }catch(error){toast('นำเข้ารายงานไม่สำเร็จ · '+error.message);}
}
let constructionData=[],constructionState='loading',unsubscribeConstruction=null;
window.GRID_CONSTRUCTION_STORE=createConstructionStore(()=>({cloud,user,role,username,displayName,duty:memberDuty}));
window.GRID_ALARM_STORE=createAlarmStore(()=>({cloud,user,role,username,displayName,duty:memberDuty}));
const canEdit=()=>cloudReady&&['admin','editor'].includes(role);
const canHighlight=()=>role==='admin'&&['super admin','king admin'].includes(memberDuty);
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),6000)}
function dateLabel(r){return dateText(r.date)||'ไม่ระบุวันที่'}
function listDateLabel(r){
 const value=String(r.date||''),m=value.match(/^(\d{4})-(\d{2})-(\d{2})/);
 if(!m)return dateLabel(r);
 const months=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
 return Number(m[3])+' '+months[Number(m[2])-1]+' '+(Number(m[1])+543);
}

function options(map,selected=''){return Object.entries(map).map(([v,l])=>`<option value="${esc(v)}" ${selected===v?'selected':''}>${esc(l)}</option>`).join('')}
$('#event-filter').innerHTML='<option value="">ทุกประเภทเหตุการณ์</option><option value="__unspecified__">ยังไม่ระบุ</option>'+options(Object.fromEntries(eventTypes.map(v=>[v,v])));
$('#equipment-filter').innerHTML='<option value="">ทุกชนิดอุปกรณ์หลัก</option>'+options(Object.fromEntries(equipmentTypes.map(v=>[v.name,v.name==='Breaker และ DS'?'เบรคเกอร์ หรือ ใบมีด หรือ เมนบัส':v.name])));
function updateClock(){updateLoginSession();const now=new Date();$('#today').dateTime=now.toISOString();$('#today').innerHTML=`<span>${now.toLocaleDateString('th-TH-u-ca-buddhist',{timeZone:'Asia/Bangkok',day:'numeric',month:'long',year:'numeric'})}</span><strong>${now.toLocaleTimeString('en-GB',{timeZone:'Asia/Bangkok',hour12:false})}</strong>`}
updateClock();setInterval(updateClock,1000);
const presence=createPresence({render(entries,message){headerOnlineUsers=message?[]:entries;updateLoginSession();$('#online-count').textContent=message?'—':entries.length;$('#online-list').innerHTML=message?`<li class="online-empty">${esc(message)}</li>`:entries.length?entries.map(entry=>`<li><span class="online-avatar" aria-hidden="true">${esc(Array.from(entry.displayName)[0]||'●')}</span><div><strong>${esc(entry.displayName)}</strong><small>${entry.uid===user?.uid?'คุณ · ':''}เชื่อมต่อล่าสุด ${new Date(entry.at).toLocaleTimeString('en-GB',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit'})}</small></div><span class="online-dot" aria-label="ออนไลน์"></span></li>`).join(''):'<li>ยังไม่มีผู้ใช้ออนไลน์</li>'}});
let tableSort={key:'date',direction:'desc'};
function compareTableRows(a,b){
 const {key,direction}=tableSort;
 if(key==='date')return direction==='desc'?compareEventDates(a,b):compareEventDates(b,a);
 const value=r=>key==='equipment'?mergedEquipment(r):key==='eventType'?(r.eventType==='Power Flow Control'?'ข้อจำกัด ระบบส่ง':r.eventType||'ยังไม่ระบุ'):String(r[key]||'');
 const rank={extreme:0,severe:1,moderate:2,minor:3};
 const result=key==='criticality'?(rank[a.criticality]??4)-(rank[b.criticality]??4):String(value(a)).localeCompare(String(value(b)),'th',{numeric:true});
 return (direction==='asc'?result:-result)||compareEventDates(a,b);
}
document.querySelectorAll('[data-sort]').forEach(button=>button.addEventListener('click',()=>{
 const key=button.dataset.sort;
 tableSort={key,direction:tableSort.key===key?(tableSort.direction==='asc'?'desc':'asc'):(key==='date'?'desc':'asc')};
 document.querySelectorAll('[data-sort]').forEach(b=>{
  const active=b.dataset.sort===key;
  b.closest('th').setAttribute('aria-sort',active?(tableSort.direction==='asc'?'ascending':'descending'):'none');
  b.querySelector('.sort-mark').textContent=active?(tableSort.direction==='asc'?'▲':'▼'):'↕';
 });
 page=1;renderList();
}));
const listSearchFields=[...Object.keys(fields),'eventPrimary','eventSecondary'];
const locationByValue=new Map();
const locationGroups=eventLocations.map(({name,entries},groupIndex)=>({
 name,entries:entries.map((entry,entryIndex)=>{
  const value='catalog:'+groupIndex+':'+entryIndex;
  locationByValue.set(value,entry);
  return {value,text:entry.filter(Boolean).join(': ')};
 })
}));
const catalogLabels=new Set(locationGroups.flatMap(({entries})=>entries.map(entry=>locationSearchKey(entry.text))));
for(const [code,name] of locationByValue.values()){
 catalogLabels.add(locationSearchKey(code));
 if(name.trim())catalogLabels.add(locationSearchKey(name));
}
let extraLocations=[];
let autoLocationValue='';
let keyboardLocationValue='';
let locationSearchText='';
function renderLocationOptions(){
 const select=$('#station'),selected=select.value;
 const query=locationSearchKey(locationSearchText);
 const matches=entry=>entry.value===selected||locationSearchKey(entry.text).includes(query);
 const groups=[...locationGroups,{name:'สถานที่อื่นในทะเบียน',entries:extraLocations}]
  .map(({name,entries})=>({name,entries:entries.filter(matches)}))
  .filter(group=>group.entries.length);
 const matchCount=groups.reduce((sum,group)=>sum+group.entries.length,0);
 const options=groups.map(({name,entries})=>
  `<optgroup label="${esc(name)}">${entries.map(({value,text})=>`<option value="${esc(value)}">${esc(text)}</option>`).join('')}</optgroup>`
 ).join('');
 select.innerHTML=`<option value="">${query?'ตามคำค้น':'ทุกสถานที่'}</option>`+(options||'<option disabled>ไม่พบสถานที่ที่ค้นหา</option>');
 select.value=(locationByValue.has(selected)||extraLocations.some(entry=>entry.value===selected))?selected:'';
 select.size=query&&(!select.value||select.value===keyboardLocationValue)&&matchCount>1?Math.min(9,1+groups.length+matchCount):1;
}
function filtered(){
 const query=$('#search').value.toLowerCase().trim();
 const value=$('#station').value;
 const selected=value===autoLocationValue||value===keyboardLocationValue?'':value;
 const location=locationByValue.get(selected);
 const filters={eventType:$('#event-filter').value,equipmentType:$('#equipment-filter').value,station:location?'':selected,location};
 const locationQuery=selected?'':locationSearchKey(locationSearchText);
 const catalogMatches=locationQuery?[...locationByValue.values()].filter(([code,name])=>
  locationSearchKey(name?code+': '+name:code).includes(locationQuery)
 ):[];
 const exactCodes=catalogMatches.filter(([code])=>locationSearchKey(code)===locationQuery);
 const locations=exactCodes.length?exactCodes:catalogMatches;
 return data.filter(record=>matchesListFilters(record,filters)&&(!locationQuery||
  locations.some(entry=>matchesEventLocation(record,entry))||
  (!exactCodes.length&&locationSearchKey(record.station).includes(locationQuery))
 )&&(!query||listSearchFields.some(key=>
  String(key==='equipment'?mergedEquipment(record):record[key]||'').toLowerCase().includes(query)
 ))).sort(compareTableRows);
}
let highlightAttachment=null,highlightAttachmentReady=false,highlightUploadBusy=false,unsubscribeHighlightAttachment=null;
const highlightAttachmentRef=()=>cloud.doc(cloud.db,'DashboardAttachments','sppWeekly');
function chooseHighlightAttachment(){
 if(!canEdit()||!canHighlight()||!highlightAttachmentReady||highlightUploadBusy)return;
 const input=document.createElement('input');
 input.type='file';
 const gen=generation,uid=user.uid;
 input.addEventListener('change',()=>{if(input.files[0]&&gen===generation&&user?.uid===uid)void uploadHighlightAttachment(input.files[0]);},{once:true});
 input.click();
}
async function uploadHighlightAttachment(file){
 if(!canEdit()||!canHighlight()||!highlightAttachmentReady||highlightUploadBusy)return;
 if(!file.size||file.size>20*1024*1024||file.name.length>255){toast('กรุณาเลือกไฟล์ขนาดไม่เกิน 20 MB และชื่อไม่เกิน 255 ตัวอักษร');return;}
 const gen=generation,uid=user.uid,previous=highlightAttachment?.path||null;
 const assertAccess=()=>{if(gen!==generation||user?.uid!==uid||!canEdit()||!canHighlight())throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');};
 highlightUploadBusy=true;render();
 try{
  const storage=await import('https://www.gstatic.com/firebasejs/13.0.0/firebase-storage.js');
  assertAccess();
  const path='dashboard-attachments/'+crypto.randomUUID();
  const ref=storage.ref(storage.getStorage(),path);
  const previewTypes=['image/jpeg','image/png','image/gif','image/webp','application/pdf'];
  const contentType=previewTypes.includes(file.type)?file.type:'application/octet-stream';
  const disposition=contentType==='application/octet-stream'?'attachment':'inline';
  const encodedName=encodeURIComponent(file.name).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
  await storage.uploadBytes(ref,file,{contentType,contentDisposition:disposition+"; filename*=UTF-8''"+encodedName});
  assertAccess();
  const url=await storage.getDownloadURL(ref);
  await cloud.runTransaction(cloud.db,async tx=>{
   const docRef=highlightAttachmentRef(),snap=await tx.get(docRef);
   assertAccess();
   if((snap.exists()?snap.data().path:null)!==previous)throw Error('มีการอัปโหลดไฟล์ใหม่จากบัญชีอื่น กรุณาลองใหม่');
   tx.set(docRef,{name:file.name,path,url,updatedBy:uid,updatedAt:cloud.serverTimestamp()});
  });
  if(previous){
   try{await storage.deleteObject(storage.ref(storage.getStorage(),previous));}
   catch(error){if(error.code!=='storage/object-not-found'){if(gen===generation)toast('อัปโหลดไฟล์ใหม่สำเร็จ แต่ลบไฟล์เดิมไม่สำเร็จ: '+error.message);return;}}
  }
  if(gen===generation)toast('อัปโหลดไฟล์สำเร็จ');
 }catch(error){if(gen===generation)toast('อัปโหลดไม่สำเร็จ: '+error.message);}
 finally{if(gen===generation){highlightUploadBusy=false;render();}}
}
const highlightHearts=createHighlightHearts({session:()=>({cloud,user,role,displayName}),root:()=>$('#dashboard'),notify:message=>toast(message)});
function render(){
 $('#one-page').hidden=!canExportOnePage(role,memberDuty);
 $('#dashboard').innerHTML=cloudReady?dashboardHtml(data,null,new Date(),constructionData,constructionState,alarmData,alarmState,repairHistoryData,repairHistoryState,specialWatchRows,specialWatchState,{
  counts:inventoryCounts??{},peaks:inventoryPeaks,editable:inventoryCounts!==null&&canEditInventory(repairSession()),loadError:inventoryLoadError
 },{...highlightAttachment,editable:canHighlight(),ready:highlightAttachmentReady,busy:highlightUploadBusy}):'<p>กำลังโหลดข้อมูล Dashboard…</p>';
 highlightHearts.sync();
 $('#export-pdf').disabled=!cloudReady||!data.length;
 for(const id of ['#add','#add-abnormal']){$(id).hidden=false;$(id).disabled=!canEdit();}
 if($('#add-construction'))$('#add-construction').disabled=!user;
 document.querySelectorAll('[data-work-draft]').forEach(button=>button.hidden=!canEdit());
 extraLocations=[...new Set(data.map(record=>record.station).filter(Boolean))]
  .filter(station=>!catalogLabels.has(locationSearchKey(station)))
  .sort((a,b)=>a.localeCompare(b,'th')).map(value=>({value,text:value}));
 renderLocationOptions();
 const summary=sixPanelSummary(data),savedAlarms=storedAlarmRecords(alarmData);
 const alarmSummary=sixPanelSummary([...data,...savedAlarms]),projectCount=constructionData.filter(project=>project.data).length;
 $('#stats').innerHTML=`<div class="summary-total"><span class="summary-caption">สรุปรายการในระบบ</span><div><strong>${data.length+savedAlarms.length+projectCount}</strong><span>เหตุการณ์ทั้งหมด</span></div><small>ข้อมูลที่โหลดแล้ว</small></div><dl class="summary-breakdown"><div><dt>อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน</dt><dd>${summary.faults.length}<span>รายการ</span></dd></div><div><dt>Abnormal Alarm <small>รวม Winding Temp</small></dt><dd>${alarmSummary.alarms.length+alarmSummary.open.filter(record=>record.eventType==='Winding Temp Alarm').length}<span>รายการ</span></dd></div><div><dt>งานก่อสร้าง</dt><dd>${summary.construction.length+projectCount}<span>รายการ</span></dd></div></dl>`;
 const damaged=summary.faults,groups={};
 for(const record of damaged){const name=record.station||'ไม่ระบุ';groups[name]=(groups[name]||0)+1;}
 $('#station-bars').innerHTML=Object.entries(groups).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([label,count])=>
  `<div class="bar-row"><span>${esc(label)}</span><div class="bar-bg"><div class="bar-fill" style="width:${damaged.length?count/damaged.length*100:0}%"></div></div><b>${count}</b></div>`
 ).join('')||'<p>ยังไม่มีรายการอุปกรณ์ชำรุด</p>';
 $('#recent-updates').innerHTML=latestUpdatesHtml([...data,...savedAlarms]);
 renderList();
}
function renderList(){
 const rows=filtered();
 Object.assign($('#rows').closest('table').dataset,{searchTotal:String(data.length),searchMatched:String(rows.length)});
 page=Math.max(1,Math.min(page,Math.ceil(rows.length/12)||1));
 $('#count').textContent=rows.length;
 $('#rows').innerHTML=rows.slice((page-1)*12,page*12).map(record=>
  `<tr><td><span class="event-date ${record.dateNeedsReview?'warning':''}">${esc(listDateLabel(record))}</span></td><td><strong>${esc(mergedEquipment(record))}</strong><small title="${esc(record.cause)}">${esc(record.cause||record.category||'—')}${recordSaveStampHtml(record.saveStamp,esc)}</small></td><td><span class="station-tag">${esc(record.station||'—')}</span></td><td>${capacitorSeverityLabel(record)?`<span class="badge">${esc(capacitorSeverityLabel(record))}</span>`:criticalityBadge(record.criticality)}</td><td><button data-edit="${esc(record.id)}" aria-label="เปิดรายการ ${esc(record.code)}">เปิด →</button></td></tr>`
 ).join('');
 $('#empty').hidden=rows.length>0;
 $('#range').textContent=rows.length?`${(page-1)*12+1}–${Math.min(page*12,rows.length)} จาก ${rows.length} รายการ`:'0 รายการ';
 $('#prev').disabled=page<=1;$('#next').disabled=page*12>=rows.length;
 if(cloud&&!cloudReady){
  document.querySelectorAll('.stat strong').forEach(element=>element.textContent='—');
  $('#empty').innerHTML='<strong>ยังไม่สามารถแสดงข้อมูลจาก Firebase</strong><p>กำลังเชื่อมต่อ หรือยังไม่ได้รับสิทธิ์เข้าถึงข้อมูล</p>';
 }else $('#empty').innerHTML='<strong>ยังไม่มีรายการในมุมมองนี้</strong><p>ยังไม่มีข้อมูลที่ตรงกับตัวกรอง</p>';
}

$('#location-search').addEventListener('input',event=>{
 locationSearchText=event.currentTarget.value;
 const select=$('#station');
 autoLocationValue=keyboardLocationValue=select.value='';
 renderLocationOptions();
 const query=locationSearchKey(locationSearchText);
 if(query){
  const entries=[...locationByValue];
  const codes=entries.filter(([, [code]])=>locationSearchKey(code)===query);
  const matches=codes.length?codes:entries.filter(([, [code,name]])=>
   locationSearchKey(name?code+': '+name:code).includes(query)
  );
  if(matches.length===1){
   const [value,[,name]]=matches[0];
   if(codes.length||locationSearchKey(name)===query){
    autoLocationValue=select.value=value;
    select.size=1;
   }
  }
 }
 page=1;
 renderList();
});
function commitLocation(){
 const selected=$('#station').value;
 const entry=locationByValue.get(selected);
 $('#location-search').value=entry?entry.filter(Boolean).join(': '):selected||locationSearchText;
 autoLocationValue=keyboardLocationValue='';
 renderLocationOptions();
 page=1;
 renderList();
}
$('#station').addEventListener('change',commitLocation);
$('#station').addEventListener('pointerdown',()=>{
 if(keyboardLocationValue){
  keyboardLocationValue=$('#station').value='';
 }
});
$('#location-search').addEventListener('keydown',event=>{
 const select=$('#station');
 if(event.isComposing)return;
 if(event.key==='Enter'&&(keyboardLocationValue||autoLocationValue)){
  event.preventDefault();
  commitLocation();
  return;
 }
 if(select.size<=1)return;
 if(event.key==='Escape'&&keyboardLocationValue){
  event.preventDefault();
  keyboardLocationValue=select.value='';
 }else if(event.key==='ArrowDown'||event.key==='ArrowUp'){
  const options=Array.from(select.options).filter(option=>option.value&&!option.disabled);
  if(!options.length)return;
  event.preventDefault();
  const current=options.findIndex(option=>option.value===keyboardLocationValue);
  const step=event.key==='ArrowDown'?1:-1;
  const next=current<0?(step>0?0:options.length-1):Math.max(0,Math.min(options.length-1,current+step));
  keyboardLocationValue=select.value=options[next].value;
 }
});
for(const sel of ['#search','#event-filter','#equipment-filter'])$(sel).addEventListener(sel==='#search'?'input':'change',()=>{page=1;renderList()});
$('.table-wrap').addEventListener('click',e=>{const b=e.target.closest('[data-edit]');if(b)edit(data.find(r=>r.id===b.dataset.edit))});
$('#gen-dispatch-nav').onclick=()=>{
 if(user)openGenDispatchReference(cloud,()=>({user,role,duty:memberDuty,username}));
};

document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{page=1;document.querySelectorAll('[data-view]').forEach(x=>x.classList.toggle('active',x===b));renderList()});
$('#prev').onclick=()=>{page--;renderList()};$('#next').onclick=()=>{page++;renderList()};
function historyNames(records) {
 const names = new Map();
 for (const group of seedGroups) {
  for (const [,code,name] of group) {
   if (name && name !== 'ว่าง') names.set(String(code), name.replace(/^(นางสาว|นาย|นาง|น\.ส\.)\s*/, ''));
  }
 }
 for (const record of records) {
  for (const entry of record.history || []) {
   if (entry.by && entry.displayName && !/^\d+$/.test(entry.displayName)) names.set(String(entry.by),entry.displayName);
  }
 }
 for (const login of onlineLoginInfo.values()) {
  if (login.username && login.displayName && !/^\d+$/.test(login.displayName)) names.set(String(login.username),login.displayName);
 }
 if (username && displayName && displayName !== username) names.set(username,displayName);
 return names;
}
function historyAuthor(entry,names) {
 for (const value of [entry.displayName,names.get(String(entry.by)),entry.by]) {
  const name = String(value ?? '').trim();
  if (name && !/^\d+$/.test(name)) return name;
 }
 return 'ไม่พบชื่อผู้บันทึก';
}

function dateControl(name,value=''){
 const [y,m,d]=value.split('-').map(Number),current=Number(dateParts().year)+543;
 const opts=(values,selected)=>'<option value="">—</option>'+values.map(([v,l])=>`<option value="${v}" ${v===selected?'selected':''}>${l}</option>`).join('');
 const years=Array.from({length:current+11-2400},(_,i)=>current+10-i);if(y&& !years.includes(y+543))years.push(y+543);
 return `<div class="date-control"><select name="${name}-day" aria-label="วัน ${name}">${opts(Array.from({length:31},(_,i)=>[i+1,i+1]),d)}</select><select name="${name}-month" aria-label="เดือน ${name}">${opts(['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'].map((v,i)=>[i+1,v]),m)}</select><select name="${name}-year" aria-label="ปี พ.ศ. ${name}">${opts(years.map(v=>[v,v]),y+543)}</select></div>`;
}
function formDate(f,name){try{return readDate(f.get(name+'-day'),f.get(name+'-month'),f.get(name+'-year'))}catch(error){const label=name==='repair-expected'?'วันที่คาดว่าจะแก้ไขเสร็จ':name.startsWith('follow-')?'วันที่ติดตามครั้ง '+(Number(name.slice(7))+1):fields[name]||name;throw Error(label+': '+error.message)}}
function eventTypeControl(record={},newRecord=false){return eventClassificationHtml(record,{faultOnly:newRecord});}
function categoryControl(value='',capacitorSeverity='') {
 const current=parseEquipmentCategory(value);
 const choices=equipmentTypes.map(type=>[type.name,type.name==='Breaker และ DS'?'เบรคเกอร์ หรือ ใบมีด หรือ เมนบัส':type.name]);
 if(current.legacy)choices.unshift(['__legacy__','ข้อมูลเดิม: '+current.legacy]);
 return `<fieldset class="equipment-category wide"><legend>รายละเอียดของ อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน</legend><p class="category-hint">เลือกชนิดอุปกรณ์ เพื่อแสดงชนิดย่อยและระดับแรงดันที่เกี่ยวข้อง</p><div class="category-grid"><label>ชนิดอุปกรณ์หลัก<select id="equipment-type" aria-label="ชนิดอุปกรณ์หลัก"><option value="">เลือกชนิดอุปกรณ์</option>${options(Object.fromEntries(choices),current.legacy?'__legacy__':current.name)}</select></label><label id="equipment-subtype-field" hidden>ชนิดอุปกรณ์ย่อย<select id="equipment-subtype" aria-label="ชนิดอุปกรณ์ย่อย"></select></label><label id="equipment-voltage-field" hidden>ระดับแรงดัน<select id="equipment-voltage" aria-label="ระดับแรงดัน"></select></label><fieldset id="capacitor-severity-field" hidden><legend>เกณฑ์ประเมินความรุนแรง · Capacitor</legend><div class="capacitor-severity-options" role="radiogroup" aria-label="ระดับความเร่งด่วน Capacitor">${Object.entries(capacitorSeverityLabels).map(([key,label])=>`<label><input type="radio" name="capacitorSeverity" value="${key}" ${capacitorSeverity===key?'checked':''}><span>${label}</span></label>`).join('')}</div></fieldset></div><input type="hidden" name="category" value="${esc(value)}"><p id="category-summary" class="category-summary" aria-live="polite"></p></fieldset>`;
}
function setupCategory(value='') {
 const current=parseEquipmentCategory(value),main=$('#equipment-type'),sub=$('#equipment-subtype'),voltage=$('#equipment-voltage');
 const sync=()=>{
  let text='';
  if(main.value==='__legacy__')text=current.legacy;
  else if(main.value){try{text=formatEquipmentCategory(main.value,sub.value,voltage.value)}catch{}}
  $('#fields [name="category"]').value=text;
  const assessment=$('#capacitor-severity-summary'),selected=$('#fields [name="capacitorSeverity"]:checked')?.value||'';
  if(assessment){assessment.hidden=main.value!=='คาปาซิเตอร์แบงค์';assessment.textContent='ความเร่งด่วน Capacitor: '+(capacitorSeverityLabels[selected]||'ยังไม่ประเมิน');}
  $('#category-summary').textContent=text?'รายการที่เลือก: '+text.replace('Breaker และ DS','เบรคเกอร์ หรือ ใบมีด หรือ เมนบัส'):'กรุณาเลือกข้อมูลชนิดอุปกรณ์ให้ครบ';
 };
 const refresh=(initial=false)=>{
  const type=equipmentTypes.find(v=>v.name===main.value);
  $('#capacitor-severity-field').hidden=main.value!=='คาปาซิเตอร์แบงค์';
  for(const [select,id,values,selected] of [[sub,'#equipment-subtype-field',type?.subtypes||[],current.subtype],[voltage,'#equipment-voltage-field',type?.voltages||[],current.voltage]]){
   $(id).hidden=!values.length;select.required=false;
   select.innerHTML='<option value="">เลือก'+(select===sub?'ชนิดอุปกรณ์ย่อย':'ระดับแรงดัน')+'</option>'+options(Object.fromEntries(values.map(v=>[v,v])),initial?selected:'');
  }
  sync();
 };
 $('#capacitor-severity-field').onchange=sync;
 main.onchange=()=>refresh();sub.onchange=sync;voltage.onchange=sync;refresh(true);
}
const criticalities={extreme:'รุนแรงมาก',severe:'รุนแรง',moderate:'ปานกลาง',minor:'เล็กน้อย'};
const legacyCriticalities={high:'รุนแรง',medium:'ปานกลาง',low:'เล็กน้อย'};
function criticalityBadge(value){if(legacyCriticalities[value])return `<span class="badge criticality-unassessed">${legacyCriticalities[value]}</span>`;const level=Object.hasOwn(criticalities,value)?value:'unassessed';return `<span class="badge criticality-badge criticality-${level}"><span aria-hidden="true">●</span> ${level==='unassessed'?'ยังไม่ประเมิน':criticalities[level]}</span>`}
const severityCriteriaImage=new URL('./assets/severity-criteria.webp',import.meta.url).href;
const capacitorReferenceImage=new URL('./assets/capacitor-priority-reference.jpg',import.meta.url).href;
function criticalityControl(value='') {
 return `<fieldset class="criticality-field wide"><legend>ระดับความสำคัญของอุปกรณ์นี้ต่อระบบไฟฟ้า</legend><div class="assessment-reference-grid"><section class="assessment-reference-card"><h3>เกณฑ์ประเมินความรุนแรง</h3><p id="capacitor-severity-summary" class="assessment-reference-note" hidden></p><div class="severity-map"><img class="severity-criteria-image" src="${severityCriteriaImage}" alt="หลักเกณฑ์การประเมินระดับความรุนแรงของเหตุการณ์ที่มีผลกระทบต่อระบบไฟฟ้า: พื้นที่ไฟดับ ระยะเวลา พลังงานไฟฟ้าที่หายไป และเหตุการณ์สำคัญ"><div class="severity-picks" role="radiogroup" aria-label="เลือกระดับความสำคัญ">${Object.entries(criticalities).map(([key,label])=>`<label title="${label}"><input type="radio" name="criticality" aria-label="${label}" value="${key}" ${value===key?'checked':''}></label>`).join('')}</div></div>${!criticalities[value]?`<p class="criticality-unassessed">${legacyCriticalities[value]||'ยังไม่ประเมิน'}</p>`:''}</section><section class="assessment-reference-card capacitor-reference-card"><div class="assessment-reference-heading"><h3>ประเมินความจำเป็นของ Capacitor</h3><a href="${capacitorReferenceImage}" target="_blank" rel="noopener">เปิดภาพขนาดเต็ม ↗</a></div><a class="capacitor-reference-preview" href="${capacitorReferenceImage}" target="_blank" rel="noopener" aria-label="เปิดภาพประเมินความจำเป็นของ Capacitor ขนาดเต็ม"><img src="${capacitorReferenceImage}" alt="ตารางประเมินความจำเป็นในการแก้ไข Capacitor แยกตามสถานีและระดับความเร่งด่วน" loading="lazy"></a><p class="assessment-reference-note">คลิกภาพเพื่อขยายดูรายละเอียดรายสถานี</p></section></div></fieldset>`;
}

const assessmentFields={scope:['1. ขอบเขตผลกระทบ','เฉพาะอุปกรณ์ / สถานี / หลายสถานีหรือระบบหลัก'],replacement:['2. ระบบหรืออุปกรณ์ทดแทน','มีและรองรับได้ / มีแต่มีข้อจำกัด / ไม่มี'],effect:['3. ผลต่อระบบ','กระทบการส่งจ่ายไฟอย่างไร และที่ใด'],measures:['4. มาตรการรองรับเหตุการณ์','คืออะไร อย่างไร']};
function assessmentControl(value={}) {
 return `<fieldset class="assessment-field wide"><legend>ประเมินผลกระทบต่อระบบไฟฟ้า</legend><textarea id="assessment-effect" name="assessment-effect" aria-label="ประเมินผลกระทบต่อระบบไฟฟ้า" maxlength="4000" rows="5">${esc(value?.effect)}</textarea></fieldset>`;
}
function setupAssessment() {
 const update=()=>{
  const required=false;
  recordEditorDocument(document).querySelectorAll('[name^="assessment-"]').forEach(el=>el.required=required);
  $('.assessment-field').classList.toggle('requires-assessment',required);
 };
 recordEditorDocument(document).querySelectorAll('#fields [name="criticality"]').forEach(el=>el.addEventListener('change',update));update();
}
function repairPlanControl(record={}) {
 const plan=record.repairPlan||{},unknown=plan.expectedDateUnknown??(!record.id&&!plan.expectedDate&&!record.due);
 let approach=plan.approach??record.solution??'';
 if(!Object.hasOwn(plan,'operatorName')&&plan.schedule?.trim()&&plan.schedule.trim()!==approach.trim())approach+=(approach?'\n\n':'')+'แผนดำเนินการเดิม: '+plan.schedule;
 return `<fieldset class="repair-plan-field wide"><legend>แผนงานซ่อมแซมแก้ไข</legend><div class="form-grid"><label for="repair-approach">1. แนวทางการแก้ไข (แผนดำเนินการแก้ไข)<textarea id="repair-approach" name="repair-approach" maxlength="8000">${esc(approach)}</textarea></label><label for="repair-responsible">2. ผู้รับผิดชอบ การแก้ไข (ชื่อ และเบอร์มือถือ)<textarea id="repair-responsible" name="repair-responsible" maxlength="4000">${esc(plan.responsible??record.owner??'')}</textarea></label><fieldset class="repair-operator"><legend>3. ข้อมูล Operator สฟ.</legend><div class="repair-operator-row">${[['operatorName','Operator สฟ.'],['operatorId','เลขประจำตัว'],['operatorMobile','เบอร์มือถือ']].map(([key,label])=>`<label>${label}<input name="repair-${key}" maxlength="250" ${key==='operatorMobile'?'type="tel" inputmode="tel"':''} value="${esc(plan[key]||'')}"></label>`).join('')}</div></fieldset><fieldset class="repair-expected"><legend>4. วันที่คาดว่าจะแก้ไขเสร็จ</legend><div class="repair-expected-row"><label class="repair-date-control"><span class="repair-control-caption">วันที่ (พ.ศ.)</span>${dateControl('repair-expected',unknown?'':(plan.expectedDate??record.due??''))}</label><label class="repair-unknown"><input type="checkbox" name="repair-unknown" ${unknown?'checked':''}>ยังไม่ทราบกำหนดการแก้ไข</label></div></fieldset></div></fieldset>`;
}
function setupRepairPlan(){
 const unknown=$('[name="repair-unknown"]');
 const update=()=>recordEditorDocument(document).querySelectorAll('[name^="repair-expected-"]').forEach(el=>el.disabled=!canEdit()||unknown.checked);
 unknown.addEventListener('change',update);update();
}
function edit(r,show=true){
 if(show&&hasRecordEditorTab()){focusRecordEditorTab();toast('กรุณาปิดหน้าแก้ไขเดิมก่อนเปิดรายการอื่น');return;}
 if(!cloudReady)return toast('รอโหลดข้อมูลก่อน');if(!r&&!canEdit())return;
 editing=r?structuredClone(r):null;creationCode=null;
 const current=dateParts();
 const defaults=r?{}:{date:`${current.year}-${current.month}-${current.day}`,time:`${current.hour}:${current.minute}`};
 $('#save-error').hidden=true;$('#save-error').textContent='';
 $('#editor-title').textContent=r?'รายละเอียด #'+r.code:'แจ้ง เพิ่ม อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน';
 $('#fields').innerHTML=Object.entries(fields).filter(([key])=>!retiredRecordFields.has(key)).map(([k,l])=>{
  const val=(k==='equipment'?mergedEquipment(r||{}):(r?.[k]??defaults[k]))||(k==='priority'?'normal':'');
  if(k==='station')return stationControl(r||{});
  if(k==='eventType')return eventTypeControl(r||{eventType:'อุปกรณ์ขัดข้อง'},!r);
  if(k==='category')return categoryControl(val,r?.capacitorSeverity||'');
  if(k==='criticality')return criticalityControl(val)+assessmentControl(r?.criticalityAssessment)+repairPlanControl(r||{});
  const long=['equipment','cause'].includes(k);
  const input=['date','due'].includes(k)?dateControl(k,val):k==='priority'?`<select name="${k}">${options(priorities,val)}</select>`:long?`<textarea name="${k}" ${k==='equipment'?'rows="3"':''} maxlength="4000" >${esc(val)}</textarea>`:`<input name="${k}" value="${esc(k==='time'?normalizeTime(val):val)}" ${k==='code'?'readonly placeholder="สร้างอัตโนมัติเมื่อบันทึก"':k==='time'?'type="time" step="60"':k==='station'?'':''} maxlength="250">`;
  return `<label data-field="${k}" class="${long?'wide':''}">${l}${input}</label>`;
 }).join('')+`<label class="wide highlight-control"><input type="checkbox" name="highlight" ${r?.highlight===true?'checked':''}> highlight</label>`;
 setupCategory(r?.category||'');
 setupEventClassification($('[data-event-classification]'),{editable:canEdit(),onSubChange:secondary=>{
  const main=$('#equipment-type'),name=secondary==='Breaker'?'Breaker และ DS':secondary;
  if(equipmentTypes.some(type=>type.name===name)&&main.value!==name){main.value=name;main.onchange?.();}
 }});
 setupAssessment();
 $('#legacy-tracking').textContent=r?.tracking?'ข้อมูลติดตามเดิม: '+r.tracking:'';
 $('#followups').innerHTML=Array.from({length:3},(_,i)=>{const v=r?.followups?.[i]||{};return `<tr><td><span class="followup-number">ครั้งที่ ${i+1}</span><button type="button" class="followup-now" data-followup-now="${i}" aria-label="เติมเวลาปัจจุบัน ครั้ง ${i+1}">เวลาปัจจุบัน</button></td><td><div class="followup-when">${dateControl('follow-'+i,v.date)}<input type="time" step="60" name="follow-${i}-time" aria-label="เวลาติดตาม ครั้ง ${i+1}" value="${esc(v.time)}"></div></td>`+['informant','details'].map((k,j)=>`<td>${k==='details'?`<textarea name="follow-${i}-${k}" maxlength="4000" aria-label="${['ชื่อผู้ให้ข้อมูล','รายละเอียด'][j]} ครั้ง ${i+1}">${esc(v[k])}</textarea>`:`<input name="follow-${i}-${k}" ${k==='mobile'?'type="tel" inputmode="tel"':''} maxlength="250" aria-label="${['ชื่อผู้ให้ข้อมูล','รายละเอียด'][j]} ครั้ง ${i+1}" value="${esc(v[k])}">`}</td>`).join('')+'</tr>'}).join('');
 setupWorkClosure($('#work-closure'),r?.closure||{},canEdit(),dateControl);
 $('#work-closure [name="closure-complete"]').disabled=!canManageRepairs(repairSession());
 const authors = historyNames(data);
 $('#history').innerHTML=(r?.history||[]).slice().reverse().map(h=>`<div class="history-item">${esc(historyNote(h.note).replace(/แก้ปีวันที่ตามผู้ดูแล: 19\d{2}-\d{2}-\d{2} → พ.ศ. (25\d{2})-(\d{2})-(\d{2}) \(คงวันและเดือนเดิม\)/,'ตรวจแก้ปีวันที่เป็น $3/$2/$1 พ.ศ. (เก็บค่าต้นฉบับไว้แล้ว)'))}<small><time class="thai-date-display">${esc(dateText(h.at?.toDate?.()?.toISOString() || h.at))}</time> · ${esc(historyAuthor(h,authors))}</small></div>`).join('');
 recordEditorDocument(document).querySelectorAll('#fields input,#fields textarea,#fields select,#followups input,#followups textarea,#followups select').forEach(el=>el.disabled=!canEdit());
 $('#fields [name="highlight"]').disabled=!canEdit()||!canHighlight();
 setupStation($('#fields .station-control'),canEdit());
 setupRepairPlan();
 $('#one-page').hidden=!canExportOnePage(role,memberDuty);
 $('#mark-repaired').hidden=true;
 $('#save').hidden=!canEdit();$('#delete').hidden=role!=='admin'||!['super admin','king admin'].includes(memberDuty)||!r;
 if(show)$('#editor').showModal();
}
$('#mark-repaired').onclick=()=>{if(!editing||busy||!canManageRepairs(repairSession()))return;openRepairCompletion(recordEditorDocument(document),editing,createEquipmentRepairStore(cloud,repairSession),()=>{$('#editor').close();toast('เก็บในประวัติอุปกรณ์ที่แก้ไขแล้ว');});};
$('#add').onclick=()=>{if(!canEdit())return;const result=openRecordEditorTab({dialog:document.querySelector('#editor'),prepare:()=>edit(null,false),enhance:installThaiDateTime,onActivity:()=>idleSession.activity(),title:'แจ้ง เพิ่ม อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน'});if(result==='blocked')toast('กรุณาอนุญาตให้เปิดแท็บใหม่');};
if($('#add-construction'))$('#add-construction').onclick=()=>{if(!canEdit())return;if(!window.openConstructionDraft){toast('โหลดฟอร์มไม่สำเร็จ กรุณารีเฟรชหน้าเว็บ');return;}window.openConstructionDraft(null);};
$('#one-page').onclick=async()=>{
 if(!canExportOnePage(role,memberDuty))return;
 const doc=recordEditorDocument(document),button=$('#one-page');
 button.disabled=true;button.textContent='กำลังสร้าง JPG…';
 try{
  const value=name=>{const items=Array.from(doc.getElementsByName(name));const el=items.find(x=>!['radio','checkbox'].includes(x.type)||x.checked);return el?.value||'';};
  const date=name=>['day','month','year'].map(part=>{const el=doc.getElementsByName(name+'-'+part)[0];return el?.value?(part==='month'?el.selectedOptions[0].textContent:el.value):'';}).filter(Boolean).join(' ');
  const sections=Object.entries(fields).filter(([k])=>!retiredRecordFields.has(k)).map(([k,title])=>({title,text:k==='date'?date(k):k==='criticality'?(capacitorSeverityLabel({category:value('category'),capacitorSeverity:value('capacitorSeverity')})||criticalities[value(k)]||legacyCriticalities[value(k)]||'ยังไม่ประเมิน'):value(k)}));
  if(doc.querySelector('.station-line-toggle')?.getAttribute('aria-pressed')==='true')sections.find(x=>x.title===fields.station).text=[value('stationFrom'),value('stationTo'),value('stationCircuit')].filter(Boolean).join(' - ');
  sections.push({title:'เหตุการณ์หลัก / เหตุการณ์ย่อย',text:[value('eventPrimary'),value('eventSecondary')].filter(Boolean).join(' / ')},{title:'ประเมินผลกระทบต่อระบบไฟฟ้า',text:value('assessment-effect')});
  for(const [key,[title]] of Object.entries(assessmentFields))if(key!=='effect'&&editing?.criticalityAssessment?.[key])sections.push({title,text:editing.criticalityAssessment[key]});
  sections.push({title:'แนวทางการแก้ไข',text:value('repair-approach')},{title:'ผู้รับผิดชอบการแก้ไข',text:value('repair-responsible')},{title:'Operator สฟ.',text:['operatorName','operatorId','operatorMobile'].map(k=>value('repair-'+k)).filter(Boolean).join(' · ')},{title:'วันที่คาดว่าจะแก้ไขเสร็จ',text:doc.getElementsByName('repair-unknown')[0]?.checked?'ยังไม่ทราบกำหนดการแก้ไข':date('repair-expected')},{title:'Highlight',text:doc.getElementsByName('highlight')[0]?.checked?'ใช่':'ไม่ใช่'});
  if(editing?.tracking)sections.push({title:'ข้อมูลติดตามเดิม',text:editing.tracking});
  for(let i=0;i<3;i++)sections.push({title:'ติดตามข้อมูล ครั้งที่ '+(i+1),text:[date('follow-'+i),value('follow-'+i+'-time'),value('follow-'+i+'-informant'),value('follow-'+i+'-details')].filter(Boolean).join('\n')});
  if(editing?.history?.length)sections.push({title:'ประวัติรายการ',text:$('#history').innerText});
  await exportOnePage({document:doc,title:'รายงานอุปกรณ์ชำรุด/ไม่พร้อมใช้งาน',code:value('code'),sections,criticality:value('criticality')||editing?.criticality});
  toast('ดาวน์โหลด one page JPG แล้ว');
 }catch(error){toast('ส่งออกไม่สำเร็จ: '+error.message);}finally{button.disabled=false;button.textContent='one page';}
};
function openAbnormalReport(existingTab=null){
 if(!canEdit())return;
 if(!window.openAbnormalDraft){toast('โหลดฟอร์มไม่สำเร็จ กรุณารีเฟรชหน้าเว็บ');return;}
 const tab=existingTab||window.open('','_blank');if(!tab){toast('กรุณาอนุญาตให้เปิดแท็บใหม่');return;}
 tab.document.open();
 tab.document.write('<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>แจ้ง Abnormal Alarm</title><link rel="stylesheet" href="'+new URL('./styles.css?v=20261130-repair-aligned',location.href).href+'"><link rel="stylesheet" href="'+new URL('./responsive.css?v=20261115-compact-records',location.href).href+'"></head><body></body></html>');
 tab.document.close();tab.opener=null;installThaiDateTime(tab);window.openAbnormalDraft(null,tab.document);
 for(const file of ['date-pickers.js?v=20261130-audit','time-pickers.js?v=20261130-audit']){const script=tab.document.createElement('script');script.src=new URL(file,location.href).href;tab.document.body.append(script);}
 tab.document.querySelector('dialog')?.addEventListener('close',()=>tab.close(),{once:true});tab.focus();
}
$('#add-abnormal').onclick=()=>openAbnormalReport();
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$('#'+b.dataset.close).close());
function showSaveError(message){const box=$('#save-error');box.textContent=message;box.hidden=false;box.focus();}
$('#record-form').noValidate=true;
$('#record-form').onsubmit=async e=>{
 e.preventDefault();
 if(busy){showSaveError('กำลังบันทึกข้อมูล กรุณารอสักครู่');return}
 if(!canEdit()){showSaveError('ยังบันทึกไม่ได้ กรุณาตรวจการเชื่อมต่อและสิทธิ์ของบัญชี');return}
 $('#save-error').hidden=true;
 const invalid=Array.from(e.target.elements).find(el=>el.willValidate&&!el.validity.valid);
 if(invalid){const label=invalid.getAttribute('aria-label')||invalid.closest('label')?.textContent?.trim().slice(0,120)||invalid.name||'ช่องข้อมูล';showSaveError('กรุณาตรวจสอบ '+label+' — '+invalid.validationMessage);invalid.scrollIntoView({block:'center'});invalid.focus();invalid.reportValidity();return}
 try{
  const f=new FormData(e.target),r=Object.fromEntries(Object.keys(fields).map(k=>[k,retiredRecordFields.has(k)?(editing?.[k]??(k==='status'?'pending':k==='priority'?'normal':'')):['date','due'].includes(k)?formDate(f,k):String(f.get(k)||(k==='criticality'?editing?.criticality:'')||'').trim()]));
  Object.assign(r,readStation(f),serializeEventClassification(String(f.get('eventPrimary')||''),String(f.get('eventSecondary')||''),editing||{}));
  r.capacitorSeverity=readCapacitorSeverity(r.category,String(f.get('capacitorSeverity')||''));
  if(!editing&&!faultPrimaryChoices.includes(r.eventPrimary))throw Error('กรุณาเลือกประเภทเหตุการณ์หลักของอุปกรณ์');
  if(r.eventType&&!eventTypes.includes(r.eventType))throw Error('กรุณาเลือกประเภทเหตุการณ์');
  if(r.criticality&&!Object.hasOwn(criticalities,r.criticality)&&!Object.hasOwn(legacyCriticalities,r.criticality))throw Error('กรุณาเลือกระดับความสำคัญของอุปกรณ์นี้ต่อระบบไฟฟ้า');
  const criticalityAssessment=Object.fromEntries(Object.keys(assessmentFields).map(key=>[key,String(key==='effect'?(f.get('assessment-effect')||''):(editing?.criticalityAssessment?.[key]||'')).trim()]));
  if(Object.values(criticalityAssessment).some(value=>value.length>4000))throw Error('ผลประเมินแต่ละข้อยาวได้ไม่เกิน 4,000 ตัวอักษร');
  const repairPlan={...Object.fromEntries(['approach','responsible','operatorName','operatorId','operatorMobile'].map(key=>[key,String(f.get('repair-'+key)||'').trim()])),schedule:editing?.repairPlan?.schedule||'',expectedDateUnknown:f.has('repair-unknown'),expectedDate:f.has('repair-unknown')?'':formDate(f,'repair-expected')};
  if(repairPlan.approach.length>8000||['responsible','schedule'].some(key=>repairPlan[key].length>4000)||['operatorName','operatorId','operatorMobile'].some(key=>repairPlan[key].length>250))throw Error('ข้อความแผนงานซ่อมแซมยาวเกินขนาดที่กำหนด');
  const followups=Array.from({length:3},(_,i)=>({date:formDate(f,'follow-'+i),...Object.fromEntries(['time','informant','mobile','details','follower'].map(k=>[k,String(k==='mobile'?(editing?.followups?.[i]?.mobile||''):k==='follower'?(editing?.followups?.[i]?.follower||''):(f.get('follow-'+i+'-'+k)||'')).trim()]))}));
  const closure=readWorkClosure(f,editing?.closure||{}),completeWork=f.has('closure-complete');
  if(completeWork&&!canManageRepairs(repairSession()))throw Error('เฉพาะ Super Admin และ King Admin เท่านั้นที่ปิดงานได้');
  if(completeWork&&(!closure.date||!closure.time))throw Error('กรุณาระบุวันที่และเวลาปิดงาน');
  const now=new Date(),at=now.toISOString(),code=editing?.code||(creationCode??=stamp(now));
  // Retain the legacy wire value only for the existing Firebase schema; it has no UI or filtering role.
  const next={...editing,...r,status:editing?.status||'pending',code,id:editing?.id||code,highlight:canHighlight()?f.has('highlight'):editing?.highlight===true,criticalityAssessment,repairPlan,followups,closure,history:[...(editing?.history||[]),{at,by:username,displayName:displayName||username,note:!editing?'สร้างรายการ':'บันทึกข้อมูล'}],updatedAt:at,saveStamp:recordSaveStamp(username,now),revision:(editing?.revision||0)+1,...(!editing?{createdAt:at,dateNeedsReview:false}:{})};
  if(editing?.breaker){next.originalBreaker=editing.originalBreaker||editing.breaker;next.breaker='';}
  if(r.equipment.length>4000)throw Error('ข้อมูลอุปกรณ์ยาวเกิน 4,000 ตัวอักษร กรุณาปรับข้อความก่อนบันทึก');
  if(editing?.time&&editing.time!==r.time&&!editing.originalTime)next.originalTime=editing.time;
  busy=true;$('#save').disabled=true;$('#save').textContent='กำลังบันทึก…';
  const ref=cloud.doc(cloud.db,'equipment',next.id),original=editing;
  const savingUid=user.uid,savingGeneration=generation;
  const assertSaveAccess=()=>{if(generation!==savingGeneration||user?.uid!==savingUid||!canEdit())throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');};
  await saveEquipmentWithTelegram(cloud,ref,original,next,encodeSeverityRecord,user,assertSaveAccess);
  if(completeWork){
   editing=next;
   try{await createEquipmentRepairStore(cloud,repairSession).complete(next,{date:closure.date,note:'ปิดงานแก้ไขแล้วเสร็จ'});}
   catch(error){throw Error('บันทึกข้อมูลล่าสุดแล้ว แต่ยังย้ายเข้าประวัติไม่สำเร็จ: '+error.message+' กรุณากดบันทึกอีกครั้ง');}
  }
  $('#editor').close();
  toast(completeWork?'ปิดงานแล้ว · ย้ายไปประวัติหัวข้อ 7 แล้ว':'บันทึกข้อมูลแล้ว');
  if(completeWork)return;
  const savedUser=user;
  void (async()=>{
   try{
    const enabled=await queueEquipmentNotification(cloud,next,encodeSeverityRecord,savedUser);
    if(enabled){toast('บันทึกข้อมูลแล้ว กำลังส่ง Telegram…');await sendRecordNotification(next);}
    else toast('บันทึกข้อมูลแล้ว · ปิดการส่ง Telegram อยู่');
   }catch(error){console.warn('Notification failed after equipment was saved',error.code||error.message);toast('บันทึกข้อมูลแล้ว · ส่ง Telegram ไม่สำเร็จ ข้อมูลบันทึกเรียบร้อย');}
  })();
 }catch(err){const explanation=err.code==='permission-denied'?'Firebase ไม่อนุญาตให้บันทึก กรุณาตรวจสิทธิ์บัญชีหรือรูปแบบข้อมูล':err.code==='unavailable'?'เชื่อมต่อ Firebase ไม่ได้ กรุณาตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง':err.message;showSaveError('บันทึกไม่สำเร็จ: '+explanation+' (ข้อมูลที่กรอกยังอยู่ในฟอร์ม)');console.warn('Record save failed',{code:err.code||'validation',recordId:editing?.id||null});}finally{busy=false;$('#save').disabled=false;$('#save').textContent='บันทึกข้อมูล'}
};
async function sendRecordNotification(next){
 try {
  if(!window.GRID_TELEGRAM_URL)throw Error('ยังไม่ได้ตั้งค่าปลายทาง');
  const idToken=await user.getIdToken(),key=next.id+'__'+next.revision;
  await fetch(window.GRID_TELEGRAM_URL,{method:'POST',mode:'no-cors',credentials:'omit',redirect:'follow',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({key,idToken}),signal:AbortSignal.timeout(150000)});
  const receipt=await cloud.getDocFromServer(cloud.doc(cloud.db,'telegramOutbox',key));
  toast(receipt.exists()&&receipt.data().status==='disabled'?'บันทึกข้อมูลแล้ว · การส่ง Telegram ถูกปิด':receipt.exists()&&receipt.data().status==='sent'?'บันทึกข้อมูลและส่ง Telegram สำเร็จ':'บันทึกข้อมูลสำเร็จ แต่ Telegram ยังส่งไม่สำเร็จ — ไม่มีการส่งซ้ำอัตโนมัติ');
 }catch{toast('บันทึกข้อมูลสำเร็จ แต่ยังยืนยันการส่ง Telegram ไม่ได้ — ไม่มีการส่งซ้ำอัตโนมัติ')}
}
$('#delete').onclick=async()=>{
 if(busy||role!=='admin'||!['super admin','king admin'].includes(memberDuty)||!editing)return;
 if(!confirm('ลบรายการ #'+editing.code+' ถาวรหรือไม่?'))return;
 busy=true;$('#delete').disabled=true;
 try{const original=editing,deletingUid=user.uid,deletingGeneration=generation;await cloud.runTransaction(cloud.db,async t=>{const ref=cloud.doc(cloud.db,'equipment',original.id),snap=await t.get(ref);if(generation!==deletingGeneration||user?.uid!==deletingUid||role!=='admin'||!['super admin','king admin'].includes(memberDuty))throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');if(!snap.exists()||snap.data().revision!==original.revision)throw Error('ข้อมูลเปลี่ยนแปลง กรุณาเปิดใหม่');t.delete(ref)});$('#editor').close();toast('ลบรายการแล้ว')}catch(err){toast('ลบไม่สำเร็จ: '+err.message)}finally{busy=false;$('#delete').disabled=false}
};
function resetSession(){
 peakDashboardBridge.invalidate();
 planBridge.invalidate();
 voltageBridge.invalidate();
 highlightHearts.reset();
 generation++;
 unsubscribeHighlightAttachment?.();unsubscribeHighlightAttachment=null;
 highlightAttachment=null;highlightAttachmentReady=false;highlightUploadBusy=false;
 unsubscribeInventory?.();unsubscribeInventory=null;
 inventoryCounts=null;inventoryPeaks={};inventoryLoadError=false;inventoryStore=null;
 unsubscribeSpecialWatch?.();unsubscribeSpecialWatch=null;
 specialWatchRows=[];specialWatchState='loading';specialWatchStore=null;
 unsubscribeRepairs?.();unsubscribeRepairs=null;
 repairHistoryData=[];repairHistoryState='loading';
 unsubscribeAlarms?.();unsubscribeAlarms=null;alarmData=[];alarmState='loading';
 unsubscribeConstruction?.();unsubscribeConstruction=null;
 constructionData=[];constructionState='loading';
 unsubscribeLogins?.();unsubscribeLogins=null;renderLogins(null);
 unsubscribe?.();unsubscribe=null;data=[];notes=[];cloudReady=false;
 webBoard.reset();void loginGuard.release();presence.stop();idleSession.stop();
 if(reportTab&&!reportTab.closed)reportTab.close();
 reportTab=null;
 document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
 membersPage.reset();
 headerOnlineUsers=[];onlineLoginInfo.clear();loginStartedAt=null;
 user=null;role=null;memberDuty='';username='';displayName='';
 $('#editor').close();$('#workspace').hidden=true;$('#login-screen').hidden=false;
 render();
}
function showWorkspace(){
 if(!user)return;
 updateLoginSession();idleSession.start();
 $('#current-account').textContent=`บัญชีของคุณ: ${displayName||username}`;
 presence.start(cloud,user,displayName||username);
 membersPage.setAccess(role==='admin'&&['super admin','king admin'].includes(memberDuty));
 watchLogins();

 $('#workspace').hidden=false;$('#login-screen').hidden=true;
 const gen=generation;

 unsubscribeHighlightAttachment=cloud.onSnapshot(highlightAttachmentRef(),snap=>{
  if(gen!==generation)return;
  const value=snap.exists()?snap.data():null;
  highlightAttachment=value&&typeof value.name==='string'&&typeof value.url==='string'&&value.url.startsWith('https://firebasestorage.googleapis.com/v0/b/equipment-maintenance-tr-fdae3.firebasestorage.app/o/')?value:null;
  highlightAttachmentReady=true;render();
 },error=>{if(gen!==generation)return;highlightAttachmentReady=false;render();console.warn('Highlight attachment unavailable:',error.code);});
 void importLinkedReport(gen);
 inventoryStore=createInventoryStore(cloud,repairSession);
 unsubscribeInventory=inventoryStore.listen((counts,peaks)=>{
  if(gen!==generation)return;
  inventoryCounts=counts;inventoryPeaks=peaks;inventoryLoadError=false;render();
 },()=>{
  if(gen!==generation)return;
  inventoryCounts=null;inventoryLoadError=true;render();
 });
 specialWatchStore=createSpecialWatchStore(cloud,repairSession);
 unsubscribeSpecialWatch=specialWatchStore.listen(rows=>{
  if(gen!==generation)return;
  specialWatchRows=rows;specialWatchState='ready';render();
 },()=>{
  if(gen!==generation)return;
  specialWatchRows=[];specialWatchState='error';render();
 });
 unsubscribeRepairs=createEquipmentRepairStore(cloud,repairSession).listen(rows=>{if(gen!==generation)return;repairHistoryData=rows;repairHistoryState='ready';render();},()=>{if(gen!==generation)return;repairHistoryData=[];repairHistoryState='error';render();});
 unsubscribeAlarms=cloud.onSnapshot(cloud.collection(cloud.db,'AbnormalAlarm'),snap=>{if(gen!==generation)return;alarmData=snap.docs.map(d=>({...d.data(),id:d.id})).filter(d=>[1,2,3].includes(d.section));alarmState='ready';render()},error=>{if(gen!==generation)return;alarmData=[];alarmState='error';render();console.warn('Alarm data unavailable:',error.code)});
 unsubscribeConstruction=cloud.onSnapshot(cloud.collection(cloud.db,'ConstructionProjects'),snap=>{if(gen!==generation)return;constructionData=snap.docs.map(d=>({...d.data(),id:d.id})).filter(d=>d.type==='construction');constructionState='ready';render();void updateReportTable()},error=>{if(gen!==generation)return;constructionData=[];constructionState='error';render();void updateReportTable();console.warn('Construction data unavailable:',error.code)});
 void backfillEventPrimary({cloud,user,role,duty:memberDuty,displayName,username},toast).catch(error=>toast('ปรับประเภทเหตุการณ์เดิมไม่สำเร็จ: '+error.message));
 unsubscribe=cloud.onSnapshot(cloud.collection(cloud.db,'equipment'),snap=>{if(gen!==generation)return;data=snap.docs.map(d=>decodeSeverityRecord({...d.data(),id:d.id})).filter(record=>!record.repairArchiveId);cloudReady=true;$('#mode').textContent='Firebase · เชื่อมต่อแล้ว';$('#notice').hidden=true;$('#notice').textContent='';render()},err=>{if(gen!==generation)return;cloudReady=false;data=[];render();$('#notice').hidden=false;$('#notice').textContent='โหลดข้อมูลไม่สำเร็จ กรุณาตรวจการเชื่อมต่อและสิทธิ์';toast(err.code==='permission-denied'?'ยังไม่ได้รับสิทธิ์อ่านฐานข้อมูล':err.message)});
}
$('#login').onsubmit=async e=>{
 e.preventDefault();if(!cloud||busy)return;busy=true;$('#login-submit').disabled=true;
 try{
  const name=$('#username').value.trim().toLowerCase(),password=$('#password').value;
  const result=await cloud.signInWithEmailAndPassword(cloud.auth,loginEmail(name),await credential(name,password));
  const profile=await cloud.getDoc(cloud.doc(cloud.db,'DatabaseLogin',result.user.uid));
  if(!profile.exists()||!['admin','editor','viewer'].includes(profile.data().role)||profile.data().username!==name)throw Error('บัญชีนี้ยังไม่ได้รับสิทธิ์ใช้งาน');
  resetSession();await loginGuard.acquire(cloud,result.user,profile.data().role==='admin'&&profile.data().duty==='king admin');loginStartedAt=Date.now();user=result.user;role=profile.data().role;memberDuty=profile.data().duty||'';username=name;displayName=profile.data().displayName||name;$('#password').value='';$('#login-status').textContent='';try{await recordLogin()}catch(historyError){console.warn('Login history unavailable')}showWorkspace();
 }catch(err){await cloud.signOut(cloud.auth);$('#login-status').textContent=err.code?.startsWith('auth/')?'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง หรือยังไม่เปิดใช้งานบัญชี':err.message}
 finally{busy=false;$('#login-submit').disabled=false}
};
async function logoutSession(expired=false){
 const idleMinutes=memberDuty==='super admin'?45:15;
 const stopping=Promise.all([presence.stop(),loginGuard.release()]);resetSession();$('#password').value='';
 if(expired)$('#login-status').textContent='ออกจากระบบเนื่องจากไม่มีการใช้งาน '+idleMinutes+' นาที กรุณาเข้าสู่ระบบใหม่';
 await Promise.race([stopping,new Promise(resolve=>setTimeout(resolve,5000))]);
 try{await cloud.signOut(cloud.auth)}catch(err){toast(err.message)}
}
const loginGuard=createLoginGuard({onLost:async message=>{await logoutSession();$('#login-status').textContent=message}});
const peakDashboardBridge=createPeakDashboardBridge({origin:location.origin,getSession:()=>({cloud,user,generation}),onActivity:()=>{idleSession.check();idleSession.activity();}});
const planBridge=createPlanBridge({origin:location.origin,getSession:()=>({cloud,user,generation,role,duty:memberDuty}),onActivity:()=>{idleSession.check();idleSession.activity();}});
const voltageBridge=createVoltageBridge({origin:location.origin,getSession:()=>({cloud,user,generation,role,duty:memberDuty}),onActivity:()=>{idleSession.check();idleSession.activity();}});
window.addEventListener('message',voltageBridge.handle);
window.addEventListener('pagehide',voltageBridge.invalidate);
window.addEventListener('message',planBridge.handle);
window.addEventListener('pagehide',planBridge.invalidate);
window.addEventListener('message',peakDashboardBridge.handle);
window.addEventListener('pagehide',peakDashboardBridge.invalidate);
const idleSession=createIdleSession({timeout:()=>memberDuty==='super admin'?45*60*1000:15*60*1000,isExempt:()=>role==='admin'&&memberDuty==='king admin',onExpire:()=>{void logoutSession(true)}});
for(const event of ['pointerdown','pointermove','keydown','input','scroll','touchstart'])document.addEventListener(event,e=>{if(e.isTrusted)idleSession.activity()},{capture:true,passive:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)idleSession.check()});
window.addEventListener('focus',()=>idleSession.check());
$('#logout').onclick=()=>{if(!busy)void logoutSession()};
async function init(){
 const base='https://www.gstatic.com/firebasejs/13.0.0/';
 try{const [app,auth,fs]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
 const instance=app.initializeApp(window.GRID_FIREBASE_CONFIG),a=auth.getAuth(instance);cloud={...auth,...fs,db:fs.getFirestore(instance),auth:a};watchPublicLogins();
 await auth.setPersistence(a,auth.inMemoryPersistence);await auth.signOut(a);
 // Retire the old offline database cache; records now come exclusively from Firebase.
 localStorage.removeItem('grid-care-v1');localStorage.removeItem('grid-care-mode');localStorage.removeItem('grid-care-config');
 $('#login-submit').disabled=false;$('#login-status').textContent='';
 }catch(err){$('#login-status').textContent='เชื่อมต่อไม่ได้ กรุณาตรวจอินเทอร์เน็ตและรีโหลดหน้า';}
}
render();init();

// Export the complete loaded snapshot, independent of filters and pagination.
function reportHtml(records) {
 const levels={...criticalities,...legacyCriticalities};
 const rows=[...records].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(a.station||'').localeCompare(String(b.station||''),'th'));
 return `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>CROD GRID CARE - รายการเหตุการณ์ทั้งหมด</title><style>
 @page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font-family:Tahoma,"Noto Sans Thai",sans-serif;color:#173540;margin:24px;font-size:11pt;line-height:1.6}h1{font-size:19pt;margin:0;color:#087f83}p{margin:4px 0 18px;color:#536b75}.toolbar{display:flex;align-items:center;gap:18px;padding:16px;background:#edf7f7;margin-bottom:24px}button{background:#087f83;color:white;border:0;border-radius:8px;padding:12px 20px;font:inherit;cursor:pointer}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #afc6ca;padding:9px 10px;text-align:left;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap}th{background:#e3f1f1;font-weight:bold}tbody tr:nth-child(even){background:#f5f9fa}thead{display:table-header-group}tr{break-inside:avoid}col:nth-child(1){width:14%}col:nth-child(2){width:15%}col:nth-child(3){width:25%}col:nth-child(4){width:30%}col:nth-child(5){width:16%}@media print{body{margin:0;font-size:10pt}.toolbar{display:none}th,td{padding:7px 8px}h1{font-size:17pt}}
 </style></head><body><div class="toolbar"><button id="print-report">พิมพ์ / บันทึกเป็น PDF</button><span>เลือกปลายทาง “บันทึกเป็น PDF” และกระดาษ A4 แนวนอน</span></div><h1>CROD GRID CARE</h1><p>รายการเหตุการณ์ทั้งหมด · ${rows.length} รายการ · ออกรายงาน ${esc(dateText(new Date().toISOString()))}</p><table><colgroup><col><col><col><col><col></colgroup><thead><tr><th>วันที่เกิดเหตุการณ์ (พ.ศ.)</th><th>สถานีไฟฟ้าแรงสูง</th><th>ชนิดของอุปกรณ์ที่ชำรุด</th><th>สาเหตุ ที่ ปลด</th><th>ระดับความสำคัญของอุปกรณ์นี้ต่อระบบไฟฟ้า</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(dateLabel(r))}</td><td>${esc(r.station||'—')}</td><td>${esc(r.category||'—')}</td><td>${esc(r.cause||'—')}${recordSaveStampHtml(r.saveStamp,esc)}</td><td>${esc(levels[r.criticality]||'ยังไม่ประเมิน')}</td></tr>`).join('')}</tbody></table></body></html>`;
}
$('#export-pdf').onclick=()=>{
 if(!cloudReady||!data.length){toast('ยังไม่มีข้อมูลสำหรับส่งออก');return}
 const preview=document.createElement('dialog');
 preview.style.cssText='width:96vw;max-width:1400px;height:92vh;padding:16px';
 const close=document.createElement('button');close.textContent='ปิดรายงาน';close.style.cssText='display:block;margin:0 0 10px auto';
 close.onclick=()=>preview.close();
 const frame=document.createElement('iframe');frame.title='รายงานทุกเหตุการณ์สำหรับ PDF';frame.style.cssText='width:100%;height:calc(100% - 52px);border:0';
 frame.onload=()=>{frame.contentDocument.getElementById('print-report').onclick=()=>{frame.contentWindow.focus();frame.contentWindow.print()}};
 frame.srcdoc=reportHtml(data);preview.append(close,frame);document.body.append(preview);
 preview.addEventListener('close',()=>preview.remove(),{once:true});preview.showModal();
};



$('#dashboard').addEventListener('click',e=>{
 if(e.target.closest('[data-upload-highlight]')){chooseHighlightAttachment();return;}
 const voltage=e.target.closest('.newyear-voltage-link');
 if(voltage&&user){e.preventDefault();const page=window.open(voltage.href,'_blank');if(page){voltageBridge.register(page);page.focus();}return;}
 const plan=e.target.closest('.newyear-plan-link');
 if(plan&&user){e.preventDefault();const page=window.open(plan.href,'_blank');if(page){planBridge.register(page);page.focus();}return;}
 const dailyPeak=e.target.closest('.daily-peaks-link');
 if(dailyPeak&&user){
  e.preventDefault();
  const url=new URL(dailyPeak.href);url.searchParams.set('dashboard','1');
  const page=window.open(url.href,'_blank');
  if(page){peakDashboardBridge.register(page);page.focus();}
  else toast('กรุณาอนุญาตให้เปิดแท็บใหม่เพื่อดูข้อมูลพีครายวัน');
  return;
 }
 const heart=e.target.closest('[data-highlight-heart]');
 if(heart){void highlightHearts.toggle(heart.dataset.highlightHeart);return;}
 const peak=e.target.closest('[data-inventory-peak]');
 if(peak){
  if(inventoryStore&&inventoryCounts!==null&&canEditInventory(repairSession())){
   const store=inventoryStore,gen=generation;
   openPeakEditor(document,peak.dataset.inventoryPeak,inventoryPeaks,async(id,expected,values)=>{
    if(gen!==generation)throw Error('บัญชีเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
    await store.savePeak(id,expected,values);
    if(gen===generation)toast('บันทึกสถิติโหลดไฟฟ้าแล้ว');
   });
  }
  return;
 }
 const cell=e.target.closest('[data-inventory-cell]');
 if(cell){
  if(inventoryStore&&inventoryCounts!==null&&canEditInventory(repairSession())){
   const store=inventoryStore,gen=generation;
   openInventoryEditor(document,cell.dataset.inventoryCell,inventoryCounts,async(id,expected,count)=>{
    if(gen!==generation)throw Error('บัญชีเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
    await store.save(id,expected,count);
    if(gen===generation)toast('บันทึกจำนวนอุปกรณ์แล้ว');
   });
  }
  return;
 }
 const special=e.target.closest('[data-special-watch]');
 if(special){
  const store=specialWatchStore;
  if(store)openSpecialWatch(document,special.dataset.faultType,store,{
   onAdded(row){
    if(specialWatchStore!==store||specialWatchRows.some(item=>item.id===row.id))return;
    specialWatchRows=[...specialWatchRows,row];
    render();
   },
   onRemoved(id){
    if(specialWatchStore!==store||!specialWatchRows.some(row=>row.id===id))return;
    specialWatchRows=specialWatchRows.filter(row=>row.id!==id);
    render();
   }
  });
  else toast('กรุณาเข้าสู่ระบบเพื่อดูรายการอุปกรณ์เฝ้าระวังพิเศษ');
  return;
 }
 if(e.target.closest('[data-repair-history]')){if(!user){toast('กรุณาเข้าสู่ระบบเพื่อดูประวัติอุปกรณ์');return;}openRepairHistory(document,createEquipmentRepairStore(cloud,repairSession),repairSession);return;}
 const highlighted=e.target.closest('[data-highlight-record]');
 if(highlighted){
  if(!cloudReady)return;
  const key=highlighted.dataset.highlightRecord;
  const kind=key.startsWith('alarm:')?'alarm':key.startsWith('construction:')?'construction':'equipment';
  const id=kind==='alarm'?key.slice(6):kind==='construction'?key.slice(13):key;
  const record=(kind==='alarm'?alarmData:kind==='construction'?constructionData:data).find(r=>r.id===id);
  if(!record){toast('ไม่พบรายการ กรุณาโหลด Dashboard ใหม่');return;}
  if(kind==='equipment'){edit(record);return;}
  const token=crypto.randomUUID(),storageKey='grid-highlight-detail:'+token;
  try{sessionStorage.setItem(storageKey,JSON.stringify({kind,record:kind==='equipment'?{...record,equipment:mergedEquipment(record)}:record}));}
  catch{toast('เปิดรายละเอียดไม่ได้ กรุณาตรวจพื้นที่จัดเก็บของเบราว์เซอร์');return;}
  const url=new URL('./highlight-detail.html',location.href);url.hash=token;
  const page=window.open(url.href,'_blank');
  if(!page){sessionStorage.removeItem(storageKey);toast('กรุณาอนุญาตให้เปิดแท็บใหม่เพื่อดูรายละเอียด');return;}
  page.opener=null;page.focus();setTimeout(()=>sessionStorage.removeItem(storageKey),60000);return;
 }

 if(e.target.closest('[data-construction-summary]')){showAllConstruction();return;}
 const button=e.target.closest('[data-fault-type]');if(!button||!cloudReady)return;
 const type=button.dataset.faultType;
 const alarm=button.dataset.summaryKind==='alarm';
 const assessment=button.dataset.summaryKind==='assessment';
 const construction=button.dataset.summaryKind==='construction';
 const constraint=button.dataset.summaryKind==='constraint';
 const rows=(constraint?constraintRecordsForType(data,type):construction?constructionRecordsForType(data,constructionData,type):assessment?assessmentRecordsForType(data,type):alarm?alarmRecordsForType([...data,...storedAlarmRecords(alarmData)],type):faultRecordsForType(data,type)).sort(compareEventDates).map(r=>({
  editId:canEdit()?((r.id.startsWith('alarm:')||r.id.startsWith('construction:'))?r.id:'equipment:'+r.id):'',
  date:dateLabel(r),station:r.station,category:r.category,equipment:mergedEquipment(r),cause:r.cause,saveStamp:r.saveStamp,
  criticality:capacitorSeverityLabel(r)||({...criticalities,...legacyCriticalities})[r.criticality]||'ยังไม่ประเมิน'
 }));
 const page=window.open('','_blank');
 if(!page){toast('กรุณาอนุญาตให้เปิดหน้าต่างใหม่เพื่อดูตาราง');return;}
 page.opener=null;page.document.write(faultTablePage(type,rows,alarm,assessment,construction,canEdit(),constraint));page.document.close();
 page.document.querySelectorAll('[data-edit-alarm]').forEach(button=>button.addEventListener('click',()=>{
  if(!canEdit()){toast('กรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์แก้ไข');return;}
  const key=button.dataset.editAlarm;
  if(key.startsWith('construction:')){const project=constructionData.find(r=>r.id===key.slice(13));if(!project){toast('ไม่พบรายการ กรุณาเปิดตารางใหม่');return;}window.openConstructionDraft(project,page);return;}
  const stored=key.startsWith('alarm:');
  const id=key.slice(stored?6:10);
  const record=(stored?alarmData:data).find(r=>r.id===id);
  if(!record){toast('ไม่พบรายการ กรุณาเปิดตารางใหม่');return;}
  window.focus();
  if(stored){
   try{
    if(!page.document.querySelector('[data-alarm-editor-assets]')){
     const style=page.document.createElement('link');style.rel='stylesheet';style.href=new URL('./styles.css?v=20261130-repair-aligned',location.href).href;style.dataset.alarmEditorAssets='true';page.document.head.append(style);
     for(const file of ['date-pickers.js?v=20261130-audit','time-pickers.js?v=20261130-audit']){const script=page.document.createElement('script');script.src=new URL(file,location.href).href;page.document.head.append(script)}
    }
    window.openAbnormalDraft(record,page.document);page.focus();
   }catch(error){console.error('Cannot open alarm editor',error);page.alert('เปิดข้อมูลไม่สำเร็จ: '+error.message)}
  }else{edit(record);page.close();}
 }));
 page.document.getElementById('add-table-record')?.addEventListener('click',()=>{
  if(!canEdit()){page.alert('กรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์เพิ่มข้อมูล');return;}
  try {
   const result=openRecordEditorTab({dialog:document.querySelector('#editor'),prepare:()=>edit(null,false),enhance:installThaiDateTime,onActivity:()=>idleSession.activity(),title:'แจ้ง เพิ่ม อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน',openWindow:()=>page});
   if(result==='blocked')page.alert('เปิดฟอร์มไม่สำเร็จ กรุณาลองอีกครั้ง');
  }catch(error){console.error('Cannot open equipment form',error);page.alert('เปิดฟอร์มไม่สำเร็จ: '+error.message);}
 });
 page.document.getElementById('add-table-alarm')?.addEventListener('click',()=>openAbnormalReport(page));
 page.document.getElementById('close-table-page').addEventListener('click',()=>page.close());
});

document.querySelector('#recent-updates').addEventListener('click',event=>{
 const link=event.target.closest('[data-recent-record]');if(!link||!cloudReady)return;
 const key=link.dataset.recentRecord,stored=key.startsWith('alarm:');
 const record=(stored?alarmData:data).find(r=>r.id===(stored?key.slice(6):key));
 if(!record){toast('ไม่พบรายการ กรุณาโหลดหน้าใหม่');return;}
 if(busy){toast('กำลังบันทึกข้อมูล กรุณารอสักครู่');return;}
 if(stored){
  const tab=window.open('','_blank');if(!tab){toast('กรุณาอนุญาตให้เปิดแท็บใหม่');return;}
  tab.document.write('<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>แก้ไข Abnormal Alarm</title><link rel="stylesheet" href="'+new URL('./styles.css?v=20261130-repair-aligned',location.href).href+'"><style>dialog[open]{width:100%;max-width:1400px;max-height:96vh}</style></head><body></body></html>');tab.document.close();tab.opener=null;
  installThaiDateTime(tab);window.openAbnormalDraft(record,tab.document);
  for(const file of ['date-pickers.js?v=20261130-audit','time-pickers.js?v=20261130-audit']){const script=tab.document.createElement('script');script.src=new URL(file,location.href).href;tab.document.body.append(script);}
  tab.document.querySelector('dialog')?.addEventListener('close',()=>tab.close(),{once:true});tab.focus();return;
 }
 try{
  const result=openRecordEditorTab({dialog:document.querySelector('#editor'),prepare:()=>edit(record,false),enhance:installThaiDateTime,onActivity:()=>idleSession.activity(),title:'แก้ไขข้อมูล #'+record.code});
  if(result==='blocked')toast('กรุณาอนุญาตให้เปิดแท็บใหม่');
  if(result==='existing')toast('กรุณาปิดหน้าแก้ไขเดิมก่อนเปิดรายการอื่น');
 }catch(error){toast('เปิดหน้าแก้ไขไม่สำเร็จ: '+error.message);}
});


