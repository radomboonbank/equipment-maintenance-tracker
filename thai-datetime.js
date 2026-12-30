export const thaiMonths=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
export const shortMonths=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
export function thaiLongDate(value){
 if(!value)return '';let year,month,day;const text=String(value).trim(),iso=text.match(/^(\d{4})-(\d{2})-(\d{2})/),slash=text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/),thai=text.match(/^(\d{1,2})\s+([^\s]+)\s+(?:พ\.ศ\.\s*)?(\d{4})$/);
 if(iso){[,year,month,day]=iso.map(Number);}else if(slash){day=+slash[1];month=+slash[2];year=+slash[3];}else if(thai){day=+thai[1];year=+thai[3];month=thaiMonths.indexOf(thai[2])+1;if(!month)month=shortMonths.indexOf(thai[2])+1;}else return '';
 if(year>2400)year-=543;const date=new Date(Date.UTC(year,month-1,day));if(year<1900||year>2300||date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return '';
 const weekday=new Intl.DateTimeFormat('th-TH',{weekday:'long',timeZone:'UTC'}).format(date).replace(/^วัน/,'');return `วัน ${weekday} ที่ ${day} ${thaiMonths[month-1]} พ.ศ. ${year+543}`;
}
function isoDateValue(value){const text=String(value||'').trim();if(!thaiLongDate(text))return '';const iso=text.match(/^(\d{4})-(\d{2})-(\d{2})/);if(iso)return iso[0];const slash=text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/),thai=text.match(/^(\d{1,2})\s+([^\s]+)\s+(?:พ\.ศ\.\s*)?(\d{4})$/);let day,month,year;if(slash){day=+slash[1];month=+slash[2];year=+slash[3];}else{day=+thai[1];month=thaiMonths.indexOf(thai[2])+1||shortMonths.indexOf(thai[2])+1;year=+thai[3];}if(year>2400)year-=543;return String(year)+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');}
export function installThaiDateTime(win=window){
 const key='__gridThaiDateTime';
 function install(){const doc=win.document;if(!doc.documentElement||doc[key]===doc.documentElement)return;doc[key]=doc.documentElement;const style=doc.createElement('style');style.textContent='.thai-date-field{display:block;min-width:0}.thai-date-controls,.local-date-picker,.date-control{display:grid;grid-template-columns:.7fr 1fr 1fr;gap:8px;margin-top:9px}.thai-time-controls,.time-picker-24{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;margin-top:9px}.thai-date-controls select,.thai-time-controls select,.local-date-picker select,.date-control select,.time-picker-24 select{display:block;min-width:0;width:100%;margin:0;border:1px solid #cbdde5;border-radius:9px;background:#fbfdfe;color:inherit;font:inherit;font-weight:400;padding:12px 14px;min-height:46px}.thai-date-summary{display:block;font-size:.9em;font-weight:400;margin-top:8px;color:#52778b}.thai-time-controls{font-variant-numeric:tabular-nums}';doc.head?.append(style);
 if(![...doc.scripts].some(s=>s.src.includes('/date-pickers.js'))){const calendarScript=doc.createElement('script');calendarScript.src=new URL('./date-pickers.js?v=20261130-audit',import.meta.url).href;doc.head.append(calendarScript);}
 const dateBindings=new Map(),timeBindings=new Map(),summaries=new Map(),textRoots=new Set();let scheduled=false,controlsDirty=true;
 const controlSelector='input[type=date],input[data-thai-date-format],input[data-date-enhanced],input[data-thai-date],input[type=time],input[data-time-enhanced],.date-control,.thai-date-controls,.local-date-picker,.thai-time-controls,.time-picker-24';
 const excludedText='script,style,input,textarea,select,option,.event-date,.thai-date-display,.thai-date-summary,[contenteditable]';
 const months=[...thaiMonths,...shortMonths].map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
 const datePattern=new RegExp('(?<![0-9])(?:[0-9]{1,2}\\s+(?:'+months+')\\s+(?:พ\\.ศ\\.\\s*)?[0-9]{4}|[0-9]{1,2}/[0-9]{1,2}/25[0-9]{2}|20[0-9]{2}-[0-9]{2}-[0-9]{2})(?![0-9])','g');
 const needsFormatting=node=>{if(node.parentElement?.closest(excludedText)||/วัน\s+\S+\s+ที่\s+/.test(node.nodeValue))return false;datePattern.lastIndex=0;return datePattern.test(node.nodeValue);};
 function visitText(root,visit){if(root.nodeType===3){visit(root);return;}const walker=doc.createTreeWalker(root,win.NodeFilter.SHOW_TEXT);let node;while(node=walker.nextNode())if(visit(node)===false)break;}
 function hasDateText(root){let found=false;visitText(root,node=>{if(needsFormatting(node)){found=true;return false;}});return found;}
 const pad=n=>String(n).padStart(2,'0');
 const makeSelect=(label,values,value,required)=>{const select=doc.createElement('select');select.setAttribute('aria-label',label);select.required=required;select.add(new win.Option('—',''));for(const [v,text]of values)select.add(new win.Option(text,String(v),false,String(v)===String(value)));return select;};
 const notify=input=>{input.dispatchEvent(new win.Event('input',{bubbles:true}));input.dispatchEvent(new win.Event('change',{bubbles:true}));};
 const sync=()=>{for(const [input,binding]of [...dateBindings,...timeBindings]){if(input.value!==binding.lastValue){binding.read();binding.lastValue=input.value;}for(const control of binding.controls){const disabled=input.disabled||input.readOnly;if(control.disabled!==disabled)control.disabled=disabled;}}for(const [input,binding]of dateBindings){const text=thaiLongDate(input.value);if(binding.summary.textContent!==text)binding.summary.textContent=text;}for(const [input,display]of summaries){const text=thaiLongDate(input.value);if(display.textContent!==text)display.textContent=text;}};
 const refresh=()=>{scheduled=false;
 if(controlsDirty){controlsDirty=false;
 for(const bindings of [dateBindings,timeBindings,summaries])for(const [input]of bindings)if(!input.isConnected)bindings.delete(input);
 doc.querySelectorAll('input[type=date]:not([data-thai-date]),input[data-thai-date-format]:not([data-thai-date])').forEach(input=>{
  if(input.dataset.thaiDateFormat&&!isoDateValue(input.value))return;
  const initial=input.value;input.dataset.thaiDate='true';const wrapper=doc.createElement('span');wrapper.className='thai-date-field';const group=doc.createElement('span');group.className='thai-date-controls';group.setAttribute('role','group');group.setAttribute('aria-label','วัน เดือน ปี พ.ศ.');const summary=doc.createElement('span');summary.className='thai-date-summary';
  const current=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',year:'numeric'}).format(new Date()))+543,initialYear=isoDateValue(initial)?Number(isoDateValue(initial).slice(0,4))+543:current;const years=Array.from({length:41},(_,i)=>current-20+i);if(!years.includes(initialYear))years.push(initialYear);years.sort((a,b)=>a-b);
  const day=makeSelect('วัน',Array.from({length:31},(_,i)=>[i+1,String(i+1)]),'',input.required),month=makeSelect('เดือน',thaiMonths.map((m,i)=>[i+1,m]),'',input.required),year=makeSelect('ปี พ.ศ.',years.map(y=>[y,String(y)]),'',input.required);
  const binding={controls:[day,month,year],summary,lastValue:initial,read:()=>{const parts=isoDateValue(input.value).split('-');day.value=parts[2]?String(Number(parts[2])):'';month.value=parts[1]?String(Number(parts[1])):'';year.value=parts[0]?String(Number(parts[0])+543):'';day.setCustomValidity('');}};binding.read();group.append(day,month,year);input.before(wrapper);input.type='hidden';wrapper.append(input,group,summary);dateBindings.set(input,binding);
  const update=()=>{const d=+day.value,m=+month.value,y=+year.value,iso=d&&m&&y?String(y-543)+'-'+pad(m)+'-'+pad(d):'',valid=iso&&!!thaiLongDate(iso);day.setCustomValidity((d||m||y)&&!valid?'กรุณาเลือกวัน เดือน และปีให้ครบและถูกต้อง':'');input.value=valid?(input.dataset.thaiDateFormat==='short'?String(d)+' '+shortMonths[m-1]+' '+y:iso):'';binding.lastValue=input.value;notify(input);};for(const select of binding.controls)select.addEventListener('change',update);input.closest('form')?.addEventListener('reset',()=>win.queueMicrotask(()=>{input.value=initial;binding.read();binding.lastValue=initial;sync();}));
 });
 doc.querySelectorAll('.date-control').forEach(group=>{const parts=[...group.querySelectorAll('select')];if(parts.length!==3)return;let summary=group.nextElementSibling;if(!summary?.classList.contains('thai-date-summary')){summary=doc.createElement('span');summary.className='thai-date-summary';group.after(summary);}const [day,month,year]=parts.map(p=>Number(p.value));const text=day&&month&&year?thaiLongDate(String(year-543)+'-'+pad(month)+'-'+pad(day)):'';if(summary.textContent!==text)summary.textContent=text;});
 doc.querySelectorAll('input[data-date-enhanced]:not([data-thai-summary])').forEach(input=>{input.dataset.thaiSummary='true';const display=doc.createElement('span');display.className='thai-date-summary';const picker=input.nextElementSibling;if(picker?.classList.contains('local-date-picker'))picker.after(display);else input.after(display);summaries.set(input,display);});
 doc.querySelectorAll('input[type=time]:not([data-time-enhanced])').forEach(input=>{
  const initial=input.value.slice(0,5),group=doc.createElement('span');group.className='thai-time-controls';group.setAttribute('role','group');group.setAttribute('aria-label','เวลา แบบ 24 ชั่วโมง');const hour=makeSelect('ชั่วโมง (00–23)',Array.from({length:24},(_,i)=>[pad(i),pad(i)]),'',input.required),minute=makeSelect('นาที (00–59)',Array.from({length:60},(_,i)=>[pad(i),pad(i)]),'',input.required),colon=doc.createElement('span');colon.textContent=':';colon.setAttribute('aria-hidden','true');
  const binding={controls:[hour,minute],lastValue:initial,read:()=>{const parts=input.value.split(':');hour.value=parts[0]||'';minute.value=parts[1]||'';hour.setCustomValidity('');}};binding.read();group.append(hour,colon,minute);input.type='hidden';input.dataset.timeEnhanced='true';input.after(group);timeBindings.set(input,binding);
  const update=()=>{const complete=hour.value!==''&&minute.value!=='';hour.setCustomValidity((hour.value!==''||minute.value!=='')&&!complete?'กรุณาเลือกชั่วโมงและนาทีให้ครบ':'');input.value=complete?hour.value+':'+minute.value:'';binding.lastValue=input.value;notify(input);};hour.addEventListener('change',update);minute.addEventListener('change',update);input.closest('form')?.addEventListener('reset',()=>win.queueMicrotask(()=>{input.value=initial;binding.read();binding.lastValue=initial;sync();}));
 });
 }
 sync();
 for(const root of textRoots)if(root.isConnected)visitText(root,node=>{if(!needsFormatting(node))return;datePattern.lastIndex=0;const next=node.nodeValue.replace(datePattern,date=>thaiLongDate(date)||date);if(next!==node.nodeValue)node.nodeValue=next;});
 textRoots.clear();
 };
 const queue=()=>{if(scheduled)return;scheduled=true;win.queueMicrotask(refresh);};
 const hasControls=node=>node.nodeType===1&&(node.matches(controlSelector)||node.querySelector(controlSelector));
 new win.MutationObserver(records=>{
  let relevant=false;
  for(const record of records){
   if(record.type==='attributes'&&hasControls(record.target)){controlsDirty=true;relevant=true;}
   if(record.type==='characterData'&&needsFormatting(record.target)){textRoots.add(record.target);relevant=true;}
   const group=record.target.nodeType===1?record.target.closest('.date-control'):record.target.parentElement?.closest('.date-control');
   if(group){controlsDirty=true;relevant=true;}
   for(const node of record.addedNodes||[]){
    if(hasControls(node)){controlsDirty=true;relevant=true;}
    if((node.nodeType===1||node.nodeType===3)&&hasDateText(node)){textRoots.add(node);relevant=true;}
   }
   for(const node of record.removedNodes||[])if(hasControls(node)){controlsDirty=true;relevant=true;}
  }
  if(relevant)queue();
 }).observe(doc.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['disabled','readonly']});
 const inputChanged=event=>{if(event.target.closest(controlSelector)){controlsDirty=true;queue();}};
 doc.addEventListener('change',inputChanged,true);doc.addEventListener('input',inputChanged,true);textRoots.add(doc.body||doc.documentElement);refresh();
 }
 install();if(!win[key]){win[key]=true;const originalOpen=win.open;win.open=function(...args){const child=originalOpen.apply(this,args);if(child){try{installThaiDateTime(child);const close=child.document.close;child.document.close=function(...params){const result=close.apply(this,params);installThaiDateTime(child);return result;};}catch{}}return child;};}
}
