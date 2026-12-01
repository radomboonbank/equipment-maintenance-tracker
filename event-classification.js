const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const eventGroups={
 'อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน':['คาปาซิเตอร์แบงค์','หม้อแปลงไฟฟ้า','อุปกรณ์ อื่นๆๆ','รีเลย์ระบบป้องกัน','Breaker และ DS','สายส่งไฟฟ้า','อุปกรณ์เฝ้าระวังพิเศษ','โรงไฟฟ้า ใน อปก.','เมนบัส','ใบมีด'],
 'Abnormal Alarm':['BESS ทริป','Winding Temp','หม้อแปลงไฟฟ้า','คาปาซิเตอร์แบงค์','Breaker','ระบบสื่อสาร','รีเลย์ระบบป้องกัน','อุปกรณ์ อื่นๆๆ'],
 'งานก่อสร้าง':['สถานีไฟฟ้า','สายส่งไฟฟ้า','หม้อแปลงไฟฟ้า','คาปาซิเตอร์แบงค์','Breaker','อุปกรณ์ อื่นๆๆ']
};
export const faultPrimaryChoices=['อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน','ปลด เพื่อลดความเสี่ยง','ปลด ลด Fault Level','ปลด เพื่อ ควบคุมระบบ'];
for(const name of faultPrimaryChoices.slice(1))eventGroups[name]=[...eventGroups[faultPrimaryChoices[0]]];
const faults=['อุปกรณ์ขัดข้อง','งานบำรุงรักษาเกินกำหนด','ข้อจำกัด ระบบส่ง','Power Flow Control','งาน Switching Order'];
export function validEventPair(primary,secondary){return Object.hasOwn(eventGroups,primary)&&eventGroups[primary].includes(secondary);}
export function eventTypeFor(primary,secondary){
 if(faultPrimaryChoices.includes(primary))return 'อุปกรณ์ขัดข้อง';
 if(primary==='Abnormal Alarm')return secondary==='Winding Temp'?'Winding Temp Alarm':'Abnormal Alarm';
 if(primary==='งานก่อสร้าง')return 'โครงการก่อสร้าง';
 return '';
}
export function readEventClassification(record={}){
 const primary=Object.hasOwn(eventGroups,record.eventPrimary)?record.eventPrimary:record.eventType==='Winding Temp Alarm'||record.eventType==='Abnormal Alarm'?'Abnormal Alarm':record.eventType==='โครงการก่อสร้าง'?'งานก่อสร้าง':faults.includes(record.eventType)?'อุปกรณ์ชำรุด/ไม่พร้อมใช้งาน':'';
 if(validEventPair(primary,record.eventSecondary))return {primary,secondary:record.eventSecondary};
 let category=String(record.category||'').split(' · ')[0];
 const aliases={'หม้อแปลง':'หม้อแปลงไฟฟ้า','คาปาซิเตอร์':'คาปาซิเตอร์แบงค์','รีเลย์':'รีเลย์ระบบป้องกัน','เบรคเกอร์':'Breaker','เซอร์กิตเบรกเกอร์':'Breaker','Disconnecting SW':'Breaker และ DS','อุปกรณ์ สฟ.':'อุปกรณ์ อื่นๆๆ','อุปกรณ์ภายใน สฟ.':'อุปกรณ์ อื่นๆๆ','อื่น ๆ':'อุปกรณ์ อื่นๆๆ','ยังไม่ระบุ / อื่น ๆ':'อุปกรณ์ อื่นๆๆ'};
 category=aliases[category]||category;
 if(faultPrimaryChoices.includes(primary)&&category==='Breaker')category='Breaker และ DS';
 if(!faultPrimaryChoices.includes(primary)&&category==='Breaker และ DS')category='Breaker';
 if(record.eventType==='Winding Temp Alarm'&&primary==='Abnormal Alarm')category='Winding Temp';
 return {primary,secondary:validEventPair(primary,category)?category:''};
}
export function serializeEventClassification(primary,secondary,previous={}){
 if(!validEventPair(primary,secondary))throw Error('กรุณาเลือกเหตุการณ์หลักและเหตุการณ์ย่อยให้ครบและตรงกัน');
 const eventType=eventTypeFor(primary,secondary);
 return {eventPrimary:primary,eventSecondary:secondary,eventType,...(previous.eventType&&previous.eventType!==eventType&&!previous.originalEventType?{originalEventType:previous.eventType}:{})};
}
const radioHtml=(primary,selected='',disabled=false)=>(eventGroups[primary]||[]).map(label=>`<label><input type="radio" name="eventSecondary" value="${esc(label)}" required ${label===selected?'checked':''} ${disabled?'disabled':''}><span>${esc(label==='Breaker และ DS'?'เบรคเกอร์ หรือ ใบมีด':label)}</span></label>`).join('');
export function eventClassificationHtml(record={}, {faultOnly=false}={}){
 const current=readEventClassification(record);
 const primary=faultOnly?(faultPrimaryChoices.includes(current.primary)?current.primary:faultPrimaryChoices[0]):current.primary;
 const secondary=validEventPair(primary,current.secondary)?current.secondary:'';
 const primaryChoices=faultOnly?faultPrimaryChoices:Object.keys(eventGroups);
 return `<div class="event-classification wide" data-event-classification><fieldset class="event-type-field"><legend>เหตุการณ์หลัก</legend><div class="event-type-options" role="radiogroup" aria-label="เหตุการณ์หลัก" data-event-primary>${primaryChoices.filter(label=>label!=='ปลด เพื่อ ควบคุมระบบ').map(label=>`<label><input type="radio" name="eventPrimary" value="${esc(label)}" required ${label===primary?'checked':''}><span>${esc(label)}</span></label>`).join('')}${primaryChoices.includes('ปลด เพื่อ ควบคุมระบบ')?`<label><input type="checkbox" name="eventPrimary" value="ปลด เพื่อ ควบคุมระบบ" ${primary==='ปลด เพื่อ ควบคุมระบบ'?'checked':''}><span>ปลด เพื่อ ควบคุมระบบ</span></label>`:''}</div></fieldset><fieldset class="event-type-field"><legend>เหตุการณ์ย่อย (ชนิดของ อุปกรณ์ชำรุด : อุปกรณ์ไม่พร้อมใช้งาน : อุปกรณ์ปลดลดความเสี่ยง)</legend><div class="event-type-options" role="radiogroup" aria-label="เหตุการณ์ย่อย" data-event-secondary>${primary?radioHtml(primary,secondary):'<p class="event-choice-hint">เลือกเหตุการณ์หลักเพื่อแสดงเหตุการณ์ย่อย</p>'}</div></fieldset><input type="hidden" name="eventType" value="${esc(eventTypeFor(primary,secondary))}"></div>`;
}
export function setupEventClassification(root,{editable=true,onSubChange=()=>{}}={}){
 if(!root)return;
 const primary=root.querySelector('[data-event-primary]'),choices=root.querySelector('[data-event-secondary]'),legacy=root.querySelector('[name="eventType"]');
 const primaryValue=()=>primary.querySelector('[name="eventPrimary"]:checked')?.value||'';
 const updatePrimaryRequired=()=>primary.querySelectorAll('input[type="radio"]').forEach(input=>input.required=!primary.querySelector('input[type="checkbox"]:checked'));
 const sync=()=>{const sub=choices.querySelector('[name="eventSecondary"]:checked')?.value||'';legacy.value=eventTypeFor(primaryValue(),sub);if(sub)onSubChange(sub);};
 primary.addEventListener('change',event=>{
  if(event.target.type==='checkbox'){
   if(event.target.checked)primary.querySelectorAll('input[type="radio"]').forEach(input=>{input.checked=false});
   else{const first=primary.querySelector('input[type="radio"]');if(first)first.checked=true;}
  }else primary.querySelectorAll('input[type="checkbox"]').forEach(input=>{input.checked=false});
  updatePrimaryRequired();
  choices.innerHTML=primaryValue()?radioHtml(primaryValue(),'',!editable):'<p class="event-choice-hint">เลือกเหตุการณ์หลักเพื่อแสดงเหตุการณ์ย่อย</p>';sync();
 });
 choices.addEventListener('change',sync);
 primary.querySelectorAll('input').forEach(el=>el.disabled=!editable);
 updatePrimaryRequired();
 choices.querySelectorAll('input').forEach(el=>el.disabled=!editable);
}

// Backfill explicit primary categories only; preserve eventType and all original business data.
export async function backfillEventPrimary({cloud,user,role,duty,displayName,username},report=()=>{}){
 if(!user||role!=='admin'||!['super admin','king admin'].includes(duty))return;
 let saved=0,verified=0;
 for(const name of ['equipment','AbnormalAlarm','ConstructionProjects']){
  const snapshot=await cloud.getDocs(cloud.collection(cloud.db,name));
  for(const item of snapshot.docs){
   const initial=item.data(),initialBody=name==='equipment'?initial:initial.data;
   if(item.id==='_schema'||!initialBody||typeof initialBody!=='object'||initialBody.eventPrimary)continue;
   const changed=await cloud.runTransaction(cloud.db,async tx=>{
    const snap=await tx.get(item.ref);if(!snap.exists())return false;const r=snap.data();
    const body=name==='equipment'?r:r.data;if(!body||typeof body!=='object')return false;
    const inferred=name==='AbnormalAlarm'?'Abnormal Alarm':name==='ConstructionProjects'?'งานก่อสร้าง':readEventClassification(body).primary||'ยังไม่ระบุ';
    if(body.eventPrimary)return false;
    const patch=name==='equipment'?{eventPrimary:inferred}:{'data.eventPrimary':inferred};
    tx.update(item.ref,{...patch,revision:(r.revision||0)+1,updatedBy:user.uid,updatedByName:displayName||username,updatedByUsername:username,updatedAt:cloud.serverTimestamp()});return true;
   });
   if(changed){saved++;const check=await cloud.getDocFromServer(item.ref);const r=check.data();if(!(name==='equipment'?r:r.data)?.eventPrimary)throw Error('ยืนยันประเภทเหตุการณ์ไม่ได้: '+name+'/'+item.id);verified++;}
  }
 }
 if(verified)report(`ปรับประเภทเหตุการณ์หลักใน Firebase แล้ว ${verified} รายการ`);return {saved,verified};
}
