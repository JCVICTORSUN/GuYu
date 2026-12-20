'use strict';
const {open}=require('./browser.cjs');
const {touch}=require('./touch.cjs');
const {payload}=require('./swipes.cjs');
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
   assert(await val('main.scrollTop')>150,'native vertical list scroll');
   assert.equal(ops.filter(v=>v==='save').length,before,'no ledger mutation');
   assert.deepEqual(errors,[]);
   console.log('PASS',strokes,'direction and distance strokes, 5 widths, bends, release, native scroll');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
