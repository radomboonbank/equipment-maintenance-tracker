const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const modulePromise=import('data:text/javascript;base64,'+fs.readFileSync(require.resolve('./daily-peaks.js')).toString('base64'));
const book=JSON.parse(fs.readFileSync(require.resolve('./daily-peaks-data.json'),'utf8'));
test('published peak rows preserve source counts, dates, missing evening readings and both peak totals',()=>{
 const controls={2567:{count:366,sum:2493294.6,systemSum:10713912.5},2568:{count:365,sum:2239640.2,systemSum:10481612.7},2569:{count:350,sum:2921341.7,systemSum:10826906.5}};
 for(const sheet of book.sheets){
  assert.equal(sheet.rows.length,controls[sheet.year].count);
  assert.equal(new Set(sheet.rows.map(row=>row.date)).size,sheet.rows.length);
  assert(Math.abs(sheet.rows.reduce((total,row)=>total+(row.mw??0),0)-controls[sheet.year].sum)<1e-6);
  assert(sheet.rows.every(row=>/^\d{2}:\d{2}$/.test(row.systemTime)&&Number.isFinite(row.peak)));
  assert(Math.abs(sheet.rows.reduce((total,row)=>total+row.peak,0)-controls[sheet.year].systemSum)<1e-6);
 }
 assert(book.sheets[0].rows.some(row=>row.date==='2024-02-29'));
 const july=book.sheets[2].rows.find(row=>row.date==='2026-07-01');
 assert.equal(july.mw,8616.6);assert.equal(july.eveningTime,'22:47');assert.equal(july.systemTime,'20:48');assert.equal(july.peak,31845);
 assert.equal(book.sheets[0].rows[0].systemTime,'18:55');assert.equal(book.sheets[0].rows[0].peak,21043.6);
});
test('year, month, date search and numeric sorting retain the correct peak time',async()=>{
 const {selectPeakRows,peakSummary,peakDate}=await modulePromise,rows=book.sheets.find(sheet=>sheet.year===2569).rows;
 const december=selectPeakRows(rows,{month:'12'});assert.equal(december.length,16);assert.equal(december[0].date,'2026-12-16');
 const top=selectPeakRows(rows,{sort:'mw'})[0];assert.equal(top.date,'2026-12-10');assert.equal(top.mw,9551.9);assert.equal(top.eveningTime,'18:46');
 assert.equal(selectPeakRows(rows,{query:'10 ธ.ค.'})[0].mw,9551.9);
 assert.equal(peakSummary(december).highest.mw,9551.9);
 assert.deepEqual(peakSummary([]),{count:0,highest:null,average:null});
 assert.match(peakDate('2026-12-10'),/2569/);
});
test('comparison aligns month/day across leap years and includes completed July–October readings',async()=>{
 const {comparisonDay,comparisonSeries,comparisonChart}=await modulePromise;
 assert.equal(comparisonDay('2024-03-01'),comparisonDay('2025-03-01'));
 assert.equal(comparisonDay('2024-02-29')+1,comparisonDay('2026-03-01'));
 const series=comparisonSeries(book.sheets);
 assert.deepEqual(series.map(item=>item.rows.length),[366,365,350]);
 const current=series.find(item=>item.year===2569);
 assert.equal(current.segments.length,2);
 assert(current.segments.some(segment=>segment.some(row=>row.date==='2026-06-30')&&segment.some(row=>row.date==='2026-11-01')));
 assert.equal(current.segments.at(-1).at(-1).date,'2026-12-16');
 assert.equal(current.rows.filter(row=>row.date>='2026-07-01'&&row.date<='2026-10-31').length,123);
 assert.equal(comparisonSeries(book.sheets,'07',[2569])[0].rows.length,31);
 assert.equal(comparisonSeries(book.sheets,'02',[2567])[0].rows.length,29);
 const chart=comparisonChart(book.sheets);assert.match(chart,/#0284c7/);assert.match(chart,/#8654c9/);assert.match(chart,/#ed791d/);
 assert(!chart.includes('NaN'));assert(!chart.includes('Infinity'));
 assert.match(comparisonChart(book.sheets,'07',[2569]),/<path/);
 assert.match(comparisonChart(book.sheets,'',[]),/เลือกอย่างน้อย/);
});

test('System Peak comparison uses the system values and keeps its own time field',async()=>{
 const {comparisonSeries,comparisonChart}=await modulePromise;
 const series=comparisonSeries(book.sheets,'',[2567,2568,2569],'peak');
 assert.deepEqual(series.map(item=>item.rows.length),[366,365,350]);
 const july=comparisonSeries(book.sheets,'07',[2569],'peak')[0];
 assert.equal(july.rows.length,31);assert.equal(july.rows[0].peak,31845);assert.equal(july.rows[0].systemTime,'20:48');
 assert.equal(july.rows[0].mw,8616.6);
 const october=comparisonSeries(book.sheets,'10',[2569],'peak')[0];assert.equal(october.rows.at(-1).peak,32206.2);
 const chart=comparisonChart(book.sheets,'',[2567,2568,2569],'peak');
 assert.match(chart,/System Peak/);assert(!chart.includes('NaN'));
 const sparse=[{year:2569,rows:[{date:'2026-07-01',peak:0},{date:'2026-07-02',peak:null},{date:'2026-07-03',peak:120}]}];
 assert.equal(comparisonSeries(sparse,'',[2569],'peak')[0].segments.length,2);
 assert.match(comparisonChart(sparse,'',[2569],'peak'),/<circle/);
});

test('annual System Peak maxima retain the matching date and system time independently of monthly filters',async()=>{
 const {systemAnnualPeaks}=await modulePromise;
 const maxima=systemAnnualPeaks(book.sheets);
 assert.deepEqual(maxima.map(item=>[item.year,item.highest.peak,item.highest.date,item.highest.systemTime]),[
  [2567,36477.8,'2024-04-29','20:56'],[2568,34568.3,'2025-04-25','22:18'],[2569,35991.6,'2026-04-22','20:50']
 ]);
 const rows=[{date:'2026-01-02',peak:0},{date:'2026-01-01',peak:0},{date:'2026-01-03',peak:null},{date:'2026-01-04',peak:Infinity}];
 assert.equal(systemAnnualPeaks([{year:2569,rows}])[0].highest.date,'2026-01-01');
 assert.equal(rows[0].date,'2026-01-02');
 assert.equal(systemAnnualPeaks([{year:2569,rows:[]}])[0].highest,null);
});

test('annual Evening Peak summaries keep the matching evening time rather than system time',async()=>{
 const {annualPeaks}=await modulePromise;
 assert.deepEqual(annualPeaks(book.sheets,'mw').map(item=>[item.year,item.highest.mw,item.highest.date,item.highest.eveningTime]),[
  [2567,9509.6,'2024-04-29','22:42'],[2568,8052.1,'2025-12-16','18:21'],[2569,9551.9,'2026-12-10','18:46']
 ]);
 assert.equal(annualPeaks([{year:2569,rows:[{date:'2026-01-01',mw:null,peak:100}]}],'mw')[0].highest,null);
});

test('December 15–16 evening readings match the supplied screenshot and retain system readings',()=>{
 const rows=book.sheets.find(sheet=>sheet.year===2569).rows;
 assert.deepEqual(rows.filter(row=>row.date>='2026-12-15').map(row=>[row.date,row.eveningTime,row.mw,row.systemTime,row.peak]),[
 ['2026-12-15','19:00',8899.1,'18:43',33074],['2026-12-16','22:52',9380.2,'18:46',33169.8]
 ]);
});
test('smoothing passes through actual readings without control points overshooting each interval',async()=>{
 const {smoothPeakPath,comparisonChart}=await modulePromise;
 assert.equal(smoothPeakPath([]),'');assert.equal(smoothPeakPath([{x:0,y:0}]),'M0.00,0.00');
 const points=[{x:0,y:10},{x:1,y:50},{x:2,y:11},{x:3,y:11},{x:4,y:12},{x:5,y:80}];
 const path=smoothPeakPath(points),curves=path.split(' C').slice(1);
 assert.equal(curves.length,points.length-1);
 curves.forEach((curve,i)=>{
  const values=curve.split(/[ ,]/).map(Number),lo=Math.min(points[i].y,points[i+1].y),hi=Math.max(points[i].y,points[i+1].y);
  assert.deepEqual(values.slice(4),[points[i+1].x,points[i+1].y]);
  assert(values[1]>=lo&&values[1]<=hi);assert(values[3]>=lo&&values[3]<=hi);
 });
 for(const metric of ['mw','peak'])assert.match(comparisonChart(book.sheets,'',[2567,2568,2569],metric),/ C/);
});

test('annual markers use annual maxima, follow visible years and only appear in their actual month',async()=>{
 const {comparisonChart,annualPeaks,peakMarkerLayout}=await modulePromise;
 for(const metric of ['mw','peak']){
  const chart=comparisonChart(book.sheets,'',[2567,2568,2569],metric);
  assert.equal((chart.match(/class="annual-peak-marker"/g)||[]).length,3);
  for(const item of annualPeaks(book.sheets,metric))assert(chart.includes('data-peak-date="'+item.highest.date+'"'));
  assert.equal((comparisonChart(book.sheets,'',[2569],metric).match(/class="annual-peak-marker"/g)||[]).length,1);
  assert(!comparisonChart(book.sheets,'07',[2567,2568,2569],metric).includes('annual-peak-marker'));
 }
 const peaks=annualPeaks(book.sheets,'peak').map(item=>({...item,metric:'peak'}));
 const markers=peakMarkerLayout(peaks,day=>70+day/365*1105,value=>310-value/37000*280);
 markers.forEach((a,i)=>{assert(a.label.left>=70&&a.label.left+a.label.width<=1175);assert(a.label.top>=4);for(const b of markers.slice(i+1))assert(a.label.left+a.label.width<=b.label.left||b.label.left+b.label.width<=a.label.left||a.label.top+a.label.height<=b.label.top||b.label.top+b.label.height<=a.label.top);});
});

test('both Y axes fit the visible years and month, including a single reading',async()=>{
 const {comparisonSeries,comparisonChart}=await modulePromise;
 const ticks=chart=>[...chart.matchAll(/<text x="60"[^>]*>([\d,.]+)<\/text>/g)].map(match=>Number(match[1].replaceAll(',','')));
 for(const metric of ['mw','peak']){
  const allTicks=ticks(comparisonChart(book.sheets,'',[2567,2568,2569],metric));
  for(const [month,years] of [['',[2567,2568,2569]],['12',[2569]]]){
   const values=comparisonSeries(book.sheets,month,years,metric).flatMap(item=>item.rows.map(row=>row[metric]));
   const visibleTicks=ticks(comparisonChart(book.sheets,month,years,metric));
   const zeroTicks=ticks(comparisonChart(book.sheets,month,years,metric,'zero'));
   assert.equal(zeroTicks[0],0);
   assert(zeroTicks.at(-1)>Math.max(...values));
   assert(visibleTicks[0]>0&&visibleTicks[0]<Math.min(...values));
   assert(visibleTicks.at(-1)>Math.max(...values));
   assert(visibleTicks.slice(1).every((value,index)=>value-visibleTicks[index]===visibleTicks[1]-visibleTicks[0]));
   if(month)assert(visibleTicks.at(-1)-visibleTicks[0]<allTicks.at(-1)-allTicks[0]);
  }
  const sparse=[{year:2569,rows:[{date:'2026-12-16',[metric]:30000}]}];
  const chart=comparisonChart(sparse,'12',[2569],metric),sparseTicks=ticks(chart);
  assert(sparseTicks[0]<30000&&sparseTicks.at(-1)>30000);
  assert(!/NaN|Infinity/.test(chart));
 }
});

test('peak labels stay close to their markers and clear plotted lines on both axes',async()=>{
 const {comparisonChart}=await modulePromise;
 const yearSets=[[2567],[2568],[2569],[2567,2568],[2567,2569],[2568,2569],[2567,2568,2569]];
 const months=['',...Array.from({length:12},(_,index)=>String(index+1).padStart(2,'0'))];
 for(const metric of ['mw','peak'])for(const mode of ['auto','zero'])for(const month of months)for(const years of yearSets){
  const chart=comparisonChart(book.sheets,month,years,metric,mode);
  const curves=[...chart.matchAll(/<path d="([^"]+)"/g)].flatMap(([,path])=>{
   const points=[...path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(([,x,y])=>[Number(x),Number(y)]);
   return points.slice(1).map(([x,y],index)=>{
    const [px,py]=points[index];
    return [Math.min(x,px),Math.min(y,py),Math.max(x,px),Math.max(y,py)];
   });
  });
  const markers=[...chart.matchAll(/<g class="annual-peak-marker"[^>]*>(.*?)<\/g>/g)];
  const labels=[],leaders=[];
  for(const [,contents] of markers){
   const box=contents.match(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/);
   assert(box,'each peak needs a visible label');
   const [left,top,width,height]=box.slice(1).map(Number);
   const right=left+width,bottom=top+height;
   const [,mx,my]=contents.match(/<circle cx="([^"]+)" cy="([^"]+)"/).map(Number);
   const distance=Math.hypot(Math.max(left-mx,mx-right,0),Math.max(top-my,my-bottom,0));
   assert(distance<(metric==='mw'&&mode==='zero'?110:85));
   assert(![...curves,...labels].some(([x1,y1,x2,y2])=>left<x2&&right>x1&&top<y2&&bottom>y1),
    'label overlaps another label or plotted line');
   const [,x1,y1,x2,y2]=contents.match(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/).map(Number);
   const leader=[x1,y1,x2,y2];
   const overlaps=([left,top,right,bottom],[x,y,endX,endY])=>Array.from({length:501},(_,i)=>i/500).some(t=>left<x+(endX-x)*t&&right>x+(endX-x)*t&&top<y+(endY-y)*t&&bottom>y+(endY-y)*t);
   const label=[left,top,right,bottom];
   assert(!labels.some(other=>overlaps(other,leader))&&!leaders.some(other=>overlaps(label,other)),
    'leader crosses another peak label');
   labels.push(label);
   const side=([a,b,c,d],x,y)=>(c-a)*(y-b)-(d-b)*(x-a);
   const straddles=(a,b)=>side(a,b[0],b[1])*side(a,b[2],b[3])<0;
   assert(!leaders.some(other=>straddles(leader,other)&&straddles(other,leader)),
    'peak leader lines cross');
   leaders.push(leader);
  }
 }
});
