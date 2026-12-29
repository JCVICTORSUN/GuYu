'use strict';
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {open,engine}=require('./browser.cjs');
const JSZip=require('jszip');
const zipPath=path.join(process.env.GUYU_TMP||require('node:os').tmpdir(),'roundtrip-'+engine+'.zip');
(async()=>{
 const {browser,p,service,context,start,click,act,shot,fit,idle,back,fill,eq,val,url,errors}=await open(393,852);
 const settle=()=>p.waitForTimeout(450);
 const ready=async()=>p.waitForFunction(()=>!!navigator.serviceWorker?.controller&&document.querySelector('[data-offline]')?.textContent==='已可离线打开');
 const log=m=>console.log('TEST',m);
 let phase;
 try{
   phase='installation';
   await start();await ready();
   assert(!await val("document.querySelector('#message').textContent.includes('新版')"));
   await click('pwa-install');await click('pwa-os','apple');await fit('iPhone');await shot('ios-install');
   await click('pwa-os','android');await fit('Android');await shot('android-install');
   await back();await settle();
   await click('pwa-info');await fit('guest storage');await shot('offline');await back();await settle();
   const cache=await p.evaluate(async()=>{
     const keys=await caches.keys(),names=await (await caches.open(keys.find(v=>v.startsWith('guyu-static-')))).keys();
     return names.map(r=>new URL(r.url).pathname.slice(1)).sort();
   });
   assert.deepEqual(cache,Object.keys(require('../release/checksums.json').files).filter(f=>f!=='sw.js').sort());
   log('first visit, install tips, checked offline cache');
   phase='offline guide';
   // Stop the origin server itself. WebKit's Playwright adapter can fail a
   // simulated offline navigation before passing it to a Service Worker.
   if(engine==='webkit'){
     await p.addInitScript(()=>{if(sessionStorage.getItem('simulateOffline'))Object.defineProperty(navigator,'onLine',{value:false,configurable:true});});
     await p.evaluate(()=>{sessionStorage.setItem('simulateOffline','1');Object.defineProperty(navigator,'onLine',{value:false,configurable:true});});
   }
   await service.pause();
   await assert.rejects(fetch(url,{signal:AbortSignal.timeout(2000)}));
   if(engine==='chromium')await context.setOffline(true);
   await p.reload();await idle();
   await click('sample');await eq('S.active.length',9);await p.waitForFunction(()=>document.querySelector('.goods img')?.naturalWidth>0);
   await click('exit-sample');await click('ask-agree');await click('agree');await fill('nickname','离线试用');await click('save-nickname');await click('tour-end');
   await eq('[S.active.length,S.db.series.length]',[0,0]);
   await click('add');await click('choose-series');await fill('ip-search','云岛');await click('new-ip');await click('save-ip');
   await fill('name','限定纪念章');await fill('qty','15');await fill('price','300');
   phase='offline WebP fallback';
   await p.evaluate(()=>{
     const native=HTMLCanvasElement.prototype.toBlob;
     HTMLCanvasElement.prototype.toBlob=function(cb,type,q){return native.call(this,cb,type==='image/webp'?'image/png':type,q);};
   });
   await click('photo');await eq('S.edit.item.pics.length',2);
   await p.waitForFunction(()=>document.querySelector('.edit-photo img')?.naturalWidth>0);
   await click('save');await settle();
   await p.waitForFunction(()=>document.querySelector('.photo-rail img')?.naturalWidth>0);
   await eq('S.db.items[0].qty',15);await shot('saved-local');
   await click('see');await p.waitForFunction(()=>document.querySelector('.zoomed')?.naturalWidth>0);
   await val('history.back()');await p.waitForFunction(()=>!S.photo);await eq('page().type','item');
   await settle();await val('history.back()');await p.waitForFunction(()=>page().type==="home");
   await settle();await p.reload();await idle();
   await eq('[S.active[0].pics.length,S.missing,S.nickname,M.sum(S.active).fen,M.unitCost(S.active[0])]',[2,0,'离线试用',30000,2000]);
   await p.waitForFunction(()=>document.querySelector('.goods img')?.naturalWidth>0);
   log('offline first use, WASM fallback, quantity, average, reload, browser Back and thumbnails');
   phase='offline ZIP';
   await click('tab','me');await click('backup');await act('confirm').click();await idle();
   await eq('sheet().type','pwa-save');await fit('ZIP save');await shot('save');
   const event=p.waitForEvent('download');await act('pwa-download').click();const dl=await event;await dl.saveAs(zipPath);await idle();
   const zip=await JSZip.loadAsync(fs.readFileSync(zipPath),{checkCRC32:true});
   const ledger=JSON.parse(await zip.file('ledger.json').async('string'));
   assert.equal(ledger.items.length,1);assert.equal(ledger.series.length,1);
   assert(!JSON.stringify(ledger).includes('离线试用'));
   assert.deepEqual(Object.keys(zip.files),['ledger.json','ledger.sha256',...ledger.items[0].pics.map(k=>'images/'+k+'.webp')]);
   for(const key of ledger.items[0].pics){
     const data=await zip.file('images/'+key+'.webp').async('nodebuffer');
     assert.equal(data.toString('ascii',8,12),'WEBP');assert.equal(crypto.createHash('sha256').update(data).digest('hex'),key);
   }
   const before=await val('JSON.stringify(S.db)');
   zip.file('ledger.json',JSON.stringify({...ledger,items:[]}));
   const bad=await zip.generateAsync({type:'nodebuffer'});
   const choose=p.waitForEvent('filechooser');await act('restore').click();await (await choose).setFiles({name:'bad.zip',mimeType:'application/zip',buffer:bad});await idle();
   await eq('JSON.stringify(S.db)',before);await eq('!!sheet()',false);assert.match(await val('$("#message").textContent'),/校验失败/);
   log('actual downloaded ZIP, image hashes, corrupt archive rejected without a write');
   phase='two windows';
   await service.resume();
   if(engine==='webkit')await p.evaluate(()=>{sessionStorage.removeItem('simulateOffline');delete navigator.onLine;window.dispatchEvent(new Event('online'));});
   if(engine==='chromium')await context.setOffline(false);
   const other=await context.newPage();await other.goto(url);await other.waitForFunction(()=>typeof S!=='undefined'&&S.ready);
   await click('rename');await fill('nickname','更新后的昵称');await click('save-nickname');await settle();
   const blocked=await other.evaluate(async()=>{try{await native('nickname',{value:'过时数据'});return false;}catch{return true;}});
   assert(blocked);await other.close();await p.reload();await idle();await eq('S.nickname','更新后的昵称');
   await p.goto(url+'?go=waiting');await idle();await eq('page().f.state','pending');
   await p.goto(url+'?go=new');await idle();await eq('page().type','edit');
   assert.deepEqual(errors,[]);
   console.log('PASS offline, save, file integrity, conflict prevention, shortcuts',engine);
 }catch(e){
   console.error(phase,errors.slice(0,4),await val('[page()?.type,sheet()?.type,document.querySelector("#message")?.innerText]')?.catch(()=>[]));
   await shot('offline-fail').catch(()=>{});throw e;
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack?.slice(0,1300));process.exitCode=1;});
