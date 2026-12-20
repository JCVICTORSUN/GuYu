'use strict';
const {open}=require('./browser.cjs'),{touch}=require('./touch.cjs');
const model=require('../src/main/assets/ui/model.js');
function payload(n=115,rows=340){
  const db={schema:1,series:[],items:[]};
  for(let i=0;i<n;i++)db.series.push({id:'s'+i,name:'虚构作品'+(i+1),alias:'ML'+(i+1)});
  for(let i=0;i<rows;i++){
    const item=model.newItem('r'+i,'s'+(i%n),`${2026-i%5}-${String(i%12+1).padStart(2,'0')}-09`);
    db.items.push({...item,fen:1418+i,name:'小岛徽章'+i,channel:model.CHANNEL[i%5],status:i%4?'未发货':'已到货',
      pics:i%2?['a'.repeat(64),'b'.repeat(64)]:[]});
  }
  return db;
}
module.exports={payload};
async function test(){
 const {browser,p,ops,state,errors,start,click,act,eq,val,back,shot,fill,assert}=await open();
 const t=await touch(p);
 Object.assign(state,{nickname:'手账测试',guided:true,accepted:true,data:payload()});
 const pristine=JSON.stringify(state.data);
 let stage='boot';
 const phase=label=>{console.log('checking',label);stage=label;};
 const current=async key=>{
   await t.idle();
   await eq('[S.tab,page().type,document.querySelector(".nav-item.chosen")?.dataset.key,main.id]',[key,key,key,'main']);
   await eq('document.querySelectorAll("#tabTrack .screen").length',1);
   await eq('!main.hasAttribute("inert") && !main.hasAttribute("aria-hidden") && !Pager.dragging()',true);
   await eq('getComputedStyle(document.getElementById("tabTrack")).transform','none');
 };
 const slide=async(dir,out,y=562)=>{await t.slide(dir===1?334:80,y,dir*-249,5);await current(out);};
 const xPos=()=>val('Math.round(main.getBoundingClientRect().left)');
 try{
   await start();await current('home');await t.wait(280);
   phase('finger tracking, parallel pages, dock, reverse and cancellation');
   const initial=await val('S.list.map(x=>x.id).join(",")');
   await t.start(321,439);await t.move(292,440);await t.move(153,441);await t.wait(85);
   await eq('S.tab','home');await eq('Pager.dragging()',true);
   await eq('Math.abs(document.querySelector(".peer").getBoundingClientRect().left-main.getBoundingClientRect().left-innerWidth)<1',true);
   await eq('[Math.round(main.getBoundingClientRect().x),Math.round(document.querySelector(".nav-item").closest("#dock").getBoundingClientRect().x)]',[-168,0]);
   await eq('S.list.map(x=>x.id).join(",")',initial);
   await eq('Object.keys(S.tabs)',['home']);await shot('mid-drag');
   await t.move(304,445);await t.wait(135);await t.end();await current('home');
   await t.start(328,623);await t.move(187,625);await t.wait(20);await t.cancel();await current('home');
   await t.start(325,448);await t.move(253,449);await t.wait(155);await t.end();await current('home');
   await t.start(66,423);await t.move(293,424);await t.wait(60);
   const edge=await xPos();assert(edge>4&&edge<35,'Bounded overscroll');
   await t.end();await current('home');
   phase('system edges, vertical scroll, restored offsets, pagination, filters and search');
   await t.slide(4,657,218);await current('home');
   await t.slide(408,618,-193);await current('home');
   await t.slide(196,675,37,-403,10,22);await t.wait(620);await current('home');
   assert(await val('main.scrollTop')>200,'Native vertical scroll');
   await val('main.scrollTop=main.scrollHeight');await t.wait(250);
   assert(await val('S.limit')>28,'Scrolled list appended');
   await val('main.scrollTop=1810');await t.wait(120);
   const paged=await val('[main.scrollTop,S.limit,$$(".goods",main).length]');
   await slide(1,'library');await slide(-1,'home');
   await eq('[main.scrollTop,S.limit,$$(".goods",main).length]',paged);
   await click('tab','home');await click('state','pending');
   await t.wait(270);await eq('S.list.every(M.pending)',true);await slide(1,'library');
   await fill('library','ML1');await val('document.activeElement.blur()');await t.wait(110);
   await val('main.scrollTop=418');
   const ip=await val('[main.scrollTop,page().q,$$(".ip-row",main).length]');
   await slide(1,'stats');await click('period','2025');await click('rank','channel');
   await slide(1,'me');await slide(1,'me');
   await val('main.scrollTop=342');await slide(-1,'stats');await eq('[page().period,page().rank]',['2025','channel']);
   await slide(-1,'library');await eq('[main.scrollTop,page().q,$$(".ip-row",main).length]',ip);
   await slide(-1,'home');await eq('page().f.state','pending');await eq('S.list.every(M.pending)',true);
   await click('tab','me');await current('me');await eq('Math.round(main.scrollTop)',342);
   await click('tab','home');await current('home');
   phase('sheets, nested dialogs, select mode, editor and photo rail win the gesture');
   await click('filter');await t.slide(341,633,-220);await eq('[S.tab,sheet().type]',['home','filter']);
   await click('filter-ip');await t.slide(342,520,-220);await eq('sheet().type','ip-picker');
   await back();await eq('sheet().type','filter');await back();await current('home');
   await click('select');await t.slide(324,625,-226);await eq('[S.tab,S.select.size]',['home',0]);await back();
   const beforeOps=ops.length;
   await act('add').last().click();await eq('page().type','edit');
   await t.wait(320);await t.slide(353,405,-233);await eq('page().type','edit');await back();await current('home');
   await click('thing');await t.wait(280);await eq('page().type','item');
   await t.slide(326,185,-247);await t.wait(380);await eq('page().type','item');
   assert(await val('$(".photo-rail").scrollLeft')>300,'Detail photos scroll horizontally');
   await click('see','1');await t.slide(109,403,219);await eq('S.photo.i',0);
   await back();await back();await current('home');
   assert(!ops.slice(beforeOps).includes('save'));
   phase('horizontal rows, search input, rapid repeat swipes and direction changes');
   await p.setViewportSize({width:320,height:697});await click('tab','stats');await current('stats');
   await eq('$(".period-tabs",main).scrollWidth>$(".period-tabs",main).clientWidth',true);
   const y=await val('Math.round($(".period-tabs",main).getBoundingClientRect().top+14)');
   await t.slide(284,y,-202,2,8);await t.wait(420);await current('stats');
   assert(await val('$(".period-tabs",main).scrollLeft')>10,'Horizontal strip keeps native pan');
   await click('tab','library');await current('library');
   await click('tab','library');
   const y2=await val('Math.round($(".search-box",main).getBoundingClientRect().top+18)');
   await t.slide(261,y2,-206,0,6);await current('library');
   await p.setViewportSize({width:412,height:875});await click('tab','home');await current('home');
   for(const k of ['library','stats','me']){
     await t.slide(340,500,-267,3,4,5);await eq('S.tab',k);
   }
   await current('me');
   for(const k of ['stats','library','home']){
     await t.slide(73,606,268,3,4,5);await eq('S.tab',k);
   }
   await current('home');
   await t.slide(330,510,-167,2,5,6);await eq('S.tab','library');
   await t.slide(56,524,231,3,4,6);await current('home');
   await t.start(308,411);await t.move(101,410);await t.wait(55);await t.move(205,413);await t.end();await current('home');
   await t.start(314,363);await t.move(173,365);await t.send('touchStart',[[173,365,1],[211,477,2]]);await t.cancel();await current('home');
   await t.start(330,380);await t.move(146,382);await back();await t.end();await current('home');
   await t.start(319,541);await t.move(178,543);await p.setViewportSize({width:425,height:824});await t.wait(90);await t.cancel();await current('home');
   phase('reduced motion, clean guest mode, simultaneous input and invalidation');
   await p.emulateMedia({reducedMotion:'reduce'});await t.wait(80);
   await t.slide(331,485,-218,6);await current('library');await eq('document.getAnimations().length',0);
   await click('tab','home');await current('home');
   await p.emulateMedia({reducedMotion:'no-preference'});await val('window.guyuMotion(false)');
   await slide(1,'library');await eq('document.getAnimations().length',0);
   await val('window.guyuMotion(true)');await click('tab','home');await current('home');
   await click('eye');await slide(1,'library');await eq('$(".ip-end strong",main).textContent','••••');
   await slide(-1,'home');await click('eye');
   await click('sample');await current('home');const sum=await val('M.sum(S.active).fen'),cost=ops.length;
   await slide(1,'library');await slide(1,'stats');await slide(1,'stats');
   await eq('M.sum(S.active).fen',sum);await eq('!!$(\'[data-act="add"]\')',false);
   assert.equal(ops.length,cost);
   await click('exit-sample');await current('home');
   await eq('[S.active.length,S.db.series.length]',[340,115]);
   assert.equal(JSON.stringify(state.data),pristine);
   assert.deepEqual(errors,[]);
   console.log('PASS swipe, close/cancel, tab continuity, touch exclusions, accessibility, session and data boundaries');
 }catch(e){
   console.error('FAIL',stage,errors.slice(0,4),await val('[page()?.type,S.tab,sheet()?.type,main.scrollTop]'));
   await shot('swipe-failed');throw e;
 }finally{await browser.close();}
}
if(require.main===module)test().catch(e=>{console.error(e.stack.slice(0,1200));process.exitCode=1;});
