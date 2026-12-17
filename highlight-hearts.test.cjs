const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const modulePromise=import('data:text/javascript;base64,'+fs.readFileSync(require.resolve('./highlight-hearts.js')).toString('base64'));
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
