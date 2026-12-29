'use strict';
// Lifecycle and retry tests in a disposable profile, with a local transport.
const {open,engine}=require('./browser.cjs'),path=require('node:path'),fs=require('node:fs');
const times=[1,17,999,1000,3001,9999,10001,29000,29999,30000,30001,59999,60000,3600001,7200123];
(async()=>{
 const {browser,p,start,click,eq,val,errors,state,idle,assert}=await open(393,852);
 try{
  await p.addInitScript(()=>{
   const original=window.fetch;
   window.capture=[];
   window.fetch=async(url,opt)=>{
    if(url!=='/api/guyu/v1/metric')return original(url,opt);
    capture.push(JSON.parse(opt.body));
    return new Response(JSON.stringify({ok:true}),{headers:{'Content-Type':'application/json'}});
   };
  });
  Object.assign(state,{accepted:true,nickname:'本地测试',guided:true});
  await start();await click('tab','me');await click('support-time');
  await eq('!!sheet()',true);await click('close');
  const result=await p.evaluate(async samples=>{
   let tick=100;Object.defineProperty(performance,'now',{value:()=>tick,configurable:true});
   const until=async()=>{for(let i=0;i<60;i++){if(!WebClock.status().pending)return;await new Promise(ok=>setTimeout(ok,20));}throw Error('unsent');};
   WebClock.set(false);capture.length=0;
   const dispatch=k=>window.dispatchEvent(new Event(k));
   const doc=k=>document.dispatchEvent(new Event(k));
   for(const [i,n] of samples.entries()){
    if(i===0)WebClock.set(true);else dispatch('pageshow');
    dispatch('pageshow');doc('resume');
    await until();tick+=n;
    if(i%3===0)doc('freeze');
    else if(i%3===1){
     Object.defineProperty(document,'hidden',{configurable:true,value:true});doc('visibilitychange');
     delete document.hidden;
    }
    dispatch('pagehide');dispatch('pagehide');
    await until();tick+=290000;
    if(WebClock.status().lastMs!==n)throw Error('duration');
   }
   return capture;
  },times);
  assert.equal(result.length,times.length*2);
  const set=new Set();
  result.forEach((event,i)=>{
    assert.deepEqual(Object.keys(event).sort(),['durationMs','id','kind','platform','version']);
    assert.equal(event.platform,'pwa');assert.equal(event.version,'1.4.1');
    assert.equal(event.durationMs,i%2?times[(i-1)/2]:0);assert.equal(event.kind,i%2?'session_end':'session_start');
    assert.match(event.id,/^[a-f0-9]{64}$/);if(i%2)assert.equal(event.id,result[i-1].id);else set.add(event.id);
  });
  assert.equal(set.size,times.length);
  if(process.env.GUYU_TIMING_OUTPUT)fs.writeFileSync(path.resolve(process.env.GUYU_TIMING_OUTPUT),result.map(e=>JSON.stringify(e)).join('\n')+'\n');
  const pending=await p.evaluate(()=>{
    Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
    WebClock.start();WebClock.stop();return Object.keys(localStorage).filter(k=>k.includes('.event.')).map(k=>JSON.parse(localStorage.getItem(k)));
  });
  assert.equal(pending.length,2);await p.reload();await idle();
  await p.waitForFunction(()=>WebClock.status().pending===0,null,{polling:80});
  const sent=await val('capture');
  for(const e of pending)assert.deepEqual(sent.filter(t=>t.id===e.id&&e.kind===t.kind),[e]);
  await p.evaluate(()=>{
    Object.defineProperty(navigator,'onLine',{value:false,configurable:true});WebClock.stop();WebClock.set(false);
    window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('pageshow'));
  });
  await eq('[WebClock.status().pending,WebClock.status().enabled,WebClock.status().running]',[0,false,false]);
  await p.reload();await idle();await eq('[WebClock.status().enabled,capture.length]',[false,0]);
  assert.deepEqual(errors,[]);
  console.log('PASS',engine,'15 exact foreground intervals, background exclusion, duplicate signals, offline replay, disable and cleared queue');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack?.slice(0,950));process.exitCode=1;});
