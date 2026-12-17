const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const modulePromise=import('data:text/javascript;base64,'+fs.readFileSync(require.resolve('./highlight-hearts.js')).toString('base64'));
test('hover text contains only names and follows optimistic add/remove',async()=>{
 const {heartNames}=await modulePromise;
 const entry={users:new Set(['other','unknown']),pending:null},names=new Map([['other','ผู้ใช้งาน ทดสอบ']]);
 assert.equal(heartNames(entry,'me','ชื่อ ของฉัน',names),'ผู้ใช้งาน ทดสอบ');
 entry.pending=true;assert.match(heartNames(entry,'me','ชื่อ ของฉัน',names),/ชื่อ ของฉัน/);
 entry.users.add('me');entry.pending=false;assert.equal(heartNames(entry,'me','ชื่อ ของฉัน',names),'ผู้ใช้งาน ทดสอบ');
 assert.equal(heartNames({users:new Set(),pending:null},'me','ชื่อ ของฉัน',names),'');
});
test('names resolve from public login profiles without exposing account IDs in the tooltip',async()=>{
 const {createHighlightHearts}=await modulePromise;
 const tooltip={};const button={dataset:{highlightHeart:'event-1'},parentElement:{querySelector:()=>tooltip},setAttribute(){},querySelector(){return {}}};let listener,reads=0;
 const cloud={db:{},collection:()=>({}),doc:(db,collection,uid)=>({collection,uid}),getDoc:async ref=>{reads++;assert.equal(ref.collection,'publicLoginStats');return {exists:()=>true,data:()=>({displayName:'ผู้กด หัวใจ'})}},onSnapshot(ref,next){listener=next;return ()=>{}}};
 const hearts=createHighlightHearts({root:()=>({querySelectorAll:()=>[button]}),session:()=>({cloud,user:{uid:'me'},displayName:'ชื่อ ฉัน',role:'viewer'}),notify(){}});
 hearts.sync();listener({docs:[{id:'private-user-id'}]});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(button.title,'');assert.equal(tooltip.textContent,'ผู้กด หัวใจ');assert.equal(tooltip.hidden,false);listener({docs:[{id:'private-user-id'}]});assert.equal(reads,1);hearts.reset();
});
test('optimistic counts do not double count a realtime snapshot of the pending heart',async()=>{
 const {heartView}=await modulePromise;
 const entry={users:new Set(['other']),pending:true};
 assert.deepEqual(heartView(entry,'me'),{count:2,liked:true,pending:true});
 entry.users.add('me');assert.equal(heartView(entry,'me').count,2);
 entry.pending=false;assert.equal(heartView(entry,'me').count,1);
});
test('a failed write restores the saved state, and a new session ignores stale completion',async()=>{
 const {createHighlightHearts}=await modulePromise;
 const button={dataset:{highlightHeart:'event-1'},attributes:{},setAttribute(k,v){this.attributes[k]=v},querySelector(){return this.count??=( {textContent:''})}};
 let listener,rejectWrite,resolveWrite,uid='me';const notices=[];
 const cloud={db:{},collection:()=>({}),doc:()=>({}),serverTimestamp:()=>({}),onSnapshot(ref,next){listener=next;return ()=>{}},runTransaction:()=>new Promise((resolve,reject)=>{resolveWrite=resolve;rejectWrite=reject})};
 const hearts=createHighlightHearts({root:()=>({querySelectorAll:()=>[button]}),session:()=>({cloud,user:{uid},role:'viewer'}),notify:message=>notices.push(message)});
 hearts.sync();listener({docs:[]});const pending=hearts.toggle('event-1');
 assert.equal(button.attributes['aria-pressed'],'true');assert.equal(button.count.textContent,'1');assert(button.disabled);
 rejectWrite(Error('offline'));await pending;
 assert.equal(button.attributes['aria-pressed'],'false');assert.equal(button.count.textContent,'0');assert.equal(notices.length,1);assert(!button.disabled);
 const stale=hearts.toggle('event-1');uid='someone-else';hearts.sync();listener({docs:[]});resolveWrite();await stale;
 assert.equal(button.attributes['aria-pressed'],'false');assert.equal(button.count.textContent,'0');hearts.reset();
});
