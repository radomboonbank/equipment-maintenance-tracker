import {canManageRepairs} from './equipment-repair-store.js?v=20261206-repair-history';
import {historyTime,recordHistoryHtml} from './record-history.js?v=20261115-no-work-status';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const day=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?`${value.slice(8)}/${value.slice(5,7)}/${Number(value.slice(0,4))+543}`:value||'—';
function dialog(doc,title){
 const box=doc.createElement('dialog');box.className='repair-history-dialog';
 box.style.cssText='width:min(1400px,96vw);max-height:92vh;padding:24px;border:1px solid #cbdde5;border-radius:16px;background:#f3f7fa;color:#193c50';
 box.innerHTML=`<style>.repair-history-dialog{font:16px "Noto Sans Thai",Tahoma,sans-serif}.repair-history-dialog header{display:flex;align-items:center;justify-content:space-between;gap:16px}.repair-history-dialog h2{font-size:24px}.repair-history-dialog button,.repair-history-dialog input,.repair-history-dialog textarea{font:inherit;padding:10px;border:1px solid #cbdde5;border-radius:8px}.repair-history-dialog button{cursor:pointer}.repair-history-dialog label{display:block;margin:16px 0}.repair-history-dialog textarea{display:block;width:100%;min-height:100px}.repair-history-dialog table{width:100%;border-collapse:collapse;background:white}.repair-history-dialog th,.repair-history-dialog td{padding:12px;border-bottom:1px solid #dce6eb;text-align:left;vertical-align:top}.repair-history-dialog p{white-space:pre-wrap;overflow-wrap:anywhere}.repair-history-dialog [role=alert]{color:#b42318}.repair-history-dialog details{min-width:240px}.repair-history-dialog summary{cursor:pointer;color:#087f83}</style><header><h2>${esc(title)}</h2><button type="button" data-close>ปิด ×</button></header><div data-content></div>`;
 box.querySelector('[data-close]').onclick=()=>box.close();box.addEventListener('close',()=>box.remove(),{once:true});doc.body.append(box);box.showModal();return box;
}
export function openRepairCompletion(doc,record,store,onSaved){
 const box=dialog(doc,'แก้ไขแล้ว · เก็บเข้าประวัติ'),content=box.querySelector('[data-content]');
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 content.innerHTML=`<p>${esc(record.station)} · ${esc(record.equipment)}</p><p>เก็บข้อมูลรายการที่บันทึกล่าสุดเข้าหัวข้อ 7 และนำออกจากรายการปัจจุบัน หากมีข้อมูลที่เพิ่งแก้ในฟอร์ม กรุณาบันทึกก่อน</p><form><label>วันที่แก้ไขเสร็จ <input type="date" name="date" required value="${today}"></label><label>รายละเอียดการแก้ไข<textarea name="note" maxlength="4000"></textarea></label><p role="alert"></p><button type="submit" class="primary">ยืนยันแก้ไขแล้ว</button></form>`;
 const form=content.querySelector('form');let busy=false;
 form.onsubmit=async e=>{e.preventDefault();if(busy||!form.reportValidity())return;busy=true;const buttons=[...box.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
  try{await store.complete(record,{date:form.elements.date.value,note:form.elements.note.value});box.close();onSaved();}
  catch(error){form.querySelector('[role=alert]').textContent=error.code==='permission-denied'?'ไม่มีสิทธิ์บันทึกประวัติ':error.message;}
  finally{busy=false;buttons.forEach(b=>b.disabled=false);}
 };
}
export function repairHistoryDetails(record){
 const r=record.record||{};
 const fields=[['รหัสรายการ',r.code],['วันที่รับแจ้ง',day(r.date)],['ประเภทเหตุการณ์',r.eventPrimary||r.eventType],['ชนิดอุปกรณ์',r.eventSecondary||r.category],['สาเหตุ / รายละเอียด',r.cause],['แนวทางการแก้ไข',r.repairPlan?.approach||r.solution],['ผู้รับผิดชอบ',r.repairPlan?.responsible||r.owner],['รายละเอียดการแก้ไขเสร็จ',record.note],['ผู้เก็บเข้าประวัติ',record.archivedByName],['เวลาที่เก็บเข้าประวัติ',historyTime(record.archivedAt)]];
 return fields.map(([label,value])=>`<p><strong>${label}</strong><br>${esc(value||'—')}</p>`).join('')+(r.followups||[]).map((f,i)=>`<p><strong>ติดตามครั้งที่ ${i+1}</strong><br>${esc([day(f.date),f.time,f.informant,f.details].filter(Boolean).join(' · '))}</p>`).join('')+recordHistoryHtml(r);
}
export const repairHistoryUsername=r=>r.archivedByUsername||(r.record?.history||[]).slice().reverse().find(h=>h.by)?.by||'—';
export function openRepairHistory(doc,store,session){
 const box=dialog(doc,'ประวัติ อุปกรณ์ที่แก้ไขแล้ว'),content=box.querySelector('[data-content]');
 content.innerHTML='<label>ค้นหาประวัติ <input type="search" aria-label="ค้นหาประวัติ" placeholder="สถานี · อุปกรณ์ · รายละเอียด" style="width:100%"></label><p data-count>กำลังโหลดประวัติ…</p><p role="alert"></p><div style="overflow:auto"><table><thead><tr><th>วันที่และเวลาแก้ไขเสร็จ</th><th>สถานีไฟฟ้า</th><th>อุปกรณ์</th><th>รายละเอียด</th><th>username ผู้บันทึก</th></tr></thead><tbody></tbody></table></div>';
 let rows=[],busy=false;const search=content.querySelector('input'),body=content.querySelector('tbody'),error=content.querySelector('[role=alert]');
 function render(){const q=search.value.trim().toLocaleLowerCase('th'),filtered=rows.filter(r=>[r.record?.code,r.record?.station,r.record?.equipment,r.note,r.repairedDate,repairHistoryUsername(r)].some(v=>String(v??'').toLocaleLowerCase('th').includes(q))).sort((a,b)=>b.repairedDate.localeCompare(a.repairedDate)||String(b.id).localeCompare(a.id));
  content.querySelector('[data-count]').textContent=`${filtered.length} รายการ · อยู่ในประวัติ ${rows.filter(r=>r.state==='archived').length} · นำกลับแล้ว ${rows.filter(r=>r.state==='restored').length}`;
  body.innerHTML=filtered.map(r=>`<tr><td>${esc(day(r.repairedDate))}${r.record?.closure?.time?' · '+esc(r.record.closure.time)+' น.':''}</td><td>${esc(r.record?.station)}</td><td>${esc(r.record?.equipment)}</td><td><details><summary>ดูรายละเอียด</summary>${repairHistoryDetails(r)}${r.state==='archived'&&canManageRepairs(session())?`<button type="button" data-restore="${esc(r.id)}" ${busy?'disabled':''}>นำกลับรายการปัจจุบัน</button>`:''}</details></td><td>${esc(repairHistoryUsername(r))}</td></tr>`).join('')||'<tr><td colspan="5">ยังไม่มีประวัติที่ตรงกับการค้นหา</td></tr>';
 }
 search.oninput=render;
 const stop=store.listen(next=>{rows=next;render();},()=>{error.textContent='โหลดประวัติไม่สำเร็จ กรุณาตรวจการเชื่อมต่อและสิทธิ์';});box.addEventListener('close',stop,{once:true});
 body.onclick=async e=>{const button=e.target.closest('[data-restore]');if(!button||busy)return;const row=rows.find(r=>r.id===button.dataset.restore);if(!row||!canManageRepairs(session()))return;
  if(!doc.defaultView.confirm('นำ '+(row.record.equipment||row.record.code)+' กลับรายการปัจจุบันหรือไม่?'))return;
  busy=true;error.textContent='';render();try{await store.restore(row);}catch(err){error.textContent=err.code==='permission-denied'?'ไม่มีสิทธิ์นำรายการกลับ':err.message;}finally{busy=false;render();}
 };
 return box;
}
