const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const months=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
export function peakDate(iso){return new Intl.DateTimeFormat('th-TH-u-ca-buddhist',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(iso+'T00:00:00+07:00'));}
const number=value=>typeof value==='number'?value.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}):'—';
export function selectPeakRows(rows,{month='',query='',sort='date',direction=-1}={}){
 const search=query.trim().toLowerCase();
 return rows.filter(row=>(!month||row.date.slice(5,7)===month)&&(!search||[row.date,peakDate(row.date),row.eveningTime,row.mw,row.systemTime,row.peak].join(' ').toLowerCase().includes(search)))
  .sort((a,b)=>direction*(sort==='mw'?(a.mw??-Infinity)-(b.mw??-Infinity):a.date.localeCompare(b.date))||b.date.localeCompare(a.date));
}
export function peakSummary(rows){
 const values=rows.filter(row=>typeof row.mw==='number');
 return {count:rows.length,highest:values.reduce((best,row)=>!best||row.mw>best.mw?row:best,null),average:values.length?values.reduce((sum,row)=>sum+row.mw,0)/values.length:null};
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id);let book,year,sort='date',direction=-1;
 $('month').innerHTML+=months.map((name,index)=>`<option value="${String(index+1).padStart(2,'0')}">${name}</option>`).join('');
 const render=()=>{
  const sheet=book.sheets.find(item=>item.year===year),rows=selectPeakRows(sheet.rows,{month:$('month').value,query:$('search').value,sort,direction}),summary=peakSummary(rows);
  $('years').innerHTML=book.sheets.map(item=>`<button type="button" data-year="${item.year}" aria-pressed="${item.year===year}">ปี ${item.year}</button>`).join('');
  $('period').textContent=sheet.period+' · วันที่ไม่มีข้อมูลในไฟล์จะไม่แสดงเป็นศูนย์';
  $('summary').innerHTML=`<article><span>วันที่แสดง</span><strong>${summary.count.toLocaleString('th-TH')} วัน</strong><small>จาก ${sheet.rows.length} วันในปีที่เลือก</small></article><article><span>Evening Peak สูงสุดในรายการที่แสดง</span><strong>${number(summary.highest?.mw)} MW</strong><small>${summary.highest?esc(peakDate(summary.highest.date)+' · '+(summary.highest.eveningTime||'—')+' น.'):'—'}</small></article><article><span>ค่าเฉลี่ย Evening Peak ในรายการที่แสดง</span><strong>${number(summary.average)} MW</strong></article>`;
  $('rows').innerHTML=rows.map(row=>`<tr${row.mw===summary.highest?.mw?' class="maximum"':''}><td>${esc(peakDate(row.date))}</td><td>${esc(row.eveningTime??'—')}</td><td>${number(row.mw)}</td><td>${esc(row.systemTime??'—')}</td><td>${esc(row.peak??'—')}</td></tr>`).join('')||'<tr><td colspan="5">ไม่พบข้อมูลตามเงื่อนไข</td></tr>';
  $('status').textContent=`แสดง ${rows.length} จาก ${sheet.rows.length} วัน · แถวสีฟ้าคือ Evening Peak สูงสุดในรายการที่แสดง`;
  $('source').textContent='แหล่งข้อมูล: '+book.sourceFile+' · ชีต '+year+' · ช่องว่างในไฟล์แสดงเป็น —';
 };
 $('years').addEventListener('click',event=>{const button=event.target.closest('[data-year]');if(!button)return;year=Number(button.dataset.year);$('month').value='';$('search').value='';render();});
 $('month').addEventListener('change',()=>{if(book)render();});$('search').addEventListener('input',()=>{if(book)render();});
 document.querySelectorAll('[data-sort]').forEach(button=>button.addEventListener('click',()=>{if(!book)return;direction=sort===button.dataset.sort?-direction:-1;sort=button.dataset.sort;render();}));
 document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>{window.close();if(!window.closed)location.href='./';}));
 fetch('./daily-peaks-data.json?v=20261217').then(response=>{if(!response.ok)throw Error();return response.json();}).then(data=>{book=data;year=Math.max(...book.sheets.map(sheet=>sheet.year));render();}).catch(()=>{$('status').textContent='โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้าเว็บเพื่อลองอีกครั้ง';});
}
