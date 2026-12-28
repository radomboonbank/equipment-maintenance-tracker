const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

// Small DOM fixture for observer scheduling and table filtering. Browser layout
// is intentionally outside these tests; no production Firebase client is used.
class Element{
 constructor(tag){this.tagName=tag.toUpperCase();this.nodeType=1;this.children=[];this.dataset={};this.attributes={};this.style={cssText:''};this.listeners={};this.hidden=false;this.text='';this.value='';this.type=tag==='input'?'text':'';this.className='';this.id='';this.classList={contains:name=>this.className.split(' ').includes(name),add:name=>{if(!this.classList.contains(name))this.className+=' '+name;}};}
 get textContent(){return this.text+this.children.map(c=>c.textContent).join('');}set textContent(value){this.text=String(value);this.children=[];}
 get isConnected(){return !!this.root||!!this.parentElement?.isConnected;}
 append(...nodes){for(const node of nodes){node.remove();this.children.push(node);node.parentElement=this;}}
 before(node){const parent=this.parentElement;node.remove();parent.children.splice(parent.children.indexOf(this),0,node);node.parentElement=parent;}
 after(node){const parent=this.parentElement;node.remove();parent.children.splice(parent.children.indexOf(this)+1,0,node);node.parentElement=parent;}
 remove(){if(this.parentElement){const list=this.parentElement.children;list.splice(list.indexOf(this),1);this.parentElement=null;}}
 setAttribute(name,value){this.attributes[name]=String(value);}getAttribute(name){if(name.startsWith('data-'))return this.dataset[name.slice(5).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase())]??null;return this.attributes[name]??(['type','id','placeholder'].includes(name)?this[name]||null:null);}
 addEventListener(name,handler){this.listeners[name]=handler;}
 matches(selector){return selector.split(',').some(part=>{part=part.trim();const excluded=[];part=part.replace(/:not\(([^)]+)\)/g,(_,query)=>{excluded.push(query);return '';});if(excluded.some(query=>this.matches(query)))return false;if(part.startsWith('.'))return this.classList.contains(part.slice(1));if(part.startsWith('#'))return this.id===part.slice(1);const tag=part.match(/^[a-z]+/i)?.[0];if(tag&&tag.toUpperCase()!==this.tagName)return false;const attrs=[...part.matchAll(/\[([\w-]+)(?:([*^]?=)["']?([^\]"']*)["']?)?\]/g)];if(attrs.length)return attrs.every(([,name,op,value])=>{const actual=this.getAttribute(name);return op==='='?actual===value:op==='*='?actual?.includes(value):op==='^='?actual?.startsWith(value):actual!==null;});return !!tag;});}
 closest(selector){return this.matches(selector)?this:this.parentElement?.closest(selector)||null;}
 querySelectorAll(selector){if(selector==='thead th')return this.querySelectorAll('thead').flatMap(e=>e.querySelectorAll('th'));return this.children.flatMap(node=>[...(node.matches(selector)?[node]:[]),...node.querySelectorAll(selector)]);}
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 get previousElementSibling(){return this.parentElement?.children[this.parentElement.children.indexOf(this)-1]||null;}get nextElementSibling(){return this.parentElement?.children[this.parentElement.children.indexOf(this)+1]||null;}
 get options(){return this.children.filter(node=>node.tagName==='OPTION');}add(option){this.append(option);if(option.selected)this.value=option.value;}
 setCustomValidity(message){this.validationMessage=message;}dispatchEvent(event){event.target=this;this.listeners[event.type]?.(event);}
 contains(node){return node===this||this.children.some(child=>child.contains(node));}replaceChildren(...nodes){this.children=[];this.text='';this.append(...nodes);}focus(){}
 getBoundingClientRect(){return {left:0,bottom:20};}
 get tBodies(){this.bodyReads=(this.bodyReads||0)+1;return this.children.filter(e=>e.tagName==='TBODY');}get rows(){return this.children.filter(e=>e.tagName==='TR');}get cells(){return this.children.filter(e=>['TD','TH'].includes(e.tagName));}
}
function fixture(){
 const body=new Element('body'),head=new Element('head');body.root=head.root=true;
 const document={body,head,readyState:'complete',documentElement:{dataset:{}},listeners:{},scans:0,createElement:tag=>new Element(tag),addEventListener(name,fn){this.listeners[name]=fn;},removeEventListener(name,fn){if(this.listeners[name]===fn)delete this.listeners[name];},get scripts(){return head.querySelectorAll('script');},getElementById(id){return [...head.querySelectorAll('#'+id),...body.querySelectorAll('#'+id)][0]||null;},querySelectorAll(selector){this.scans++;return [...head.querySelectorAll(selector),...body.querySelectorAll(selector)];},querySelector(selector){return this.querySelectorAll(selector)[0]||null;},createTreeWalker(root){const nodes=[];const visit=element=>{if(element.text)nodes.push({nodeType:3,parentElement:element,get isConnected(){return element.isConnected;},get nodeValue(){return element.text;},set nodeValue(value){element.text=value;}});element.children.forEach(visit);};visit(root);let index=0;return {nextNode:()=>nodes[index++]||null};}};
 const callbacks=[],jobs=[],observers=[];const window={document,queueMicrotask:job=>jobs.push(job),MutationObserver:class{constructor(fn){callbacks.push(fn);observers.push(this);}observe(){}disconnect(){this.disconnected=true;}},open:()=>null};
 return {document,window,callbacks,observers,jobs,flush(){let loops=0;while(jobs.length){assert.ok(++loops<30,'observer must settle');jobs.shift()();}}};
}
function pickerContext(f){
 const intervals=[];
 class Option extends Element{constructor(text,value,_default=false,selected=false){super('option');this.textContent=text;this.value=value;this.selected=selected;}}
 class Event{constructor(type){this.type=type;}}
 Object.assign(f.window,{Option,Event,NodeFilter:{SHOW_TEXT:4},innerWidth:1000,innerHeight:800});
 return {document:f.document,window:f.window,MutationObserver:f.window.MutationObserver,queueMicrotask:f.window.queueMicrotask,Option,Event,URL,intervals,setInterval(fn){const timer={fn,active:true};intervals.push(timer);return timer;},clearInterval(timer){timer.active=false;},setTimeout:fn=>fn()};
}
function textNode(element){return {nodeType:3,parentElement:element,get isConnected(){return element.isConnected;},get nodeValue(){return element.text;},set nodeValue(value){element.text=value;}};}
function tableFixture(doc){
 const section=new Element('section'),wrap=new Element('div'),table=new Element('table'),head=new Element('thead'),hr=new Element('tr'),th=new Element('th'),body=new Element('tbody');wrap.className='table-wrap';th.textContent='สถานี';hr.append(th);head.append(hr);table.append(head,body);wrap.append(table);section.append(wrap);doc.body.append(section);
 const add=text=>{const row=new Element('tr'),cell=new Element('td');cell.colSpan=cell.rowSpan=1;cell.textContent=text;row.append(cell);body.append(row);return row;};
 add('BBG');add('CBD');return {section,table,body,add};
}
test('table search ignores clock changes, updates only affected tables and binds new tables',()=>{
 const f=fixture(),a=tableFixture(f.document),b=tableFixture(f.document);
 let source=fs.readFileSync(require.resolve('./table-search.js'),'utf8').replace('export function','function');
 vm.runInNewContext(source+';installTableSearch(window);installTableSearch(window);',{window:f.window});
 assert.equal(f.callbacks.length,1,'a second module instance must reuse the shared style marker');
 const observer=f.callbacks[0],clock=new Element('time');f.document.body.append(clock);
 const baseline=f.document.scans;
 for(let i=0;i<60;i++)observer([{target:clock,addedNodes:[],removedNodes:[]}]);
 assert.equal(f.jobs.length,0);assert.equal(f.document.scans,baseline,'clock changes must not scan the document');
 const input=a.section.querySelector('input');input.value='CBD';input.listeners.input();
 assert.deepEqual(a.body.rows.map(row=>row.hidden),[true,false]);
 const otherReads=b.table.bodyReads;
 const row=a.add('CBD new');observer([{target:a.body,addedNodes:[row],removedNodes:[]}]);observer([{target:a.body,addedNodes:[row],removedNodes:[]}]);
 assert.equal(f.jobs.length,1,'a mutation burst must schedule one update');f.flush();
 assert.equal(row.hidden,false);assert.equal(a.section.querySelector('span').textContent,'แสดง 2 จาก 3 รายการ');
 assert.deepEqual(b.body.rows.map(row=>!!row.hidden),[false,false]);
 assert.equal(b.table.bodyReads,otherReads,'changing one table must not read another table');
 row.cells[0].textContent='RY2';observer([{target:row.cells[0],addedNodes:[],removedNodes:[]}]);f.flush();assert.equal(row.hidden,true,'edited cells must be filtered again');
 const c=tableFixture(f.document);observer([{target:f.document.body,addedNodes:[c.section],removedNodes:[]}]);f.flush();assert.ok(c.section.querySelector('input'),'tables added after initial render get search');
 c.section.remove();observer([{target:f.document.body,addedNodes:[],removedNodes:[c.section]}]);f.flush();
 assert.equal(c.section.querySelector('.table-search-bar'),null,'removed tables release their controls');
});
test('page actions ignore independent clock updates but enhance new edit buttons',()=>{
 const f=fixture(),workspace=new Element('main');workspace.id='workspace';f.document.body.append(workspace);
 const source=fs.readFileSync(require.resolve('./page-actions.js'),'utf8').replace(/^import .*;\r?\n/gm,'').replace('export function','function').replace('import.meta.url',"'https://example.test/page-actions.js'");
 vm.runInNewContext(source+';installPageActions(window);',{window:f.window,document:f.document,installTableSearch:()=>{},URL:class{constructor(){this.href='responsive.css';}}});
 assert.equal(f.callbacks.length,1,'repeated installation must not add another observer');
 const observer=f.callbacks[0],clock=new Element('time');f.document.body.append(clock);const baseline=f.document.scans;
 for(let i=0;i<60;i++)observer([{target:clock,addedNodes:[],removedNodes:[]}]);
 assert.equal(f.jobs.length,0);assert.equal(f.document.scans,baseline);
 const button=new Element('button');button.textContent='แก้ไขรายการ';workspace.append(button);
 observer([{target:workspace,addedNodes:[button],removedNodes:[]}]);observer([{target:workspace,addedNodes:[button],removedNodes:[]}]);
 assert.equal(f.jobs.length,1);f.flush();assert.ok(button.classList.contains('edit-text-action'));
});
test('standalone timeline opts out of inherited popup styles and table search',()=>{
 const f=fixture(),timeline=tableFixture(f.document);
 f.document.documentElement.dataset.noPageActions='';
 f.document.documentElement.dataset.pageActions='ready';
 timeline.table.dataset.noTableSearch='';
 const source=fs.readFileSync(require.resolve('./page-actions.js'),'utf8').replace(/^import .*;\r?\n/gm,'').replace('export function','function').replace('import.meta.url',"'https://example.test/page-actions.js'");
 let searchCalls=0;
 vm.runInNewContext(source+';installPageActions(window,true);',{window:f.window,document:f.document,installTableSearch:()=>searchCalls++,URL:class{constructor(){this.href='responsive.css';}}});
 assert.equal(searchCalls,0);
 assert.equal(f.document.head.children.length,0);
 assert.equal(f.callbacks.length,0);
 const search=fs.readFileSync(require.resolve('./table-search.js'),'utf8').replace('export function','function');
 vm.runInNewContext(search+';installTableSearch(window);',{window:f.window});
 assert.equal(timeline.section.querySelector('.table-search-bar'),null,'older popup enhancement still skips timeline search');
});
test('date pickers ignore clocks, enhance dynamic inputs once and clean detached calendars',()=>{
 const f=fixture(),context=pickerContext(f),source=fs.readFileSync(require.resolve('./date-pickers.js'),'utf8');
 vm.runInNewContext(source,context);vm.runInNewContext(source,context);
 assert.equal(f.callbacks.length,2,'both picker layers install only once');
 const baseline=f.document.scans,clock=new Element('time');clock.textContent='16:30';f.document.body.append(clock);
 for(let i=0;i<60;i++)for(const callback of f.callbacks)callback([{target:clock,addedNodes:[textNode(clock)],removedNodes:[]}]);
 assert.equal(f.jobs.length,0);assert.equal(f.document.scans,baseline);
 const input=new Element('input');input.placeholder='วว/ดด/พ.ศ.';input.value='10/11/2569';f.document.body.append(input);
 f.callbacks[0]([{target:f.document.body,addedNodes:[input],removedNodes:[]}]);f.flush();
 assert.equal(input.type,'hidden');const group=input.nextElementSibling;assert.equal(group.querySelectorAll('select').length,3);
 f.callbacks[1]([{target:f.document.body,addedNodes:[group],removedNodes:[]}]);f.flush();
 assert.equal(group.dataset.calendarEnhanced,'true');assert.equal(context.intervals.length,1);
 const wrapper=group.nextElementSibling,display=wrapper.querySelector('.be-calendar-display');
 display.textContent='วัน อังคาร ที่ 10 พฤศจิกายน พ.ศ. 2569';context.intervals[0].fn();
 assert.equal(display.textContent,'วัน อังคาร ที่ 10 พฤศจิกายน พ.ศ. 2569','polling must not rewrite an unchanged formatted date');
 input.value='11/11/2569';context.intervals[0].fn();assert.match(display.textContent,/11 พฤศจิกายน 2569/,'programmatic backing changes still refresh');
 group.querySelectorAll('select').forEach(select=>select.disabled=true);f.callbacks[2]([]);assert.equal(display.disabled,true);
 group.remove();context.intervals[0].fn();assert.equal(context.intervals[0].active,false);assert.equal(f.observers[2].disconnected,true);assert.equal(wrapper.isConnected,false);assert.equal(f.document.listeners.click,undefined);
});
test('time pickers scope dynamic controls and synchronize disabled and readonly changes',()=>{
 const f=fixture(),context=pickerContext(f),source=fs.readFileSync(require.resolve('./time-pickers.js'),'utf8');
 vm.runInNewContext(source,context);vm.runInNewContext(source,context);assert.equal(f.callbacks.length,1);
 const observer=f.callbacks[0],clock=new Element('time');clock.textContent='16:30';f.document.body.append(clock);const baseline=f.document.scans;
 for(let i=0;i<60;i++)observer([{target:clock,addedNodes:[textNode(clock)],removedNodes:[]}]);assert.equal(f.jobs.length,0);assert.equal(f.document.scans,baseline);
 const input=new Element('input');input.type='time';input.value='13:25';input.disabled=true;f.document.body.append(input);
 observer([{target:f.document.body,addedNodes:[input],removedNodes:[]}]);f.flush();
 const controls=input.nextElementSibling.querySelectorAll('select');assert.equal(input.type,'hidden');assert.deepEqual(controls.map(select=>select.value),['13','25']);assert.ok(controls.every(select=>select.disabled));
 input.disabled=false;input.readOnly=true;observer([{type:'attributes',target:input}]);f.flush();assert.ok(controls.every(select=>select.disabled));
 input.readOnly=false;observer([{type:'attributes',target:input}]);f.flush();assert.ok(controls.every(select=>!select.disabled));
 controls[0].value='09';controls[1].value='07';controls[0].listeners.change();assert.equal(input.value,'09:07');
});
test('Thai date formatting scopes text changes and ignores clock and unrelated search input',()=>{
 const f=fixture(),context=pickerContext(f),initial=new Element('p');initial.textContent='2026-11-30';f.document.body.append(initial);
 const source=fs.readFileSync(require.resolve('./thai-datetime.js'),'utf8').replace(/export /g,'').replace('import.meta.url',"'https://example.test/thai-datetime.js'");
 vm.runInNewContext(source+';installThaiDateTime(window);installThaiDateTime(window);',context);assert.equal(f.callbacks.length,1);assert.match(initial.textContent,/30 พฤศจิกายน พ.ศ. 2569/);
 const observer=f.callbacks[0],clock=new Element('time');clock.textContent='วัน จันทร์ ที่ 30 พฤศจิกายน พ.ศ. 2569 16:30';f.document.body.append(clock);const baseline=f.document.scans;
 for(let i=0;i<60;i++)observer([{type:'characterData',target:textNode(clock),addedNodes:[],removedNodes:[]}]);
 const search=new Element('input');search.type='search';f.document.body.append(search);f.document.listeners.input({target:search});assert.equal(f.jobs.length,0);assert.equal(f.document.scans,baseline);
 initial.textContent='2026-12-01';const changed=new Element('p');changed.textContent='10 พ.ย. 2569';f.document.body.append(changed);
 observer([{type:'childList',target:f.document.body,addedNodes:[changed],removedNodes:[]}]);f.flush();assert.match(changed.textContent,/10 พฤศจิกายน พ.ศ. 2569/);assert.equal(initial.textContent,'2026-12-01','text changes must not walk unrelated subtrees');assert.equal(f.document.scans,baseline,'text-only formatting must not rescan controls');
 changed.textContent='11/11/2569';observer([{type:'characterData',target:textNode(changed)}]);f.flush();assert.match(changed.textContent,/11 พฤศจิกายน พ.ศ. 2569/);
 const input=new Element('input');input.type='date';input.value='2026-11-30';f.document.body.append(input);observer([{type:'childList',target:f.document.body,addedNodes:[input],removedNodes:[]}]);f.flush();
 assert.equal(input.dataset.thaiDate,'true');const selects=input.parentElement.querySelectorAll('select');assert.deepEqual(selects.map(select=>select.value),['30','11','2569']);
 input.disabled=true;observer([{type:'attributes',target:input}]);f.flush();assert.ok(selects.every(select=>select.disabled));
});
