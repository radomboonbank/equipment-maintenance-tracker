const escapeStation=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function stationControl(record={}){
 const c=record.stationConnection||{},line=c.mode==='line';
 return `<div class="station-control"><div class="station-heading" role="group" aria-label="ประเภทสถานที่"><button type="button" class="station-mode-toggle station-single-toggle" aria-pressed="${!line}" aria-controls="single-station">สถานีไฟฟ้าแรงสูง</button><button type="button" class="station-mode-toggle station-line-toggle" aria-pressed="${line}" aria-controls="line-stations">สายส่งไฟฟ้า</button></div><div id="single-station" class="single-station" ${line?'hidden':''}><label><span class="sr-only">สถานีไฟฟ้าแรงสูง</span><input name="station" maxlength="250" value="${escapeStation(record.station)}" ${line?'disabled':''}></label></div><div id="line-stations" class="line-stations" ${line?'':'hidden'}><label>สถานีต้นทาง<input name="stationFrom" maxlength="120" value="${escapeStation(c.from)}" ${line?'':'disabled'}></label><label>สถานีปลายทาง<input name="stationTo" maxlength="120" value="${escapeStation(c.to)}" ${line?'':'disabled'}></label><label>วงจร<input name="stationCircuit" maxlength="120" value="${escapeStation(c.circuit)}" ${line?'':'disabled'}></label></div></div>`;
}
export function setupStation(root,editable=true){
 const singleButton=root.querySelector('.station-single-toggle'),lineButton=root.querySelector('.station-line-toggle'),single=root.querySelector('.single-station'),line=root.querySelector('.line-stations'),station=root.querySelector('[name=station]'),from=root.querySelector('[name=stationFrom]'),to=root.querySelector('[name=stationTo]'),circuit=root.querySelector('[name=stationCircuit]');
 const update=isLine=>{singleButton.setAttribute('aria-pressed',String(!isLine));lineButton.setAttribute('aria-pressed',String(isLine));single.hidden=isLine;line.hidden=!isLine;station.disabled=!editable||isLine;station.required=false;for(const input of [from,to,circuit]){input.disabled=!editable||!isLine;input.required=false}};
 for(const button of [singleButton,lineButton])button.disabled=!editable;
 singleButton.onclick=()=>{if(from.value.trim()&&to.value.trim())station.value=from.value.trim()+' – '+to.value.trim();update(false)};
 lineButton.onclick=()=>{if(!from.value&&!to.value){const parts=station.value.split(',').map(s=>s.trim());if(parts.length===2&&parts.every(Boolean)){from.value=parts[0];to.value=parts[1]}}update(true)};
 update(lineButton.getAttribute('aria-pressed')==='true');
}
export function readStation(form){
 const from=String(form.get('stationFrom')||'').trim(),to=String(form.get('stationTo')||'').trim(),circuit=String(form.get('stationCircuit')||'').trim();
 if(form.has('stationFrom')||form.has('stationTo')){if(from&&to&&from.toLowerCase()===to.toLowerCase())throw Error('สถานีต้นทางและปลายทางต้องต่างกัน');return {station:[from,to].filter(Boolean).join(' – '),stationConnection:{mode:'line',from,to,circuit}}}
 const station=String(form.get('station')||'').trim();return {station,stationConnection:{mode:'single',from:'',to:'',circuit:''}};
}
