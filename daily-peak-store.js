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
const peakSessionMessage='crod-daily-peak-session';
const canWritePeak=profile=>Boolean(profile&&(profile.role==='admin'&&['super admin','king admin'].includes(profile.duty)||profile.role==='editor'&&profile.duty==='cac term'));

export function createDailyPeakStore(c){
 async function authorize(username,password){
  if(!c.auth.currentUser||username.trim())await c.authenticate(username.trim(),password);
  const user=c.auth.currentUser,account=await c.getDoc(c.doc(c.db,'DatabaseLogin',user.uid)),data=account.data();
  if(!canWritePeak(data))throw Error('บัญชีนี้ไม่มีสิทธิ์เพิ่ม แก้ไข หรือลบข้อมูล');
  c.assertSession?.();
  return user;
 }
 function writeRow(row,user,revision,replace){
  return c.runTransaction(c.db,async transaction=>{
   const ref=c.doc(c.db,'DailyPeaks',row.date),old=await transaction.get(ref),previous=old.exists()?old.data():null;
   if(previous&&!previous.deleted&&!replace)throw Error('วันที่นี้มีข้อมูลแล้ว กรุณายืนยันแทนที่');
   if((previous?.revision??0)!==revision)throw Error('ข้อมูลถูกแก้ไขจากอีกหน้า กรุณาปิดและเปิดฟอร์มใหม่');
   if(row.deleted&&previous?.deleted)throw Error('ข้อมูลวันที่นี้ถูกลบแล้ว');
   c.assertSession?.();
   transaction.set(ref,{...row,revision:revision+1,updatedBy:user.uid,updatedAt:c.serverTimestamp()});
   return revision+1;
  });
 }
 return {
  async access(){
   const user=c.auth.currentUser;
   if(!user)return {state:'login'};
   const profile=(await c.getDoc(c.doc(c.db,'DatabaseLogin',user.uid))).data();
   c.assertSession?.();
   return {state:canWritePeak(profile)?'authorized':'denied',name:profile?.displayName||profile?.username||''};
  },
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
// The Dashboard holds the authenticated Firebase session. Only registered
// same-origin windows can request this feature's operations.
export function createPeakDashboardBridge({origin,getSession,onActivity=()=>{}}){
 const windows=new Map();
 const ended='เซสชัน Dashboard สิ้นสุดแล้ว กรุณาเข้าสู่ระบบและเปิดหน้าพีครายวันใหม่';
 function register(page){
  const {user,generation}=getSession();
  if(page&&user)windows.set(page,{uid:user.uid,generation});
 }
 function invalidate(){
  for(const page of windows.keys())if(!page.closed)page.postMessage({type:peakSessionMessage,event:'ended'},origin);
  windows.clear();
 }
 async function handle(event){
  const message=event.data;
  if(event.origin!==origin||message?.type!==peakSessionMessage||!windows.has(event.source))return;
  const page=event.source,binding=windows.get(page);
  const assertSession=()=>{
   const session=getSession();
   if(windows.get(page)!==binding||session.generation!==binding.generation||
    session.user?.uid!==binding.uid||session.cloud?.auth.currentUser?.uid!==binding.uid)throw Error(ended);
   return session;
  };
  const respond=payload=>{if(!page.closed)page.postMessage({type:peakSessionMessage,id:message.id,...payload},origin);};
  try{
   const {cloud}=assertSession();
   onActivity();
   assertSession();
   if(message.action==='activity')return;
   const store=createDailyPeakStore({...cloud,assertSession});
   const {revision,replace}=message.options||{};
   let result;
   if(message.action==='access')result=await store.access();
   else if(message.action==='save')result=await store.save(message.value,{revision,replace});
   else if(message.action==='remove')result=await store.remove(message.value,{revision});
   else return;
   respond({result});
  }catch(error){respond({error:{message:error.message,code:error.code||''}});}
 }
 return {register,invalidate,handle};
}

export function createPeakSessionClient(runtime,opener){
 const origin=runtime.location.origin,pending=new Map(),endListeners=new Set();
 let next=0,ended=false,lastActivity=0;
 const expired='เซสชัน Dashboard สิ้นสุดแล้ว กรุณาเข้าสู่ระบบและเปิดหน้าพีครายวันใหม่';
 runtime.addEventListener('message',event=>{
  if(event.origin!==origin||event.source!==opener||event.data?.type!==peakSessionMessage)return;
  const message=event.data;
  if(message.event==='ended'){
   ended=true;
   for(const request of pending.values()){runtime.clearTimeout(request.timer);request.reject(Error(expired));}
   pending.clear();
   for(const listener of endListeners)listener();
   return;
  }
  const request=pending.get(message.id);
  if(!request)return;
  pending.delete(message.id);runtime.clearTimeout(request.timer);
  if(message.error)request.reject(Object.assign(Error(message.error.message),{code:message.error.code}));
  else request.resolve(message.result);
 });
 function send(action,value,options){
  if(ended||opener.closed)return Promise.reject(Error(expired));
  const id=++next;
  return new Promise((resolve,reject)=>{
   const timer=runtime.setTimeout(()=>{
    pending.delete(id);reject(Error('ติดต่อ Dashboard ไม่ได้ กรุณาตรวจการเชื่อมต่อหรือเปิดหน้าพีครายวันใหม่'));
   },action==='access'?8000:60000);
   pending.set(id,{resolve,reject,timer});
   opener.postMessage({type:peakSessionMessage,id,action,value,options},origin);
  });
 }
 for(const event of ['pointerdown','pointermove','keydown','input','scroll','touchstart'])runtime.document.addEventListener(event,e=>{
  if(!e.isTrusted||ended||opener.closed||Date.now()-lastActivity<15000)return;
  lastActivity=Date.now();opener.postMessage({type:peakSessionMessage,action:'activity'},origin);
 },{capture:true,passive:true});
 return {
  access:()=>send('access'),save:(value,options)=>send('save',value,{revision:options?.revision,replace:options?.replace}),
  remove:(date,options)=>send('remove',date,{revision:options?.revision}),
  onEnd(listener){endListeners.add(listener);}
 };
}

export async function connectDailyPeaks(){
 const base='https://www.gstatic.com/firebasejs/13.0.0/';
 const [app,auth,fs]=await Promise.all(['firebase-app.js','firebase-auth.js','firebase-firestore.js'].map(name=>import(base+name)));
 const instance=app.getApps().length?app.getApp():app.initializeApp(window.GRID_FIREBASE_CONFIG),a=auth.getAuth(instance),db=fs.getFirestore(instance);
 const store=createDailyPeakStore({...fs,db,auth:a,async authenticate(username,password){const {credential,loginEmail}=await import('./utils.js');await auth.setPersistence(a,auth.inMemoryPersistence);await auth.signInWithEmailAndPassword(a,loginEmail(username),await credential(username,password));}});
 if(new URLSearchParams(window.location.search).get('dashboard')==='1'&&window.opener){
  return {...store,...createPeakSessionClient(window,window.opener),dashboardSession:true};
 }
 return store;
}
