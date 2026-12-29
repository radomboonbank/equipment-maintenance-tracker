const {test}=require('node:test'),assert=require('node:assert/strict');
test('voltage comparison includes twenty dates and the sample day',async()=>{
 const {voltageDates,voltageDateLabel}=await import('./newyear-voltage-store.js');
 assert.equal(voltageDates.flat().length,20);
 assert.equal(new Set(voltageDates.flat()).size,20);
 assert.deepEqual(voltageDates.map(d=>[d[0],d.at(-1)]),[['2025-12-27','2026-01-05'],['2026-12-27','2027-01-05']]);
 assert.equal(voltageDateLabel('2026-12-28'),'28 ธค 2569');
 assert.equal(voltageDateLabel('2027-01-05'),'5 มค 2570');
});
test('voltage bridge provides dates only to registered sessions and viewers cannot upload',async()=>{
 const {createVoltageBridge,voltageMessage}=await import('./newyear-voltage-store.js');
 const messages=[],page={closed:false,postMessage:m=>messages.push(m)};
 const origin='https://example.com',uid='viewer';
 const cloud={auth:{currentUser:{uid}},db:{},collection:()=>({}),onSnapshot:(_ref,next)=>{next({docs:[{id:'2026-12-28',data:()=>({name:'sample.jpg'})},{id:'2026-12-26',data:()=>({name:'outside.jpg'})}]});return ()=>{};}};
 const bridge=createVoltageBridge({origin,getSession:()=>({cloud,user:{uid},generation:1,role:'viewer'}),onActivity(){}});
 const message=action=>({origin,source:page,data:{type:voltageMessage,action,date:'2026-12-28'}});
 await bridge.handle(message('listen'));assert.equal(messages.length,0);
 bridge.register(page);await bridge.handle(message('listen'));
 assert.equal(messages[0].writable,false);assert.deepEqual(messages[0].images.map(i=>i.date),['2026-12-28']);
 await bridge.handle(message('upload'));assert.equal(messages[1].event,'error');
 bridge.invalidate();assert.equal(messages[2].event,'ended');
});
