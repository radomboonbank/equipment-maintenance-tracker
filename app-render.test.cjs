const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');

async function fixture(){
 const {matchesListFilters,locationSearchKey,matchesEventLocation}=await import('./table-filters.js');
 const {eventLocations}=await import('./event-locations.js');
 const {capacitorSeverityLabel}=await import('./severity-record.js');
 const elements=new Map(),views=[];let dashboardRenders=0,summaryRenders=0;
 const element=()=>({value:'',dataset:{},handlers:{},hidden:false,disabled:false,textContent:'',innerHTML:'',classList:{toggle(){}},closest(){return this;},addEventListener(name,callback){this.handlers[name]=(event={})=>callback({...event,currentTarget:this});}});
 const $=selector=>{if(!elements.has(selector))elements.set(selector,element());return elements.get(selector);};
 const context={createHighlightHearts:()=>({sync(){}}),$,data:Array.from({length:25},(_,index)=>({id:String(index),code:String(index),station:index%2?'BBG':'SR1',equipment:'equipment '+index,cause:'cause'})),fields:{code:'code',station:'station',equipment:'equipment',cause:'cause'},page:1,
  inventoryCounts:null,inventoryPeaks:{},inventoryLoadError:false,
  repairHistoryData:[],repairHistoryState:'ready',specialWatchRows:[],specialWatchState:'ready',cloudReady:true,cloud:{},role:'admin',memberDuty:'super admin',user:{uid:'admin'},constructionData:[],constructionState:'ready',alarmData:[],alarmState:'ready',
  esc:String,recordSaveStampHtml:()=>'',mergedEquipment:record=>record.equipment,criticalityBadge:()=>'',listDateLabel:()=>'',compareTableRows:(a,b)=>Number(a.id)-Number(b.id),
  matchesListFilters,locationSearchKey,matchesEventLocation,eventLocations,capacitorSeverityLabel,
  canExportOnePage:()=>true,canEdit:()=>true,canHighlight:()=>true,
  dashboardHtml:()=>{dashboardRenders++;return 'dashboard';},
  sixPanelSummary:records=>{summaryRenders++;return {faults:records,alarms:[],open:[],construction:[]};},
  storedAlarmRecords:()=>[],latestUpdatesHtml:()=>'',openGenDispatchReference(){},installSppImport(){},edit(){},
  document:{querySelectorAll:selector=>selector==='[data-view]'?views:[]}
 };
 const source=fs.readFileSync(require.resolve('./app.js'),'utf8');
 const start=source.indexOf('const listSearchFields='),end=source.indexOf('function historyNames(',start);
 assert.ok(start>=0&&end>start,'load the real rendering functions and their event handlers');
 vm.createContext(context);vm.runInContext(source.slice(start,end),context);
 return {$,context,render:()=>vm.runInContext('render()',context),get dashboardRenders(){return dashboardRenders;},get summaryRenders(){return summaryRenders;}};
}

test('searching, filtering and paging update the table without rebuilding dashboard summaries',async()=>{
 const f=await fixture();f.render();
 assert.equal(f.dashboardRenders,1);assert.equal(f.summaryRenders,2);
 assert.equal(f.$('#range').textContent,'1–12 จาก 25 รายการ');
 f.$('#next').onclick();assert.equal(f.$('#range').textContent,'13–24 จาก 25 รายการ');
 f.$('#search').value='equipment 24';f.$('#search').handlers.input();
 assert.equal(f.$('#count').textContent,1);assert.match(f.$('#rows').innerHTML,/equipment 24/);
 assert.equal(f.$('#range').textContent,'1–1 จาก 1 รายการ');
 f.$('#search').value='';f.$('#location-search').value='บ้านบึง';f.$('#location-search').handlers.input();
 assert.match(f.$('#station').innerHTML,/BBG: บ้านบึง/);
 assert.doesNotMatch(f.$('#station').innerHTML,/SR1: สระบุรี/);
 f.$('#station').value=f.$('#station').innerHTML.match(/value="([^"]+)">BBG: บ้านบึง/)[1];f.$('#station').handlers.change();
 assert.equal(f.$('#count').textContent,12);assert.equal(f.$('#next').disabled,true);
 f.$('#location-search').value='SR1';f.$('#location-search').handlers.input();
 assert.equal(f.$('#station').value,f.$('#station').innerHTML.match(/value="([^"]+)">SR1: สระบุรี/)[1]);
 assert.doesNotMatch(f.$('#station').innerHTML,/BBG: บ้านบึง/);
 assert.match(f.$('#station').innerHTML,/SR1: สระบุรี/);
 assert.equal(f.$('#count').textContent,13);
 assert.doesNotMatch(f.$('#rows').innerHTML,/BBG/);
 f.$('#location-search').value='not found';f.$('#location-search').handlers.input();
 assert.equal(f.$('#count').textContent,0);
 f.$('#location-search').value='';f.$('#location-search').handlers.input();
 assert.equal(f.$('#count').textContent,25);
 assert.equal(f.dashboardRenders,1);assert.equal(f.summaryRenders,2);
});
test('an exact code or Thai location name selects AY2 automatically',async()=>{
 const f=await fixture();
 f.context.data.push({id:'25',station:'AY2',equipment:'AY2 equipment'},{id:'26',station:'AY2 – SR1',equipment:'AY2 line'});
 f.render();
 for(const query of ['ay2','อยุธยา 2','อยุธยา2']){
  f.$('#location-search').value=query;
  f.$('#location-search').handlers.input();
  const option=f.$('#station').innerHTML.match(/value="([^"]+)">AY2: อยุธยา 2/);
  assert.equal(f.$('#station').value,option[1]);
  assert.equal(f.$('#count').textContent,2);
 }
 f.$('#location-search').value='อยุธยา';f.$('#location-search').handlers.input();
 assert.equal(f.$('#station').value,'');
});

test('a shared Thai station name keeps the query selected and shows both stations',async()=>{
 const f=await fixture();
 f.context.data.push({id:'25',station:'PH2',equipment:'PH2 equipment'},{id:'26',station:'PH',equipment:'PH equipment'});
 f.render();
 f.$('#location-search').value='ภาชี';f.$('#location-search').handlers.input();
 assert.equal(f.$('#station').value,'');
 assert.match(f.$('#station').innerHTML,/<option value="">ตามคำค้น/);
 assert.equal(f.$('#station').size,4);
 assert.equal(f.$('#count').textContent,2);
 assert.match(f.$('#rows').innerHTML,/PH equipment/);
 assert.match(f.$('#rows').innerHTML,/PH2 equipment/);
 const select=f.$('#station');
 const ph=select.innerHTML.match(/value="([^"]+)">PH: ภาชี<[/]option>/)[1];
 const ph2=select.innerHTML.match(/value="([^"]+)">PH2: ภาชี 2/)[1];
 select.options=[{value:''},{value:ph},{value:ph2}];
 const press=key=>f.$('#location-search').handlers.keydown({key,preventDefault(){}});
 press('ArrowDown');assert.equal(select.value,ph);
 press('ArrowDown');assert.equal(select.value,ph2);
 press('ArrowUp');assert.equal(select.value,ph);
 f.render();
 assert.equal(select.size,4);
 assert.equal(f.$('#count').textContent,2);
 press('Escape');assert.equal(select.value,'');
 press('ArrowUp');assert.equal(select.value,ph2);
 press('Enter');
 assert.equal(select.size,1);
 assert.equal(f.$('#location-search').value,'PH2: ภาชี 2');
 assert.equal(f.$('#count').textContent,1);
 assert.match(select.innerHTML,/PH: ภาชี<[/]option>/);
 assert.match(select.innerHTML,/PH2: ภาชี 2/);
 select.value=ph;select.handlers.change();
 assert.equal(f.$('#location-search').value,'PH: ภาชี');
 assert.match(f.$('#rows').innerHTML,/PH equipment/);
 assert.doesNotMatch(f.$('#rows').innerHTML,/PH2 equipment/);
 select.value=ph2;select.handlers.change();
 assert.equal(f.$('#location-search').value,'PH2: ภาชี 2');
 assert.match(f.$('#rows').innerHTML,/PH2 equipment/);
 select.value='';select.handlers.change();
 assert.equal(f.$('#location-search').value,'ภาชี');
 assert.equal(f.$('#count').textContent,2);
 f.$('#location-search').value='';f.$('#location-search').handlers.input();
 assert.equal(select.value,'');
 assert.match(select.innerHTML,/<option value="">ทุกสถานที่/);
 assert.equal(f.$('#count').textContent,27);
 f.$('#location-search').value='ภาชี2';f.$('#location-search').handlers.input();
 assert.equal(f.$('#station').value,f.$('#station').innerHTML.match(/value="([^"]+)">PH2: ภาชี 2/)[1]);
 assert.equal(f.$('#count').textContent,1);
 press('Enter');assert.equal(f.$('#location-search').value,'PH2: ภาชี 2');
});

test('a new data snapshot still rebuilds summaries and preserves the active search',async()=>{
 const f=await fixture();f.render();f.$('#search').value='missing';f.$('#search').handlers.input();
 assert.equal(f.$('#empty').hidden,false);
 f.context.data.push({id:'25',code:'25',station:'BBG',equipment:'missing repaired',cause:''});f.render();
 assert.equal(f.dashboardRenders,2);assert.equal(f.$('#count').textContent,1);assert.equal(f.$('#empty').hidden,true);
 assert.match(f.$('#rows').innerHTML,/missing repaired/);assert.equal(f.$('#search').value,'missing');
});
