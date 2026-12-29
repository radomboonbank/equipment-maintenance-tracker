export const voltageMessage='crod-newyear-voltage';
export const voltageDates=[2025,2026].map(year=>Array.from({length:10},(_,i)=>i<5?year+'-12-'+(27+i):(year+1)+'-01-0'+(i-4)));
export function voltageDateLabel(date){
 const [year,month,day]=date.split('-').map(Number);
 return day+' '+(month===12?'ธค':'มค')+' '+(year+543);
}
export function createVoltageBridge({origin,getSession,onActivity}){
 const pages=new Map();
 const send=(page,data)=>{if(!page.closed)page.postMessage({type:voltageMessage,...data},origin);};
 function register(page){const s=getSession();if(page&&s.user)pages.set(page,{uid:s.user.uid,generation:s.generation});}
 function invalidate(){for(const [page,b] of pages){b.stop?.();send(page,{event:'ended'});}pages.clear();}
 async function handle(event){
  const m=event.data,page=event.source,b=pages.get(page);
  if(event.origin!==origin||m?.type!==voltageMessage||!b)return;
  const session=()=>{
   const s=getSession();
   if(pages.get(page)!==b||s.generation!==b.generation||s.user?.uid!==b.uid||s.cloud?.auth.currentUser?.uid!==b.uid)throw Error('กรุณาเข้าสู่ระบบใหม่');
   return s;
  };
  try{
   const s=session();onActivity();session();const f=s.cloud;
   const writable=s.role==='admin'&&['super admin','king admin'].includes(s.duty);
   if(m.action==='activity')return;
   if(m.action==='listen'){
    b.stop?.();
    b.stop=f.onSnapshot(f.collection(f.db,'NewYearVoltageImages'),snap=>{
     try{session();send(page,{event:'snapshot',writable,images:snap.docs.filter(d=>voltageDates.flat().includes(d.id)).map(d=>({date:d.id,...d.data()}))});}catch{}
    },error=>send(page,{event:'error',error:error.message}));
    return;
   }
   if(!writable||m.action!=='upload'||!voltageDates.flat().includes(m.date))throw Error('ไม่มีสิทธิ์หรือวันที่ไม่ถูกต้อง');
   const file=m.file;
   if(!(file instanceof File)||!file.size||file.size>20*1024*1024||file.name.length>255||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('เลือกภาพ JPG, PNG หรือ WebP ขนาดไม่เกิน 20 MB');
   if(b.uploading)throw Error('กำลังอัปโหลดรูป');
   b.uploading=true;
   try{
    const storage=await import('https://www.gstatic.com/firebasejs/13.0.0/firebase-storage.js');
    session();
    const dbRef=f.doc(f.db,'NewYearVoltageImages',m.date);
    const before=await f.getDoc(dbRef);
    const previous=before.exists()?before.data().path:null;
    const path='newyear-voltage/'+m.date+'/'+crypto.randomUUID();
    const ref=storage.ref(storage.getStorage(),path);
    await storage.uploadBytes(ref,file,{contentType:file.type,contentDisposition:'inline'});
    session();
    const url=await storage.getDownloadURL(ref);
    await f.runTransaction(f.db,async tx=>{
     const snap=await tx.get(dbRef);session();
     if((snap.exists()?snap.data().path:null)!==previous)throw Error('มีผู้แก้ไขรูปอื่นก่อน กรุณาลองใหม่');
     tx.set(dbRef,{name:file.name,path,url,updatedBy:b.uid,updatedAt:f.serverTimestamp()});
    });
    let warning='';
    if(previous)try{await storage.deleteObject(storage.ref(storage.getStorage(),previous));}catch(error){if(error.code!=='storage/object-not-found')warning='อัปโหลดสำเร็จ แต่ลบรูปเดิมไม่สำเร็จ';}
    send(page,{event:'uploaded',warning});
   }finally{b.uploading=false;}
  }catch(error){send(page,{event:'error',error:error.message});}
 }
 return {register,invalidate,handle};
}
