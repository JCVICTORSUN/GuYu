'use strict';
// Exercise the released front end in a new, disposable browser profile.
// No accounts, cookies, ledger uploads or changes to the server.
const {chromium,webkit}=require('playwright');
const {viewport,engine}=require('./browser.cjs');
const {isIPv4}=require('node:net');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const release=require('../release/checksums.json');
(async()=>{
 const site='https://guyu.jcvictor.com/',ip=process.env.GUYU_ORIGIN_IP;
 const phase=ip?'origin':'public';
 if(ip)assert(engine==='chromium'&&isIPv4(ip));
 const browser=engine==='webkit'?await webkit.launch({headless:true}):await chromium.launch({
   executablePath:process.env.CHROME,headless:true,args:ip?['--host-resolver-rules=MAP guyu.jcvictor.com '+ip,'--no-proxy-server']:[]
 });
 try{
   const ctx=await browser.newContext(viewport(393,852));
   const p=await ctx.newPage(),requests=[],errors=[];
   const wait=async()=>p.waitForFunction(()=>typeof S!=='undefined'&&S.ready&&!S.locked&&!S.busy);
   const btn=async(id,key)=>{await p.locator('button:not([inert] *)[data-act="'+id+'"]'+(key==null?'':'[data-key="'+key+'"]')).first().click();await wait();};
   const shot=async name=>{
      if(!process.env.GUYU_SHOTS)return;
      fs.mkdirSync(process.env.GUYU_SHOTS,{recursive:true});
      await p.waitForTimeout(440);
      await p.screenshot({path:path.join(process.env.GUYU_SHOTS,[phase,engine,name].join('-')+'.png'),scale:'css',animations:'disabled'});
   };
   ctx.on('request',r=>{
     if(!/^https?:/.test(r.url()))return;
     const u=new URL(r.url());
     requests.push(r.method()+' '+u.pathname);
     if(!r.url().startsWith(site)||r.method()!=='GET'||u.search||r.postData())errors.push('unexpected request');
   });
   p.on('pageerror',e=>errors.push(e.message));
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150));});
   p.setDefaultTimeout(17000);
   const res=await p.goto(site,{timeout:28000});
   assert.equal(res.status(),200);assert.equal(p.url(),site);
   await wait();
   await p.waitForFunction(()=>!!navigator.serviceWorker.controller&&document.querySelector('[data-offline]')?.textContent==='已可离线打开');
   assert.deepEqual(await p.evaluate('[isSecureContext,S.accepted,S.nickname,S.demo,page().type]'),[true,false,'',false,'welcome']);
   const info=await p.evaluate(async()=>{
     const cn=(await caches.keys()).find(x=>x.startsWith('guyu-static-'));
     const cache=await caches.open(cn);
     const assets={};
     for(const req of await cache.keys()){
       const b=await(await cache.match(req)).arrayBuffer();
       assets[new URL(req.url).pathname.slice(1)]=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
     }
     const mf=await(await cache.match(new URL("manifest.json",location.href).href)).json();
     return {cn,assets,name:mf.short_name,mode:mf.display,scope:navigator.serviceWorker.controller.scriptURL};
   });
   assert.equal(info.name,'谷屿');assert.equal(info.mode,'standalone');
   assert.equal(info.scope,site+'sw.js');assert.equal(info.cn,'guyu-static-'+release.version);
   const {'sw.js':sw,...expected}=release.files;assert.deepEqual(info.assets,expected);
   await shot('welcome');
   await btn('pwa-install');await btn('pwa-os','apple');await shot('install');
   await p.evaluate(()=>window.guyuBack());await wait();
   if(engine==='chromium')await ctx.setOffline(true);
   await p.reload();await wait();
   await btn('sample');
   assert.deepEqual(await p.evaluate('[S.demo,S.active.length,S.db.series.length,M.sum(S.active).waiting]'),[true,9,3,1]);
   await p.waitForFunction(()=>document.querySelector('.goods img')?.naturalWidth>0);
   await shot('sample');
   await btn('tab','library');await shot('ips');await btn('tab','stats');await shot('stats');
   await btn('exit-sample');await btn('ask-agree');await btn('agree');
   await p.locator('input[data-field=nickname]').first().fill('试用');
   await btn('save-nickname');await btn('tour-end');
   assert.deepEqual(await p.evaluate('[S.active.length,S.db.series.length]'),[0,0]);
   await shot('empty');await btn('tab','me');await shot('settings');
   await p.reload();await wait();
   assert.deepEqual(await p.evaluate('[S.nickname,S.active.length,S.db.series.length]'),['试用',0,0]);
   // Exercise the deployed production bundle using a disposable local database.
   // No account, grants, real photos, third-party service or server-side writes.
   const fill=async(k,v)=>{await p.locator(':is(input,textarea):not([inert] *)[data-field="'+k+'"]').first().fill(v);await wait();};
   const back=async()=>{await p.evaluate(()=>window.guyuBack());await wait();};
   const date=async(k,d)=>{await btn('col-date',k);await fill('exactDate',d);await btn('date-written');};
   await btn('add');await btn('choose-series');await fill('ip-search','星海日记');await btn('new-ip');await btn('save-ip');
   await fill('name','春日徽章');await btn('col-plan','presale');await fill('price','30');await fill('qty','2');
   await fill('balance','70');await fill('role','小海、星野');
   await btn('date');await fill('exactDate','20260103');await btn('date-written');
   await date('depositDay','20260105');await date('due','20260418');
   assert.equal(await p.locator('button:not([inert] *)[data-act=choose-status]').count(),0);
   await btn('save');await shot('deposit');await back();
   assert.deepEqual(await p.evaluate('[S.active.length,S.active[0].fen,S.active[0].role,M.sum(S.active).waiting]'),[1,3000,'小海、星野',0]);
   const [id,ip]=await p.evaluate('[S.active[0].id,S.active[0].ip]');
   await btn('tab','library');await btn('ip',ip);await btn('col-role-direct','星野');
   assert.deepEqual(await p.evaluate('S.list.map(x=>x.id)'),[id]);await shot('role');
   await back();await btn('tab','home');await btn('col-owing');await btn('select');await btn('thing',id);
   await btn('col-batch');await btn('col-batch-settle');await date('batchPaid','20260418');
   await btn('col-preview');await btn('confirm');
   const expectedCash=[1,10000,3000,7000,5000,'未发货'];
   const cash='[S.active.length,M.sum(S.active).fen,M.sum(M.cashRows(S.active,"2026-01")).fen,M.sum(M.cashRows(S.active,"2026-04")).fen,M.unitCost(S.active[0]),S.active[0].status]';
   assert.deepEqual(await p.evaluate(cash),expectedCash);await p.reload();await wait();
   assert.deepEqual(await p.evaluate(cash),expectedCash);
   if(engine==='chromium')await ctx.setOffline(false);
   await btn('tab','me');await btn('update-open');
   await p.waitForFunction(()=>document.querySelector('.update-top h3')?.innerText.includes('已是最新版本'),null,{timeout:24000});
   assert.ok(await p.locator('.update-top').innerText().then(text=>text.includes('1.4.0')));
   await shot('check');await btn('close');
   assert.deepEqual(errors,[]);
   const result={date:new Date().toISOString(),phase,engine,site,version:release.version,verifiedAssets:Object.keys(info.assets).length,controlled:true,offlineReload:engine==='chromium',samples:9,realEntries:0,syntheticTest:'role, presale, batch balance, split months, reload, updater',requests:requests.length,externalOrNonGet:0,errors};
   console.log(JSON.stringify(result));
   if(process.env.GUYU_TMP)fs.writeFileSync(path.join(process.env.GUYU_TMP,phase+'-'+engine+'-browser.json'),JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack?.slice(0,1300));process.exitCode=1;});
