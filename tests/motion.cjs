'use strict';
const {open}=require('./browser.cjs'),{touch}=require('./touch.cjs'),{payload}=require('./swipes.cjs');
async function test(){
 const {p,browser,errors,start,state,val,eq,assert,click,back,shot,ops}=await open(396,858);
 const t=await touch(p);
 Object.assign(state,{nickname:'动效测试',guided:true,accepted:true,data:payload(400,2500)});
 // Read timings from the actual Web Animations in the UI. Do not override
 // their start, playback or finish, and do not use real-time FPS assertions.
 await p.addInitScript(()=>{
   const play=Element.prototype.animate;
   window.timeline=[];
   Element.prototype.animate=function(...args){
     const a=play.apply(this,args),effect=a.effect;
     timeline.push({for:this.id||this.getAttribute('class')||'',time:effect.getTiming(),
       frames:effect.getKeyframes().map(f=>({...f}))});
     return a;
   };
 });
 const active=async key=>{
   await t.idle();await eq('[S.tab,page().type,$$(".screen").length,!!$(".peer")]',[key,key,1,false]);
 };
 const timedStroke=async ms=>{
   const start=Date.now()/1000-ms/1000;
   await t.send('touchStart',[[281,493]],start);
   await t.send('touchMove',[[258,493]],start+ms/2000);
   await t.send('touchMove',[[227,493]],start+ms*.00093);
   await t.send('touchEnd',[],start+ms/1000);
 };
 try{
   await start();await active('home');await t.wait(280);
   const count=ops.length;
   await timedStroke(330);await active('home');
   await timedStroke(63);await active('library');
   const flights=await val('timeline.filter(o=>o.for==="tabTrack")');
   assert.equal(flights.length,2);
   for(const {time,frames} of flights){
     assert.match(time.easing,/^cubic-bezier/);
     assert(time.duration>=120&&time.duration<310);
     assert.equal(frames.length,2);assert.match(frames[1].transform,/translate3d\(0px,/);
   }
   await eq('$$(".ip-row",main).length',400);
   await val('main.scrollTop=main.scrollHeight-1342');await t.wait(300);
   const position=()=>val(`[main.scrollTop,main.scrollHeight,...$$(".ip-row",main).filter(x=>{
     const r=x.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight;
   }).map(x=>x.dataset.key)]`);
   const before=await position();
   assert(before[0]>29000&&before.length>8);
   await t.slide(327,523,-258,3);await active('stats');
   await t.slide(55,526,251,2);await active('library');await t.wait(160);
   assert.deepEqual(await position(),before);
   await eq('$$(".ip-row",main).every(el=>Math.abs(el.offsetHeight-81)<=1)',true);
   await shot('long-ip');
   await click('tab','stats');await active('stats');await click('period','2026');await t.wait(430);
   await eq('timeline.some(a=>a.for==="col-fill"&&a.frames[0].transform.includes("scaleY"))',true);
   await click('tab','home');await active('home');await click('state','pending');await t.wait(320);
   await eq('timeline.some(a=>a.for==="segment-indicator")&&!$(".segment-indicator")',true);
   await click('filter');await t.wait(350);await click('filter-ip');await t.wait(220);await back();await back();await active('home');
   await eq('timeline.some(a=>a.for.includes("sheet")&&a.frames.some(f=>f.transform?.includes("1.006")))',true);
   await eq('timeline.some(a=>a.for.includes("sheet")&&a.frames.at(-1).opacity==="0")',true);
   await eq('!$(".retiring") && !sheet()&&!main.hasAttribute("inert")',true);
   await click('add');await t.wait(360);
   await eq('timeline.some(a=>a.for==="main"&&a.frames.some(f=>f.transform?.includes("-1.5px")))',true);
   await back();await active('home');
   // Turn off system animations while a slide, then a modal, are running.
   await val(`document.querySelector('[data-act="tab"][data-key="library"]').click();guyuMotion(false)`);
   await active('library');await eq('document.getAnimations().length',0);
   await click('tab','home');await active('home');await val('guyuMotion(true)');
   await val(`document.querySelector('[data-act="filter"]').click();guyuMotion(false)`);
   await eq('sheet().type','filter');await back();await active('home');
   await eq('document.getAnimations().length',0);
   assert(!ops.slice(count).includes('save'));
   assert.deepEqual(errors,[]);
   console.log('PASS 54px slow pull vs fast flick, 400 IPs / 2,500 items, deep scroll, motion curves, clean interruption');
 }catch(e){console.error(errors,await val('[S.tab,page()?.type,main.scrollTop]'));await shot('motion-failed');throw e;}
 finally{await browser.close();}
}
test().catch(e=>{console.error(e.stack.slice(0,950));process.exitCode=1;});
