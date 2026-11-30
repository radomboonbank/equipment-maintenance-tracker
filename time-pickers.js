(() => {
 if(document.__gridTimePicker===document.documentElement)return;
 document.__gridTimePicker=document.documentElement;
 const bindings=new WeakMap();
 const selector='input[type="time"],input[data-time-enhanced]',pending=new Set();let queued=false;
 const pad=n=>String(n).padStart(2,'0');
 function enhance(root=document){
  const inputs=[...(root.matches?.(selector)?[root]:[]),...root.querySelectorAll(selector)];
  inputs.filter(input=>input.type==='time').forEach(input=>{
   const original=input.value.slice(0,5);
   const group=document.createElement('span');group.className='time-picker-24';group.setAttribute('role','group');
   const label=input.getAttribute('aria-label')||input.closest('label')?.childNodes[0]?.textContent?.trim()||'เวลา';
   group.setAttribute('aria-label',label+' รูปแบบ 24 ชั่วโมง');
   const make=(part,count,selected)=>{
    const select=document.createElement('select');select.setAttribute('aria-label',label+' '+part);
    select.add(new Option('—',''));for(let i=0;i<count;i++)select.add(new Option(pad(i),pad(i),false,selected===pad(i)));
    return select;
   };
   const [h,m]=original.split(':');const hour=make('ชั่วโมง (00–23)',24,h),minute=make('นาที (00–59)',60,m);
   const sync=()=>{
    const complete=hour.value!==''&&minute.value!=='';
    hour.setCustomValidity((hour.value!==''||minute.value!=='')&&!complete?'กรุณาเลือกชั่วโมงและนาทีให้ครบ':'');
    input.value=complete?hour.value+':'+minute.value:'';
    input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
   };
   const colon=document.createElement('span');colon.textContent=':';colon.setAttribute('aria-hidden','true');
   group.append(hour,colon,minute);input.after(group);input.type='hidden';input.dataset.timeEnhanced='true';
   bindings.set(input,[hour,minute]);
   hour.addEventListener('change',sync);minute.addEventListener('change',sync);
   input.closest('form')?.addEventListener('reset',()=>setTimeout(()=>{hour.value=h||'';minute.value=m||'';sync()},0));
  });
  inputs.filter(input=>input.dataset.timeEnhanced).forEach(input=>{
   const controls=bindings.get(input);if(!controls)return;
   for(const select of controls){const disabled=input.disabled||input.readOnly;if(select.disabled!==disabled)select.disabled=disabled}
  });
 }
 new MutationObserver(records=>{
  for(const record of records){
   if(record.type==='attributes'&&record.target.matches(selector))pending.add(record.target);
   for(const node of record.addedNodes||[])if(node.nodeType===1&&(node.matches(selector)||node.querySelector(selector)))pending.add(node);
  }
  if(pending.size&&!queued){queued=true;queueMicrotask(()=>{queued=false;for(const root of pending)if(root.isConnected)enhance(root);pending.clear();});}
 }).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','readonly']});
 enhance();
})();
