export const planMessage='crod-newyear-plan';
// Each pair is [Firestore document ID, label]. Display order must never renumber existing documents.
export const planGroups = [
  { id: 'main', name: 'แผนปลดหลัก', lines: [
    [0, '500 kV ภาชี2-จอมบึง'],
    [1, '500 kV อยุธยา4-ภาชี2 วงจร 3'],
    [2, '500 kV อยุธยา4-ท่าตะโก วงจร 3'],
    [15, '500 kV ฉะเชิงเทรา2-ปลวกแดง วงจร 1'],
    [16, '500 kV ฉะเชิงเทรา2-ปลวกแดง วงจร 2'],
    [3, '500 kV ฉะเชิงเทรา2-ปลวกแดง วงจร 3'],
    [4, '500 kV ปลวกแดง-วังน้อย วงจร 1'],
    [5, '500 kV ฉะเชิงเทรา2-หนองจอก วงจร 1'],
    [6, '230 kV อยุธยา4-สีคิ้ว3 วงจร 1'],
    [7, '115 kV ชัยบาดาล-ลพบุรี2']
  ] },
  { id: 'reserve', name: 'แผนปลดสำรอง', lines: [
    [8, '500 kV อยุธยา4-ภาชี2 วงจร 1'],
    [9, '500 kV อยุธยา4-ท่าตะโก วงจร 1'],
    [10, '500 kV ปลวกแดง-วังน้อย วงจร 2'],
    [11, '500 kV บางปะกง-ฉะเชิงเทรา2 วงจร 1'],
    [12, '500 kV บางละมุง2-ปลวกแดง วงจร 1'],
    [13, '500 kV วังน้อย-ไทรน้อย วงจร 1'],
    [14, '230 kV บางปะกง-หนองจอก วงจร 1']
  ] }
];
export const planLineNames = new Map(planGroups.flatMap(group => group.lines));

const nameKey = name => name.normalize('NFC').toLowerCase().replace(/\s+/g,'');
const validName = name => typeof name === 'string' && name.length <= 100 && name.trim() !== '' && !/[\x00-\x1f\x7f]/.test(name);
// Identical names in one group resolve to the same document, even with simultaneous submissions.
const lineId = (group,name) => group + '-' + encodeURIComponent(nameKey(name));
const isAddedId = id => typeof id === 'string' && /^(main|reserve)-[^/]+$/.test(id) && id.length <= 1000;
function isAddedLine(id,data){
 return isAddedId(id) && validName(data?.name) && planGroups.some(g=>g.id===data.group)
  && id===lineId(data.group,data.name) && typeof data.createdAt?.toMillis==='function';
}
async function addLine(f,{group,name},session){
 const plan=planGroups.find(g=>g.id===group);
 if(!plan)throw Error('ไม่พบแผนปลดสายส่ง');
 if(!validName(name))throw Error('กรุณาระบุชื่อสายส่งไม่เกิน 100 ตัวอักษร');
 name=name.trim().replace(/\s+/g,' ');
 const duplicate='มีสายส่งชื่อนี้ใน'+plan.name+'แล้ว';
 if(plan.lines.some(([,label])=>nameKey(label)===nameKey(name)))throw Error(duplicate);
 const id=lineId(group,name);
 const ref=f.doc(f.db,'NewYearLinePlans',id);
 await f.runTransaction(f.db,async tx=>{
  const snap=await tx.get(ref);
  const {user}=session();
  if(snap.exists())throw Error(duplicate);
  tx.set(ref,{group,name,createdAt:f.serverTimestamp(),periods:[],deletedIds:[],
   revision:1,updatedBy:user.uid,updatedAt:f.serverTimestamp()});
 });
 return id;
}

const valid=p=>p&&typeof p.id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(p.id)&&Number.isInteger(p.start)&&p.start>=0&&p.start<15840&&(p.end===null||Number.isInteger(p.end)&&p.end>p.start&&p.end<=15840);
export const sameTime=(a,b)=>a.start===b.start&&a.end===b.end;
export function findOverlap(rows,period){
 return rows.find(p=>p.id!==period.id && p.start<(period.end??Infinity) && period.start<(p.end??Infinity));
}
export function changePeriods(rows,{action,period,previous}){
 if(!valid(period))throw Error('Invalid period');
 const old=rows.find(p=>p.id===period.id);
 if(action==='import'&&old){
  if(sameTime(old,period))return rows;
  throw Error('Existing period differs from local data');
}
 if(action!=='import'&&(old?.id!==previous?.id||old?.start!==previous?.start||old?.end!==previous?.end))throw Error('Data changed. Reopen the latest entry.');
 if(action==='delete')return rows.filter(p=>p.id!==period.id);
 // Two clients may submit the same outage before the snapshot reaches both.
 if(action==='save'&&old&&sameTime(old,period))return rows;
 const conflict=findOverlap(rows,period);
 if(conflict){
  if(action==='save'&&!old&&sameTime(conflict,period))return rows;
  throw Error('ช่วงเวลาซ้อนกับรายการเดิม กรุณาตรวจสอบช่วงปลดของสายนี้');
 }
 return [...rows.filter(p=>p.id!==period.id),period].sort((a,b)=>a.start-b.start);
}
export function createPlanBridge({origin,getSession,onActivity}){
 const pages=new Map();
 const send=(page,data)=>{if(!page.closed)page.postMessage({type:planMessage,...data},origin)};
 function register(page){const s=getSession();if(page&&s.user)pages.set(page,{uid:s.user.uid,generation:s.generation});}
 function invalidate(){for(const [page,b] of pages){b.stop?.();send(page,{event:'ended'});}pages.clear();}
 async function handle(event){
  const m=event.data,page=event.source,b=pages.get(page);
  if(event.origin!==origin||m?.type!==planMessage||!b)return;
  const session=()=>{const s=getSession();if(pages.get(page)!==b||s.generation!==b.generation||s.user?.uid!==b.uid||s.cloud?.auth.currentUser?.uid!==b.uid)throw Error('Dashboard session ended');return s;};
  try{
   const s=session();onActivity();session();const f=s.cloud;
   const writable=s.role==='admin'&&['super admin','king admin'].includes(s.duty)||s.role==='editor'&&s.duty==='cac term';
   if(m.action==='activity')return;
   if(m.action==='listen'){
    b.stop?.();
    b.stop=f.onSnapshot(f.collection(f.db,'NewYearLinePlans'),{includeMetadataChanges:true},snap=>{
     if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
     try{
      session();
      const lines=[];
      const periods=snap.docs.flatMap(doc=>{
       const data=doc.data();
       let line=Number(doc.id);
       if(!planLineNames.has(line)||String(line)!==doc.id){
        if(!isAddedLine(doc.id,data))return [];
        line=doc.id;
        lines.push({id:line,group:data.group,name:data.name,created:data.createdAt.toMillis()});
       }
       return data.periods.filter(valid).map(p=>({...p,line}));
      });
      lines.sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));
      send(page,{event:'snapshot',writable,periods,lines});
     }catch{}
    },error=>send(page,{event:'error',error:error.message}));
    return;
   }
   if(!writable)throw Error('Read-only account');
   if(m.action==='addLine'){
    const result=await addLine(f,m,session);
    send(page,{id:m.id,result});
    return;
   }
   const fixed=planLineNames.has(m.line);
   if(!['save','delete','import'].includes(m.action)||(!fixed&&!isAddedId(m.line)))throw Error('Invalid operation');
   const ref=f.doc(f.db,'NewYearLinePlans',String(m.line));
   await f.runTransaction(f.db,async tx=>{
    const snap=await tx.get(ref);session();
    const data=snap.exists()?snap.data():null;
    if(!fixed&&!isAddedLine(m.line,data))throw Error('ไม่พบสายส่งในแผนนี้');
    const rows=data?.periods??[],deletedIds=data?.deletedIds??[];
    if(deletedIds.includes(m.period?.id)){
     if(m.action==='import'||m.action==='delete')return;
     throw Error('Period was deleted. Reopen the latest entry.');
    }
    const next=changePeriods(rows,m);
    if(next!==rows)tx.set(ref,{periods:next,deletedIds:m.action==='delete'?[...deletedIds,m.period.id]:deletedIds,revision:(data?.revision??0)+1,updatedBy:b.uid,updatedAt:f.serverTimestamp()},{merge:true});
   });
   send(page,{id:m.id,result:true});
  }catch(error){send(page,{id:m.id,event:m.action==='listen'?'error':undefined,error:error.message});}
 }
 return {register,invalidate,handle};
}
