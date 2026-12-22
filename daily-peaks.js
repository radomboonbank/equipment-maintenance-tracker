const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const months=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
export function peakDate(iso){return new Intl.DateTimeFormat('th-TH-u-ca-buddhist',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(iso+'T00:00:00+07:00'));}
const number=value=>typeof value==='number'?value.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1}):'—';
export function selectPeakRows(rows,{month='',query='',sort='date',direction=-1}={}){
 const search=query.trim().toLowerCase();
 return rows.filter(row=>(!month||row.date.slice(5,7)===month)&&(!search||[row.date,peakDate(row.date),row.eveningTime,row.mw,row.systemTime,row.peak].join(' ').toLowerCase().includes(search)))
  .sort((a,b)=>direction*(sort==='mw'?(a.mw??-Infinity)-(b.mw??-Infinity):a.date.localeCompare(b.date))||b.date.localeCompare(a.date));
}
export function peakSummary(rows,metric='mw'){
 const values=rows.filter(row=>Number.isFinite(row[metric]));
 return {count:rows.length,highest:values.reduce((best,row)=>!best||row[metric]>best[metric]?row:best,null),average:values.length?values.reduce((sum,row)=>sum+row[metric],0)/values.length:null};
}
export const peakYearColors={2567:'#0284c7',2568:'#8654c9',2569:'#ed791d'};
export function annualPeaks(sheets,metric='peak'){
 return sheets.map(sheet=>({year:sheet.year,color:peakYearColors[sheet.year]||'#087f83',highest:sheet.rows.filter(row=>Number.isFinite(row[metric])).sort((a,b)=>b[metric]-a[metric]||a.date.localeCompare(b.date))[0]||null}));
}
export const systemAnnualPeaks=sheets=>annualPeaks(sheets,'peak');
export function comparisonDay(iso){return (Date.UTC(2024,Number(iso.slice(5,7))-1,Number(iso.slice(8,10)))-Date.UTC(2024,0,1))/86400000;}
export function comparisonSeries(sheets,month='',enabled=sheets.map(sheet=>sheet.year),metric='mw'){
 return sheets.filter(sheet=>enabled.includes(sheet.year)).map(sheet=>{
  const rows=sheet.rows.filter(row=>(!month||row.date.slice(5,7)===month)&&typeof row[metric]==='number'&&Number.isFinite(row[metric])).sort((a,b)=>a.date.localeCompare(b.date));
  const segments=[];let previous=-Infinity;
  for(const row of rows){const day=comparisonDay(row.date);if(day!==previous+1)segments.push([]);segments.at(-1).push({...row,day});previous=day;}
  return {year:sheet.year,color:peakYearColors[sheet.year]||'#087f83',rows,segments};
 });
}
// Monotone cubic interpolation keeps every measured point and avoids overshoot.
export function smoothPeakPath(points){
 if(!points.length)return '';
 const fmt=value=>value.toFixed(2),start='M'+fmt(points[0].x)+','+fmt(points[0].y);
 if(points.length===1)return start;
 const slopes=points.slice(1).map((point,i)=>(point.y-points[i].y)/(point.x-points[i].x));
 const tangents=points.map((point,i)=>i===0?slopes[0]:i===points.length-1?slopes.at(-1):(slopes[i-1]*slopes[i]<=0?0:(slopes[i-1]+slopes[i])/2));
 for(let i=0;i<slopes.length;i++){
  if(slopes[i]===0){tangents[i]=tangents[i+1]=0;continue;}
  const a=tangents[i]/slopes[i],b=tangents[i+1]/slopes[i],length=Math.hypot(a,b);
  if(length>3){const scale=3/length;tangents[i]=scale*a*slopes[i];tangents[i+1]=scale*b*slopes[i];}
 }
 return start+points.slice(1).map((point,i)=>{const previous=points[i],third=(point.x-previous.x)/3;return ' C'+fmt(previous.x+third)+','+fmt(previous.y+third*tangents[i])+' '+fmt(point.x-third)+','+fmt(point.y-third*tangents[i+1])+' '+fmt(point.x)+','+fmt(point.y);}).join('');
}
function boxesOverlap(a,b,gap){
 return a.left<b.left+b.width+gap&&a.left+a.width+gap>b.left&&
  a.top<b.top+b.height+gap&&a.top+a.height+gap>b.top;
}

function labelAnchor({left,top,width,height},px,py){
 return {x:Math.max(left,Math.min(left+width,px)),y:Math.max(top,Math.min(top+height,py))};
}

function leaderTouchesLabel(leader,box){
 const clearance=3;
 let enter=0,exit=1;
 for(const [start,end,edge,size] of [
  [leader.x1,leader.x2,box.left,box.width],[leader.y1,leader.y2,box.top,box.height]
 ]){
  const min=edge-clearance,max=edge+size+clearance,delta=end-start;
  if(delta===0){
   if(start<min||start>max)return false;
   continue;
  }
  const first=(min-start)/delta,last=(max-start)/delta;
  enter=Math.max(enter,Math.min(first,last));
  exit=Math.min(exit,Math.max(first,last));
  if(enter>exit)return false;
 }
 return true;
}

function leadersIntersect(a,b){
 const ax=a.x2-a.x1,ay=a.y2-a.y1,bx=b.x2-b.x1,by=b.y2-b.y1;
 const dx=b.x1-a.x1,dy=b.y1-a.y1,det=ax*by-ay*bx;
 const sameOrigin=dx===0&&dy===0;
 if(det!==0){
  if(sameOrigin)return false; // Two years can share the same measured peak.
  const alongA=(dx*by-dy*bx)/det,alongB=(dx*ay-dy*ax)/det;
  return alongA>=0&&alongA<=1&&alongB>=0&&alongB<=1;
 }
 if(dx*ay-dy*ax!==0)return false;
 const first=dx*ax+dy*ay,last=first+bx*ax+by*ay;
 const left=Math.max(0,Math.min(first,last)),right=Math.min(ax*ax+ay*ay,Math.max(first,last));
 return sameOrigin?left<right:left<=right;
}

export function peakMarkerLayout(peaks,x,y,curves=[],includeDateTime=false){
 const width=includeDateTime?206:160,height=includeDateTime?48:24,leftLimit=includeDateTime?90:70,rightLimit=1175-width,topLimit=4,bottomLimit=310-height;
 const markers=peaks.map(item=>({...item,px:x(comparisonDay(item.highest.date)),py:y(item.highest[item.metric])}));
 const markerBoxes=markers.map(({px,py})=>({left:px-7,top:py-7,width:14,height:14}));
 // The smoothed curves stay inside the bounds of each adjacent pair of points.
 const segments=curves.flatMap(points=>points.map((end,index)=>{
  const start=points[Math.max(0,index-1)];
  return {left:start.x,top:Math.min(start.y,end.y),width:end.x-start.x,height:Math.abs(end.y-start.y)};
 }));
 const placed=[];
 function options(marker){
  const {px,py}=marker;
  const lefts=[px+12,px-width-12,px-width/2,rightLimit];
  const tops=[py-height-12,py+12,bottomLimit];
  for(let left=leftLimit;left<rightLimit;left+=16)lefts.push(left);
  for(let top=topLimit;top<bottomLimit;top+=8)tops.push(top);
  const candidates=lefts.flatMap(left=>tops.map(top=>({
   left:Math.max(leftLimit,Math.min(rightLimit,left)),
   top:Math.max(topLimit,Math.min(bottomLimit,top)),width,height
  })));
  const distance=({left,top})=>Math.hypot(Math.max(left-px,px-left-width,0),Math.max(top-py,py-top-height,0));
  const cost=box=>distance(box)+(includeDateTime?Math.abs(box.left+box.width/2-px)*0.12+(box.top+box.height>py?100:0):0);
  candidates.sort((a,b)=>cost(a)-cost(b)||a.top-b.top);
  const seen=new Set();
  return candidates.filter(box=>{
   const key=box.left+','+box.top;
   if(seen.has(key))return false;
   seen.add(key);
   return !markerBoxes.some(dot=>boxesOverlap(box,dot,3))&&!segments.some(line=>boxesOverlap(box,line,2));
  }).map(label=>{
   const end=labelAnchor(label,px,py);
   return {label,leader:{x1:px,y1:py,x2:end.x,y2:end.y},cost:cost(label)};
  });
 }
 function compatible(candidate,others){
  const {label,leader}=candidate;
  return !others.some(other=>boxesOverlap(label,other.label,6)||
   leaderTouchesLabel(leader,other.label)||leaderTouchesLabel(other.leader,label)||leadersIntersect(leader,other.leader));
 }
 if(includeDateTime){
  // Keep several complete placement alternatives so a nearby label cannot block another year.
  let layouts=[{items:[],cost:0}];
  for(const marker of markers){
   const candidates=options(marker);
   const next=[];
   for(const layout of layouts){
    let count=0;
    for(const candidate of candidates){
     if(!compatible(candidate,layout.items))continue;
     next.push({items:[...layout.items,candidate],cost:layout.cost+candidate.cost});
     if(++count===36)break;
    }
   }
   if(!next.length)break;
   layouts=next.sort((a,b)=>a.cost-b.cost).slice(0,120);
  }
  const best=layouts[0].items;
  if(best.length===markers.length)return markers.map((marker,index)=>({...marker,label:best[index].label}));
 }
 return markers.map(marker=>{
  const candidate=options(marker).find(option=>compatible(option,placed));
  if(candidate)placed.push(candidate);
  return {...marker,label:candidate?.label};
 });
}
function peakLabelMarkup(label,px,py,color,year,value,dateTime){
 const {left,top,width,height}=label;
 const {x:lineX,y:lineY}=labelAnchor(label,px,py);
 return `<line x1="${px}" y1="${py}" x2="${lineX}" y2="${lineY}" stroke="${color}" stroke-width="1"/><rect x="${left}" y="${top}" width="${width}" height="${height}" rx="4" fill="white" stroke="${color}" stroke-opacity="0.55"/><text x="${left+width/2}" y="${top+(dateTime?19:16)}" text-anchor="middle" style="fill:${color};font-size:${dateTime?15:13}px;font-weight:600">${year} · ${number(value)} MW</text>${dateTime?`<text x="${left+width/2}" y="${top+38}" text-anchor="middle" style="fill:${color};font-size:15px;font-weight:600">${esc(dateTime)}</text>`:''}`;
}
function comparisonScale(values,fromZero){
 const low=fromZero?0:Math.min(...values),high=fromZero?Math.max(0,...values):Math.max(...values);
 const span=high-low;
 const padding=span>0?span*0.05:Math.max(Math.abs(high)*0.05,1);
 const roughStep=Math.max((span||padding*2)/7,1);
 const magnitude=10**Math.floor(Math.log10(roughStep));
 const step=[1,2,2.5,5,10].map(factor=>factor*magnitude).find(increment=>increment>=roughStep);
 const floor=Math.floor((low-padding)/step)*step;
 const min=fromZero?0:low>=0?Math.max(0,floor):floor;
 const max=Math.ceil((high+padding)/step)*step;
 const ticks=Array.from({length:Math.round((max-min)/step)+1},(_,index)=>min+index*step);
 return {min,max,ticks};
}
export function comparisonChart(sheets,month='',enabled=sheets.map(sheet=>sheet.year),metric='mw',yMode='auto',includeDateTime=false){
 const series=comparisonSeries(sheets,month,enabled,metric),points=series.flatMap(item=>item.rows);
 if(!points.length)return '<p class="chart-empty">'+(enabled.length?'ไม่มีข้อมูลในเดือนที่เลือก':'เลือกอย่างน้อย 1 ปีเพื่อแสดงกราฟ')+'</p>';
 const first=month?comparisonDay(`2024-${month}-01`):0,last=month?(Date.UTC(2024,Number(month),0)-Date.UTC(2024,0,1))/86400000:365;
 const {min,max,ticks:yTicks}=comparisonScale(points.map(row=>row[metric]),yMode==='zero');
 const plotTop=includeDateTime?101:60,plotBottom=310,plotLeft=includeDateTime?90:70;
 const x=day=>plotLeft+(day-first)/(last-first)*(1175-plotLeft),y=value=>plotBottom-(value-min)/(max-min)*(plotBottom-plotTop);
 const metricLabel=metric==='peak'?'System Peak':'Evening Peak';
 let svg='<svg viewBox="0 0 1200 360" role="img" aria-label="กราฟเส้นเปรียบเทียบ '+metricLabel+' รายวัน หน่วย MW"><desc>แสดงแต่ละปีด้วยคนละสี และเว้นช่องว่างเมื่อไม่มีข้อมูล ดูตัวเลขและเวลาได้จากตารางด้านล่าง</desc>';
 for(const value of yTicks){svg+=`<line class="chart-grid" x1="${plotLeft}" x2="1175" y1="${y(value)}" y2="${y(value)}"/><text x="${plotLeft-10}" y="${y(value)+(includeDateTime?6:4)}" text-anchor="end">${value.toLocaleString('en-US')}</text>`;}
 svg+='<text x="15" y="20">MW</text>';
 const ticks=month?[1,5,10,15,20,25,new Date(Date.UTC(2024,Number(month),0)).getUTCDate()].map(day=>({day:first+day-1,label:String(day)})):months.map((label,index)=>({day:(Date.UTC(2024,index,15)-Date.UTC(2024,0,1))/86400000,label:['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'][index]}));
 for(const tick of ticks)svg+=`<text x="${x(tick.day)}" y="338" text-anchor="middle">${tick.label}</text>`;
 const curves=[];
 for(const item of series)for(const segment of item.segments){
  const coordinates=segment.map(row=>({x:x(row.day),y:y(row[metric])}));
  curves.push(coordinates);
  svg+=`<path d="${smoothPeakPath(coordinates)}" fill="none" stroke="${item.color}" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  if(coordinates.length===1)svg+=`<circle cx="${coordinates[0].x}" cy="${coordinates[0].y}" r="3" fill="${item.color}"/>`;
 }
 const annual=annualPeaks(sheets,metric).filter(item=>enabled.includes(item.year)&&item.highest&&(!month||item.highest.date.slice(5,7)===month)).map(item=>({...item,metric}));
 for(const marker of peakMarkerLayout(annual,x,y,curves,includeDateTime)){
  const {highest,year,color,px,py,label}=marker,time=highest[metric==='peak'?'systemTime':'eveningTime']||'—';
  const labelMarkup=label?peakLabelMarkup(label,px,py,color,year,highest[metric],includeDateTime?peakDate(highest.date)+' · '+time+' น.':''):'';
  svg+=`<g class="annual-peak-marker" data-peak-year="${year}" data-peak-date="${esc(highest.date)}" aria-label="ปี ${year} สูงสุด ${number(highest[metric])} MW วันที่ ${esc(peakDate(highest.date))} เวลา ${esc(time)}">${labelMarkup}<circle cx="${px}" cy="${py}" r="6" fill="white" stroke="${color}" stroke-width="2"/><circle cx="${px}" cy="${py}" r="2.5" fill="${color}"/></g>`;
 }
 return svg+'<line data-chart-cursor x1="0" x2="0" y1="'+plotTop+'" y2="'+plotBottom+'" stroke="#8295a1" stroke-dasharray="4 4" visibility="hidden"/></svg><div class="chart-readout"><div class="chart-tooltip" role="tooltip" hidden></div></div>';
}
async function exportPeakExecutiveJpg(sheets,topPeakRows){
 const years=[2567,2568,2569],selected=sheets.filter(sheet=>years.includes(sheet.year));
 const canvas=document.createElement('canvas'),scale=3,width=1200,height=1064;
 canvas.width=width*scale;canvas.height=height*scale;
 const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('เบราว์เซอร์นี้ไม่รองรับการสร้างภาพ');
 ctx.scale(scale,scale);
 const ink='#193c50',muted='#587484',teal='#087f83';
 const font='"Noto Sans Thai"';
 const fontResponse=await fetch(new URL('./assets/NotoSansThai.ttf',import.meta.url));
 if(!fontResponse.ok)throw Error('โหลดฟอนต์ Noto Sans Thai ไม่สำเร็จ');
 const fontBytes=await fontResponse.arrayBuffer();
 const fontFace=new FontFace('Noto Sans Thai',fontBytes,{weight:'100 900'});
 document.fonts.add(await fontFace.load());
 const fontData=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);reader.onerror=reject;
  reader.readAsDataURL(new Blob([fontBytes],{type:'font/ttf'}));
 });
 const text=(value,x,y,size=15,color=ink,bold=false,align='left')=>{
  ctx.font=(bold?'bold ':'')+size+'px '+font;
  ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(String(value),x,y);
 };
 const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
 const line=(x,y,w)=>{ctx.strokeStyle='#dbe7eb';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+w,y);ctx.stroke();};
 async function chartImage(metric){
  const template=document.createElement('template');template.innerHTML=comparisonChart(selected,'',years,metric,'auto',true);
  const svg=template.content.querySelector('svg');
  if(!svg)return null;
  svg.setAttribute('width','3600');svg.setAttribute('height','1080');
  const style=document.createElementNS('http://www.w3.org/2000/svg','style');
  style.textContent='@font-face{font-family:'+font+';src:url('+fontData+') format("truetype");font-weight:100 900}text{font-family:'+font+';font-size:18px;font-weight:600;fill:#425e70}.chart-grid{stroke:#dce7eb;stroke-width:1}';
  svg.prepend(style);
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'}));
  try{
   const image=new Image();
   await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url;});
   return image;
  }finally{URL.revokeObjectURL(url);}
 }
 const images=await Promise.all([chartImage('mw'),chartImage('peak')]);
 rect(0,0,width,height,'#ffffff');
 rect(0,0,width,64,'#0f3748');
 text('CROD GRID CARE',24,18,11,'#97dfd8',true);
 text('รายงานพีครายวันสำหรับผู้บริหาร',24,42,24,'#fff',true);
 text('เปรียบเทียบปี 2567–2569',1176,40,15,'#fff',true,'right');
 for(const [index,title] of ['Evening Peak · อปก.','System Peak · กฟผ.'].entries()){
  const y=82+index*368;
  text(title+'  |  เปรียบเทียบปี 2567–2569',24,y,18,ink,true);
  years.forEach((year,i)=>{const x=895+i*96;rect(x,y-2,18,4,peakYearColors[year]);text(String(year),x+23,y,13,muted);});
  if(images[index])ctx.drawImage(images[index],24,y+10,1152,345.6);
  else text('ไม่มีข้อมูล',600,y+180,18,muted,false,'center');
 }
 const tableY=812,tableWidth=568;
 text('Top5 อปก. และ กฟผ.  |  รวมปี 2567–2569',24,tableY,23,ink,true);
 function drawTop(metric,title,timeField,x){
  const top=tableY+20,rowHeight=30;
  const rankX=x+40,mwX=x+213,dateX=x+242,timeX=x+504;
  rect(x,top,tableWidth,30,teal);text(title,x+12,top+15,21,'#fff',true);
  rect(x,top+30,tableWidth,28,'#eaf4f7');
  text('อันดับ',rankX,top+44,17,ink,true,'center');
  text('MW',mwX,top+44,17,ink,true,'right');
  text('วันที่',dateX,top+44,17,ink,true);
  text('เวลา',timeX,top+44,17,ink,true,'center');
  const rows=topPeakRows(selected,metric);
  for(let i=0;i<5;i++){
   const row=rows[i],y=top+58+i*rowHeight,mid=y+rowHeight/2;
   rect(x,y,tableWidth,rowHeight,i===0?'#dff3f2':i%2?'#f3f8fa':'#fff');line(x,y+rowHeight,tableWidth);
   if(!row)continue;
   text(i+1,rankX,mid,20,teal,true,'center');
   text(number(row[metric]),mwX,mid,23,ink,true,'right');
   text(peakDate(row.date),dateX,mid,20,ink,true);
   text(row[timeField]||'—',timeX,mid,20,ink,true,'center');
  }
 }
 drawTop('mw','Evening Peak · อปก.','eveningTime',24);
 drawTop('peak','System Peak · กฟผ.','systemTime',608);
 line(24,1043,1152);
 text('หน่วย MW',24,1054,11,muted);
 text('จัดทำเมื่อ '+new Date().toLocaleString('th-TH',{timeZone:'Asia/Bangkok'}),1176,1053,11,muted,false,'right');
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.97));
 if(!blob)throw Error('สร้างไฟล์ JPG ไม่สำเร็จ');
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='CROD_Executive_Peaks_2567-2569.jpg';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function bindPeakTimeChoices(input){
 const label=input.closest('label');
 const description=input.getAttribute('aria-label')||label?.firstChild?.textContent.trim()||'เวลา';
 const wrapper=document.createElement('div');
 wrapper.className='peak-time-choices';
 const details=document.createElement('details');
 const summary=document.createElement('summary');
 summary.title='เลือกเวลาแบบ 24 ชั่วโมง';
 summary.setAttribute('aria-label','เลือก'+description+' แบบ 24 ชั่วโมง');
 const icon=document.createElement('span');icon.className='peak-clock-icon';icon.setAttribute('aria-hidden','true');summary.append(icon);
 const selectors=document.createElement('div');selectors.className='peak-time-dropdowns';
 function makeSelect(part,count){
  const select=document.createElement('select');
  select.setAttribute('aria-label',description+' '+part);select.size=5;
  select.add(new Option('—',''));
  for(let i=0;i<count;i++){
   const value=String(i).padStart(2,'0');
   select.add(new Option(value,value));
  }
  return select;
 }
 const hours=makeSelect('ชั่วโมง 00–23',24),minutes=makeSelect('นาที 00–59',60);
 const colon=document.createElement('span');colon.textContent=':';colon.setAttribute('aria-hidden','true');
 selectors.append(hours,colon,minutes);details.append(summary,selectors);
 const field=document.createElement('div');field.className='peak-time-field';
 const anchor=label||input;anchor.before(wrapper);
 if(label){
  input.id=input.id||'daily-peak-time-'+input.name;
  label.htmlFor=input.id;
  wrapper.append(label);
 }
 field.append(input,details);wrapper.append(field);
 const sync=()=>{
  const match=input.value.match(/^([01][0-9]|2[0-3]):([0-5][0-9])$/);
  hours.value=match?.[1]||'';minutes.value=match?.[2]||'';
 };
 input.addEventListener('input',sync);
 let minuteChosen=false;
 summary.addEventListener('click',()=>{if(!details.open){minuteChosen=false;sync();}});
 function update(event){
  if(event.currentTarget===minutes)minuteChosen=true;
  if(hours.value!==''&&minutes.value!==''){
   input.value=hours.value+':'+minutes.value;
   input.dispatchEvent(new Event('change',{bubbles:true}));
   if(minuteChosen)details.open=false;
  }else input.value='';
 }
 hours.addEventListener('change',update);minutes.addEventListener('change',update);
 for(const select of [hours,minutes]){
  select.addEventListener('click',event=>{if(details.open&&event.target.tagName==='OPTION')update(event);});
  select.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();update(event);}});
 }
 sync();
 return ()=>{sync();details.open=false;};
}
if(typeof document!=='undefined'){
 const protectedTableSelector = '.annual-stats-wrap table, .table-wrap table';
 document.addEventListener('copy', (event) => {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed) return;
  const tables = document.querySelectorAll(protectedTableSelector);
  for (let index = 0; index < selection.rangeCount; index++) {
   const range = selection.getRangeAt(index);
   if (Array.from(tables).some((table) => range.intersectsNode(table))) {
    event.preventDefault();
    return;
   }
  }
 });
 const $=id=>document.getElementById(id);let book,sourceBook,year,sort='date',direction=-1,peakActionsReady=false,inlineEditor=null;
 const monthOptions=months.map((name,index)=>`<option value="${String(index+1).padStart(2,'0')}">${name}</option>`).join('');
 $('month').innerHTML+=monthOptions;
 const initComparison=(monthId,axisId,yearsId,chartId,metric,timeField)=>{
  const monthSelect=$(monthId),axisSelect=$(axisId),yearsBox=$(yearsId),chart=$(chartId),visibleYears=new Set(),knownYears=new Set();
  monthSelect.innerHTML+=monthOptions;
  const render=()=>{
   const month=monthSelect.value;
   yearsBox.innerHTML=book.sheets.map(sheet=>`<label style="--year-color:${peakYearColors[sheet.year]}"><input type="checkbox" value="${sheet.year}" ${visibleYears.has(sheet.year)?'checked':''}><span class="year-swatch"></span>ปี ${sheet.year}<small>${sheet.rows.filter(row=>(!month||row.date.slice(5,7)===month)&&typeof row[metric]==='number').length} วัน</small></label>`).join('');
   chart.innerHTML=comparisonChart(book.sheets,month,[...visibleYears],metric,axisSelect.value);
  };
  for(const select of [monthSelect,axisSelect])select.addEventListener('change',()=>{if(book)render();});
  yearsBox.addEventListener('change',event=>{const input=event.target;if(input.type!=='checkbox')return;if(input.checked)visibleYears.add(Number(input.value));else visibleYears.delete(Number(input.value));render();});
  const hideTooltip=()=>{const tip=chart.querySelector('.chart-tooltip'),cursor=chart.querySelector('[data-chart-cursor]');if(tip)tip.hidden=true;if(cursor)cursor.setAttribute('visibility','hidden');};
  chart.addEventListener('pointerleave',hideTooltip);
  chart.addEventListener('pointermove',event=>{
   const svg=chart.querySelector('svg'),tip=chart.querySelector('.chart-tooltip');if(!book||!svg||!tip)return;
   const rect=svg.getBoundingClientRect(),position=(event.clientX-rect.left)/rect.width*1200;
   if(position<70||position>1175||event.clientY<rect.top||event.clientY>rect.bottom){hideTooltip();return;}
   const month=monthSelect.value,first=month?comparisonDay(`2024-${month}-01`):0,last=month?(Date.UTC(2024,Number(month),0)-Date.UTC(2024,0,1))/86400000:365,day=Math.round(first+(position-70)/1105*(last-first));
   const date=new Date(Date.UTC(2024,0,1+day)),label=date.getUTCDate()+' '+months[date.getUTCMonth()];
   tip.innerHTML='<strong>'+esc(label)+'</strong>'+book.sheets.filter(sheet=>visibleYears.has(sheet.year)).map(sheet=>{const row=sheet.rows.find(row=>comparisonDay(row.date)===day);return `<div><i style="background:${peakYearColors[sheet.year]}"></i><span>ปี ${sheet.year}</span><b>${typeof row?.[metric]==='number'?number(row[metric])+' MW':'ไม่มีข้อมูล'}</b><small>${esc(row?.[timeField]?row[timeField]+' น.':'—')}</small></div>`;}).join('');tip.hidden=false;
   const cursor=svg.querySelector('[data-chart-cursor]'),x=70+(day-first)/(last-first)*1105;cursor.setAttribute('x1',x);cursor.setAttribute('x2',x);cursor.setAttribute('visibility','visible');
  });
  return ()=>{book.sheets.forEach(sheet=>{if(!knownYears.has(sheet.year)){visibleYears.add(sheet.year);knownYears.add(sheet.year);}});render();};
 };
 const renderEvening=initComparison('chart-month','chart-y-axis','chart-years','comparison-chart','mw','eveningTime');
 const renderSystem=initComparison('system-month','system-y-axis','system-years','system-chart','peak','systemTime');
 const render=()=>{
  const sheet=book.sheets.find(item=>item.year===year)||book.sheets.at(-1);
  year=sheet.year;
  const rows=selectPeakRows(sheet.rows,{month:$('month').value,query:$('search').value,sort,direction}),summary=peakSummary(rows);
  const systemSummary=peakSummary(rows,'peak');
  $('years').innerHTML=book.sheets.map(item=>`<button type="button" data-year="${item.year}" aria-pressed="${item.year===year}">ปี ${item.year}</button>`).join('');
  $('period').textContent=sheet.rows.length?'ข้อมูลวันที่ '+peakDate(sheet.rows[0].date)+'–'+peakDate(sheet.rows.at(-1).date)+' · ช่องที่ไม่มีข้อมูลในไฟล์แสดงเป็น —':'ไม่มีข้อมูลในปีที่เลือก';
  $('summary').innerHTML=`<article><span>วันที่แสดง</span><strong>${summary.count.toLocaleString('th-TH')} วัน</strong><small>จาก ${sheet.rows.length} วันในปีที่เลือก</small></article><article><span>Evening Peak สูงสุดในรายการที่แสดง</span><strong>${number(summary.highest?.mw)} MW</strong><small>${summary.highest?esc(peakDate(summary.highest.date)+' · '+(summary.highest.eveningTime||'—')+' น.'):'—'}</small></article><article><span>ค่าเฉลี่ย Evening Peak ในรายการที่แสดง</span><strong>${number(summary.average)} MW</strong></article><article><span>System Peak สูงสุดในรายการที่แสดง</span><strong>${number(systemSummary.highest?.peak)} MW</strong><small>${systemSummary.highest?esc(peakDate(systemSummary.highest.date)+' · '+(systemSummary.highest.systemTime||'—')+' น.'):'—'}</small></article><article><span>ค่าเฉลี่ย System Peak ในรายการที่แสดง</span><strong>${number(systemSummary.average)} MW</strong></article>`;
  $('rows').innerHTML=rows.map(row=>`<tr class="${summary.highest&&row.mw===summary.highest.mw?'maximum':''}${Number.isFinite(row.peak)&&row.peak===systemSummary.highest?.peak?' system-maximum':''}"><td>${esc(peakDate(row.date))}</td><td>${esc(row.eveningTime??'—')}</td><td>${number(row.mw)}</td><td>${esc(row.systemTime??'—')}</td><td>${number(row.peak)}</td><td><button type="button" class="peak-edit-button" data-edit-date="${esc(row.date)}" aria-label="แก้ไขข้อมูลวันที่ ${esc(peakDate(row.date))}" ${peakActionsReady?'':'disabled'}>แก้ไข</button> <button type="button" class="peak-delete-button" data-delete-date="${esc(row.date)}" aria-label="ลบข้อมูลวันที่ ${esc(peakDate(row.date))}" ${peakActionsReady?'':'disabled'}>ลบ</button></td></tr>`).join('')||'<tr><td colspan="6">ไม่พบข้อมูลตามเงื่อนไข</td></tr>';
  if(inlineEditor){
   const current=Array.from($('rows').querySelectorAll('[data-edit-date]')).find(button=>button.dataset.editDate===inlineEditor.date);
   if(current)current.closest('tr').replaceWith(inlineEditor.row);
   else $('rows').prepend(inlineEditor.row);
   inlineEditor.row.after(inlineEditor.details);
  }
  const busyEditing=Boolean(inlineEditor);
  for(const button of document.querySelectorAll('#years button,#rows [data-edit-date],#rows [data-delete-date],[data-sort],#daily-add-open')){
   button.disabled=busyEditing||(!peakActionsReady&&(button.matches('[data-edit-date],[data-delete-date],#daily-add-open')));
  }
  $('month').disabled=$('search').disabled=busyEditing;
  $('status').textContent=`แสดง ${rows.length} จาก ${sheet.rows.length} วัน · สีฟ้า = Evening Peak สูงสุด · สีม่วง = System Peak สูงสุด · ฟ้า–ม่วง = สูงสุดทั้งสองค่า`;
 };
 $('years').addEventListener('click',event=>{const button=event.target.closest('[data-year]');if(!button)return;year=Number(button.dataset.year);$('month').value='';$('search').value='';render();});
 $('month').addEventListener('change',()=>{if(book)render();});$('search').addEventListener('input',()=>{if(book)render();});
 document.querySelectorAll('[data-sort]').forEach(button=>button.addEventListener('click',()=>{if(!book)return;direction=sort===button.dataset.sort?-direction:-1;sort=button.dataset.sort;render();}));
 $('peak-day-open').onclick=()=>$('peak-day-dialog').showModal();
 $('peak-day-close').onclick=()=>$('peak-day-dialog').close();
 document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>{window.close();if(!window.closed)location.href='./';}));
 const refreshAll=()=>{render();renderEvening();renderSystem();for(const [id,metric,timeField] of [['evening-maxima','mw','eveningTime'],['system-maxima','peak','systemTime']])$(id).innerHTML='<table class="annual-stats"><thead><tr><th>ปี พ.ศ.</th><th>ค่าสูงสุด (MW)</th><th>วันที่</th><th>เวลา (น.)</th></tr></thead><tbody>'+annualPeaks(book.sheets,metric).map(item=>`<tr><th>${item.year}</th><td class="peak-value">${number(item.highest?.[metric])}</td><td>${item.highest?esc(peakDate(item.highest.date)):'—'}</td><td>${esc(item.highest?.[timeField]||'—')}</td></tr>`).join('')+'</tbody></table>';};
 async function setupPeakActions(){
  const {topPeakRows,validateDailyPeak,mergeDailyPeaks,connectDailyPeaks}=await import('./daily-peak-store.js?v=20261219-dashboard-session');
  const top=$('top-five-dialog'),add=$('daily-add-dialog'),form=$('daily-peak-form'),status=$('daily-save-status');let cloud,updates=[],expectedRevision=0,connectingError='',mode='add',accessState='login';
  const f=name=>form.elements.namedItem(name);
  const resetTimeChoices=[f('eveningTime'),f('systemTime')].map(bindPeakTimeChoices);
  const renderTop=()=>{$('top-five-results').innerHTML=[['mw','Evening Peak · อปก.','eveningTime'],['peak','System Peak · กฟผ.','systemTime']].map(([metric,title,time])=>'<section><h3>'+title+'</h3><table data-no-table-search><thead><tr><th>อันดับ</th><th>MW</th><th>วันที่</th><th>เวลา</th></tr></thead><tbody>'+topPeakRows(book.sheets,metric,$('top-five-year').value).map((r,i)=>`<tr><td>${i+1}</td><td>${number(r[metric])}</td><td>${esc(peakDate(r.date))}</td><td>${esc(r[time]||'—')}</td></tr>`).join('')+'</tbody></table></section>').join('');};
  const topYears=()=>{const selected=$('top-five-year').value;$('top-five-year').innerHTML='<option value="">ทุกปี</option>'+book.sheets.map(s=>`<option value="${s.year}">ปี ${s.year}</option>`).join('');$('top-five-year').value=selected;};topYears();
  $('top-five-open').disabled=false;
  const exportButton=$('executive-export');
  exportButton.disabled=false;
  exportButton.onclick=async()=>{
   exportButton.disabled=true;exportButton.textContent='กำลังสร้าง JPG…';
   try{await exportPeakExecutiveJpg(book.sheets,topPeakRows);}
   catch(error){$('status').textContent='สร้าง JPG ไม่สำเร็จ · '+error.message;}
   finally{exportButton.disabled=false;exportButton.textContent='Export ผู้บริหาร jpg';}
  };
  function updateAccess(access){
   accessState=access.state;
   const authorized=accessState==='authorized';
   $('daily-login').hidden=authorized||accessState==='denied'||accessState==='expired';
   peakActionsReady=authorized||accessState==='login';
   $('daily-access-status').textContent=authorized
    ?'เข้าสู่ระบบแล้ว'+(access.name?' · '+access.name:'')+' · เพิ่ม แก้ไข และลบข้อมูลได้'
    :accessState==='denied'?'บัญชีนี้มีสิทธิ์ดูข้อมูลเท่านั้น'
    :accessState==='expired'?'เซสชัน Dashboard สิ้นสุดแล้ว กรุณาเข้าสู่ระบบและเปิดหน้าพีครายวันใหม่'
    :'เข้าสู่ระบบเมื่อบันทึกข้อมูล';
   if(inlineEditor&&accessState==='expired'){
    inlineEditor.details.querySelector('[role=status]').textContent=$('daily-access-status').textContent;
   }
   render();
  }
  $('top-five-open').onclick=()=>{renderTop();top.showModal();};$('top-five-year').onchange=renderTop;
  document.querySelectorAll('[data-dismiss]').forEach(b=>b.onclick=()=>{if(b.closest('dialog')!==add||!form.querySelector('[type=submit]').disabled)b.closest('dialog').close();});
  const dateButton=$('daily-date-button'),calendar=$('daily-calendar-panel'),calendarMonth=$('daily-calendar-month'),calendarYear=$('daily-calendar-year');
  const thaiMonths=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  thaiMonths.forEach((name,index)=>calendarMonth.add(new Option(name,String(index))));
  for(let y=2000;y<=2099;y++)calendarYear.add(new Option(String(y+543),String(y)));
  const showDate=()=>{$('daily-date-display').textContent=f('date').value?peakDate(f('date').value):'เลือกวันที่';dateButton.disabled=f('date').readOnly;};
  const closeCalendar=()=>{calendar.hidden=true;dateButton.setAttribute('aria-expanded','false');};
  const renderCalendar=()=>{
   const y=Number(calendarYear.value),m=Number(calendarMonth.value),first=new Date(Date.UTC(y,m,1)).getUTCDay(),count=new Date(Date.UTC(y,m+1,0)).getUTCDate();
   const grid=$('daily-calendar-grid');grid.replaceChildren();
   for(const day of ['อา','จ','อ','พ','พฤ','ศ','ส']){const heading=document.createElement('span');heading.textContent=day;grid.append(heading);}
   for(let i=0;i<first;i++)grid.append(document.createElement('span'));
   for(let d=1;d<=count;d++){
    const iso=[y,String(m+1).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
    const button=document.createElement('button');button.type='button';button.textContent=String(d);
    button.dataset.date=iso;button.setAttribute('aria-label',peakDate(iso));button.setAttribute('aria-pressed',String(f('date').value===iso));
    button.onclick=()=>{f('date').value=iso;f('date').dispatchEvent(new Event('change',{bubbles:true}));closeCalendar();dateButton.focus();};grid.append(button);
   }
   calendar.querySelector('[data-calendar-step="-1"]').disabled=y===2000&&m===0;
   calendar.querySelector('[data-calendar-step="1"]').disabled=y===2099&&m===11;
  };
  dateButton.onclick=()=>{
   if(!calendar.hidden){closeCalendar();return;}
   if(f('date').readOnly)return;
   const [y,m]=f('date').value.split('-').map(Number);
   calendarYear.value=String(y);calendarMonth.value=String(m-1);calendar.hidden=false;dateButton.setAttribute('aria-expanded','true');renderCalendar();
  };
  calendarMonth.onchange=calendarYear.onchange=renderCalendar;
  for(const button of calendar.querySelectorAll('[data-calendar-step]'))button.onclick=()=>{
   const next=new Date(Date.UTC(Number(calendarYear.value),Number(calendarMonth.value)+Number(button.dataset.calendarStep),1));
   calendarYear.value=String(next.getUTCFullYear());calendarMonth.value=String(next.getUTCMonth());renderCalendar();
  };
  f('date').addEventListener('input',showDate);
  const checkDate=()=>{showDate();
   const old=book.sheets.flatMap(s=>s.rows).find(r=>r.date===f('date').value);
   expectedRevision=updates.find(r=>r.date===f('date').value)?.revision||0;
   f('replace').checked=false;$('replace-label').hidden=mode!=='add'||!old;
   $('daily-existing').textContent=mode==='delete'
    ?'ยืนยันลบข้อมูล Evening Peak และ System Peak ของวันที่ '+peakDate(f('date').value)+' ออกจากตารางและกราฟทั้งหมดหรือไม่?'
    :mode==='edit'?'แก้ไขข้อมูลของวันที่ '+peakDate(f('date').value):old?'วันที่นี้มีข้อมูลแล้ว หากบันทึกจะต้องยืนยันแทนที่ทั้งสองค่า':'';
   for(const k of ['eveningTime','mw','systemTime','peak'])f(k).value=old?.[k]??'';
   resetTimeChoices.forEach(reset=>reset());
  };
  f('date').onchange=checkDate;add.addEventListener('close',()=>{f('password').value='';});
  add.addEventListener('cancel',event=>{if(form.querySelector('[type=submit]').disabled)event.preventDefault();});
  const openForm=(date,action='add')=>{
   if(!peakActionsReady)return;
   form.reset();mode=action;f('date').readOnly=mode!=='add';status.textContent=connectingError;
   status.removeAttribute('data-success');status.removeAttribute('data-error');
   $('daily-add-title').textContent=mode==='delete'?'ยืนยันลบข้อมูล MW รายวัน':mode==='edit'?'แก้ไขข้อมูล MW รายวัน':'เพิ่มข้อมูล MW รายวัน';
   const submit=form.querySelector('[type=submit]');
   submit.textContent=mode==='delete'?'ยืนยันลบข้อมูล':mode==='edit'?'บันทึกการแก้ไข':'บันทึกข้อมูล';
   submit.classList.toggle('peak-delete-confirm',mode==='delete');
   submit.disabled=false;
   $('daily-peak-values').hidden=mode==='delete';
   for(const key of ['eveningTime','mw','systemTime','peak'])f(key).disabled=mode==='delete';
   f('date').value=date;closeCalendar();checkDate();add.showModal();
  };
  $('daily-add-open').onclick=()=>openForm(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()));
  function startInlineEdit(date){
   if(inlineEditor||!peakActionsReady)return;
   const old=book.sheets.flatMap(s=>s.rows).find(row=>row.date===date);
   if(!old)return;
   const revision=updates.find(row=>row.date===date)?.revision||0;
   const original=Array.from($('rows').querySelectorAll('[data-edit-date]')).find(button=>button.dataset.editDate===date).closest('tr');
   const row=original.cloneNode(true);
   row.classList.add('inline-peak-edit');
   const fields=[
    ['eveningTime','text','เวลา Evening Peak'],['mw','number','Requirement (MW)'],
    ['systemTime','text','เวลา System Peak'],['peak','number','Peak (MW)']
   ];
   const inputs={};
   fields.forEach(([key,type,label],index)=>{
    const input=document.createElement('input');
    input.type=type;input.name=key;input.required=true;input.value=old[key]??'';
    input.setAttribute('aria-label',label+' วันที่ '+peakDate(date));
    if(type==='number'){input.min='0';input.max='1000000';input.step='any';}
    else{input.pattern='([01][0-9]|2[0-3]):[0-5][0-9]';input.maxLength=5;input.placeholder='HH:mm';input.title='กรอกเวลา 24 ชั่วโมง เช่น 21:30';}
    row.cells[index+1].replaceChildren(input);inputs[key]=input;
    if(type==='text')bindPeakTimeChoices(input);
   });
   row.cells[5].innerHTML='<button type="button" class="peak-edit-button" data-inline-save>บันทึก</button> <button type="button" class="peak-cancel-button" data-inline-cancel>ยกเลิก</button>';
   const save=row.querySelector('[data-inline-save]'),cancel=row.querySelector('[data-inline-cancel]');
   const details=document.createElement('tr');
   details.className='inline-peak-details';
   details.innerHTML='<td colspan="6"><div class="inline-peak-login"><label>รหัสพนักงาน<input name="username" autocomplete="username"></label><label>รหัสผ่าน<input name="password" type="password" autocomplete="current-password"></label></div><p role="status" aria-live="polite"></p></td>';
   const login=details.querySelector('.inline-peak-login'),message=details.querySelector('[role=status]');
   const username=login.querySelector('[name=username]'),password=login.querySelector('[name=password]');
   login.hidden=$('daily-login').hidden;
   message.textContent=login.hidden?'แก้ไขค่าแล้วกดบันทึกหรือยกเลิก':'กรอกบัญชีที่มีสิทธิ์แก้ไขเพื่อบันทึก';
   inlineEditor={date,row,details};
   render();
   inputs.eveningTime.focus({preventScroll:true});
   cancel.onclick=()=>{password.value='';inlineEditor=null;render();};
   save.onclick=async()=>{
    if(!Object.values(inputs).every(input=>input.reportValidity()))return;
    const controls=[...Object.values(inputs),...row.querySelectorAll('.peak-time-dropdowns select'),username,password,save,cancel];
    try{
     const value=validateDailyPeak({date,...Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,input.value]))});
     if(!peakActionsReady)throw Error($('daily-access-status').textContent);
     if(!cloud)throw Error(connectingError||'ยังเชื่อมต่อ Firebase ไม่สำเร็จ กรุณาลองอีกครั้ง');
     controls.forEach(control=>control.disabled=true);
     message.textContent='กำลังบันทึกลง Firebase…';message.removeAttribute('data-error');
     const savedRevision=await cloud.save(value,{username:username.value,password:password.value,replace:true,revision});
     if((updates.find(r=>r.date===date)?.revision||0)<=savedRevision)updates=[...updates.filter(r=>r.date!==date),{...value,revision:savedRevision}];
     password.value='';$('daily-login').hidden=true;accessState='authorized';inlineEditor=null;
     book=mergeDailyPeaks(sourceBook,updates);refreshAll();topYears();if(top.open)renderTop();
     $('status').textContent='บันทึกการแก้ไขวันที่ '+peakDate(date)+' สำเร็จแล้ว · '+$('status').textContent;
    }catch(error){
     message.dataset.error='true';
     message.textContent=error.code?.startsWith('auth/')?'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจรหัสพนักงานและรหัสผ่าน':error.code==='permission-denied'?'บันทึกไม่ได้ กรุณาตรวจสิทธิ์บัญชีและกฎ Firebase':error.message;
    }finally{controls.forEach(control=>control.disabled=false);}
   };
   row.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('input')){event.preventDefault();save.click();}});
  }
  $('rows').addEventListener('click',event=>{
   const button=event.target.closest('[data-edit-date],[data-delete-date]');
   if(!button||inlineEditor)return;
   if(button.dataset.deleteDate)openForm(button.dataset.deleteDate,'delete');
   else startInlineEdit(button.dataset.editDate);
  });
  form.onsubmit=async event=>{event.preventDefault();const submit=form.querySelector('[type=submit]');status.removeAttribute('data-success');status.dataset.error='false';try{const row=mode==='delete'?{date:f('date').value,deleted:true}:validateDailyPeak(Object.fromEntries(new FormData(form)));if(!$('replace-label').hidden&&!f('replace').checked)throw Error('กรุณายืนยันแทนที่ข้อมูลเดิมของวันที่นี้');if(!peakActionsReady)throw Error($('daily-access-status').textContent);if(!cloud)throw Error(connectingError||'ยังเชื่อมต่อ Firebase ไม่สำเร็จ กรุณาลองอีกครั้ง');submit.disabled=true;status.textContent=mode==='delete'?'กำลังลบข้อมูลจาก Firebase…':'กำลังบันทึกลง Firebase…';
   const credentials={username:f('username').value,password:f('password').value,revision:expectedRevision};
   const savedRevision=mode==='delete'?await cloud.remove(row.date,credentials):await cloud.save(row,{...credentials,replace:mode==='edit'||f('replace').checked});f('password').value='';f('username').value='';$('daily-login').hidden=true;accessState='authorized';if(mode==='add'){year=Number(row.date.slice(0,4))+543;$('month').value='';$('search').value='';}
   if((updates.find(r=>r.date===row.date)?.revision||0)<=savedRevision)updates=[...updates.filter(r=>r.date!==row.date),{...row,revision:savedRevision}];
   expectedRevision=savedRevision;book=mergeDailyPeaks(sourceBook,updates);refreshAll();topYears();$('replace-label').hidden=mode!=='add';f('replace').checked=true;status.dataset.success='true';
   if(mode==='delete'){add.close();$('status').textContent='ลบข้อมูลวันที่ '+peakDate(row.date)+' สำเร็จแล้ว · '+$('status').textContent;}
   else{add.close();status.textContent='บันทึกข้อมูลวันที่ '+peakDate(row.date)+' ลง Firebase สำเร็จแล้ว · '+status.textContent;}}catch(error){status.dataset.error='true';status.textContent=error.code?.startsWith('auth/')?'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจรหัสพนักงานและรหัสผ่าน':error.code==='permission-denied'?'บันทึกไม่ได้ กรุณาตรวจสิทธิ์บัญชีและกฎ Firebase':error.message;}finally{submit.disabled=false;}};
  try{
   cloud=await connectDailyPeaks();
   cloud.listen(rows=>{connectingError='';updates=rows;book=mergeDailyPeaks(sourceBook,updates);refreshAll();topYears();if(top.open)renderTop();},
    ()=>{connectingError='ยังโหลดข้อมูลเพิ่มเติมจาก Firebase ไม่ได้ · กราฟแสดงข้อมูลต้นฉบับ';if(add.open)status.textContent=connectingError;});
   cloud.onEnd?.(()=>updateAccess({state:'expired'}));
   updateAccess(await cloud.access());
  }catch(error){
   connectingError=error.message||'เชื่อมต่อ Firebase ไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ต';
   if(cloud?.dashboardSession)updateAccess({state:'expired'});
   else updateAccess({state:'login'});
  }
 }
 fetch('./daily-peaks-data.json?v=20261217-smooth').then(response=>{if(!response.ok)throw Error();return response.json();}).then(data=>{book=data;sourceBook=structuredClone(data);year=Math.max(...book.sheets.map(sheet=>sheet.year));render();renderEvening();renderSystem();for(const [id,metric,timeField] of [['evening-maxima','mw','eveningTime'],['system-maxima','peak','systemTime']])$(id).innerHTML='<table class="annual-stats" aria-label="'+(metric==='mw'?'Evening Peak':'System Peak')+' สูงสุดรายปี"><thead><tr><th scope="col">ปี พ.ศ.</th><th scope="col">ค่าสูงสุด (MW)</th><th scope="col">วันที่</th><th scope="col">เวลา (น.)</th></tr></thead><tbody>'+annualPeaks(book.sheets,metric).map(item=>`<tr><th scope="row"><i style="background:${item.color}" aria-hidden="true"></i>${item.year}</th><td class="peak-value">${number(item.highest?.[metric])}</td><td>${item.highest?esc(peakDate(item.highest.date)):'ไม่มีข้อมูล'}</td><td>${esc(item.highest?.[timeField]||'—')}</td></tr>`).join('')+'</tbody></table>';setupPeakActions();}).catch(()=>{$('status').textContent='โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้าเว็บเพื่อลองอีกครั้ง';$('comparison-chart').textContent=$('system-chart').textContent='โหลดข้อมูลกราฟไม่สำเร็จ';});
}
