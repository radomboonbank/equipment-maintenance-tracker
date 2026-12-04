const headers=['ลำดับ','ประเภทสัญญา','PNAME','ชื่อโรงไฟฟ้า','MEANAME','FK_MEASUREMENT','จ่ายเข้า สฟ.','MW สัญญา','อยู่จังหวัด','ภูมิภาค/ศูนย์','จุดเชื่อมต่อ/เส้นทาง','kV-MV','ศูนย์ กฟภ.','MV Control','เบอร์โทรศัพท์'];
export function parsePlantDatabase(input){
 if(input?.schemaVersion!==9||!Array.isArray(input.columns)||input.columns.length!==headers.length||new Set(input.columns).size!==headers.length||!headers.every(h=>input.columns.includes(h))||!Array.isArray(input.rows)||!input.rows.length||input.rows.length>400)throw Error('ไฟล์ต้องเป็น plant-database รุ่น 9 จำนวน 1–400 รายการ และมีคอลัมน์ครบ');
 const codes=new Set();
 return input.rows.map((row,index)=>{
  if(!Array.isArray(row)||row.length!==headers.length||row.some(v=>v!==null&&!['string','number'].includes(typeof v)))throw Error('รูปแบบข้อมูลไม่ถูกต้องที่แถว '+(index+1));
  const source=Object.fromEntries(input.columns.map((h,i)=>[h,row[i]]));
  const text=h=>String(source[h]??'').trim(), code=text('PNAME');
  if(!code||/[\/]/.test(code)||code.length>100||codes.has(code.toUpperCase()))throw Error('รหัสโรงไฟฟ้าว่าง ไม่ถูกต้อง หรือซ้ำ: '+code);
  codes.add(code.toUpperCase());
  const raw=source['MW สัญญา'],mw=raw===null||String(raw).trim()===''?null:Number(raw);
  if(mw!==null&&(!Number.isFinite(mw)||mw<0))throw Error('MW สัญญาไม่ถูกต้อง: '+code);
  const control=text('kV-MV');
  const data={date:'',region:text('ภูมิภาค/ศูนย์'),code,plant:text('ชื่อโรงไฟฟ้า'),mw,province:text('อยู่จังหวัด'),phone:text('เบอร์โทรศัพท์'),connection:text('จุดเชื่อมต่อ/เส้นทาง'),egatConnection:text('จ่ายเข้า สฟ.'),peaCenter:text('ศูนย์ กฟภ.'),kvControl:control==='kV'?'On':control==='Disable'?'Off':'',note:['ลำดับ','ประเภทสัญญา','MEANAME','FK_MEASUREMENT','kV-MV','MV Control'].map(h=>h+': '+text(h)).join('\n')};
  const limits={date:30,region:100,code:100,plant:500,province:100,phone:250,connection:2000,egatConnection:2000,peaCenter:100,note:2000};
  if(!data.plant||Object.entries(limits).some(([k,max])=>data[k].length>max))throw Error('ชื่อโรงไฟฟ้าว่างหรือข้อมูลยาวเกินกำหนด: '+code);
  return {id:'spp-'+encodeURIComponent(code.toUpperCase()),rowOrder:index+1,data};
 });
}
export function mayImport(actor){return !!actor?.user&&(actor.role==='admin'&&['super admin','king admin'].includes(actor.duty)||actor.role==='editor'&&actor.duty==='cac term');}
export async function savePlantImport(cloud,session,rows){
 const uid=session().user?.uid;
 if(!mayImport(session()))throw Error('กรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์เพิ่มโรงไฟฟ้า');
 if(!rows.length||rows.length>400)throw Error('จำนวนรายการไม่ถูกต้อง');
 const existing=await cloud.getDocsFromServer(cloud.collection(cloud.db,'GenDispatch'));
 if(existing.docs.some(d=>d.id!=='_schema'))throw Error('ตารางมีข้อมูลอยู่แล้ว กรุณาตรวจสอบก่อนนำเข้า เพื่อป้องกันข้อมูลซ้ำ');
 const refs=rows.map(row=>cloud.doc(cloud.db,'GenDispatch',row.id));
 await cloud.runTransaction(cloud.db,async transaction=>{
  const snapshots=await Promise.all(refs.map(ref=>transaction.get(ref)));
  if(snapshots.some(s=>s.exists()))throw Error('มีรายการนี้แล้ว ยกเลิกการนำเข้าทั้งชุดเพื่อป้องกันข้อมูลซ้ำ');
  if(!mayImport(session())||session().user?.uid!==uid)throw Error('บัญชีหรือสิทธิ์เปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
  rows.forEach((row,i)=>transaction.set(refs[i],{schemaVersion:2,type:'gen-dispatch',rowOrder:row.rowOrder,data:row.data,createdBy:uid,createdAt:cloud.serverTimestamp(),updatedBy:uid,updatedAt:cloud.serverTimestamp(),revision:1}));
 });
 const saved=await cloud.getDocsFromServer(cloud.collection(cloud.db,'GenDispatch'));
 const byId=new Map(saved.docs.map(d=>[d.id,d.data()]));
 if(!rows.every(row=>{const d=byId.get(row.id);return d?.schemaVersion===2&&d.type==='gen-dispatch'&&d.rowOrder===row.rowOrder&&Object.entries(row.data).every(([key,value])=>d.data?.[key]===value);}))throw Error('ส่งคำสั่งบันทึกแล้ว แต่ตรวจสอบข้อมูลกลับไม่ครบ กรุณาตรวจตารางก่อนลองใหม่');
 return rows.length;
}
export function installSppImport(getCloud,session){
 const nav=document.getElementById('gen-dispatch-nav'),button=document.createElement('button');
 button.type='button';button.textContent='นำเข้า SPP (JSON)';nav.after(button);
 button.onclick=()=>{
  const dialog=document.createElement('dialog');dialog.setAttribute('aria-label','นำเข้ารายชื่อโรงไฟฟ้า SPP');
  dialog.style.cssText='width:min(1100px,94vw);max-height:90vh;padding:24px;border:1px solid #b9d7df;border-radius:14px;background:#fff;color:#123e52;font:18px sans-serif';
  dialog.innerHTML='<h2>นำเข้ารายชื่อโรงไฟฟ้า SPP</h2><p>เลือกไฟล์ plant-database JSON เพื่อตรวจข้อมูลก่อนบันทึก</p><label>ไฟล์ JSON <input type="file" accept=".json,application/json"></label><p role="status" style="white-space:pre-line"></p><div style="max-height:45vh;overflow:auto"><table style="width:100%;text-align:left"><thead><tr><th>รหัสโรงไฟฟ้า</th><th>ชื่อโรงไฟฟ้า</th><th>จังหวัด</th><th>MW สัญญา</th></tr></thead><tbody></tbody></table></div><p>ข้อมูลประเภทสัญญา ข้อมูลวัด และสถานะควบคุมต้นฉบับเก็บในหมายเหตุ วันที่เริ่มเว้นว่างตามไฟล์</p><div style="display:flex;gap:16px;justify-content:flex-end"><button type="button" data-close>ปิด</button><button type="button" data-save disabled>บันทึกทั้งหมดลง Firebase</button></div>';
  document.body.append(dialog);dialog.showModal();
  const file=dialog.querySelector('input'),status=dialog.querySelector('[role=status]'),save=dialog.querySelector('[data-save]'),close=dialog.querySelector('[data-close]'),tbody=dialog.querySelector('tbody');let rows=[],busy=false;
  close.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.oncancel=e=>{if(busy)e.preventDefault();};
  file.onchange=async()=>{rows=[];save.disabled=true;tbody.replaceChildren();try{if(!file.files[0])return;rows=parsePlantDatabase(JSON.parse(await file.files[0].text()));for(const row of rows){const tr=document.createElement('tr');for(const key of ['code','plant','province','mw']){const td=document.createElement('td');td.textContent=String(row.data[key]??'');td.style.cssText='padding:10px;border-bottom:1px solid #dce7eb';tr.append(td);}tbody.append(tr);}status.textContent=rows.length+' โรงไฟฟ้า · รวม '+rows.reduce((sum,r)=>sum+(r.data.mw??0),0).toLocaleString('th-TH',{maximumFractionDigits:3})+' MW'+(mayImport(session())?'':'\nกรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์เพิ่มโรงไฟฟ้า');save.disabled=!mayImport(session());}catch(error){status.textContent=error.message;}};
  save.onclick=async()=>{if(busy||!rows.length)return;busy=true;file.disabled=save.disabled=close.disabled=true;status.textContent='กำลังบันทึกและตรวจสอบข้อมูลใน Firebase…';try{const count=await savePlantImport(getCloud(),session,rows);status.textContent='บันทึกและตรวจสอบสำเร็จ '+count+' โรงไฟฟ้าใน Firebase แล้ว';rows=[];}catch(error){status.textContent=error.code==='permission-denied'?'ไม่มีสิทธิ์นำเข้า กรุณาตรวจสอบบัญชีที่เข้าสู่ระบบ':error.message;}finally{busy=false;close.disabled=false;file.disabled=false;save.disabled=!rows.length||!mayImport(session());}};
 };
}
