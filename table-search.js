// Enhance both live pages and same-origin table windows without replacing their filters.
export function installTableSearch(win=window){
 const doc=win.document;
 if(!doc.body||doc.getElementById('table-search-styles'))return;
 const style=doc.createElement('style');style.id='table-search-styles';
 style.textContent=`
 .table-search-bar{display:grid!important;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:18px;width:100%;margin:18px 0;box-sizing:border-box}
 .table-search-bar>label,.table-search-bar>[role=status]{margin:0!important;white-space:nowrap;line-height:1.5}
 .table-search-bar>input{display:block!important;width:100%!important;min-width:0!important;max-width:none!important;margin:0!important;padding:10px 12px!important;border:1px solid #cedde3;border-radius:10px;background:white;color:#173746;font:inherit;box-sizing:border-box}
 .table-search-bar>label{font-size:14px;color:#173746}.table-search-bar>[role=status]{font-size:13px;color:#647c88}
 .list-panel>.table-search-bar{padding:0 22px;margin:20px 0}
 .table-search-empty{color:#647c88;margin:12px 0}.table-search-empty[hidden]{display:none}
 @media(max-width:600px){.list-panel>.table-search-bar{padding:0 14px;margin:16px 0}.table-search-bar{gap:10px}.table-search-bar>label{font-size:12px}.table-search-bar>[role=status]{font-size:11px}.table-search-bar>input{font-size:12px;padding:10px 8px!important}}
 @media print{.table-search-bar,.table-search-empty{display:none!important}}
 `;doc.head.append(style);
 const states=new Map();let serial=0,queued=false;
 const norm=value=>String(value||'').normalize('NFC').toLocaleLowerCase('th').trim();
 const setText=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
 function rowsOf(table){return [...table.tBodies].flatMap(body=>[...body.rows]).filter(row=>!(row.cells.length===1&&row.cells[0].colSpan>1&&/ไม่พบ|ไม่มี|ยังโหลด|กำลังโหลด/.test(row.textContent)));}
 function rowText(row){return norm(row.textContent+' '+[...row.querySelectorAll('input,textarea,select')].map(el=>el.tagName==='SELECT'?el.selectedOptions[0]?.textContent:el.value).join(' '));}
 function bind(table){
  if(table.matches('.followup-table')||table.querySelector('#followups'))return;
  if(table.querySelector('#standby-rows'))return; // Already has this exact layout and native counts.
  const wrap=table.parentElement.matches('.table-wrap,.wrap,.inventory-table-wrap')||table.id==='report-table'?table.parentElement:table;
  const scope=wrap.parentElement;
  const input=table.id==='report-table'?doc.querySelector('#report-search'):scope.querySelector('#search,#member-search,input[type="search"]');
  // Only reuse a nearby native control; never steal another table's search.
  const native=input&&!input.closest('.table-search-bar')&&!input.closest('table')?input:null;
  const bar=doc.createElement('div');bar.className='table-search-bar'+(native?.id==='report-search'?' toolbar':'');
  const label=doc.createElement('label');label.textContent=table.querySelector('#member-rows')?'ค้นหาสมาชิก':'ค้นหาข้อมูล';
  const search=native||doc.createElement('input');search.type='search';if(!search.id)search.id='table-search-'+(++serial);
  label.htmlFor=search.id;
  const headers=[...table.querySelectorAll('thead th')].map(el=>el.textContent.replace(/[↕↑↓▼▲]/g,'').trim()).filter(t=>t&&!/^(แก้ไข|จัดการ|ครั้ง)$/.test(t));
  // Use the table's own columns, rather than a directory-specific hint.
  search.placeholder=(headers.length?headers.join(' · '):'ข้อความในตาราง')+'…';search.setAttribute('aria-label',label.textContent);
  const count=native?.id==='report-search'?doc.querySelector('#count'):doc.createElement('span');
  count.setAttribute('role','status');count.setAttribute('aria-live','polite');
  const oldLabel=native&&scope.querySelector('label[for="'+search.id+'"]');
  const parentLabel=native?.closest('label');
  bar.append(label,search,count);wrap.before(bar);
  if(oldLabel&&oldLabel!==label)oldLabel.remove();
  if(parentLabel&&!parentLabel.contains(search))parentLabel.remove();
  const empty=doc.createElement('p');empty.className='table-search-empty';empty.textContent='ไม่พบข้อมูลที่ตรงกับคำค้นหา';empty.hidden=true;if(!native)wrap.after(empty);
  const state={table,bar,search,count,empty,native:!!native};states.set(table,state);
  search.addEventListener('input',()=>update(state));
 }
 function update(s){
  const rows=rowsOf(s.table);
  if(!s.native){
   const query=norm(s.search.value);let matched=0;
   // Keep rowspan groups together, so filtering never breaks a merged-cell table.
   for(const body of s.table.tBodies){const group=[...body.rows].filter(r=>rows.includes(r));let end=0;
    for(let i=0;i<group.length;i=end){end=i+1;for(let j=i;j<end;j++)for(const cell of group[j].cells)end=Math.min(group.length,Math.max(end,j+(cell.rowSpan||group.length-j)));
     const batch=group.slice(i,end),show=!query||batch.some(row=>rowText(row).includes(query));
     for(const row of batch){if(row.hidden===show)row.hidden=!show;if(show)matched++;}
    }
   }
   s.empty.hidden=!rows.length||matched>0;setText(s.count,`แสดง ${matched} จาก ${rows.length} รายการ`);
  }else if(s.search.id!=='report-search'){
   const total=s.table.dataset.searchTotal??rows.length,matched=s.table.dataset.searchMatched??rows.length;
   setText(s.count,`แสดง ${matched} จาก ${total} รายการ`);
  }
 }
 function refresh(){queued=false;for(const [table,s] of states)if(!table.isConnected){s.bar.remove();s.empty.remove();states.delete(table);}for(const table of doc.querySelectorAll('table'))if(!states.has(table))bind(table);for(const s of states.values())update(s);}
 const queue=()=>{if(!queued){queued=true;win.queueMicrotask(refresh);}};
 new win.MutationObserver(queue).observe(doc.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-search-total','data-search-matched']});
 doc.addEventListener('input',e=>{if(e.target.closest('table'))queue();});doc.addEventListener('change',queue);refresh();
}
