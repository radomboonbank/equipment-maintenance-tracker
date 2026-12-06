import {readDate} from './utils.js?v=20261201-blue-stamp';

export function closureNow(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB-u-ca-buddhist-nu-latn',{timeZone:'Asia/Bangkok',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
 return {date:`${parts.day}/${parts.month}/${parts.year}`,time:`${parts.hour}:${parts.minute}`};
}

export function setupWorkClosure(root,closure={},editable=false,dateControl){
 root.querySelector('[data-closure-date]').innerHTML=dateControl('closure',closure.date||'');
 root.querySelector('[data-closure-time]').innerHTML='<input type="time" step="60" name="closure-time" aria-label="เวลาปิดงาน (24 ชั่วโมง)">';
 const time=root.querySelector('[name="closure-time"]'),button=root.querySelector('[data-closure-now]');
 time.value=closure.time||'';
 root.querySelector('[name="closure-complete"]').checked=false;
 for(const control of root.querySelectorAll('input,select,button'))control.disabled=!editable;
 button.onclick=()=>{
  if(button.disabled)return;
  const current=closureNow(),parts=current.date.split('/'),EventType=root.ownerDocument.defaultView.Event;
  ['day','month','year'].forEach((part,i)=>{const control=root.querySelector(`[name="closure-${part}"]`);control.value=String(Number(parts[i]));control.dispatchEvent(new EventType('change',{bubbles:true}));});
  time.value=current.time;
  const group=time.nextElementSibling;
  if(group?.classList.contains('time-picker-24')){
   const controls=group.querySelectorAll('select'),values=current.time.split(':');
   controls[0].value=values[0];controls[1].value=values[1];controls[0].dispatchEvent(new EventType('change',{bubbles:true}));
  }
  time.dispatchEvent(new EventType('change',{bubbles:true}));
  root.querySelector('[data-closure-message]').textContent='กรอกวันเวลาปัจจุบันแล้ว กด “บันทึกข้อมูล” เพื่อบันทึก';
 };
 root.querySelector('[data-closure-message]').textContent='แก้ไขวันเวลาได้ แล้วกด “บันทึกข้อมูล”';
}

export function readWorkClosure(form,previous={}){
 const selected=['day','month','year'].map(part=>form.get('closure-'+part)||'');
 const date=form.has('closure-day')?(selected.some(Boolean)?selected.join('/'):''):String(form.get('closure-date')||'').trim(),time=String(form.get('closure-time')||'').trim();
 let iso='';
 if(date){
  const match=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
  if(!match||Number(match[3])<2400||Number(match[3])>9999)throw Error('วันที่ปิดงาน: กรุณากรอก วว/ดด/พ.ศ. เช่น 06/12/2569');
  try{iso=readDate(match[1],match[2],match[3]);}catch(error){throw Error('วันที่ปิดงาน: '+error.message);}
 }
 if(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('เวลาปิดงาน: กรุณากรอก HH:mm ในรูปแบบ 24 ชั่วโมง');
 return {date:'',time:'',reporter:'',mobile:'',details:'',follower:'',...previous,date:iso,time};
}
