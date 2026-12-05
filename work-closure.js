import {readDate} from './utils.js?v=20261201-blue-stamp';

export function closureNow(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB-u-ca-buddhist-nu-latn',{timeZone:'Asia/Bangkok',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
 return {date:`${parts.day}/${parts.month}/${parts.year}`,time:`${parts.hour}:${parts.minute}`};
}

export function setupWorkClosure(root,closure={},editable=false){
 const date=root.querySelector('[name="closure-date"]'),time=root.querySelector('[name="closure-time"]'),button=root.querySelector('[data-closure-now]');
 const [y,m,d]=String(closure.date||'').split('-');
 date.value=y&&m&&d?`${d}/${m}/${Number(y)+543}`:'';
 time.value=closure.time||'';
 for(const control of [date,time,button])control.disabled=!editable;
 button.onclick=()=>{
  if(button.disabled)return;
  const current=closureNow();date.value=current.date;time.value=current.time;
  root.querySelector('[data-closure-message]').textContent='กรอกวันเวลาปัจจุบันแล้ว กด “บันทึกข้อมูล” เพื่อบันทึก';
 };
 root.querySelector('[data-closure-message]').textContent='แก้ไขวันเวลาได้ แล้วกด “บันทึกข้อมูล”';
}

export function readWorkClosure(form,previous={}){
 const date=String(form.get('closure-date')||'').trim(),time=String(form.get('closure-time')||'').trim();
 let iso='';
 if(date){
  const match=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
  if(!match||Number(match[3])<2400||Number(match[3])>9999)throw Error('วันที่ปิดงาน: กรุณากรอก วว/ดด/พ.ศ. เช่น 06/12/2569');
  try{iso=readDate(match[1],match[2],match[3]);}catch(error){throw Error('วันที่ปิดงาน: '+error.message);}
 }
 if(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('เวลาปิดงาน: กรุณากรอก HH:mm ในรูปแบบ 24 ชั่วโมง');
 return {date:'',time:'',reporter:'',mobile:'',details:'',follower:'',...previous,date:iso,time};
}
