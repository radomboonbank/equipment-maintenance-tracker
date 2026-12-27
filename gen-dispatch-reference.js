import {canEditPlant,eventPlantRow,saveEventPlant} from './gen-dispatch-plant-store.js?v=20261206-admin-edit';
import {mountRecordHistory} from './record-history.js?v=20261114-record-history';
import {createGenDispatchEventStore} from './gen-dispatch-event-store.js?v=20261201-blue-stamp';
import {createGenDispatchEvents,sppFontFaces} from './gen-dispatch-events.js?v=20261205-plant-name-and-sort';
import {editIconUrl} from './edit-icons.js?v=20261115-dashboard-actions';
const regions=['กลางบน','ตะวันออก'];
const contractTypes=['Firm','Non-Firm','EGAT','IPP'];
const controlStates=[
 ['kV','On'],
 ['MV','MV'],
 ['Disable','Off'],
 ['ยังไม่มี','ยังไม่มี kV Control'],
];
export function plantControlCategory(row){
 const status=row.kvControl;
 if(status==='มี')return 'kV';
 const savedState=controlStates.find(([,value])=>value===status);
 if(savedState)return savedState[0];
 // Older imports kept the source kV-MV value in the note.
 if(!status&&(row.sourceKvMv===undefined
  ? /^kV-MV:[ \t]*MV[ \t]*\r?$/m.test(row.note??'')
  : row.sourceKvMv==='MV'))return 'MV';
 return 'ยังไม่มี';
}
const plantColumns=[
 ['sourceOrder','ลำดับ'],
 ['region','ภูมิภาค'],['contractType','ประเภท'],['code','PNAME'],
 ['plant','ชื่อโรงไฟฟ้า','dispatch-description'],['mw','MW สัญญา','dispatch-mw'],
 ['kvControl','kV-MV','dispatch-control'],
 ['province','อยู่จังหวัด'],['phone','เบอร์โทรศัพท์'],
 ['edit','แก้ไข','dispatch-edit-cell'],
];
const peaCenters=['ศูนย์ชลบุรี','ศูนย์อยุธยา','ศูนย์ลพบุรี','ศูนย์นครปฐม'];
function bindOptions(input,list){
 const options=[...list.children];
 let active=-1;
 function highlight(index){
  active=index;
  options.forEach((option,i)=>option.setAttribute('aria-selected',String(i===active)));
  if(active<0)input.removeAttribute('aria-activedescendant');
  else input.setAttribute('aria-activedescendant',options[active].id);
 }
 function show(open){
  list.hidden=!open;
  input.setAttribute('aria-expanded',String(open));
  highlight(-1);
 }
 function choose(option){
  input.value=option.textContent;
  input.dispatchEvent(new input.ownerDocument.defaultView.Event('change',{bubbles:true}));
  show(false);
 }
 input.onfocus=input.onclick=input.oninput=()=>show(true);
 input.onblur=()=>show(false);
 list.onmousedown=e=>e.preventDefault();
 list.onclick=e=>{const option=e.target.closest('[role=option]');if(option)choose(option);};
 input.onkeydown=e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();
   if(list.hidden)show(true);
   const step=e.key==='ArrowDown'?1:-1;
   highlight(active<0?(step>0?0:options.length-1):(active+step+options.length)%options.length);
  }else if(!list.hidden&&e.key==='Escape'){e.preventDefault();show(false);}
  else if(!list.hidden&&e.key==='Enter'&&active>=0){e.preventDefault();choose(options[active]);}
 };
}
export function openGenDispatchReference(cloud,session){
 const editIcon=editIconUrl;
 const attachmentUrl=new URL('./assets/spp-weekly-2026-12-14.jpg',import.meta.url).href;

 const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function optionField(key,label,value){
  const options=peaCenters;
  return `<div class="center-field"><label for="edit-${key}">${label}</label><input id="edit-${key}" name="${key}" role="combobox" aria-controls="${key}-options" aria-expanded="false" autocomplete="off" aria-autocomplete="list" value="${escape(value)}"><div id="${key}-options" class="center-options" role="listbox" aria-label="${label}" hidden>${options.map((name,i)=>`<div id="${key}-option-${i}" role="option">${escape(name)}</div>`).join('')}</div></div>`;
 }
 function selectField(key,label,choices,value){
  const current=String(value??'');
  const placeholder=choices.some(([,option])=>option===current)?'':
   `<option value="${escape(current)}" hidden selected>${current?escape(current):'เลือกจากรายการ'}</option>`;
  return `<label for="edit-${key}">${label}<select id="edit-${key}" name="${key}">${placeholder}${choices.map(([name,option])=>
   `<option value="${escape(option)}" ${option===current?'selected':''}>${escape(name)}</option>`
  ).join('')}</select></label>`;
 }
 const fields=[
  ['date','วันที่เริ่มประสานงานกับ อปก.'],['region','ภูมิภาค'],
  ['code','PNAME'],['plant','ชื่อโรงไฟฟ้า'],
  ['contractType','ประเภท'],['kvControl','kV-MV'],
  ['measurementId','FK_MEASUREMENT'],['measurementName','MEANAME'],
  ['mw','MW สัญญา'],['connection','จุดเชื่อมต่อ/เส้นทาง'],
  ['province','อยู่จังหวัด'],['phone','เบอร์โทรศัพท์'],
  ['peaCenter','ศูนย์ กฟภ. ที่ประสานงาน'],['note','หมายเหตุ'],
 ];
 const searchKeys=[...new Set([...fields,...plantColumns.filter(([key])=>key!=='edit')].map(([key])=>key))];
 const valid=r=>r&&fields.every(([k])=>k==='mw'?(r[k]===null||typeof r[k]==='number'&&Number.isFinite(r[k])&&r[k]>=0):(['phone','peaCenter','province'].includes(k)&&r[k]===undefined||typeof r[k]==='string'))&&controlStates.some(([,value])=>value===r.kvControl);
 let records=[],eventPlants=[],ready=false,stop=null,stopEvents=null,stopEventPlants=null,eventRows=[],eventsOnly=false;
 let eventPlantsUnavailable=false;
 const canEdit=()=>canEditPlant(session());
 const canCreate=()=>{const c=session();return canEdit()||!!c.user&&c.role==='editor'&&c.duty==='cac term';};
 const tableWindow=window.open('','_blank');if(!tableWindow){window.alert('เปิด Gen Dispatch ไม่ได้ กรุณาอนุญาตป๊อปอัปสำหรับเว็บไซต์นี้ แล้วลองอีกครั้ง');return;}
 const filterIcon='data:image/png;base64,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';
 const sharedStyles=[...document.styleSheets].flatMap(sheet=>{try{return [...sheet.cssRules].map(rule=>rule.cssText);}catch{return [];}}).join('\n');

 tableWindow.document.open();tableWindow.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>รายชื่อ SPP ที่ อปก. ดูแล — CROD GRID CARE</title><style>${sharedStyles}</style><style>*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:#f3f7fa}.gen-dispatch-reference{width:100%;max-width:none;min-height:100vh;max-height:none;margin:0;border:0;border-radius:0;box-shadow:none;padding:28px}.gen-dispatch-reference .work-draft-title h2{font-size:28px}@media (hover:hover){.gen-dispatch-reference .work-draft-title button:hover{outline:5px solid #dc2626;outline-offset:0}}.gen-dispatch-reference [data-filter-events]{display:inline-flex;align-items:center;gap:7px}.gen-dispatch-reference .work-draft-title :is(button,[data-filter-control]){height:44px;min-height:44px}.gen-dispatch-reference [data-filter-control]{width:auto;flex:0 0 auto;padding:8px 12px;border:1px solid #cbdde5;border-radius:10px;background:white;color:#193c50;font:inherit;font-weight:600}.gen-dispatch-reference table{font-size:14px;min-width:1350px}.gen-dispatch-reference .table-wrap{border:1px solid #dbe7ed;border-radius:14px;background:white}.gen-dispatch-reference th{font-size:13px}.gen-dispatch-reference :is(th,td){text-align:center}.gen-dispatch-reference :is(th,td).dispatch-description{text-align:left}.gen-dispatch-reference td{padding:17px 12px}.gen-dispatch-reference [data-close-page]{flex-shrink:0;white-space:nowrap}.gen-dispatch-reference tbody td{vertical-align:middle;padding:9px 12px;line-height:1.5}.gen-dispatch-reference tbody td strong{margin:0}.gen-dispatch-reference .dispatch-edit-cell{position:sticky;right:0;z-index:1;background:#fff;box-shadow:-4px 0 8px #193c5008;min-width:60px;text-align:center;vertical-align:middle;padding:9px 12px}.gen-dispatch-reference tbody tr:nth-child(even) .dispatch-edit-cell{background:#f5fafc}.gen-dispatch-reference th:last-child{position:sticky;right:0;z-index:2;background:#f7f9fa;text-align:center}.gen-dispatch-reference .dispatch-edit-button{padding:4px 9px;background:transparent;border:1px solid transparent;border-radius:8px;color:#087f83;font:inherit;font-weight:600;white-space:nowrap}.dispatch-edit-button:enabled:hover{background:#e1f3f3;border-color:#8ac6c5}.dispatch-edit-button:focus-visible{outline:3px solid #087f83;outline-offset:2px}.dispatch-edit-button:disabled{opacity:.55}.gen-dispatch-reference .dispatch-mw{text-align:center;min-width:130px}.gen-dispatch-reference .dispatch-description{min-width:210px;max-width:380px;white-space:normal;overflow-wrap:anywhere}.gen-dispatch-reference .dispatch-control{text-align:center;white-space:nowrap}.gen-dispatch-reference .dispatch-status{display:inline-block;min-width:70px;padding:3px 10px;border-radius:999px;background:#e2e8f0;color:#475569;font-weight:700}.gen-dispatch-reference .dispatch-status[data-status="kV"]{background:#fee2e2;color:#b91c1c}.gen-dispatch-reference .dispatch-status[data-status="MV"]{background:#dbeafe;color:#1d4ed8}.gen-dispatch-reference .dispatch-status[data-status="Disable"]{background:#ffedd5;color:#b45309}.dispatch-news{display:inline-flex;margin-left:8px;align-items:center;vertical-align:middle}.dispatch-news img{display:block;width:28px;height:28px;object-fit:contain}.gen-dispatch-reference .work-draft-title{flex-wrap:wrap;gap:16px}.dispatch-title-group{display:flex;align-items:center;gap:16px;flex-wrap:wrap}.dispatch-attachment-link{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 14px;border:1px solid #cbdde5;border-radius:10px;background:white;color:#193c50;font:inherit;font-weight:600;text-decoration:none;white-space:nowrap}.dispatch-attachment-link:hover{outline:5px solid #dc2626;outline-offset:0}.dispatch-attachment-link:focus-visible{outline:3px solid #087f83;outline-offset:2px}.dispatch-header-actions{display:flex;align-items:center;gap:12px}@media(min-width:1320px){.gen-dispatch-reference .work-draft-title{flex-wrap:wrap}.gen-dispatch-reference .dispatch-title-group{flex-wrap:wrap}.dispatch-title-group h2,.dispatch-title-group button,.dispatch-header-actions button{white-space:nowrap}}@media(max-width:780px){.gen-dispatch-reference .work-draft-title{flex-wrap:wrap}.dispatch-title-group,.dispatch-header-actions{flex-wrap:wrap;gap:12px}}@media(max-width:600px){.gen-dispatch-reference{padding:16px}.gen-dispatch-reference .work-draft-title h2{font-size:24px}}</style></head><body></body></html>`);tableWindow.document.close();
 const page=tableWindow.document.createElement('section');page.className='gen-dispatch-page gen-dispatch-reference work-draft-dialog';
 page.innerHTML=`<div class="work-draft-title"><div class="dispatch-title-group"><div><h2>รายชื่อ SPP ที่ อปก. ดูแล</h2></div><button type="button" data-show-events>แสดง SPP event</button><button type="button" data-filter-events aria-pressed="false" title="แสดงเฉพาะโรงไฟฟ้าที่มีเหตุการณ์"><img src="${filterIcon}" width="18" height="18" alt="">รฟ ที่มีเหตุการณ์</button><select data-filter-control aria-label="กรองตามสถานะ kV/MV"><option value="">kV/MV ทุกสถานะ</option>${controlStates.map(([label])=>`<option>${label}</option>`).join('')}</select><button type="button" data-kv-picture="east">kV-East</button><button type="button" data-kv-picture="north">kV-North</button><a class="dispatch-attachment-link" href="${attachmentUrl}" target="_blank" rel="noopener noreferrer">เอกสารแนบ1-4 สัปดาห์ที่ผ่านมา</a></div><div class="dispatch-header-actions"><button type="button" class="primary" data-create-plant>+ โรงไฟฟ้า</button><button type="button" class="primary" data-create-event>+ SPP event</button><button type="button" class="primary" data-close-page style="background:#087f83;color:#fff;border-color:#087f83;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap">ปิด <span aria-hidden="true">×</span></button></div></div><div class="gen-dispatch-toolbar"><input type="search" placeholder="ค้นหารหัส โรงไฟฟ้า ภูมิภาค หรือจุดเชื่อมต่อ" aria-label="ค้นหา Gen Dispatch"></div><p role="status" data-load-status></p><div class="table-wrap"><table><thead><tr>${plantColumns.map(([key,label,css=''])=>key==='edit'
   ?`<th scope="col" class="${css}">${label}</th>`
   :`<th scope="col" class="${css}"><button type="button" class="table-sort" data-plant-sort="${key}">${label}<span class="sort-mark" aria-hidden="true">↕</span></button></th>`).join('')}</tr></thead><tbody></tbody></table></div>`;
 const search=page.querySelector('input'),status=page.querySelector('[data-load-status]');
 const controlFilter=page.querySelector('[data-filter-control]');
 const createPlantButton=page.querySelector('[data-create-plant]');createPlantButton.disabled=true;createPlantButton.onclick=()=>{if(ready&&canCreate())editor();};
 const eventPages=createGenDispatchEvents(tableWindow,()=>records,editIcon,cloud,session);const createEventButton=page.querySelector('[data-create-event]');createEventButton.disabled=!session().user||!['admin','editor'].includes(session().role);createEventButton.title=createEventButton.disabled?'กรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์เพิ่มและแก้ไขข้อมูล':'';createEventButton.onclick=()=>eventPages.openEditor();page.querySelector('[data-show-events]').onclick=()=>eventPages.openTable();
 const plantKey=value=>String(value||'').normalize('NFC').trim().replace(/\s+/g,' ');
 const eventIcon='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAYAAABccqhmAAAABHNCSVQICAgIfAhkiAAAAAlwSFlzAAAG7AAABuwBHnU4NQAAABl0RVh0U29mdHdhcmUAd3d3Lmlua3NjYXBlLm9yZ5vuPBoAACAASURBVHic7d13eBZV+v/x952eSA8ldBAkgIJUlSoi3YIKioJd167fXdeua28/y7ruqlvsXeziLvaOKNgQeyH0hBIpSQBJu39/zEMvOfPkaXnmfl1XrgQ4M3MDmU/OzJw5R1QVY0wwpcS7AGNM/FgAGBNgFgDGBJgFgDEBZgFgTIBZABgTYBYAxgSYBYAxAWYBYEyAWQAYE2AWAMYEmAWAMQFmAWBMgFkAGBNgFgDGBJgFgDEBZgFgTIBZABgTYBYAxgSYBYAxAWYBYEyAWQAYE2AWAMYEmAWAMQFmAWBMgFkAGBNgFgDGBJgFgDEBZgFgTIBZABgTYBYAxgSYBYAxAWYBYEyAWQAYE2AWAMYEmAWAMQGWFu8CTDCJSCugNdAKaAKsBJYCS1V1RTxrCxJR1XjXYAJARFKAYcD40Ef73TT/AXgFeFlVZ0W/uuCyADBRJyKHALcC+4Sx+cfAJao6M7JVGbAAMFEkIm2Ax4CDIrC754E/qOqaCOzLhFgAmKgQkf2Bl4G8CO72J+AwVf0lgvsMNHsKYCJORA4F3ieyJz9APjBLRPpHeL+BZT0AE1Ei0gOYCdSL4mGKgH6qWhjFYwSC9QBMxIhIU2Aa0T35AVoCL4tIVpSPk/QsAEwk3QZ0iNGx+gOXxOhYScsuAUxEiMg+wNfE9odKGdDJBg6Fz3oAJlJuwef3U0ZKKn2aNGNCu07s3agJaeL727Ee8Be/G5ktrAdgak1EmuPdmHM6gxukZ3BjrwOY0L4zGSlbNvm9qpIHfv2eW775gvLqKtfDrwaaq2ql37qNBYCJABE5FXjQpW2Pxrk8MXgUrbL32GWbn0vWcOyHr7N4fZlrCQer6ruujc0WdglgImG8S6PM1FT+tf9Buz35Abo0aMQ9+x+IRPj4ZkcWACYS9nVp9KduvejSoJHTDgc2a8nJnbpF9PhmRxYAplZERPCey9doVMt2vvY9omVb16atfe3YbGYBYGqrKZBRU6PM1FS6NWrsa8c9Gzd1bdrK147NZhYAprZyXRq1zann+zFfXnYOGSmpLk1zRCTT184NYAFgakFEUoEb4l1HiI97hmYTCwBTG/8BJsa7CBM+CwATFhG5Ezg13nWY2rFJQY0vobv+twIXxrsWU3sWAMZZ6PXbR4BJcS7FRIgFgHESetf/FWBgvGsxkWMBYGokIl2A6UCneNdiIstuAprdEpEDgU+wkz8pWQCYnRKRFBG5BHgTb+Uek4TsEsDsQET2Ah4FBsS7FhNd1gMwm4nnArypvezkDwDrARgARKQD8DDe+n0mIKwHYBCRM4BvsJM/cKwHEGAi0hH4JzA63rWY+LAeQACJSEcReQBvrb2wT/42bdryt3/cG7nCTMxZDyBAQj/xrwROBNJrs6+Ro8dw9z/uZeXKlRGpLYhEJBsYBfQESoFPVfXTWNZgARAAkTzx09LTueLKv3DmOecCWACESUQG4d103Wu7338ROEtVY/IPawGQxCJ54gO0at2af93/IH372eK8tSEiRwDPsvP/k6OAFiIyVFWro12L3QNIQttd459GBE7+g0eO4q13P7CTv5ZEZCLwHLv/PxkEnB6LeiwAkkRo6O5IEXmaCJ74OTk5XHPdDTz6xFM0auxvUk+zLRE5FngGt573iCiXA9glQJ0nIp2Ak4GTAOd5tF0cOWEiV119LXktnWb9NrshIsfjzaXgNMsp0DF61WxhAVAHiUgT4HDgFGAIEZ4Qc58ePbnh5lvYb/8DIrnbwBKRU4AH8Nfj/jFK5WzDAqCOEJHuwKGhj4G4/yRx1qRJLpdefgWTTziRlBS7OowEEfkD8G/8h/S0KJSzAwuABBWa534oW076PaN1rNTUVE48+RQuvvRyGjZyW7rL1ExEzgbuxf/J/5KqPheFknZgAZAgRKQt3ht4A4ADgD44rLhTWwMHD+aGm2+la1fndfiMg9BblXeHsemnePd0YiJuASAiOXhLOm390WAXzUuBAmABsEBVV8eixmgRkRZAPtCPLSd9TNe369W7N+f/8ULGjB0Xy8MGgohcCNwZxqYfA2NVtTTCJe1STAJAROoDY/GWce6Nd7I3rMX+1hIKA2D+9l+raklt6o0EEdkDb5RXPtBlu8+7CrqoO2j4wZx7/v8xYNCgeJWQ1ETkUrxp0/36CBinqmURLmm3ohYAItIK7071eGA4ke3ONsRbEnqny0KLyGpgObDG8WNTYKTgXa/t7nM23np4W3802cnvNSVBlqtKS0vj8COO5Jzzzqdb973jXU7SEpGrCG+ptPeBQ1V1XWQrqlnEA0BERgHX4HVr43UCNA59BFrLVq04etKxTDnhRNq0iegQAbMdEbkW7/ver3eBw1R1fWQrchOxABCRPsD/I0YjmMzOZWRkMnrsWI6dPIWhBw6zx3kxICI3AVeEselbwHhV3RDhkpzVOgBCL5zcBBxLgnR5g6hHz55MOm4KRx41wYbsxpCITCK8k/914EhV/T3CJfkSdgCISBreif9HYvC4ymwrNTWVPn37MWLUKEaNHkuX/Px4lxQ4oRu9/whj0+nAUaq6McIl+RZWAISGoj6Hd3PPxEj9Bg0YdtBwRo4ezfCDR9C4sU3XH2f7A818bvMqMFFVy6NQj2++A0BEuuH9JWylmChLS0+ne/fuHDBwECNHjma/Aw4gLc3GbiWQrj7bvwwco6oV0SgmHL6+m0RkHPA0cXyOnczatWtP77596d2nL3369mWfHj3JzMyMd1lm137y0fYF4LhEOvnBRwCIyJ+AO4jQHAL10tJpkZ1DXnYOLbK8z2vLy3lyvp9/07opLS2N1m3a0qlTJ3r26kXv3n3o3bcvublN410aABXl5Tz37FQ+eP89KsrLyW3alAlHH8MBA2xh4O3MBorxxnzszrPAFFWtjH5J/jgFgIicAPy1NgcSoF9uc8a16cC41u3Zs96OAwE//22FUwB06tyZCy+6hJUrVrB8+XJWrljOihUrvI/ly1m9ehWqWptyay0nJ4f2HTrSoUMH73NH73P7Dh1o3bpNwnblFy9exImTj+Xnn7b9f3jqiceZdNxk7rjrbnu0GKKqpaFhv4/tptnTwAmqWhWjsnyp8btQRPYH7g/3AO32qM/5XXsyrnUHmmdlh7ubbTRo0JAjjpqwyz+vrKiguLh423BY7n1eV1ZKRWUllRUVVFRWUFlRSUVFBZWVmz5XUFlZtc2fp6WnUb9BAxrUb+B9btBg86/r1a+/5dcNGlC/fgNatW5Ns2Z+7w3FX1VVFaeddOIOJ/8mU59+ijZt2nLhxZfEuLLEpaqPi0g63g/IrX+qrccbGPTXWMztF67dBkBoOO9LgO8L0SYZmVzYvTendO5ORox/YqSlp5PXsqXNZOPT669N57tvv9ltm3/ddw9nn3c+2dmRCfNkoKoPicirePM07IX34tpMVV0W38pqtssAEJEsvLuWvs6i9JQUzs3vwfld96VBug0PqEtmzvioxjbr1q3j889mM2TogTGoyJfjRaQIKASWAis1hteBoWm8X4nV8SJldz2A+wFfU8DmZmbxyMARHNAsr3ZVmbhYt87tXRTXdjG2/WVqhYgUAjPwfpC9Hus37eqCnQaAiBwOHO9nR90bNeGJwaNom1MvIoWZ2Ou81141NwLy8/0+/o6LdKB96GMKsFFE3gWeBx5PtMdx8bLDxbmIpOK91ONsXOv2vDb8cDv567gJE4+pcdzBgEGD6Lhn1GYni6ZMvDkpHgR+EJFjRCTw767s7O7c6fgY4TSgWR4PDDiYnAR9rBU0lZWVfPjB+1x95eVMPmYih44ZxbVXX8X3331b47YtW7XipltvY1fnRZMmudx2x12RLjkeOgFTgVkiMizOtcTVNmdt6OWGa103brtHfR4ZOIJ0ey4cV6UlJXwycyZvvvEar0+fzurVq7b586++/IJHHnqQ62+8iRNPPnW3+zpuyvE0bdqU66+9moJ58wBISUlh+IiRXH/TzbRv3yFaf4146A+8JyJ3AJcm8uO6aNn+x/ZFgNMdvD3S0nly8EiaZGZFviqzW2VlZcye9SkzZ8xg5scf8e0331BVtftxJhXl5Vx52aX03Lc3vXr33m3bkaPHMHL0GBYvXsTaNWto27Zdss8WfBGwj4gcq6pr411MLG0OgNBElRe5bnh3/yF0a2hvo0VbeflG5s+fz/yCAuZ8+QUfz5jB3K/nUFnpf1RpdXU1t9x4PVNfeMmpfdu27Wjbtp3v49RRY/AuCcaravKPRw/ZugcwGXC6izewWUvGt62TN4ISUmVlJUsWL6agYB4F8+YxP/S5YN48CguXUl0duZ7ptzUM9Am4fGCGiPRX1QXxLiYWtg6A8a4bXbPvflEoJblVV1ezrKiI+QUFFBT8SkFBQegk/5VFixZRWRGbp1KlJSVUVlSQll7rdUOTVVPgFREZGI9JOmMtDUBEcoHBLhsc3rYjfZrUvXHuAKpKUWEhS5Ysprq6mpSUFESElJQU72sE2fx7svnPN/+epFCt1ZSVllJSUkLJ2rWUlpRQUup9XVJSSmlpCWs3/f7atZSUllBaUkJZWVncX1ACb+qwZDz5jxvdgbVlFRQVb6CweD3Lf6vVTFs9gcdEZGIsRxPGw6YewKE4rDWXKsJVPere+vCqytSnn+LWm25g5cqV8S4nro459rh4lxAV/7xsf7IytnwL/7q4lGkfLeGl9xbx2fe/hbPLo4CrgesiVGJC2vT8zqn7P6BZHh3r1b25QG658Qb+/McLAn/yjxg1usbHgMmic9v6XDi5Gx/dP5rX7h5O365h3bC+SkSSerLFlNBLP6NcGo9r3SG61UTBrE8/4b57/h7vMuKqQcOGXHfjzTz06OO7HOSTzA7ql8eMB8Zw7yX7kZ7ma8xKGnBLlMpKCGl41/57uDQe27p9dKuJgv+9Oi0hrr1jrVHjxoweM5ZDDzucIUMPJD0j2G9misBp4zuzV7v6HHvFR6wqcZ6T88jQDcGZ0awvXtLwXpaoUc/GTWlTB8f6fzN3brxLiIn0jAz69OnLgEGDGDx4KP333z9hZx2Kp6G9W/DmPSM46Ky3KF3v/OTlNhxvktc1aXgLddZoeF6bKJcSHS3ykvPV5PSMDHr37sOAQYMYNGgIffv3JyvLRmW62KdTIx67bhATLv2A6mqn3uGgZO0FOAdAuz3q3k9/gL79+vPqKy/Hu4xaSc/IoFOnznTt1o38/K706dePfv33sxO+FsYObMUVJ+/DjQ85D4w6AghuALTIyolyKdFx0imn8PCDD7Bwwfx4l1KjtLQ0OnTsSH7XbuR37UrXrt3okt+Vjnvuad35KPjz8d156NV5FK50WpdzPJB0kyE6B0Bedt0MgIyMTB5/6hnOOPVkfvzxh7jVISLk5ubSIq8lLfLyyMvLI69lS1q08L5u07Yte3bqREaGrQMQK9mZqVxzeg/OvGWWS/MuItJVVX+Mdl2x5N4DqKMBAN404v97822m//dVZnz0IYVLl1JRUUF5eTkVFeVUlFdQHvpcUVlBRXkFVdVVZGZmkp2dTVZWNtnZ2WTnbPV1VhZZOTmbv87OziErK2vbNtnZNG7ShBYt8mjRokVSjsCr66aM3ZPL7/3K9anAeCDpAqCFS8OmmXV7FtisrCyOmng0R008Ot6lmASSliqMHdSaJ19zukTsVZtjiUgKcB4wAeiL4+P3CCrEW8zk9k03NFNwGAIM3jBgY5LR4UOcn3C1DvcYIpIDfADcDQwl9ic/eL39I4CPROQyiNAyX8bUZb26OA8TDjsAgNtJnLEEKcBNIjLQAsAEXl5T58tbp/tl2xORBsDZ4WwbRSnAxRYAJvAy01No0tDp6UuWiITzVlFvvOUxE81+FgDGBJgFgAm8jRXVrFq70aXp76q6quZmO5gTxjax8JkFgAm8ZcUbXJsWhrP/0EzDYa+wHSUK3GUBYALv619WuzYNKwBCLgQ+q8X2kaTAdar6gQWACbxpHy5xbbo03GOEFiYdiPc+wSeA0wsIEbYMmA4crKrXgTcS8HegxtfKNlZVkZnqNGbImDqjqlqZPtP5vP66NsdS1Uq88QC312Y/kZSCY7dm+e/xCCxjouuZNxa43gAEmBbNWuLBPQA2WACY5LJhYxVX/8f5h/qvqvpdNOuJB+cAWGY9AJNk7nzie5aucP6+fiWatcSL9QBMIL3xaSE3P1LzkulbCXYA/FSyJsqlGBMbPy4o4cRrPnadDxBglqp+FM2a4sU5AF4vXEjwJtc2yebjr1cw4ty3WFvmay3GpJsKbJMUwGmerGUb1vPVqmCvrGPqtoem/crY/3uX4jXOd/0BXlXVD6NVU7ylqeqXIrIEqHFWhOlLFtTZhUFNcH389Qouu+ercNYIrAIui0JJCWPTVLPTgHNqajx96UKu6ln3Fgc1wVOwtIz/zljCtA+XMGPOinB3c6uqfh/JuhLNpgB4BYcA+KV0DW8XLWZEy7bRrcoYn86+dVYklwcH75z4SwRKS2ibAuB9oASocenf6+fOZnheG1JsjkCTQJ5+Y0Ekd/cNcLwGYFHJFABVLcd7SaBGP6xdzdQFv0S1KGPiqBg4PPTyTtLb+m1A5/Wzbv32C36vqoxCOcbE1S/AYFVdEO9CYmXrAHgR7x+gRoUb1nH93ER5tdmYiHgL2F9Vf4p3IbG0OQBUtQK43HXD+3/5jifnB+rfyiSvfwBjVdV5ZpBksc2EIKr6At5kBU4u+eJjZhUvi3hRxsTIHGCMql6gqlXxLiYedjYj0MWuG5dXV3Pyx++weH0g7peY5FEATAH6qOob8S4mnnYIAFX9GB83BIs3bmDcO9NsmLBJdOXAG8BpQFdVfSoIj/lqsqs5AS/D+wdzsmzDeg5777+8sGheZKoypvaq8ebAew7vp31zVR2jqg+F7ncZtgwE2oaq/iQiZwMPuu5oY1UVZ336Hj+sWcUVPfrZQCETa38AlgNFeG+4rgjNwWd2Y6cBAKCqD4lIT+D//Ozw7h+/5s2iRfyl536MtCHDJnaeUNVaj/8NV2jJsIFAPt49hpmqujxe9bjaZQCE/BnYGxjhZ6c/rF3N5I/eYFDzllzTcz96J+gbhOvXr6esrIyy0lLKK8qpKK+gsrKCiooKVJXMjEwyMjPICH3e9OvMzCyysrJISbFZ1Q2IyPF4jxIbbfXbZSJyBXBPIt9r2G0AqGqViBwDzAY6+935xyuKGP32KwzLa8OhbTowplV7mmc5r8TqrLq6muLiYooKC1m2rIhlRYUUFRZSXFxMaWkpZaWllJaWsq6sjNKyLV9XVYX/5Cc1NZXGjRuTm9uU3GZNvc+5ueTmNqVp6NdNcnNp1qw57du3Jz0jI4J/Y5MoRGQy8PhO/qge8Hegj4icpqrVsa3MTU09AFR1tYgcDnyKw8tCO2wPvLdsCe8tW8LF8jF9c5szrnV79m3clBZZOeRl59Ag3d/JsXjRQs447RSWFRVRVFTIiuXLqayM7eVeVVUVxcXFFBcXQw3jodLS0ujQsSNduuSzV34++fld6ZKfT6fOncnIcFqV1iQgEakH/K2GZicDqSJySiKONRDX3omI9MJ7RbJdpIvITk2jRXYOKQgFZWsjvfuElZqaSrv27TcHwl5d8unWvTv5XbvVmcuLX3/5hQMHHVBju871G/LJ2KN977/18w9TXu103mTH+h6AiAwH3nFs/hRwYqKFQI09gE1UdY6I9Md7Z2BQJIvYUFXJgrKSSO6yTqiqqmJ+QQHzCwp4/bUtL2M2bNSIAQMGMnDwEAYNHkx+126IPVVJRF19tJ2M1xM4PpGeTjgHAICqrgil3r+AU6JTklm7Zg2vvzZ9cyg0aZLLgEGDGDxkCAMHDaHzXnvFuUIT8rPP9pPwQuC4RAkBXwEAm+cOOFVEvsFb48wWDIyyVat+43+vTuN/r3orUzVv3pyBg4cwavQYRo0ZS3Z25G+sGiezgN+AXB/bTMQLgUmJMCAp7AtNVb0LGEbiLHkcGCtWrODlF1/gnDP/wL7d87ngnLN59523Y34jNOhUtRQ4L4xNjwSeF5G4Pxqq1Z0mVZ0B7I/Xtfk1IhUZX9atW8cLzz/LCcdNovc+3bni0kv4bPYsEvjRc1JR1WeAm8PY9HDgRRGJ62OgWt9qVs+zQHe8NAx7ClZTO6tW/cajDz/IEYeO44C+vbnlxhtYuHBBvMtKeqp6JXB9GJseArwsIlkRLsmZ82NA5x16z0bPxrvW6Q8k7O3r9IwM9thjD2RTiSJsutkuCJt+IeK1WL9hPevK6tarz6mpqYwZdwhnnXMuffr2i/j+g/wYcHsi8hfCC4I3gSNUdUOES6qR75uANQlNpng7cLuItMTr6owHhgPR7O5sBBYC84GWQM+aNjhw2HDOPMf9VYdXXnqOJx59yKXpt8ACoAuwJ1H4d3ZVVVW1+QZiv/77cda55zF6zNg6M86gLlHVG0SkEv+XBKOAV0XkcFWN6Sq8Uf3GVNUi4N/Av0WkPjAG6A202u6jscPuqoAleCf4po8FW31duGnMtYjcjUMANGjYqKYm29i40XlJqWmhbiEiko4XAvmhjy5bfd3cVwG19Plnszn95BNp36EjZ5x1NpOOm2xPECJMVW8JhcBtPjc9GPifiByqquuiUNpOxewnU+iO6XOhj22ISDbeT+1dDTUuBRb6eHba1KVRo0YuubOFjwDYPDtK6FHPT+xkwLCINMILgr7AgcBQIM9XUWFYuGA+V152CXfdcRuXXnEVx06eYj2CCFLV20Mh8Fefmw4DpovIIbGaljwh/tdVdYOqFqjqnF18zPM5cMLpuWxDvz2A350vMYtdGqnqGlWdpar3qeokVW2J10M4HXgM75ImaoqLi7n4wj8yduTBfPrJzGgeKnBCj8kvCGPToYDTdWYkJEQARIFbADSK2iWAUwDsjKr+oqoPqupJqtoBaA+cANyPN9lFxH37zVwmjD+MM08/lSVLFkfjEIGkqv/AW3LP7532o0VkYhRK2kGyBkB9l0Z+ewDl7gHgexnaXVHVRar6hKqegbeC8zDgn2x1mREp/532CkMH7M9tt97M+vUxvReVtFT1n8CZ+A+B8VEoZwfJGgBOjx4zM/09lPDRA4jK0w5VrVbVD1T1HLx7JiOBB4BVkTrGxo0bufuvdzJkwH688PyzNqAoAlT1frzJSP3MCeDnRaOwBToA/Covdw6AhtE4/tZUtUpV31bVP+DdOBwHPA1EZHz5sqIiLjjnbA4fN4a5X38diV0Gmqo+jPcCnWsILIheNVtYAPjQoKHzee3v2qKWVLVCVV9T1clAB+AmanEfYmtffvE5h40bzb/vu9d6A7Wkqo/h3c9xGdn0bpTLASwAfGna1PmxfUwDYGuqWqiqVwFt8Z4mfFPbfVZWVHD9tVdz4uRj+e23iORKYKnqU3jTlO/uqdZs4D+xqCdZAyAqf69mzRM/ADZR1d9DTxN64g0yqfUKOO++8zYjDzqQmTNm1L7AAFPVqXij/+bv5I+nA+NjNXNQsgZAdHoAzZxnN/Y9gWo0qeq7qjoG75uuVj2C5cuWMWnikdxx2621mlQ16FT1PaAH3jszNwOXAgep6iGqGrMFN5M1AJxG7Pi4qw/4ugTo4WvHMaKqbwG98BbRCPubrLq6mrvuuJ1jjjqCoqLCiNUXNKq6TlVfUNUrVfU2VX0/1jUkawA4PSMvKfE3D6GPS4DuIpKQMyWFHiU+AOyFd7Mw7DfQPv1kJidNOS5itZnYC3gArPG105ycPcjOyXFpmk2CXQZsT1XLQjcL84En8D9QBfDfizKJJdABUOqzBwDQzP0yoMa3EROBqi5W1RPwZnaaE+96TGwFOgBK1vpfg2DPzs4z8g7zvfM4UtXPgAPwFrqwB/4BEewAKPEfAD167uvadLTvnceZqm5U1T/hTVVlU7sFQKADYNky/y/X7d3DOQA6iUgn3wdIAKr6Gt4lzJvxrsVEV7IGwDyXRovCmDAzN7cpeS1buTYf4/sACSK0tPUY4CKgPM7lmChJ1gD4Dofr2OKVK9gQxmuv+7j3Ag7xvfMEEprx+U5gCJDwa90b/5IyAEJzqhW4tF282P+kOz4CYJSItPV9gASjqrOBAdS4DrKpa5IyAEK+dWm0aGE4AeD8hC8V74WcOk9V5wMDAXsRIIkkcwA4jXlfMN/pdsE2GjZqTPsOHV2bn5aoowL9UtVVeJOQ7DCxq6mbAh8Ac7/+KqydDx12sGvT1sChYR0kAYUW35iENxORqeOSOQCcRrUVFS5l5Qr/97eGHjjcz1TaZ/g+QAILrb9wJvBMvGsxtZO0AaCqPwNLXdrO+eoL3/tv1Lgxvfo4L7U1RkTa+z5IAlPVarzZbV6Ndy0mfEkbACFvuzQKJwAADho+0rVpCklyM3BrobUaLol3HSE2fDkMyR4Ab7k0+mbunLAmt+i33wHUq+c0Azl4NwPjtkZgFDlNgb54fRmV6mdSXFi2Yb3rwqDrVdVeSwxDsgfA2zj8ZNiwfj1zvvrc987T0tIYPHSYa/OWeF3mZFOMw0zEG6uq+GHNal87nrvaef5Bm5UkTEkdAKHhrE5PA957x6mzsIODR/ka7XtDaB3EpBG6Iej0UsWbRYt87fvtIudViiwAwpTUARDi9ELL57NnhTU/QIcOe9Knb3/X5q2BC30fJPE5hexdP8zh11K3NzA/XbmMRwt+jOjxzY6CEABOg1aqqir58IPwpmKfcIyvabEuFZGYLgseA6+4NNpYVcU5s95n5e+7n4VsflkJ583+gGr3dQicjm92lPQBEBrH/r1L2/feCe/t1y753fy8H1AfuCasAyWuaTjehf9q1UoGv/48Ly6aR9V2J3hFdTUP/PIdB77xIgvXlboeey3wvp9izRYShNVeRORi4DaXttfddBvd9/Y/qe83c+dw/dWXuzavBPZR1aR5uUZEXsPn68/ZqWns06gJ7es14OeSNfy4dhXl1f6eFAD/UtWzZoJE+QAABLRJREFU/W5kPEnfAwh5HLflmHhu6pNhHaBHz150yXdezzENuDWsAyWuy/H5LH5DVSWf/baC5xf+ytzVxeGc/OuA6/1uZLYIRACEFlp4zaXtt3O/5scfvgvrOEdPmuKn+REi4nzdkOhUdQ7e7MKx9FdV9T+tk9ksEAEQ8ohrw+emPhXWAXr16edneDBAsnVdLwacn93V0hySrxcVc0EKgGk4Lrk8d86X/PzTD2Ed5ORTzyA11fnt3yki4jyUMNGFxl2MB/xPs+TPCrz186J9nKQXmABQ1QrgFtf2jz/yQFjLYbdu05ZRY5xnAqsHHO/7IAlMVb/CG/EYrXkES4AjVdXfqCKzU4EJgJCHAadvnB9/+J533gpvQd1jjjvezzsCZ4Z1kASmqi8CI3CcndmHAmCAqs6M8H4DK1AB4LcX8MRjD7J2rb/lwwDq1avPkROOcW2+j4gk3f+Dqn6Et9rQJxHa5X+B/VTVaUyHcZN033gOHgKWuDRcV1bGYw/dH9ZBDh45hoyMDJemqUCTsA6S4FR1vqoOxFsC++cwd/M5MFxVD1NVpzcPjbvABYCqluPj7vGHH7wb1rRhe9SrR+e9urg2T7ahwdtQ1ReAvfGmSf8PNS9NPh9vibJheD/134tqgQEWiJGA2xORdOArvG/KGjVuksvtd91Dw4aNfB3n9luuZ/Yspx7wMFX9wNfO6zAREaADkBf6aIQ3r8AyoEhVY/UoMfAC1wOAzfcCzsZx5NrqVb/xtztvpdrnSLVVq5x7rP6SpY4LLTgyX1U/UdWXVPVhVZ2mqrPt5I+tQAYAbL5J9bBr+2/nfs3Upx933v/69euYX+A85bjTGgbGRFpgAyDkErwZbZy89PxUvvziM6e2zzz5mOs0Y4Wq6n9xAmMiINABELqr7Dyppary97tu4/vvdj//xLtvv8nr050ny/3QtaExkRbIm4BbC92QegtwXukjJSWF46acxNhDx5OZmbn598vKSnn8kQd5921fA4jOVdX7/GxgTKQEPgAARCQP76lAnp/tUlNT6dBxT1q2bM38+fMoXLrE7/DhSiBfVZ0WMjUm0iwAQkTkILyeQCzX8btTVS+K4fGM2YYFwFZE5CrghhgdrhDoqqrOc18ZE2mBvgm4EzcB4b0B5N+f7eQ38WY9gO2ISFPgC6BdFA/zlqqOiuL+jXFiPYDtqGoxMBT4NUqH+ACYEKV9G+OLBcBOqOpCYAiRX3DidWCsdf1NorAA2IXQRKJDgPsA39PVbmcDcDXeNFa7XxXDmBiyewAORKQ/XhD4mvEz5CXgT6FehTEJxQLABxHpBRwT+ui0m6ZfAc8AU+3EN4nMAiBMItIYaI/3tCAX7132JcASVfW3DrYxcWIBYEyA2U1AYwLMAsCYALMAMCbALACMCTALAGMCzALAmACzADAmwCwAjAkwCwBjAswCwJgAswAwJsAsAIwJMAsAYwLMAsCYALMAMCbALACMCTALAGMCzALAmACzADAmwCwAjAkwCwBjAswCwJgAswAwJsAsAIwJMAsAYwLMAsCYALMAMCbALACMCTALAGMCzALAmACzADAmwCwAjAkwCwBjAswCwJgAswAwJsAsAIwJsP8Pe4TL5Ic5yDIAAAAASUVORK5CYII=';
 function plantCell(row,key,namesWithEvents){
  switch(key){
   case 'code':return `<strong>${escape(row.code)}</strong>`;
   case 'plant':return escape(row.plant)+(namesWithEvents.has(plantKey(row.plant))
    ?`<span class="dispatch-news" title="โรงไฟฟ้านี้มีเหตุการณ์" aria-label="มีเหตุการณ์"><img src="${eventIcon}" width="28" height="28" alt=""></span>`:'');
   case 'kvControl':{
    const category=plantControlCategory(row);
    return `<span class="dispatch-status" data-status="${category}">${category}</span>`;
   }
   case 'edit':
    return `<button type="button" class="dispatch-edit-button" data-edit-dispatch="${escape(row._rowId)}" data-event-plant="${row._eventPlant?'true':'false'}" aria-label="แก้ไข ${escape(row.code)}" ${canEdit()?'':'disabled'}>แก้ไข</button>`;
   default:return escape(row[key]??(key==='mw'?'-':''));
  }
 }

 const sortButtons=[...page.querySelectorAll('[data-plant-sort]')];
 const collator=new Intl.Collator('th',{numeric:true,sensitivity:'base'});
 let sortKey='',sortDirection=1;
 function comparePlants(a,b){
  const left=sortKey==='kvControl'?plantControlCategory(a):a[sortKey];
  const right=sortKey==='kvControl'?plantControlCategory(b):b[sortKey];
  const leftBlank=left===null||left===undefined||left==='';
  const rightBlank=right===null||right===undefined||right==='';
  if(leftBlank||rightBlank)return Number(leftBlank)-Number(rightBlank);
  const order=typeof left==='number'&&typeof right==='number'?left-right:collator.compare(String(left),String(right));
  return order*sortDirection;
 }
 const render=()=>{
  if(!ready)return;
  const namesWithEvents=new Set(eventRows.flatMap(event=>[event.plant,...(Array.isArray(event.subEvents)?event.subEvents.map(child=>child.plant):[])]).map(plantKey).filter(Boolean));
  const q=search.value.trim().toLocaleLowerCase('th');
  const codeKey=code=>String(code??'').trim().toUpperCase();
  const registryCodes=new Set(records.map(row=>codeKey(row.code)));
  const lastOrder=Math.max(0,...records.map(row=>Math.max(row.sourceOrder??0,row._rowOrder??0)));
  const additional=eventPlants.filter(row=>!codeKey(row.code)||!registryCodes.has(codeKey(row.code)))
   .map((row,index)=>({...row,sourceOrder:lastOrder+index+1,_eventPlant:true}));
  const allRows=[...records,...additional];
  const rows=allRows.filter(row=>
   (!controlFilter.value||plantControlCategory(row)===controlFilter.value)
   &&(!eventsOnly||namesWithEvents.has(plantKey(row.plant)))
   &&(!q||plantControlCategory(row).toLocaleLowerCase('th').includes(q)
    ||searchKeys.some(key=>String(row[key]??'').toLocaleLowerCase('th').includes(q)))
  );
  if(sortKey)rows.sort(comparePlants);
  Object.assign(page.querySelector('table').dataset,{searchTotal:String(allRows.length),searchMatched:String(rows.length)});
  page.querySelector('tbody').innerHTML=rows.map(row=>`<tr>${plantColumns.map(([key,,css=''])=>
   `<td class="${css}">${plantCell(row,key,namesWithEvents)}</td>`
  ).join('')}</tr>`).join('')||`<tr><td colspan="${plantColumns.length}" class="empty">ไม่พบข้อมูลที่ตรงกับการค้นหา</td></tr>`;
  const missing=rows.filter(row=>row.mw===null).length;
  const total=rows.reduce((sum,row)=>sum+(row.mw??0),0).toLocaleString('th-TH');
  status.textContent=`${rows.length} รายการ · MW สัญญารวม${missing?'ที่ระบุ':''} ${total} MW${missing?' · ไม่ระบุ MW สัญญา '+missing+' รายการ':''}${eventPlantsUnavailable?' · โหลดทะเบียนโรงไฟฟ้าเหตุการณ์ไม่สำเร็จ':''}`;
 };
 for(const button of sortButtons){
  button.onclick=()=>{
   const key=button.dataset.plantSort;
   sortDirection=sortKey===key?-sortDirection:1;
   sortKey=key;
   for(const other of sortButtons){
    const th=other.closest('th');
    const marker=other.querySelector('.sort-mark');
    if(other===button){
     th.setAttribute('aria-sort',sortDirection===1?'ascending':'descending');
     marker.textContent=sortDirection===1?'↑':'↓';
    }else{
     th.removeAttribute('aria-sort');
     marker.textContent='↕';
    }
   }
   render();
  };
 }
 function editor(row=null){
  const creating=!row,allowed=()=>creating?canCreate():canEdit();
  if(!allowed()||!ready)return;row=creating?Object.fromEntries(fields.map(([key])=>[key,key==='mw'?null:''])):{...row};
  const newRef=creating?cloud.doc(cloud.collection(cloud.db,'GenDispatch')):null;
  const newOrder=Math.max(0,...records.map(r=>r._rowOrder||0))+1;
  const openedUid=session().user.uid;let revision=row._revision,busy=false;
  const win=tableWindow.open('','_blank');if(!win){status.textContent='เปิดหน้าแก้ไขไม่ได้ กรุณาอนุญาตป๊อปอัปสำหรับเว็บไซต์นี้ แล้วกดแก้ไขอีกครั้ง';return;}
  const tableTypography=tableWindow.getComputedStyle(page.querySelector('table')),editorFontFamily=tableTypography.fontFamily,editorFontSize=tableTypography.fontSize;
  win.document.open();win.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${creating?'เพิ่มโรงไฟฟ้า':'แก้ไข '+escape(row.code)} — Gen Dispatch</title><style>${sppFontFaces}.center-field{position:relative}.center-options{position:absolute;z-index:2;top:100%;left:0;right:0;background:white;border:1px solid #cbdde5;border-radius:9px;box-shadow:0 4px 14px #193c5020;overflow:hidden;font:inherit;font-family:"Noto Sans Thai",Tahoma,sans-serif}.center-field input[readonly]{cursor:pointer}.center-field:has(input[readonly])::after{content:"▾";position:absolute;right:14px;bottom:14px;pointer-events:none}.center-options [role=option]{padding:8px 14px;font-weight:400;cursor:pointer}.center-options [role=option]:hover,.center-options [aria-selected=true]{background:#e8f5f5}*{box-sizing:border-box}body{margin:0;font-family:${editorFontFamily};font-size:${editorFontSize};color:#193c50;background:#eef4f7}header{background:#102d3a;color:white;padding:20px max(24px,calc((100% - 1000px)/2));font-size:14px}main{max-width:1000px;margin:32px auto;padding:0 24px}h1{font-size:28px;margin:0 0 12px}p{line-height:1.7;color:#66808e}.card{padding:28px;background:white;border:1px solid #d7e5eb;border-radius:16px;margin-top:24px}.fields{display:grid;grid-template-columns:1fr 1fr;gap:22px}label{display:block;font-size:14px;font-weight:600}.wide{grid-column:1/-1}input,textarea,select{display:block;width:100%;border:1px solid #cbdde5;background:#fbfdfe;border-radius:9px;padding:12px 14px;font-family:inherit;font-size:inherit;font-weight:400;color:#193c50;margin-top:9px}textarea{min-height:110px;resize:vertical}input:focus,textarea:focus,select:focus{outline:2px solid #49bcb7;outline-offset:1px}.hint{font-size:12px;color:#6d8491;font-weight:400;display:block;margin-top:8px}.actions{display:flex;justify-content:flex-end;gap:12px;margin-top:28px}button{font:inherit;font-weight:600;padding:12px 20px;border-radius:9px;border:1px solid #c8dce5;background:white;color:#244c60;cursor:pointer}.primary{background:#087f83;border-color:#087f83;color:white}.primary:hover{background:#066a6e}.delete-record{margin-right:auto;color:#d94c40}.delete-record:hover{background:#fff1ef;border-color:#e7b5af}#edit-status{min-height:24px;white-space:pre-wrap}#edit-status[data-error]{color:#b42318}#edit-status[data-success]{color:#08734f}@media(max-width:620px){.fields{grid-template-columns:1fr}.wide{grid-column:auto}main{margin-top:24px;padding:0 16px}.card{padding:20px}.actions{flex-wrap:wrap}.actions button{flex:1}}</style></head><body><header>CROD GRID CARE / Gen Dispatch / แก้ไขข้อมูล</header><main><h1>${creating?'เพิ่มโรงไฟฟ้า SPP':'แก้ไขข้อมูลโรงไฟฟ้า'}</h1><form class="card" id="dispatch-edit-form"><div class="fields">${fields.map(([key,label])=>key==='note'?`<label for="edit-note">${label}<textarea id="edit-note" name="note" maxlength="2000">
${escape(row.note)}</textarea></label>`:key==='kvControl'?selectField(key,label,controlStates,controlStates.find(([name])=>name===plantControlCategory(row))[1])
  :key==='region'||key==='contractType'?selectField(key,label,(key==='region'?regions:contractTypes).map(option=>[option,option]),row[key])
  :key==='peaCenter'?optionField(key,label,row[key]):`<label for="edit-${key}">${label}<input id="edit-${key}" name="${key}" ${key==='date'?'data-thai-date-format="short"':''} type="${key==='mw'?'number':key==='phone'?'tel':'text'}" ${key==='mw'?'min="0" step="any"':''} value="${escape(row[key])}">${key==='mw'?'<span class="hint">เว้นว่างเมื่อไม่ระบุ MW สัญญา</span>':''}</label>`).join('')}</div><p id="edit-status" role="status" aria-live="polite"></p><div class="actions"><button type="button" class="delete-record" id="delete-gen-dispatch">ลบรายการ</button><button type="button" id="back-to-table" style="background:#087f83;color:#fff;border-color:#087f83;display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap">ปิด <span aria-hidden="true">×</span></button><button type="submit" class="primary">บันทึกข้อมูล</button></div></form></main></body></html>`);win.document.close();
  const form=win.document.querySelector('form'),message=win.document.querySelector('#edit-status');
  form.elements.namedItem('plant').required=true;
  if(!creating)mountRecordHistory(form,row);
  if(creating||row._eventPlant){win.document.querySelector('#delete-gen-dispatch').hidden=true;}
  bindOptions(form.elements.namedItem('peaCenter'),win.document.getElementById('peaCenter-options'));
  const limits={date:30,region:100,code:100,plant:500,connection:2000,note:2000,phone:250,peaCenter:100,province:100,contractType:250,measurementName:500,measurementId:250};for(const [key,max] of Object.entries(limits)){
   const input=form.elements.namedItem(key);
   if(input)input.maxLength=max;
  }
  win.document.querySelector('#back-to-table').onclick=()=>{win.close();tableWindow.focus();};
  win.document.querySelector('#delete-gen-dispatch').onclick=async()=>{
   if(busy||row._eventPlant)return;delete message.dataset.success;delete message.dataset.error;
   if(!canEdit()||session().user?.uid!==openedUid){message.dataset.error='true';message.textContent='เฉพาะบัญชี Super Admin หรือ King Admin เท่านั้นที่ลบรายการได้ กรุณาเข้าสู่ระบบใหม่';return;}
   if(!win.confirm('ยืนยันลบข้อมูล Gen Dispatch รายการ '+row.code+' ออกจาก Firebase ถาวรหรือไม่?'))return;
   busy=true;const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);message.textContent='กำลังลบรายการ…';
   try{const ref=cloud.doc(cloud.db,'GenDispatch',row._rowId);await cloud.runTransaction(cloud.db,async transaction=>{const snapshot=await transaction.get(ref);if(!snapshot.exists())throw Error('ไม่พบรายการนี้ในฐานข้อมูล');if(snapshot.data().revision!==revision)throw Error('ข้อมูลถูกแก้ไขจากอีกหน้าแล้ว กรุณากลับตารางและเปิดแก้ไขใหม่');if(!canEdit()||session().user?.uid!==openedUid)throw Error('สิทธิ์หรือบัญชีเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');transaction.delete(ref);});win.close();tableWindow.focus();}
   catch(error){message.dataset.error='true';message.textContent=error.code==='permission-denied'?'ลบไม่ได้: เฉพาะบัญชี Super Admin หรือ King Admin เท่านั้น':error.message||'ลบไม่สำเร็จ กรุณาตรวจการเชื่อมต่อ';}
   finally{busy=false;buttons.forEach(b=>b.disabled=false);}
  };
  form.onsubmit=async e=>{e.preventDefault();if(busy||!form.reportValidity())return;delete message.dataset.success;delete message.dataset.error;
   const actor=session();if(!allowed()||actor.user?.uid!==openedUid){message.dataset.error='true';message.textContent='กรุณาเข้าสู่ระบบด้วยบัญชี Super Admin หรือ King Admin แล้วเปิดหน้าแก้ไขใหม่';return;}
   const data=Object.fromEntries(fields.map(([k])=>[k,form.elements.namedItem(k).value.trim()]));data.mw=data.mw===''?null:Number(data.mw);
   if(!data.plant){message.dataset.error='true';message.textContent='กรุณากรอกชื่อโรงไฟฟ้า';return;}
   if(!valid(data)){message.dataset.error='true';message.textContent='กรุณาตรวจกำลังผลิตและสถานะ kV-MV';return;}
   busy=true;const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);message.textContent='กำลังบันทึกข้อมูลลง Firebase…';
   try{if(creating){
    await cloud.runTransaction(cloud.db,async transaction=>{
     const snapshot=await transaction.get(newRef);
     if(snapshot.exists())throw Error('รายการนี้บันทึกแล้ว กรุณากลับไปตรวจสอบในตาราง');
     if(!canCreate()||session().user?.uid!==openedUid)throw Error('สิทธิ์หรือบัญชีเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');
     transaction.set(newRef,{schemaVersion:2,type:'gen-dispatch',rowOrder:newOrder,data,createdBy:openedUid,createdAt:cloud.serverTimestamp(),updatedBy:openedUid,updatedAt:cloud.serverTimestamp(),revision:1});
    });
    search.value='';eventsOnly=false;controlFilter.value='';
    eventsButton.setAttribute('aria-pressed','false');eventsButton.classList.remove('primary');
    render();win.close();if(!tableWindow.closed)tableWindow.focus();return;
   }
   const next=row._eventPlant?await saveEventPlant(cloud,session,{...row,_revision:revision},data,openedUid):await cloud.runTransaction(cloud.db,async transaction=>{const ref=cloud.doc(cloud.db,'GenDispatch',row._rowId);const snapshot=await transaction.get(ref);if(!snapshot.exists())throw Error('ไม่พบรายการนี้ในฐานข้อมูล');const current=snapshot.data();if(current.revision!==revision)throw Error('ข้อมูลถูกแก้ไขจากอีกหน้าแล้ว กรุณากลับตารางและเปิดแก้ไขใหม่');if(!canEdit()||session().user?.uid!==openedUid)throw Error('สิทธิ์หรือบัญชีเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่');const merged={...current.data,...data};
    delete merged.egatConnection;
    delete merged.mvControl;
    transaction.update(ref,{data:merged,updatedBy:openedUid,updatedAt:cloud.serverTimestamp(),revision:current.revision+1});return current.revision+1;});
    revision=next;Object.assign(row,data);message.dataset.success='true';message.textContent='บันทึกข้อมูลลง Firebase สำเร็จแล้ว';win.close();if(!tableWindow.closed)tableWindow.focus();
   }catch(error){message.dataset.error='true';message.textContent=error.code==='permission-denied'?'บันทึกไม่ได้: เฉพาะบัญชี Super Admin หรือ King Admin เท่านั้นที่มีสิทธิ์แก้ไข':error.message||'บันทึกไม่สำเร็จ กรุณาตรวจการเชื่อมต่อ';}
   finally{busy=false;buttons.forEach(b=>b.disabled=false);}
  };
 }
 page.querySelector('tbody').onclick=e=>{const button=e.target.closest('[data-edit-dispatch]');if(button){const source=button.dataset.eventPlant==='true'?eventPlants:records;const row=source.find(r=>r._rowId===button.dataset.editDispatch);if(row)editor(row);}};
 const eventsButton=page.querySelector('[data-filter-events]');eventsButton.onclick=()=>{eventsOnly=!eventsOnly;eventsButton.setAttribute('aria-pressed',String(eventsOnly));eventsButton.classList.toggle('primary',eventsOnly);render();};
 const kvPictures={east:new URL('./assets/Picture_kv_east.jpg',import.meta.url).href,north:new URL('./assets/Picture_kv_north.jpg',import.meta.url).href};
 page.querySelectorAll('[data-kv-picture]').forEach(button=>button.onclick=()=>{
  const region=button.dataset.kvPicture,title=region==='east'?'kV-East':'kV-North';
  const doc=tableWindow.document,viewer=doc.createElement('dialog');
  viewer.setAttribute('aria-label',title);
  viewer.style.cssText='width:96vw;max-width:1800px;max-height:94vh;padding:16px;border:1px solid #cce0e5;border-radius:12px;background:#fff;color:#193c50';
  viewer.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;flex-wrap:wrap"><strong>'+title+'</strong><div style="display:flex;gap:8px"><button type="button" data-zoom aria-pressed="false">ขยายภาพ</button><button type="button" data-close-picture>ปิด ×</button></div></div><div style="overflow:auto;max-height:calc(94vh - 100px);background:#102d3a;border-radius:6px"><img alt="แผนผัง '+title+'" style="display:block;width:100%;height:auto;max-width:none"></div>';
  const img=viewer.querySelector('img');img.src=kvPictures[region];
  viewer.querySelector('[data-zoom]').onclick=event=>{const button=event.currentTarget,zoom=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',String(zoom));button.textContent=zoom?'พอดีหน้าจอ':'ขยายภาพ';img.style.width=zoom?'auto':'100%';};
  viewer.querySelector('[data-close-picture]').onclick=()=>viewer.close();
  viewer.addEventListener('close',()=>viewer.remove(),{once:true});doc.body.append(viewer);viewer.showModal();
 });
 controlFilter.onchange=render;
 search.oninput=render;page.querySelector('[data-close-page]').onclick=()=>tableWindow.close();tableWindow.addEventListener('pagehide',()=>{stop?.();stop=null;stopEvents?.();stopEvents=null;stopEventPlants?.();stopEventPlants=null;},{once:true});tableWindow.document.body.append(page);
 status.textContent='กำลังโหลดข้อมูล Gen Dispatch จาก Firebase…';
 const failed=()=>{ready=false;createPlantButton.disabled=true;records=[];page.querySelector('tbody').innerHTML=`<tr><td colspan="${plantColumns.length}">ยังโหลดข้อมูลไม่ได้ กรุณาปิดตารางแล้วลองใหม่</td></tr>`;status.textContent='เชื่อมต่อ Gen Dispatch ไม่สำเร็จ กรุณาตรวจอินเทอร์เน็ตและสิทธิ์ Firebase';};
 if(!cloud){failed();return;}
 const eventStore=createGenDispatchEventStore(cloud,session);
 if(eventStore.canRead()){
  try{stopEvents=eventStore.listen(rows=>{eventRows=rows;render();},()=>{eventRows=[];render();});}catch{eventRows=[];render();}
  const eventPlantsFailed=()=>{eventPlantsUnavailable=true;render();};
  try{
   stopEventPlants=cloud.onSnapshot(cloud.collection(cloud.db,'GenDispatchEventPlants'),snapshot=>{
    eventPlants=snapshot.docs.map(eventPlantRow).filter(Boolean);
    eventPlantsUnavailable=false;
    render();
   },eventPlantsFailed);
  }catch{eventPlantsFailed();}
 }
 try{stop=cloud.onSnapshot(cloud.query(cloud.collection(cloud.db,'GenDispatch'),cloud.orderBy('rowOrder')),snapshot=>{records=snapshot.docs.map(d=>({id:d.id,...d.data()})).filter(d=>d.schemaVersion===2&&d.type==='gen-dispatch').map(d=>({...d.data,_audit:{createdAt:d.createdAt,createdBy:d.createdBy,updatedAt:d.updatedAt,updatedBy:d.updatedBy},_rowOrder:d.rowOrder,_rowId:d.id,_revision:d.revision}));ready=true;createPlantButton.disabled=!canCreate();render();},failed);}catch{failed();}
}

export function openGenDispatchEvent(cloud,session){
 createGenDispatchEvents(window,()=>[],editIconUrl,cloud,session).openEditor();
}
