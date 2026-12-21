'use strict';
const {open}=require('./browser.cjs');
const {touch}=require('./touch.cjs');
const model=require('../site/model.js');
function payload(n=115,rows=340){
  const db={schema:1,series:[],items:[]};
  for(let i=0;i<n;i++)db.series.push({id:'s'+i,name:'虚构作品'+(i+1),alias:'ML'+(i+1)});
  for(let i=0;i<rows;i++){
    const item=model.newItem('r'+i,'s'+(i%n),`${2026-i%5}-${String(i%12+1).padStart(2,'0')}-09`);
    db.items.push({...item,fen:1418+i,name:'小岛徽章'+i,channel:model.CHANNEL[i%5],status:i%4?'未发货':'已到货',
      pics:[]});
  }
  return db;
}

const assert=require('node:assert/strict');
(async()=>{
 const {browser,p,errors,state,start,eq,val,click,ops}=await open(400,852);
 const t=await touch(p);
 Object.assign(state,{nickname:'体验',guided:true,accepted:true,data:payload(28,105)});
 let strokes=0;
 async function path(points,key,hold=145){
   const origin=points[0];
   await t.idle();
   await t.start(...origin);
   for(const point of points.slice(1)){await t.wait(22);await t.move(...point);}
   await t.wait(hold);await t.end();await t.idle();
   strokes++;
   assert.equal(await val('S.tab'),key,'Unexpected tab after '+JSON.stringify(points));
   await eq('[page().type,Pager.dragging(),!!S.select,!!sheet(),!!document.querySelector(".peer")]',[key,false,false,false,false]);
 }
 async function line(w,dx,dy,key){
   const x=w*(dx>0?.22:.78),y=427;
   return path([0,.25,.5,.75,1].map(f=>[x+dx*f,y+dy*f]),key);
 }
 try{
   await start();await t.idle();
   const before=ops.filter(v=>v==='save').length;
   for(const w of [320,393,412,600,800]){
     await p.setViewportSize({width:w,height:852});await t.wait(110);
     const dist=Math.min(w*.215,124);
     await line(w,-Math.floor(dist-4),1,'home');
     await line(w,-Math.ceil(dist+2),3,'library');
     // These slants used to clear a 1.25:1 axis lock.
     for(const sign of [-1,1])for(const down of [-1,1]){
       await line(w,sign*142,down*101,'library');
     }
     await line(w,Math.ceil(dist+2),4,'home');
   }
   await p.setViewportSize({width:400,height:852});await t.wait(110);
   await click('tab','library');await t.idle();
   await path([[322,431],[273,432],[223,447],[163,531],[114,580]],'library');
   await path([[81,431],[126,430],[161,340],[230,390],[295,413]],'library');
   await path([[320,485],[276,484],[228,483],[188,484],[226,485],[310,486]],'library');
   // A quick diagonal flick should not be rescued by horizontal speed.
   await path([[310,500],[263,498],[181,408]],'library',0);
   await line(400,-92,16,'stats');
   await line(400,92,16,'library');
   await click('tab','home');await t.idle();await val('main.scrollTop=0');
   await t.slide(180,672,87,-395,12,18);await t.wait(640);
   await eq('S.tab','home');
   await val('main.scrollTop=320');await t.wait(280);
   assert(await val('main.scrollTop')>150,'vertical scrolling');
   await click('tab','stats');await t.idle();
   await line(400,-91,-2,'me');await line(400,91,-2,'stats');
   await p.evaluate(()=>(document.activeElement?.matches("input,textarea")?document.activeElement.blur():window.guyuBack()));await t.idle();await eq('S.tab','home');
   await click('add');await p.locator('[data-field=price]').fill('23,45');await eq('S.edit.price','23.45');
   await p.evaluate(()=>(document.activeElement?.matches("input,textarea")?document.activeElement.blur():window.guyuBack()));await eq('page().type','edit');
   await p.evaluate(()=>(document.activeElement?.matches("input,textarea")?document.activeElement.blur():window.guyuBack()));await eq('sheet().type','confirm');await click('confirm');
   await p.emulateMedia({reducedMotion:'reduce'});await p.waitForFunction(()=>!Motion.allows());await eq('Motion.allows()',false);
   await line(400,-97,1,'library');
   await p.evaluate(()=>(document.activeElement?.matches("input,textarea")?document.activeElement.blur():window.guyuBack()));await t.idle();await eq('S.tab','home');
   assert.equal(ops.filter(v=>v==='save').length,before,'no ledger mutation');
   assert.deepEqual(errors,[]);
   console.log('PASS',strokes,'direction and distance strokes, 5 widths, bends, release, scroll, iOS edge routing, decimal keyboard and reduced motion');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
