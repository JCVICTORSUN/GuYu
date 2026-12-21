'use strict';
const {open}=require('./browser.cjs'),{touch}=require('./touch.cjs');
const M=require('../site/model.js'),assert=require('node:assert/strict');
const names=['小岛来信','星海日记','夏日回声','星光游园会','山间漫步','晨间电台','观星手册','新绿'];
const series=names.map((name,i)=>({id:'s'+i,name,alias:['ISLAND','星海','夏日・初夏篇','','','','',''][i]}));
const thing=(n,ip,day,fen,status='已到货',deleted=0)=>({
 ...M.newItem('r'+n,ip,day),fen,name:'徽章 '+n,qty:4,status,deleted
});
const x=thing(0,'s0','2026-11-09',4500,'未到货');
M.putTrade(x,'sales',{id:'q1',qty:1,platform:'闲鱼',ship:'included',post:0,buyerPost:0,fen:2000,fee:12,feeMode:'auto',day:'2026-11-20',note:'成交'});
const original={schema:1,series,items:[x,thing(1,'s1','2026-10-19',2200),thing(2,'s5','2026-10-03',1000,'已到货',23)]};
M.validate(original);
for(const ids of [[],['s2','s0'],['s5'],['s3','s4','missing']]){
 const db=M.copy(original);
 assert.throws(()=>M.removeIPs(db,ids));assert.deepEqual(db,original);
}
const single=M.copy(original);
M.removeIPs(single,['s2','s2','s7']);M.validate(single);
assert.deepEqual(single.items,original.items);assert.deepEqual(single.series,series.filter(s=>!['s2','s7'].includes(s.id)));
const many={schema:1,items:[],series:Array.from({length:50000},(_,i)=>({id:'ip'+i,name:'空白 '+i,alias:''}))};
M.removeIPs(many,many.series.map(x=>x.id));assert.equal(many.series.length,0);
(async()=>{
 const {browser,state,p,start,errors,click,act,fill,eq,val,back,shot,fit,ops}=await open(393,852);
 const t=await touch(p);
 if(process.env.GUYU_TIMING)await p.addInitScript(()=>{
   window.testEvents=[];
   for(const ev of ['pointerdown','pointermove','pointerup','pointercancel','click']){
     document.addEventListener(ev,e=>{
       window.testEvents.push([ev,e.pointerId,Math.round(e.timeStamp),Math.round(performance.now()),Math.round(e.clientX),Math.round(e.clientY),e.target?.dataset?.act,!!window.testMouseID]);
     },true);
   }
   document.addEventListener('DOMContentLoaded',()=>new MutationObserver(()=>{
     if(typeof S!=='undefined'&&S.select&&!window.testSelected){window.testEvents.push(['selected',Math.round(performance.now())]);window.testSelected=1;}
   }).observe(document.getElementById('dock'),{childList:true}));
 });
 Object.assign(state,{accepted:true,guided:true,nickname:'谷屿体验',data:M.copy(original)});
 const rect=async(id,kind='ip')=>{
   const a=act(kind,id);await a.scrollIntoViewIfNeeded();await t.wait(160);
   const b=await a.boundingBox();return [Math.round(b.x+b.width*.43),Math.round(b.y+b.height/2)];
 };
 const hold=async(id,kind='ip')=>{
   await t.idle();const [x,y]=await rect(id,kind);
   await t.start(x,y);await t.wait(570);await t.end();await t.wait(170);
 };
 const chosen=async keys=>{
   await eq('[S.tab,page().type,!!S.select,S.select&&[...S.select].sort(),main.hasAttribute("data-swipe")]',
     ['library','library',true,[...keys].sort(),false]);
   await eq('Array.from(main.querySelectorAll("[data-act=ip-pick]")).every(r=>r.getAttribute("aria-checked")===String(S.select.has(r.dataset.key)))',true);
 };
 const regular=async()=>{
   await t.idle();await eq('[page().type,S.select,main.hasAttribute("data-swipe"),!!$("[data-act=ip-manage]",main)]',['library',null,true,true]);
 };
 const snap=async label=>{await fit(label);await shot('manager-'+label);};
 const widths=async label=>{
   for(const [width,height] of [[320,620],[360,744],[412,915],[600,890],[780,388],[393,852]]){
     await p.setViewportSize({width,height});await fit(label+' '+width);
     // WebKit lays out offscreen rows one frame after rotating, especially
     // underneath the confirmation sheet. Test the settled layout.
     await p.waitForFunction(()=>Array.from(document.querySelectorAll('.ip-row')).every(el=>!el.offsetWidth||el.scrollWidth<=el.clientWidth+2));
     await eq('Array.from(document.querySelectorAll(".ip-toolbar,.ip-actions,.ip-rows,.ip-review,.ip-row,.top-actions,.dialog-actions,.ip-actions button,.ip-toolbar button")).every(el=>!el.offsetWidth||el.scrollWidth<=el.clientWidth+2)',true);
   }
 };
 let phase='';
 const log=s=>console.log(phase=s);
 try{
   log('personal library tap, cancelled press and scroll, hold selects exactly once');
   await start();await click('tab','library');await regular();await snap('start');await widths('normal');
   await click('ip','s2');await eq('page().type','results');await back();await regular();
   let [xx,yy]=await rect('s2');
   await t.start(xx,yy);await t.wait(120);await t.cancel();await t.wait(490);await regular();
   await t.start(xx,yy);await t.wait(70);await t.move(xx,yy-60);await t.wait(530);await t.end();await t.wait(130);await regular();
   await val('main.scrollTop=0');await t.wait(230);
   await hold('s2');await chosen(['s2']);await snap('one');await widths('one');
   await t.slide(309,415,-210);await chosen(['s2']);
   await click('ip-rename');await eq('[sheet().name,sheet().alias,$("#overlay [data-act=remove-ip]")===null]',[names[2],series[2].alias,true]);
   await snap('rename');await p.setViewportSize({width:320,height:340});await fit('keyboard');await p.setViewportSize({width:393,height:852});
   await fill('ip-name','  ');await click('save-ip');await eq('sheet().type','ip-form');
   await fill('ip-name','小岛来信');await click('save-ip');await eq('sheet().type','ip-form');
   await back();await chosen(['s2']);await back();await regular();assert.deepEqual(state.data,original);
   log('mixed selection, confirm details, cancel, single write, undo with original order and aliases');
   await hold('s2');await act('ip-pick','s3').tap();await chosen(['s2','s3']);
   await click('ip-pick','s0');await chosen(['s0','s2','s3']);await eq('!$("[data-act=ip-rename]",dock)',true);
   await eq('$("[data-act=ip-delete]",dock).innerText.includes("2")',true);
   await snap('multi');await widths('multi');
   await click('ip-delete');await eq('[sheet().type,sheet().targets.length,sheet().kept.length]',['ip-removal',2,1]);await snap('confirm');await widths('review');
   await back();await chosen(['s2','s3','s0']);assert.deepEqual(state.data,original);
   const saves=()=>ops.filter(m=>m==='save').length,initial=saves();
   await val("S.tabs.stats={...basePage('stats'),ip:'s3'};S.tabs.home.f.ip='s2'");
   await click('ip-delete');await click('confirm');await regular();
   assert.equal(saves(),initial+1);assert.deepEqual(state.data.items,original.items);
   await eq("[S.tabs.stats.ip,S.tabs.home.f.ip,S.db.series.length,M.sum(S.active).fen,M.tradeSummary(S.active).received]",['','',6,6700,1988]);
   await snap('deleted');await click('undo');await regular();assert.deepEqual(state.data,original);
   log('bulk operations scoped to visible rows, hidden selection counted, active and recycled records protected');
   await click('ip-manage');await chosen([]);await eq('$("[data-act=ip-delete]",dock).disabled',true);
   await click('ip-pick','s5');await click('ip-pick','s0');await click('ip-delete');
   await eq('[sheet().targets.length,sheet().kept.length,!!$("[data-act=confirm]",overlay),$("#sheetBody").innerText.includes("回收站有记录")]',[0,2,false,true]);
   await back();await click('ip-clear');await chosen([]);
   await click('lib-mode','empty');await click('ip-all');await chosen(['s2','s3','s4','s5','s6','s7']);
   await click('ip-all');await chosen([]);await click('ip-pick','s4');await fill('library','星');
   await eq('$("#ipSelection").innerText.includes("1 个未显示")',true);
   await click('ip-all');await chosen(['s3','s4','s6']);await click('ip-sort');await click('apply-ip-sort','name');await chosen(['s3','s4','s6']);
   await click('ip-all');await chosen(['s4']);await fill('library','不存在的名字');
   await eq('$("[data-act=ip-all]",main).disabled&&!$("[data-act=new-ip]",main)',true);
   await click('ip-delete');await eq('sheet().targets[0].name',names[4]);await back();await click('ip-cancel');await regular();
   assert.deepEqual(state.data,original);
   log('rename linked IP, preselected name, restore, direct delete, restart, demo isolation');
   await start();await click('tab','library');await hold('s0');await click('ip-rename');
   await eq('(()=>{const n=$("[data-field=ip-name]",overlay);return n.selectionStart===0&&n.selectionEnd===n.value.length})()',true);
   await fill('ip-name','  群青日记  ');await fill('ip-alias','持久别名');await click('save-ip');await regular();
   assert.deepEqual(state.data.items,original.items);
   await fill('library','持久别名');await eq('$$(".ip-row",main).length',1);
   await click('ip','s0');await eq('S.list.map(x=>x.id)',['r0']);await back();await regular();
   await fill('library','');await hold('s7');await click('ip-delete');await click('confirm');await regular();
   await start();await eq('[S.db.series.length,series("s0").name,series("s0").alias,!!series("s7"),M.tradeSummary(S.active).received]',[7,'群青日记','持久别名',false,1988]);
   assert.deepEqual(state.data.items,original.items);
   await click('sample');await click('tab','library');await t.idle();
   const first=await val('$(".ip-row",main).dataset.key');await hold(first);
   await eq('[S.demo,S.select,!!$("[data-act=ip-manage]"),!!$("[data-act=ip-delete]")]',[true,null,false,false]);
   await click('exit-sample');await eq('S.db.series.length',7);
   log('deep scroll, long names, search safety, select all and empty-library recovery');
   state.data={schema:1,items:[],series:Array.from({length:400},(_,i)=>({id:'s'+i,name:i===170?'<i>'+('长名称'.repeat(40))+'</i>':'测试 '+i,alias:'a'.repeat(i%240)}))};
   await start();await click('tab','library');await t.idle();
   await val('$("[data-act=ip][data-key=s170]",main).scrollIntoView({block:"center"})');await t.wait(250);
   await hold('s170');await chosen(['s170']);
   await eq('main.scrollTop>9000&&$(".ip-toolbar",main).getBoundingClientRect().top<1',true);
   await click('ip-all');await eq('S.select.size',400);await click('ip-delete');
   await eq('[sheet().targets.length,$$(".ip-review li").length,!!$(".ip-review i")]',[400,400,false]);
   await widths('long names');await click('confirm');await eq('[S.db.series.length,S.select,!!$("[data-act=ip-manage]",main)]',[0,null,false]);
   await click('undo');await eq('S.db.series.length',400);
   assert.deepEqual(errors,[]);console.log('PASS IP management, gestures, saved data, privacy, protected rows, filtered selection, undo, 6 layouts and 400 visible IPs');
 }catch(e){
   if(process.env.GUYU_TIMING)console.error(JSON.stringify(await val('testEvents.slice(-20)')));
   console.error('FAIL',phase,errors,await val('[page()?.type,sheet()?.type,S.select?.size,$("#message").innerText]'));await shot('manager-fail');throw e;
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack.slice(0,1300));process.exitCode=1;});
