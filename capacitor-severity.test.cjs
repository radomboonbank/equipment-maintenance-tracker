const {test}=require('node:test');
const assert=require('node:assert/strict');
test('capacitor severity survives storage and reopening without replacing system severity',async()=>{
 const m=await import('./severity-record.js');
 for(const value of ['urgent','moderate','wait']){
  const record={category:'คาปาซิเตอร์แบงค์ · 230 kV',criticality:'minor',capacitorSeverity:m.readCapacitorSeverity('คาปาซิเตอร์แบงค์ · 230 kV',value)};
  const reopened=m.decodeSeverityRecord(m.encodeSeverityRecord(record));
  assert.equal(reopened.capacitorSeverity,value);
  assert.equal(reopened.criticality,'minor');
  assert.equal(m.capacitorSeverityLabel(reopened),m.capacitorSeverityLabels[value]);
 }
});
test('changing equipment type clears capacitor assessment and invalid choices fail',async()=>{
 const m=await import('./severity-record.js');
 assert.equal(m.readCapacitorSeverity('หม้อแปลงไฟฟ้า','urgent'),'');
 assert.equal(m.capacitorSeverityLabel({category:'หม้อแปลงไฟฟ้า',capacitorSeverity:'urgent'}),'');
 assert.equal(m.readCapacitorSeverity('คาปาซิเตอร์แบงค์',''),'');
 assert.throws(()=>m.readCapacitorSeverity('คาปาซิเตอร์แบงค์','invalid'));
});
