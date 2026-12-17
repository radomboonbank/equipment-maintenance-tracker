const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const modulePromise=import('data:text/javascript;base64,'+fs.readFileSync(require.resolve('./daily-peaks.js')).toString('base64'));
const book=JSON.parse(fs.readFileSync(require.resolve('./daily-peaks-data.json'),'utf8'));
test('published peak rows preserve source counts, dates, blanks and MW totals',()=>{
 const controls={2567:{count:366,sum:2493294.6},2568:{count:365,sum:2239640.2},2569:{count:225,sum:1872389.5}};
 for(const sheet of book.sheets){
  assert.equal(sheet.rows.length,controls[sheet.year].count);
  assert.equal(new Set(sheet.rows.map(row=>row.date)).size,sheet.rows.length);
  assert(Math.abs(sheet.rows.reduce((total,row)=>total+(row.mw??0),0)-controls[sheet.year].sum)<1e-6);
  assert(sheet.rows.every(row=>row.systemTime===null&&row.peak===null));
 }
 assert(book.sheets[0].rows.some(row=>row.date==='2024-02-29'));
 assert(!book.sheets[2].rows.some(row=>row.date>='2026-07-01'&&row.date<'2026-11-01'));
});
test('year, month, date search and numeric sorting retain the correct peak time',async()=>{
 const {selectPeakRows,peakSummary,peakDate}=await modulePromise,rows=book.sheets.find(sheet=>sheet.year===2569).rows;
 const december=selectPeakRows(rows,{month:'12'});assert.equal(december.length,14);assert.equal(december[0].date,'2026-12-14');
 const top=selectPeakRows(rows,{sort:'mw'})[0];assert.equal(top.date,'2026-12-10');assert.equal(top.mw,9551.9);assert.equal(top.eveningTime,'18:46');
 assert.equal(selectPeakRows(rows,{query:'10 ธ.ค.'})[0].mw,9551.9);
 assert.equal(peakSummary(december).highest.mw,9551.9);
 assert.deepEqual(peakSummary([]),{count:0,highest:null,average:null});
 assert.match(peakDate('2026-12-10'),/2569/);
});
test('comparison aligns month/day across leap years and leaves the missing 2569 period blank',async()=>{
 const {comparisonDay,comparisonSeries,comparisonChart}=await modulePromise;
 assert.equal(comparisonDay('2024-03-01'),comparisonDay('2025-03-01'));
 assert.equal(comparisonDay('2024-02-29')+1,comparisonDay('2026-03-01'));
 const series=comparisonSeries(book.sheets);
 assert.deepEqual(series.map(item=>item.rows.length),[366,365,225]);
 const current=series.find(item=>item.year===2569);
 assert(current.segments.some(segment=>segment.at(-1).date==='2026-06-30'));
 assert(current.segments.some(segment=>segment[0].date==='2026-11-01'));
 assert.equal(comparisonSeries(book.sheets,'07',[2569])[0].rows.length,0);
 assert.equal(comparisonSeries(book.sheets,'02',[2567])[0].rows.length,29);
 const chart=comparisonChart(book.sheets);assert.match(chart,/#0284c7/);assert.match(chart,/#8654c9/);assert.match(chart,/#ed791d/);
 assert(!chart.includes('NaN'));assert(!chart.includes('Infinity'));
 assert.match(comparisonChart(book.sheets,'07',[2569]),/ไม่มีข้อมูล/);
 assert.match(comparisonChart(book.sheets,'',[]),/เลือกอย่างน้อย/);
});
