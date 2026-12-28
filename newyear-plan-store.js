export const planMessage='crod-newyear-plan';
const valid=p=>p&&typeof p.id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(p.id)&&Number.isInteger(p.start)&&p.start>=0&&p.start<15840&&(p.end===null||Number.isInteger(p.end)&&p.end>p.start&&p.end<=15840);
const overlap=(a,b)=>a.start<(b.end??Infinity)&&(a.end??Infinity)>b.start;
export function changePeriods(rows,{action,period,previous}){
 if(!valid(period))throw Error('Invalid period');
 const old=rows.find(p=>p.id===period.id);
 if(action==='import'&&old){
  if(old.start===period.start&&old.end===period.end)return rows;
  throw Error('Existing period differs from local data');
}
 if(action!=='import'&&(old?.id!==previous?.id||old?.start!==previous?.start||old?.end!==previous?.end))throw Error('Data changed. Reopen the latest entry.');
 if(action==='delete')return rows.filter(p=>p.id!==period.id);
 if(rows.some(p=>p.id!==period.id&&overlap(p,period)))throw Error('Overlapping outage period');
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
     try{session();send(page,{event:'snapshot',writable,periods:snap.docs.flatMap(d=>d.data().periods.filter(valid).map(p=>({...p,line:Number(d.id)}))).filter(p=>Number.isInteger(p.line)&&p.line>=0&&p.line<15)});}catch{}
    },error=>send(page,{event:'error',error:error.message}));
    return;
   }
   if(!writable)throw Error('Read-only account');
   if(!['save','delete','import'].includes(m.action)||!Number.isInteger(m.line)||m.line<0||m.line>=15)throw Error('Invalid operation');
   const ref=f.doc(f.db,'NewYearLinePlans',String(m.line));
   await f.runTransaction(f.db,async tx=>{
    const snap=await tx.get(ref);session();
    const data=snap.exists()?snap.data():null;
    const rows=data?.periods??[],deletedIds=data?.deletedIds??[];
    if(deletedIds.includes(m.period?.id)){
     if(m.action==='import'||m.action==='delete')return;
     throw Error('Period was deleted. Reopen the latest entry.');
    }
    const next=changePeriods(rows,m);
    if(next!==rows)tx.set(ref,{periods:next,deletedIds:m.action==='delete'?[...deletedIds,m.period.id]:deletedIds,revision:(data?.revision??0)+1,updatedBy:b.uid,updatedAt:f.serverTimestamp()});
   });
   send(page,{id:m.id,result:true});
  }catch(error){send(page,{id:m.id,event:m.action==='listen'?'error':undefined,error:error.message});}
 }
 return {register,invalidate,handle};
}
