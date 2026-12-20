export function topPeakRows(sheets,metric='mw',year=''){
 return sheets.filter(s=>!year||String(s.year)===String(year)).flatMap(s=>s.rows.map(r=>({...r,year:s.year}))).filter(r=>Number.isFinite(r[metric])).sort((a,b)=>b[metric]-a[metric]||a.date.localeCompare(b.date)).slice(0,5);
}
function validateDate(value){
 const date=String(value||''),validDate=/^(20\d{2})-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;
 if(!validDate)throw Error('กรุณาเลือกวันที่ให้ถูกต้อง');
 return date;
}
export function validateDailyPeak(value){
 const date=validateDate(value.date);
 for(const key of ['eveningTime','systemTime'])if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value[key]||''))throw Error('กรุณาระบุเวลาทั้งสองประเภท');
 for(const key of ['mw','peak'])if(value[key]===''||value[key]==null||!Number.isFinite(Number(value[key]))||Number(value[key])<0||Number(value[key])>1000000)throw Error('กรุณาระบุค่า MW ระหว่าง 0–1,000,000');
 return {date,eveningTime:value.eveningTime,mw:Number(value.mw),systemTime:value.systemTime,peak:Number(value.peak)};
}
export function mergeDailyPeaks(base,updates){
 const book=structuredClone(base);
 for(const row of updates){
  const date=validateDate(row.date),year=Number(date.slice(0,4))+543;
  let sheet=book.sheets.find(s=>s.year===year);
  if(row.deleted===true){if(sheet)sheet.rows=sheet.rows.filter(r=>r.date!==date);continue;}
  const clean=validateDailyPeak(row);
  if(!sheet){sheet={year,rows:[]};book.sheets.push(sheet);}
  const i=sheet.rows.findIndex(r=>r.date===date);
  if(i<0)sheet.rows.push(clean);else sheet.rows[i]=clean;
  sheet.rows.sort((a,b)=>a.date.localeCompare(b.date));
 }
 book.sheets.sort((a,b)=>a.year-b.year);return book;
}
export function createDailyPeakStore(c){
 async function authorize(username,password){
  if(!c.auth.currentUser||username.trim())await c.authenticate(username.trim(),password);
  const user=c.auth.currentUser,account=await c.getDoc(c.doc(c.db,'DatabaseLogin',user.uid)),data=account.data();
  if(!data||!(data.role==='admin'&&['super admin','king admin'].includes(data.duty)||data.role==='editor'&&data.duty==='cac term'))throw Error('บัญชีนี้ไม่มีสิทธิ์เพิ่ม แก้ไข หรือลบข้อมูล');
  return user;
 }
 function writeRow(row,user,revision,replace){
  return c.runTransaction(c.db,async transaction=>{
   const ref=c.doc(c.db,'DailyPeaks',row.date),old=await transaction.get(ref),previous=old.exists()?old.data():null;
   if(previous&&!previous.deleted&&!replace)throw Error('วันที่นี้มีข้อมูลแล้ว กรุณายืนยันแทนที่');
   if((previous?.revision??0)!==revision)throw Error('ข้อมูลถูกแก้ไขจากอีกหน้า กรุณาปิดและเปิดฟอร์มใหม่');
   if(row.deleted&&previous?.deleted)throw Error('ข้อมูลวันที่นี้ถูกลบแล้ว');
   transaction.set(ref,{...row,revision:revision+1,updatedBy:user.uid,updatedAt:c.serverTimestamp()});
   return revision+1;
  });
 }
 return {
  listen(next,error){return c.onSnapshot(c.collection(c.db,'DailyPeaks'),snap=>next(snap.docs.map(d=>d.data())),error);},
  async save(value,{username='',password='',replace=false,revision=0}={}){
   const row=validateDailyPeak(value);
   const user=await authorize(username,password);
   return writeRow(row,user,revision,replace);
  },
  async remove(date,{username='',password='',revision=0}={}){
   const row={date:validateDate(date),deleted:true};
   const user=await authorize(username,password);
   return writeRow(row,user,revision,true);
  }
 };
}
export async function connectDailyPeaks(){
 const base='https://www.gstatic.com/firebasejs/13.0.0/';
 const [app,auth,fs]=await Promise.all(['firebase-app.js','firebase-auth.js','firebase-firestore.js'].map(name=>import(base+name)));
 const instance=app.getApps().length?app.getApp():app.initializeApp(window.GRID_FIREBASE_CONFIG),a=auth.getAuth(instance),db=fs.getFirestore(instance);
 return createDailyPeakStore({...fs,db,auth:a,async authenticate(username,password){const {credential,loginEmail}=await import('./utils.js');await auth.setPersistence(a,auth.inMemoryPersistence);await auth.signInWithEmailAndPassword(a,loginEmail(username),await credential(username,password));}});
}
