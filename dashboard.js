import {thaiMonths, shortMonths} from './thai-datetime.js?v=attachments-2';
import {recordSaveStampHtml} from './utils.js?v=20261201-blue-stamp';
import {recordHistoryHtml,historyNote} from './record-history.js?v=20261115-no-work-status';
import {editIconHtml,editIconStyles} from './edit-icons.js?v=20261115-dashboard-actions';
import {inventoryRows,inventoryVoltages,transformerRow,transformerVoltages,inventoryCellId,inventoryPeaks} from './equipment-inventory.js?v=20261214-edit-peaks';
export function inventoryTableHtml({counts={},peaks={},editable=false,loadError=false}={}){
 const peakHtml=id=>{
  const {label}=inventoryPeaks[id];
  const {mw,date,time}=peaks[id]??inventoryPeaks[id];
  const amount=`${mw.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})} <small>MW</small>`;
  const reading=editable?`<button class="inventory-count-edit" type="button" data-inventory-peak="${id}" aria-label="แก้ไข${label}">${amount}</button>`:amount;
  const day=new Intl.DateTimeFormat('th-TH',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(date));
  return `<h4>${label}</h4><strong>${reading}</strong><p>${day} · ${time.replace(':','.')} น.</p>`;
 };
 const rowHtml=([row,label,defaults],voltages)=>{
  const values=defaults.map((value,index)=>counts[inventoryCellId(row,voltages[index])]??value);
  const max=Math.max(...values);
  const cells=values.map((value,index)=>{
   const voltage=voltages[index];
   const content=editable
    ?`<button type="button" class="inventory-count-edit" data-inventory-cell="${inventoryCellId(row,voltage)}" aria-label="แก้ไขจำนวน ${label} ${voltage} kV ปัจจุบัน ${value}">${value}</button>`
    :value;
   return `<td${value===max?' class="inventory-max"':''}>${content}</td>`;
  }).join('');
  return `<tr><th scope="row">${label}</th>${cells}</tr>`;
 };
 return `<div class="inventory-table-wrap"><table class="inventory-voltage-table"><thead><tr><th scope="col">อุปกรณ์</th>${inventoryVoltages.map(v=>`<th scope="col">${v}</th>`).join('')}</tr></thead><tbody>${inventoryRows.map(row=>rowHtml(row,inventoryVoltages)).join('')}</tbody><tbody class="inventory-transformers"><tr><td></td>${transformerVoltages.map(value=>`<th scope="col">${value}</th>`).join('')}<td rowspan="2"></td></tr>${rowHtml(transformerRow,transformerVoltages)}</tbody></table></div>${loadError?'<p>โหลดจำนวนอุปกรณ์ล่าสุดไม่สำเร็จ</p>':''}<div class="inventory-peaks"><section><svg class="peak-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4v16h16M7 15l4-5 4 3 5-7M16 6h4v4"/></svg>${peakHtml('peak-2569')}</section><section><svg class="peak-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8v6a4 4 0 0 1-8 0V3ZM8 5H5v2a4 4 0 0 0 4 4M16 5h3v2a4 4 0 0 1-4 4M12 13v5M8 21h8M9 18h6v3"/></svg>${peakHtml('peak-all-time')}</section></div>`;
}
export const systemStatuses={normal:'ปกติ',monitoring:'เฝ้าระวัง',degraded:'มีข้อจำกัด',critical:'วิกฤต'};
export function bangkokDay(now=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)}
export function repairDue(record){if(record.repairPlan?.expectedDateUnknown)return '';const value=record.repairPlan?.expectedDate;return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value?value:''}
export function dashboardSummary(records,now=new Date()){
 const open=records,today=bangkokDay(now);
 return {open:open.length,high:open.filter(r=>r.criticality==='high').length,unassessed:open.filter(r=>!['extreme','severe','moderate','minor'].includes(r.criticality)).length,overdue:open.filter(r=>repairDue(r)&&repairDue(r)<today),undated:open.filter(r=>!repairDue(r)),today};
}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mainTypes=['หม้อแปลงไฟฟ้า','สายส่งไฟฟ้า','Breaker และ DS','อุปกรณ์เฝ้าระวังพิเศษ','คาปาซิเตอร์แบงค์','รีเลย์ระบบป้องกัน','โรงไฟฟ้า ใน อปก.'];
const colors=['#ef6474','#f4a640','#38c99a','#57a7f5','#a68bf2','#e789c4','#51cbd0','#a6ce60','#f5c65b','#7f9ff6','#dc9371','#84bac5'];
const mainType=r=>{const type=String(r.eventSecondary||r.category||'').split(' · ')[0];return ['Breaker และ DS','Breaker'].includes(type)?'เซอร์กิตเบรกเกอร์':type;};
const faultMainType=r=>['เซอร์กิตเบรกเกอร์','Disconnecting SW'].includes(mainType(r))?'Breaker และ DS':mainType(r);
export const equipmentEventTypes=['อุปกรณ์ขัดข้อง','งานบำรุงรักษาเกินกำหนด','ข้อจำกัด ระบบส่ง','งาน Switching Order'];
export function sixPanelSummary(records){
 const open=records;
 const faults=open.filter(r=>r.eventPrimary?r.eventPrimary==='อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน':equipmentEventTypes.includes(r.eventType));
 const alarms=open.filter(r=>r.eventPrimary?r.eventPrimary==='Abnormal Alarm'&&r.eventType!=='Winding Temp Alarm':r.eventType==='Abnormal Alarm');
 const construction=open.filter(r=>r.eventPrimary?r.eventPrimary==='งานก่อสร้าง':r.eventType==='โครงการก่อสร้าง');
 const count=(list,type)=>list.filter(r=>mainType(r)===type).length;
 return {open,faults,alarms,construction,count};
}
export function faultRecordsForType(records,type){
 if(type==='__all__')return sixPanelSummary(records).faults;
 return sixPanelSummary(records).faults.filter(r=>['อุปกรณ์ อื่นๆๆ','ยังไม่ระบุ / อื่น ๆ'].includes(type)?!mainTypes.includes(faultMainType(r)):faultMainType(r)===type);
}
export const constraintTypes=['ปลด เพื่อลดความเสี่ยง','ปลด ลด Fault Level','ปลด เพื่อ ควบคุมระบบ'];
export function constraintRecordsForType(records,type){
 const primary=type==='ปลด Fault Level'?constraintTypes[1]:type;
 if(!constraintTypes.includes(primary))return [];
 return records.filter(record=>record.eventPrimary===primary||(primary===constraintTypes[1]&&record.eventPrimary==='ปลด Fault Level'));
}
export function constructionRecordsForType(records,projects,type){
 const types={'สถานีไฟฟ้า':'สถานีไฟฟ้า','สายส่งไฟฟ้า':'สายส่งไฟฟ้า','หม้อแปลงไฟฟ้า':'หม้อแปลงไฟฟ้า','เบรคเกอร์':'เซอร์กิตเบรกเกอร์','คาปาซิเตอร์':'คาปาซิเตอร์แบงค์'};
 const mapped=projects.filter(p=>p.data).map(p=>{const d=p.data;const m=String(d.startDate||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);return {id:'construction:'+p.id,saveStamp:p.data.saveStamp,category:types[d.category]||d.category||'',date:m?`${Number(m[3])-543}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:'',station:d.stationMode==='line'?[d.stationFrom,d.stationTo].filter(Boolean).join(' – '):d.station,equipment:[d.title,d.equipmentDescription].filter(Boolean).join(' · '),cause:d.scope};});
 return [...sixPanelSummary(records).construction,...mapped].filter(r=>type==='อื่น ๆ / ยังไม่ระบุ'?!Object.values(types).includes(mainType(r)):mainType(r)===types[type]);
}
export function assessmentRecordsForType(records,type){
 const open=records;
 const levels={'รุนแรงมาก':'extreme','รุนแรง':'severe','ปานกลาง':'moderate','เล็กน้อย':'minor'};
 if(levels[type])return open.filter(r=>r.criticality===levels[type]);
 if(type==='ยังไม่ประเมิน')return open.filter(r=>!['extreme','severe','moderate','minor'].includes(r.criticality));
 if(type==='มีรายละเอียดผลต่อระบบ')return open.filter(r=>String(r.criticalityAssessment?.effect||'').trim());
 if(type==='ยังไม่ระบุผลต่อระบบ')return open.filter(r=>!String(r.criticalityAssessment?.effect||'').trim());
 return [];
}
export function storedAlarmRecords(documents){
 const iso=value=>{const m=String(value||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);return m?`${Number(m[3])-543}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:''};
 const types={'หม้อแปลง':'หม้อแปลงไฟฟ้า','เบรคเกอร์':'เซอร์กิตเบรกเกอร์','รีเลย์':'รีเลย์ระบบป้องกัน','อุปกรณ์ สฟ.':'อุปกรณ์ภายใน สฟ.'};
 return documents.filter(x=>[1,2,3].includes(x.section)&&x.data).map(x=>{
  const d=x.data,bess=x.section===2,winding=x.section===3;
  const pb=Array.isArray(d['bess-1-pb'])?d['bess-1-pb'].map(v=>'PB.'+v).join(', '):'';
  return {id:'alarm:'+x.id,saveStamp:d.saveStamp,criticality:d.criticality||'',severityLevel:d.severityLevel||'',highlight:d.highlight===true,updatedAt:x.updatedAt,createdAt:x.createdAt,updatedByName:x.updatedByName,updatedByUsername:x.updatedByUsername,date:iso(bess?d['bess-1-date']:winding?d.windingDate:d.receivedDate),
   eventType:winding||d.alarmGroup==='Winding Temp'?'Winding Temp Alarm':'Abnormal Alarm',
   category:bess?'BESS ทริป':types[d.alarmGroup]||d.alarmGroup||'',
   station:bess?d.bessStation||d.station||'':winding?d.windingStation:d.station||'',
   equipment:bess?['BESS',pb,d['bess-1-alarm']].filter(Boolean).join(' · '):winding?[d.windingTransformer,d.windingAnnunciator].filter(Boolean).join(' · '):[d.equipment,d.alarmText].filter(Boolean).join(' · '),
   cause:bess?[d['bess-1-cause'],d['bess-1-causeDetails']].filter(Boolean).join(' · '):winding?d.windingCause:d.symptoms,
   };
 });
}
export function alarmRecordsForType(records,type){
 const {open,alarms}=sixPanelSummary(records);
 if(type==='__all__')return open.filter(r=>r.eventType==='Abnormal Alarm'||r.eventType==='Winding Temp Alarm');
 if(type==='Winding Temp')return open.filter(r=>r.eventType==='Winding Temp Alarm');
 const types={'BESS ทริป':'BESS ทริป','หม้อแปลง':'หม้อแปลงไฟฟ้า','เบรคเกอร์':'เซอร์กิตเบรกเกอร์','ระบบสื่อสาร':'ระบบสื่อสาร','รีเลย์':'รีเลย์ระบบป้องกัน','อุปกรณ์สฟ.':'อุปกรณ์ภายใน สฟ.'};
 if(type==='Fire Alarm')return alarms.filter(r=>mainType(r)==='Fire Alarm');
 if(type==='อื่น ๆ / ยังไม่ระบุ')return alarms.filter(r=>!Object.values(types).includes(mainType(r)));
 return types[type]?alarms.filter(r=>mainType(r)===types[type]):[];
}
export function faultTablePage(type,rows,alarm=false,assessment=false,construction=false,canCreate=false,constraint=false){
 const editable=rows.some(r=>r.editId);
 const levelTable=assessment&&['รุนแรงมาก','รุนแรง','ปานกลาง','เล็กน้อย','ยังไม่ประเมิน'].includes(type);
 const title=constraint?'ข้อจำกัด อปก. · '+type:type==='__all__'?(alarm?'Abnormal Alarm ทั้งหมด':'อุปกรณ์ชำรุด/ไม่พร้อมใช้งานทั้งหมด'):construction?'งานก่อสร้าง เกี่ยวกับ '+type:levelTable?'ระดับความสำคัญอุปกรณ์ เท่ากับ '+type:!alarm&&!assessment?'อุปกรณ์ที่ชำรุด คือ '+type:type;
 return `<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} — CROD GRID CARE</title><style>@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&display=swap');body{font-family:'Noto Sans Thai',Tahoma,sans-serif;background:#f3f7fa;color:#193c50;margin:0;padding:28px}h1{font-size:24px}.table-page-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.page-heading{display:flex;align-items:center;justify-content:space-between;gap:20px}.close-page{display:inline-flex;align-items:center;justify-content:center;width:max-content;min-width:max-content;white-space:nowrap;overflow-wrap:normal;word-break:normal;flex-shrink:0;padding:12px 20px;border:1px solid #087f83;border-radius:10px;background:#087f83;color:white;font:inherit;font-weight:bold;cursor:pointer}.close-page:hover{background:#e1f2ff;color:#193c50}.close-page:focus-visible{outline:3px solid #38bdf8;outline-offset:3px}p{color:#587283}.wrap{overflow:auto;background:white;border-radius:14px;border:1px solid #dce6eb}table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:15px;text-align:left;border-bottom:1px solid #e5edf2;vertical-align:top}th{background:#eaf4f7}td{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#087f83}${editIconStyles}${alarm?'body .wrap th,body .wrap td{padding:9px 14px;vertical-align:middle;line-height:1.5}body .wrap td:last-child{width:84px;white-space:nowrap}body .wrap td .edit-text-action,body .wrap td .edit-action-button{min-height:34px;padding:5px 10px!important}body .wrap td:nth-child(2){min-width:72px}':''}</style><div class="page-heading"><h1>${esc(title)}</h1><div class="table-page-actions"><button type="button" class="close-page" id="${alarm?'add-table-alarm':'add-table-record'}" ${canCreate?'':'disabled title="เข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์เพิ่มข้อมูล"'}>${alarm?'+ Abnormal Alarm':'+ อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน'}</button><button type="button" class="close-page" id="close-table-page" aria-label="ปิดหน้าตาราง" style="background:#087f83;color:#fff;border-color:#087f83;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap">ปิด <span aria-hidden="true">×</span></button></div></div><p>${constraint?'ข้อจำกัด อปก.':construction?'รายการงานก่อสร้าง':assessment?'รายการเหตุการณ์ทั้งหมด':alarm?'Abnormal Alarm ทั้งหมด':'อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน'} · ${rows.length} รายการ · ข้อมูล ณ เวลาที่เปิดหน้านี้</p><div class="wrap"><table><thead><tr><th>วันที่</th><th>สถานีไฟฟ้า</th><th>อุปกรณ์ที่ชำรุด</th><th>สาเหตุ</th>${levelTable?'':'<th>ระดับความสำคัญ</th>'}${editable?'<th aria-label="การจัดการรายการ"></th>':''}</tr></thead><tbody>${rows.map(r=>`<tr>${[r.date,r.station,r.equipment,r.cause,...(levelTable?[]:[r.criticality])].map((v,index)=>`<td${index===0?' class="thai-date-display" style="white-space:nowrap"':''}>${esc(v||'—')}${index===3?recordSaveStampHtml(r.saveStamp,esc):''}</td>`).join('')}${editable?`<td>${r.editId?`<button type="button" class="edit-action-button" data-edit-alarm="${esc(r.editId)}" aria-label="แก้ไขรายการ" title="แก้ไขรายการ">${editIconHtml}</button>`:''}</td>`:''}</tr>`).join('')||'<tr><td colspan="5">ไม่มีรายการในหมวดนี้</td></tr>'}</tbody></table></div></html>`;
}

export function highlightedRecords(records,projects=[],alarmDocuments=[]){
 const projectRecords=projects.filter(p=>p.data).map(p=>({id:'construction:'+p.id,saveStamp:p.data.saveStamp,updatedByName:p.updatedByName,updatedByUsername:p.updatedByUsername,highlight:p.data.highlight===true,criticality:p.data.criticality||'',severityLevel:p.data.severityLevel||'',updatedAt:p.updatedAt,createdAt:p.createdAt,
  eventType:'โครงการก่อสร้าง',date:p.data.reportPeriod||p.data.startDate||'',station:p.data.stationMode==='line'?[p.data.stationFrom,p.data.stationTo].filter(Boolean).join(' – '):p.data.station||'',
  equipment:p.data.title||p.data.projectId||'',cause:p.data.scope||p.data.workDetails||''}));
 // Equipment rows can occur in both panels 1 and 4; show each source document once.
 const unique=new Map();
 for(const r of [...records,...storedAlarmRecords(alarmDocuments),...projectRecords]){
  if(r.highlight===true)unique.set(r.id,r);
 }
 const millis=value=>{const raw=value?.toMillis?.()??value?.toDate?.()??(typeof value?.seconds==='number'?value.seconds*1000:value);const n=typeof raw==='number'?raw:Date.parse(raw||'');return Number.isFinite(n)?n:0};
 const latest=r=>millis(r.updatedAt)||millis(r.createdAt)||millis(r.date);
 return [...unique.values()].sort((a,b)=>latest(b)-latest(a)||String(a.id).localeCompare(String(b.id))).slice(0,5);
}
export function highlightCriticalityIcon(record){
 const levels={extreme:['รุนแรงมาก','#ffc0c0'],severe:['รุนแรง','#ffd0a5'],moderate:['ปานกลาง','#ffed99'],minor:['เล็กน้อย','#bde5bc'],unassessed:['ยังไม่ประเมิน','#e3e9ee']};
 const legacy={high:'severe',medium:'moderate',low:'minor'};
 const source=record.severityLevel||record.criticality||'';
 const level=Object.hasOwn(levels,source)?source:legacy[source]||'unassessed';
 const [label,color]=levels[level],description='ความสำคัญต่อระบบ: '+label;
 return '<span class="highlight-criticality-icon" aria-label="'+description+'" title="'+description+'" data-criticality="'+level+'" style="--highlight-criticality-color:'+color+'">'+label+'</span>';
}

export function highlightEditorName(record,records=[]){
 const last=record.history?.at(-1);
 const valid=value=>typeof value==='string'&&value.trim()&&!/^\\d+$/.test(value.trim());
 for(const name of [last?.displayName,record.updatedByName])if(valid(name))return name.trim();
 const username=last?.by||record.updatedByUsername;
 if(username)for(const r of records)for(const h of r.history||[])if(h.by===username&&valid(h.displayName))return h.displayName.trim();
 return 'ไม่พบชื่อผู้แก้ไขล่าสุด';
}

const monthLabels = shortMonths.map(month => month.replaceAll('.', ''));
const thaiMonthLabels = new Map();
thaiMonths.forEach((month, index) => {
 const label = monthLabels[index];
 thaiMonthLabels.set(month, label);
 thaiMonthLabels.set(shortMonths[index], label);
 thaiMonthLabels.set(label, label);
});

function isoAttachmentDate(year, month, day) {
 const gregorianYear = year >= 2400 ? year - 543 : year;
 const date = new Date(Date.UTC(gregorianYear, month - 1, day));
 if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
 return day + ' ' + monthLabels[month - 1] + ' ' + (gregorianYear + 543);
}

export function weeklyAttachmentPeriod(name) {
 if (!name) return '21 ธค 2569 - 29 ธค 2569';
 const text = String(name);
 const dates = [];
 for (const [, day, month, year] of text.matchAll(/(\d{1,2})\s+([ก-๙.]+)\s+(?:พ\.ศ\.\s*)?(\d{4})/g)) {
  const label = thaiMonthLabels.get(month);
  if (label) dates.push(Number(day) + ' ' + label + ' ' + year);
  if (dates.length === 2) return dates.join(' - ');
 }
 dates.length = 0;
 for (const [, year, month, day] of text.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) {
  const label = isoAttachmentDate(Number(year), Number(month), Number(day));
  if (label) dates.push(label);
  if (dates.length === 2) return dates.join(' - ');
 }
 return '';
}

function weeklyAttachmentHtml({name, url, editable, busy, ready}) {
 const period = weeklyAttachmentPeriod(name);
 const label = period ? 'ระหว่าง ' + period : 'ไม่พบช่วงวันที่ในชื่อไฟล์';
 const href = url || 'assets/spp-weekly-2026-12-14.jpg';
 const uploadButton = editable ? '<button type="button" class="primary highlight-upload-button" data-upload-highlight ' +
  (busy || !ready ? 'disabled' : '') + '>' + (busy ? 'กำลังอัปโหลด…' : '+ Upload file') + '</button>' : '';
 return '<div class="highlight-attachment-row"><div class="highlight-spp-period">' +
  '<a class="highlight-attachment-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' +
  'เอกสารเหตุการณ์ SPP ใน อปก.</a> <span>' + esc(label) + '</span></div>' + uploadButton + '</div>';
}

export function highlightsHtml(records,projects=[],alarmDocuments=[],attachment={}){
 const rows=highlightedRecords(records,projects,alarmDocuments);
 const date=value=>{const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?new Intl.DateTimeFormat('th-TH-u-ca-buddhist',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(value+'T00:00:00+07:00')):value||''};
 return '<section class="dashboard-highlights" aria-label="เหตุการณ์ highlight"><header><h2>เหตุการณ์ highlight ล่าสุด</h2></header>'+
 weeklyAttachmentHtml(attachment)+
 (rows.length?'<ul>'+rows.map(r=>'<li><div class="highlight-record-link" data-highlight-record="'+esc(r.id)+'" aria-label="เปิดรายละเอียด '+esc([r.station,r.equipment].filter(Boolean).join(' · ')||'เหตุการณ์')+'"><img class="highlight-event-icon" src="assets/highlight-icon.svg?v=20261112" width="40" height="40" alt="" aria-hidden="true"><div class="highlight-content"><div class="highlight-meta"><span>'+esc(r.eventType||'เหตุการณ์')+'</span><span class="highlight-date-with-severity"><time>'+esc(date(r.date))+'</time>'+highlightCriticalityIcon(r)+'<span class="highlight-last-editor">ผู้แก้ไขล่าสุด: '+esc(highlightEditorName(r,records))+'</span></span></div><div class="highlight-title-row"><button type="button" class="highlight-title-button"><strong>'+esc([r.station,r.equipment].filter(Boolean).join(' · ')||'ยังไม่ระบุอุปกรณ์')+'</strong></button><span class="highlight-heart-wrap"><button type="button" class="highlight-heart" data-highlight-heart="'+esc(r.id)+'" aria-label="ส่งหัวใจ" aria-pressed="false" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg><span data-heart-count>0</span></button><span class="highlight-heart-tooltip" data-heart-names role="tooltip" hidden></span></span></div>'+(r.cause||r.saveStamp?'<p>'+esc(r.cause||'')+recordSaveStampHtml(r.saveStamp,esc)+'</p>':'')+'</div></div></li>').join('')+'</ul>':'')+'<div style="font-size:15px;font-weight:600;color:#087f83;margin:0 0 10px"><a class="highlight-attachment-link newyear-plan-link" href="./newyear-line-plan.html?v=20261229-highlight" target="_blank" style="display:inline;margin:0">ปลด สายส่งไฟฟ้า ลดแรงดันไฟฟ้า</a> <span style="color:#000">ของ อปก. ระหว่างวันที่ 27 ธค 2569 - 3 มค 2570</span></div></section>';
}


export function highlightDetailPage(kind,record){
 const value=v=>Array.isArray(v)?v.join(', '):typeof v==='boolean'?(v?'ใช่':'ไม่ใช่'):v==null||v===''?'—':String(v);
 const date=v=>{const m=String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?new Intl.DateTimeFormat('th-TH-u-ca-buddhist',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(v+'T00:00:00+07:00')):value(v)};
 const rows=(labels,data)=>Object.entries(labels).map(([key,label])=>[label,/(?:date|Date)$/.test(key)?date(data[key]):value(data[key])]);
 let title,sections=[];
 if(kind==='equipment'){
  title='รายละเอียดเหตุการณ์ #'+(record.code||record.id);
  const levels={extreme:'รุนแรงมาก',severe:'รุนแรง',moderate:'ปานกลาง',minor:'เล็กน้อย',high:'รุนแรง',medium:'ปานกลาง',low:'เล็กน้อย'};
  sections.push(['ข้อมูลเหตุการณ์',rows({code:'รหัสอุปกรณ์ชำรุด',date:'วันที่ได้รับแจ้ง',time:'เวลาที่ได้รับแจ้ง',station:'สถานีไฟฟ้า',stationFrom:'สถานีต้นทาง',stationTo:'สถานีปลายทาง',circuit:'วงจร',eventType:'ประเภทเหตุการณ์',category:'ชนิดอุปกรณ์',equipment:'อุปกรณ์ที่ชำรุด',cause:'สาเหตุ'},record).concat([['ระดับความสำคัญของอุปกรณ์นี้ต่อระบบไฟฟ้า · ผู้แก้ไขล่าสุด: '+(record.history?.at(-1)?.displayName||record.updatedByName||'ไม่พบชื่อผู้แก้ไข'),levels[record.criticality]||'ยังไม่ประเมิน'],['highlight',record.highlight===true?'เลือก':'ไม่เลือก']])]);
  sections.push(['ผลกระทบต่อระบบไฟฟ้า',rows({scope:'ขอบเขตผลกระทบ',replacement:'ระบบหรืออุปกรณ์ทดแทน',effect:'ผลต่อระบบ',measures:'มาตรการรองรับ'},record.criticalityAssessment||{})]);
  sections.push(['แผนงานซ่อมแซมแก้ไข',rows({approach:'แนวทางการแก้ไข',responsible:'หน่วยงานที่รับผิดชอบ',operatorName:'ผู้ดำเนินการ',operatorId:'รหัสพนักงาน',operatorMobile:'เบอร์มือถือ',schedule:'แผนดำเนินการ',expectedDate:'วันที่คาดว่าจะแก้ไขเสร็จ'},record.repairPlan||{}).concat(record.repairPlan?.expectedDateUnknown?[['กำหนดเสร็จ','ยังไม่ทราบ']]:[])]);
  (record.followups||[]).forEach((r,i)=>sections.push(['ติดตามข้อมูล ครั้งที่ '+(i+1),rows({date:'วันที่',time:'เวลา',informant:'ผู้ให้ข้อมูล',mobile:'เบอร์มือถือ',details:'รายละเอียด',follower:'ผู้ติดตามข้อมูล'},r)]));
  if(record.tracking)sections.push(['ข้อมูลติดตามเดิม',[['รายละเอียด',value(record.tracking)]]]);
  if(record.history?.length)sections.push(['ประวัติรายการ',record.history.slice().reverse().map(h=>[value(h.displayName||h.by),[h.at,historyNote(h.note)].filter(Boolean).join(' · ')])]);
 }else if(kind==='construction'){
  const data=record.data||{};title='รายละเอียดงานก่อสร้าง · '+(data.title||data.projectId||'');
  sections.push(['ข้อมูลโครงการ',rows({projectId:'Job No.',reportItem:'ลำดับในรายงาน',title:'สถานี / งานก่อสร้าง',category:'ประเภทงาน',voltage:'ระดับแรงดัน (kV)',station:'สถานีไฟฟ้า',stationFrom:'สถานีต้นทาง',stationTo:'สถานีปลายทาง',scope:'ขอบเขตงานและอุปกรณ์',workDetails:'รายละเอียดงาน',plannedEndDate:'กำหนดเสร็จ',scheduleBasis:'ที่มาของกำหนดเสร็จ',referenceNumber:'เลขที่เอกสาร',referenceDate:'วันที่เอกสาร',workStatus:'สถานะงาน',successorProject:'โครงการที่รับงานต่อ',remarks:'หมายเหตุ',actualProgress:'ผลงานรวม (%)',varianceDirection:'เทียบกับแผน',variancePercent:'ส่วนต่าง (%)',civilProgress:'โยธา (%)',electricalProgress:'ไฟฟ้า (%)',reportPeriod:'รอบรายงาน',source:'แหล่งข้อมูล',highlight:'highlight'},data)]);
 }else{
  const data=record.data||{};title='รายละเอียด '+({1:'Abnormal Alarm',2:'BESS ทริป',3:'Winding Temp Alarm'}[record.section]||'Alarm');
  const labels={highlight:'highlight',receivedDate:'วันที่ได้รับแจ้ง',receivedTime:'เวลาที่ได้รับแจ้ง',station:'สถานีไฟฟ้า',equipment:'ชื่อ / รหัสอุปกรณ์',alarmGroup:'กลุ่ม Alarm',alarmState:'สถานะ Alarm',alarmText:'ข้อความ Alarm',symptoms:'อาการและรายละเอียด',stationReporterName:'ผู้แจ้งประจำสถานี',reporterPhone:'เบอร์มือถือผู้แจ้ง',bessStation:'สถานีไฟฟ้า BESS',bessSourceText:'ข้อความต้นฉบับ',bessReporterName:'ผู้แจ้ง BESS',bessReporterPhone:'เบอร์มือถือผู้แจ้ง BESS',windingDate:'วันที่เกิด Alarm',windingTime:'เวลาที่เกิด Alarm',windingStation:'สถานีไฟฟ้า',windingTransformer:'หม้อแปลง',windingAnnunciator:'Annunciator Show',windingCause:'สาเหตุ / หมายเหตุ',windingReporterName:'ผู้แจ้ง',windingReporterPhone:'เบอร์มือถือผู้แจ้ง'};
  const eventLabels={date:'วันที่',time:'เวลา',pb:'PB ที่ทริป',alarm:'Alarm',cause:'สาเหตุ',causeDetails:'รายละเอียดสาเหตุ',weather:'สภาพอากาศ',breaker22Trip:'22 kV เบรกเกอร์ทริป',breaker22Status:'สถานะ 22 kV เบรกเกอร์',breaker22Codes:'เบรกเกอร์ที่ทริป',resetState:'สถานะ Reset Alarm',mw:'กำลังจริง (MW)',mvar:'กำลังรีแอคทีฟ (MVAr)',mva:'กำลังปรากฏ (MVA)',loadPercent:'โหลด (%)',kv:'แรงดัน (kV)',ot:'OT (°C)',wtHv:'Wt. HV (°C)',wtLv:'Wt. LV (°C)',at:'AT (°C)'};
  const groups=new Map([['ข้อมูลเหตุการณ์',[]]]);
  for(const [key,v] of Object.entries(data)){
   if(key==='saveStamp')continue;
   const m=key.match(/^(bess|winding)-(\d+)-(.+)$/),section=m?'เหตุการณ์ '+(m[1]==='bess'?'BESS':'Winding Temp')+' ครั้งที่ '+m[2]:'ข้อมูลเหตุการณ์';
   if(!groups.has(section))groups.set(section,[]);
   let shown=/(?:date|Date)$/.test(key)?date(v):value(v);
   if(m?.[3]==='pb'&&Array.isArray(v))shown=v.map(n=>'PB.'+n).join(', ')||'—';
   if(m?.[3]==='resetState')shown=v==='reset'?'Reset Alarm':v==='pending'?'รอ Reset Alarm':value(v);
   groups.get(section).push([m?eventLabels[m[3]]||m[3]:labels[key]||key,shown]);
  }
  sections=[...groups];
 }
 return '<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' — CROD GRID CARE</title><style>@import url("https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&display=swap");*{box-sizing:border-box}body{margin:0;padding:28px;background:#f3f7fa;color:#193c50;font-family:"Noto Sans Thai",Tahoma,sans-serif}header{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;margin-bottom:24px}h1{font-size:26px;margin:6px 0}small{color:#087f85;letter-spacing:2px}button{font:inherit;font-weight:700;background:#087f85;color:#fff;border:0;border-radius:10px;padding:12px 22px;cursor:pointer;white-space:nowrap}button:hover,button:focus-visible{outline:4px solid #ef2929}section{background:#fff;border:1px solid #d7e5ea;border-radius:14px;padding:22px;margin:0 0 20px}h2{font-size:20px;margin:0 0 16px}dl{margin:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 28px}.field{min-width:0}dt{font-size:13px;color:#627c8c;margin-bottom:5px}dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6}@media(max-width:650px){body{padding:16px}dl{grid-template-columns:1fr}h1{font-size:22px}}</style></head><body><header><div><small>CROD GRID CARE</small><h1>'+esc(title)+'</h1>'+recordSaveStampHtml(record.saveStamp||record.data?.saveStamp,esc)+'</div><button type="button" id="close-highlight-detail" style="background:#087f83;color:#fff;border-color:#087f83;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap">ปิด <span aria-hidden="true">×</span></button></header><main>'+sections.map(([name,entries])=>'<section><h2>'+esc(name)+'</h2><dl>'+entries.map(([label,v])=>'<div class="field"><dt>'+esc(label)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl></section>').join('')+(kind==='equipment'?'':recordHistoryHtml(record))+'</main></body></html>';
}

const NEAR_TEXT_LIMIT=3500;
export function nearTextLimitRecords(records,projects=[],alarmDocuments=[]){
 const candidates=[];
 const add=(label,fields)=>{
  for(const [field,text] of fields){
   if(typeof text==='string'&&text.length>=NEAR_TEXT_LIMIT&&text.length<=4000)candidates.push({record:label,field,text,length:text.length});
  }
 };
 for(const r of records)add(r.code||r.equipment||r.id,[
  ['สาเหตุ',r.cause],['อุปกรณ์',r.equipment],['ผลกระทบต่อระบบ',r.criticalityAssessment?.effect],
  ['แนวทางแก้ไข',r.repairPlan?.approach],['ผู้รับผิดชอบแก้ไข',r.repairPlan?.responsible],
  ...(r.followups||[]).map((f,i)=>['ติดตามครั้งที่ '+(i+1),f.details])
 ]);
 for(const a of storedAlarmRecords(alarmDocuments))for(const [field,value] of Object.entries(a.data||{}))add(a.id,[[field,value]]);
 for(const p of projects.filter(x=>x.data)){
  const d=p.data;
  add(d.projectId||d.title||p.id,[['ขอบเขตงาน',d.scope],['รายละเอียดงาน',d.workDetails]]);
 }
 return candidates;
}
function nearTextLimitHtml(records,projects,alarmDocuments){
 const rows=nearTextLimitRecords(records,projects,alarmDocuments);
 if(!rows.length)return '';
 return '<section class="grid-summary-panel" style="grid-column:1/-1"><header><h3>ข้อความใกล้ขีดจำกัด 4,000 ตัวอักษร</h3></header><p>แสดงข้อความตั้งแต่ 3,500 ตัวอักษรขึ้นไป</p><div class="table-wrap"><table><thead><tr><th>รายการ</th><th>ช่องข้อมูล</th><th>ความยาว</th><th>ข้อความ</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.record||'—')+'</td><td>'+esc(r.field)+'</td><td>'+r.length.toLocaleString('th-TH')+' / 4,000</td><td style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(r.text.slice(0,300))+(r.length>300?'…':'')+'</td></tr>').join('')+'</tbody></table></div></section>';
}

import {specialWatchCategories} from './special-watch.js?v=20261213-watch-necessity-filter';

export function dashboardHtml(records,assessment=null,now=new Date(),projects=[],projectState='ready',alarmDocuments=[],alarmState='ready',repairHistory=[],repairHistoryState='ready',specialWatchRows=[],specialWatchState='ready',inventory,attachment){
 const {open,faults,construction,count}=sixPanelSummary(records);
 const alarmSummary=sixPanelSummary([...records,...storedAlarmRecords(alarmDocuments)]),alarms=alarmSummary.alarms;
 const bars=(items,clickable=false)=>{const max=Math.max(1,...items.map(x=>x[1]));return [...items].sort((a,b)=>(clickable===5||clickable===8)?0:clickable===4&&['รุนแรงมาก','รุนแรง','ปานกลาง','เล็กน้อย','ยังไม่ประเมิน'].includes(a[0])?['รุนแรงมาก','รุนแรง','ปานกลาง','เล็กน้อย','ยังไม่ประเมิน'].indexOf(a[0])-['รุนแรงมาก','รุนแรง','ปานกลาง','เล็กน้อย','ยังไม่ประเมิน'].indexOf(b[0]):b[1]-a[1]).map(([label,n,color])=>`<div class="grid-summary-row"><span>${esc(label)}</span>${clickable?`<button type="button" class="fault-drilldown" ${clickable===7?'data-repair-history':clickable===8?'data-special-watch':''} data-fault-type="${esc(label)}" data-summary-kind="${clickable===5?'constraint':clickable===3?'construction':clickable===4?'assessment':clickable===2?'alarm':'fault'}" aria-label="ดูรายการ ${esc(label)} ${n} รายการ"><span class="grid-summary-track"><i style="width:${n/max*100}%;background:${color}"></i></span><b>${n??'—'}</b></button>`:`<div class="grid-summary-track"><i style="width:${n/max*100}%;background:${color}"></i></div><b>${n}</b>`}</div>`).join('')};
 const panel=(n,title,items,note)=>`<article class="grid-summary-panel"><header><span class="grid-summary-number">${n}</span><h3>${n===3?`<button type="button" data-construction-summary class="summary-title-link" style="font:inherit;color:inherit;background:transparent;border:0;padding:0;cursor:pointer;text-align:inherit;text-decoration:underline;text-underline-offset:4px">${title}</button>`:n===1||n===2?`<button type="button" data-fault-type="__all__" data-summary-kind="${n===2?'alarm':'fault'}" class="summary-title-link" style="font:inherit;color:inherit;background:transparent;border:0;padding:0;cursor:pointer;text-align:inherit;text-decoration:underline;text-underline-offset:4px">${title}</button>`:title}</h3></header>${bars(items,(n>=1&&n<=5)||n===8?n:0)}${note?`<p>${esc(note)}</p>`:""}</article>`;
 const alarmTypes=[['BESS ทริป','BESS ทริป'],['หม้อแปลง','หม้อแปลงไฟฟ้า'],['เบรคเกอร์','เซอร์กิตเบรกเกอร์'],['ระบบสื่อสาร','ระบบสื่อสาร'],['รีเลย์','รีเลย์ระบบป้องกัน'],['อุปกรณ์สฟ.','อุปกรณ์ภายใน สฟ.']];
 const constructionTypes=[['สถานีไฟฟ้า','สถานีไฟฟ้า'],['สายส่งไฟฟ้า','สายส่งไฟฟ้า'],['หม้อแปลงไฟฟ้า','หม้อแปลงไฟฟ้า'],['เบรคเกอร์','เซอร์กิตเบรกเกอร์'],['คาปาซิเตอร์','คาปาซิเตอร์แบงค์']];
 const projectType=p=>({'เบรคเกอร์':'เซอร์กิตเบรกเกอร์','คาปาซิเตอร์':'คาปาซิเตอร์แบงค์'}[p.data?.category]||p.data?.category||'');
 const constructionCounts=constructionTypes.map(([l,t],i)=>[l,count(construction,t)+projects.filter(p=>projectType(p)===t).length,colors[i]]);
 const otherConstruction=construction.filter(r=>!constructionTypes.some(([,t])=>t===mainType(r))).length+projects.filter(p=>!constructionTypes.some(([,t])=>t===projectType(p))).length;
 const constructionNote=projectState==='ready'?`รวม ${construction.length+projects.length} รายการ · เดิม ${construction.length} / แบบฟอร์มก่อสร้าง ${projects.length}`:projectState==='error'?'ข้อมูลก่อสร้างใหม่โหลดไม่สำเร็จ · ยอดยังไม่ครบ':'กำลังโหลดข้อมูลก่อสร้างเพิ่มเติม…';
 const winding=alarmSummary.open.filter(r=>r.eventType==='Winding Temp Alarm');
 const impact=open.filter(r=>String(r.criticalityAssessment?.effect||'').trim());
 return highlightsHtml(records,projects,alarmDocuments,attachment)+`<div class="grid-summary-six">`+
 panel(1,'อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน',[...mainTypes.map((t,i)=>[t,faults.filter(r=>faultMainType(r)===t).length,colors[i]]),['อุปกรณ์ อื่นๆๆ',faults.filter(r=>!mainTypes.includes(faultMainType(r))).length,'#8d9baa']],`อุปกรณ์ชำรุด/ไม่พร้อมใช้งานทั้งหมด ${faults.length} รายการ`)+
 panel(2,'สรุป Abnormal Alarm',[...alarmTypes.map(([l,t],i)=>[l,count(alarms,t),colors[i]]),['Winding Temp',winding.length,'#e789c4'],['Fire Alarm',alarms.filter(r=>mainType(r)==='Fire Alarm').length,'#8d9baa']],`รวม ${alarms.length+winding.length} รายการ · รวม Winding Temp Alarm ทั้งหมด`).replace('</article>',alarmState==='ready'?'</article>':`<p>${alarmState==='error'?'โหลดข้อมูล AbnormalAlarm ไม่สำเร็จ ยอดยังไม่ครบ':'กำลังโหลดข้อมูล Alarm เพิ่มเติม…'}</p></article>` )+
 panel(3,'สรุปงานก่อสร้าง',[...constructionCounts,['อื่น ๆ / ยังไม่ระบุ',otherConstruction,'#8d9baa']],constructionNote)+
 panel(4,'ระดับความสำคัญและผลกระทบต่อระบบไฟฟ้า',[['รุนแรงมาก',open.filter(r=>r.criticality==='extreme').length,'#ff0000'],['รุนแรง',open.filter(r=>r.criticality==='severe').length,'#ff6600'],['ปานกลาง',open.filter(r=>r.criticality==='moderate').length,'#ffff00'],['เล็กน้อย',open.filter(r=>r.criticality==='minor').length,'#00ee00'],['ยังไม่ประเมิน',open.filter(r=>!['extreme','severe','moderate','minor'].includes(r.criticality)).length,'#8d9baa']],`ทุกประเภทเหตุการณ์ รวม ${open.length} รายการ`).replace('class="grid-summary-panel"','class="grid-summary-panel grid-summary-combined"').replace('</header>','</header><div class="system-risk-reference"><a href="assets/n-1-n-2-jan-2570.png" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:8px;max-width:100%;font-size:14px;font-weight:600;color:#087f83;text-decoration:none;line-height:1.5"><img src="assets/system-risk-warning.png" alt="" width="22" height="22" style="display:block;object-fit:contain;flex:0 0 22px"><span>N-1 , N-2 ประจำเดือน มกราคม 2570</span></a></div><div class="combined-assessments"><section><h4>ระดับความสำคัญอุปกรณ์</h4>').replace('</article>',`</section><section><h4>อุปกรณ์ที่มีผลกระทบต่อระบบ</h4>${bars([['มีรายละเอียดผลต่อระบบ',impact.length,'#ff0000'],['ยังไม่ระบุผลต่อระบบ',open.length-impact.length,'#57a7f5']],4)}<p>นับรายการที่กรอกประเมินผลกระทบต่อระบบไฟฟ้า ยังไม่ใช่จำนวนที่ยืนยันว่ามีผลกระทบ</p></section></div></article>`)+
 '<div class="grid-summary-stack grid-summary-operations-stack">'+
 panel(5,'ข้อจำกัด อปก.',constraintTypes.map((type,i)=>[type,constraintRecordsForType(records,type).length,['#f4a640','#57a7f5','#7d69c5'][i]]),'จัดกลุ่มตามเหตุการณ์หลักที่บันทึกไว้')+
 `<article class="grid-summary-panel"><header><span class="grid-summary-number">7</span><h3><button type="button" data-repair-history class="summary-title-link" style="font:inherit;color:inherit;background:transparent;border:0;padding:0;cursor:pointer;text-align:inherit;text-decoration:underline;text-underline-offset:4px">ประวัติ อุปกรณ์ที่แก้ไขแล้ว</button></h3></header>${repairHistoryState==='ready'?bars([['แก้ไขแล้ว / อยู่ในประวัติ',repairHistory.filter(r=>r.state==='archived').length,'#38c99a'],['นำกลับรายการปัจจุบัน',repairHistory.filter(r=>r.state==='restored').length,'#57a7f5']],7):''}<p ${repairHistoryState==='ready'?'hidden':''}>${repairHistoryState==='error'?'โหลดประวัติไม่สำเร็จ กรุณาตรวจการเชื่อมต่อ':repairHistoryState==='loading'?'กำลังโหลดประวัติ…':''}</p></article>`+
 `<article class="grid-summary-panel"><header><span class="grid-summary-number">9</span><h3>มาตรการควบคุมระบบช่วงปีใหม่</h3></header><ul class="newyear-measures"><li><a class="newyear-plan-link" href="./newyear-line-plan.html?v=20261229-highlight" target="_blank" style="color:#087f83;font-weight:600;text-decoration:underline;text-underline-offset:3px">ปลด สายส่งไฟฟ้า ลดแรงดันไฟฟ้า</a></li><li><a class="newyear-voltage-link" href="./newyear-voltage.html?v=2" target="_blank" style="color:#087f83;font-weight:600;text-decoration:underline;text-underline-offset:3px">สภาพแรงดันไฟฟ้า สฟ. ใน อปก.</a></li><li>ข้อมูลความต้องการใช้ไฟฟ้า</li></ul></article>`+'</div>'+
 `<div class="grid-summary-stack grid-summary-inventory-stack"><article class="grid-summary-panel"><header class="inventory-heading"><span class="grid-summary-number">6</span><a class="daily-peaks-link" href="./daily-peaks.html" target="_blank" rel="noopener">พีครายวัน อปก</a><h3>ข้อมูลอุปกรณ์ใน อปก.</h3></header>${inventoryTableHtml(inventory)}</article>`+
 panel(8,'อุปกรณ์เฝ้าระวังพิเศษ',specialWatchCategories.map((label,index)=>[label,specialWatchState==='ready'?specialWatchRows.filter(row=>row.category===label).length:null,colors[index]]),{loading:'กำลังโหลดรายการ…',error:'โหลดรายการอุปกรณ์เฝ้าระวังไม่สำเร็จ'}[specialWatchState])+
 '</div>'+nearTextLimitHtml(records,projects,alarmDocuments)+'</div>';
}

const updateMillis=value=>{const raw=value?.toDate?.()||value;const ms=raw?new Date(raw).getTime():NaN;return Number.isFinite(ms)?ms:0};
export function latestRecordUpdates(records){
 const names=new Map();
 for(const r of records)for(const h of r.history||[]){if(h.by&&/[\u0E00-\u0E7F]/.test(h.displayName||''))names.set(h.by,h.displayName)}
 return records.map(r=>{
  const history=[...(r.history||[])].sort((a,b)=>updateMillis(b.at)-updateMillis(a.at));const last=history[0];
  const at=updateMillis(r.updatedAt)||updateMillis(last?.at)||updateMillis(r.createdAt);
  const author=/[\u0E00-\u0E7F]/.test(r.updatedByName||'')?r.updatedByName:/[\u0E00-\u0E7F]/.test(last?.displayName||'')?last.displayName:names.get(r.updatedByUsername||last?.by)||r.updatedByName||'ไม่พบชื่อผู้บันทึกในประวัติ';
  return {record:r,at,author};
 }).filter(x=>x.at).sort((a,b)=>b.at-a.at||String(a.record.id||a.record.code).localeCompare(String(b.record.id||b.record.code))).slice(0,3);
}
export function latestUpdatesHtml(records){
 const entries=latestRecordUpdates(records);
 if(!entries.length)return '<p class="empty">ยังไม่มีประวัติการเพิ่มหรือแก้ไข</p>';
 return '<div class="table-wrap"><table class="recent-updates-table"><thead><tr><th>อุปกรณ์</th><th>ผู้เพิ่ม / แก้ไข</th></tr></thead><tbody>'+entries.map(({record:r,at,author})=>`<tr><td><button type="button" class="recent-record-link" data-recent-record="${esc(r.id)}" aria-label="${esc('เปิดแก้ไข '+(r.equipment||r.breaker||'อุปกรณ์'))}"><strong>${esc(r.equipment||r.breaker||'ยังไม่ระบุอุปกรณ์')}</strong></button><time class="event-date">${esc(new Intl.DateTimeFormat('th-TH-u-ca-buddhist',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(at)))}</time></td><td>${esc(author)}${recordSaveStampHtml(r.saveStamp,esc)}</td></tr>`).join('')+'</tbody></table></div>';
}

export function genDispatchTablePage(records=[]){
 const rows=records.map(r=>`<tr>${[r.date,r.plant,r.unit,r.mw,r.details].map(v=>`<td>${esc(v??'—')}</td>`).join('')}</tr>`).join('');
 return `<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gen Dispatch — CROD GRID CARE</title><style>@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&display=swap');body{font-family:'Noto Sans Thai',Tahoma,sans-serif;background:#f3f7fa;color:#193c50;margin:0;padding:28px}.page-heading{display:flex;justify-content:space-between;align-items:center;gap:20px}h1{font-size:24px}.close-page{padding:12px 20px;border:1px solid #087f83;border-radius:10px;background:#087f83;color:white;font:inherit;font-weight:600;white-space:nowrap;cursor:pointer}p{color:#587283}.wrap{overflow:auto;background:white;border:1px solid #dce6eb;border-radius:14px}table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:15px;text-align:left;border-bottom:1px solid #e5edf2;vertical-align:top}th{background:#eaf4f7}td{white-space:pre-wrap;overflow-wrap:anywhere}.empty{text-align:center;padding:36px;color:#587283}</style><div class="page-heading"><h1>Gen Dispatch</h1><button class="close-page" id="close-table-page" type="button" style="background:#087f83;color:#fff;border-color:#087f83;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap">ปิด <span aria-hidden="true">×</span></button></div><p>ข้อมูล Gen Dispatch · ${records.length} รายการ</p><div class="wrap"><table><thead><tr><th>วันที่ / เวลา</th><th>โรงไฟฟ้า / สถานี</th><th>หน่วยผลิต</th><th>กำลังผลิต (MW)</th><th>รายละเอียด</th></tr></thead><tbody>${rows||'<tr><td class="empty" colspan="5">ยังไม่มีข้อมูล Gen Dispatch</td></tr>'}</tbody></table></div></html>`;
}
