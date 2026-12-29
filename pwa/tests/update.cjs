'use strict';
// All resources and deliberate network failures stay on loopback.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{createHash}=require('node:crypto');
const {launch,viewport,engine}=require('./browser.cjs');
const meta=require('../release/checksums.json'),dist=path.resolve(__dirname,'../dist');
const resources=new Map(Object.keys(meta.files).map(name=>[name,fs.readFileSync(path.join(dist,name))]));
const sha=data=>createHash('sha256').update(data).digest('hex');
const types={js:'application/javascript',svg:'image/svg+xml',webp:'image/webp',css:'text/css',json:'application/json',png:'image/png',wasm:'application/wasm',html:'text/html'};
const flag='-test-local';
const doc=resources.get('index.html'),updated=Buffer.from(doc.toString().replace('<body>','<body data-ui="new">'));
assert.notEqual(sha(doc),sha(updated));
const nextWorker=Buffer.from(resources.get('sw.js').toString().replace(meta.version,meta.version+flag).replace(sha(doc),sha(updated)).replace('"code":13','"code":14').replace('"version":"1.4.1"','"version":"1.4.2"'));
const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
let mode='old',badSent=0;
const server=http.createServer((req,res)=>{
 const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
 if(req.method!=='GET'||!resources.has(file)){res.writeHead(404);res.end();return;}
 let body=resources.get(file);
 if(mode!=='old'){
   if(file==='sw.js')body=nextWorker;
   if(file==='index.html')body=updated;
   if(mode==='incomplete'&&file==='sample-1.webp'){body=Buffer.from('incomplete');badSent++;}
 }
 res.writeHead(200,{'Content-Type':types[file.split('.').pop()],'Cache-Control':'no-store'});res.end(body);
});
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const url='http://127.0.0.1:'+server.address().port+'/';
 let b;
 try{
  b=await launch();
  const ctx=await b.newContext(viewport(390,826)),p=await ctx.newPage();
  p.setDefaultTimeout(11000);
  const ready=()=>p.waitForFunction(()=>typeof S!=='undefined'&&S.ready&&!S.busy&&!S.locked&&navigator.serviceWorker.controller);
  const act=async name=>{await p.locator('button:not([inert] *)[data-act="'+name+'"]').first().click();await ready();};
  await p.goto(url);await ready();
  await act('ask-agree');await act('agree');
  await p.locator('[data-field=nickname]').fill('升级兼容测试');await act('save-nickname');await act('tour-end');
  await act('add');await act('choose-series');
  await p.locator('[data-field=ip-search]').fill('测试 IP');await act('new-ip');await act('save-ip');
  await p.locator('[data-field=name]').fill('测试徽章');await p.locator('[data-field=price]').fill('19.91');await act('save');
  await p.waitForFunction(()=>S.active?.length===1&&!S.busy);
  const before=await p.evaluate('JSON.stringify(S.db)');
  const check=async expected=>{
    await ready();assert.equal(await p.evaluate('document.body.dataset.ui||"old"'),expected);
    assert.equal(await p.evaluate('JSON.stringify(S.db)'),before);
    assert.equal(await p.evaluate('S.nickname'),'升级兼容测试');
  };
  const fetchUpdate=()=>p.evaluate(async()=>{
    const w=await navigator.serviceWorker.ready;
    await w.update().catch(()=>{});
    const active=w.installing;
    if(!active)return w.waiting?'installed':'none';
    if(['installed','redundant'].includes(active.state))return active.state;
    return new Promise(ok=>{
       const timer=setTimeout(()=>ok('timed-out'),10000);
       active.addEventListener('statechange',()=>{if(['installed','redundant'].includes(active.state)){clearTimeout(timer);ok(active.state);}});
    });
  });
  mode='incomplete';const result=await fetchUpdate();
  assert(badSent>0);assert(['none','redundant'].includes(result),result);
  const newName='guyu-static-'+meta.version+flag;
  assert.equal(await p.evaluate(key=>caches.has(key),newName),false,'partial cache should be discarded');
  await p.reload();await check('old');
  assert.equal(await p.evaluate('navigator.serviceWorker.ready.then(reg=>!!reg.waiting)'),false);
  console.log('PASS incomplete update retained current UI and saved ledger',engine);
  await wait(340);mode='new';
  // Simulate a hard process stop before the failed worker could clean up.
  await p.evaluate(async key=>{
    const c=await caches.open(key);
    await c.put(new URL('index.html',location.href).href,new Response('incomplete'));
  },newName);
  let next=await fetchUpdate();if(next==='none'||next==='redundant'){await wait(850);next=await fetchUpdate();}
  assert.equal(next,'installed');await check('old');
  await p.locator('[data-act=tab][data-key=me]').first().click();await ready();await act('update-open');
  await p.waitForSelector('[data-act=update-go]');
  const loaded=p.waitForEvent('load');
  await p.locator('button[data-act=update-go]').first().click();await loaded;await check('new');
  assert.equal(await p.evaluate('navigator.serviceWorker.ready.then(reg=>!!reg.waiting)'),false);
  const entries=await p.evaluate(async key=>{
    const c=await caches.open(key);
    return (await c.keys()).map(req=>new URL(req.url).pathname.slice(1)).sort();
  },newName);
  assert.deepEqual(entries,Object.keys(meta.files).filter(k=>k!=='sw.js').sort());
  if(process.env.GUYU_TRACE)console.log(await p.evaluate(async()=>{
    const names=await caches.keys();
    const found=[];
    for(const k of names){
      const c=await caches.open(k),r=await c.match(new URL('index.html',location.href).href);
      found.push([k,(await c.keys()).length,!!r,r&&((await r.text()).includes('data-ui="new"'))]);
    }
    return {controller:navigator.serviceWorker.controller?.state,found};
  }));
  await new Promise(ok=>{server.close(ok);server.closeAllConnections();});
  await p.reload();await check('new');
  console.log('PASS complete update, user confirmation, local data and offline restart',engine);
 }finally{
  await b?.close();
  if(server.listening){server.close();server.closeAllConnections();}
 }
})().catch(e=>{console.error(e.stack?.slice(0,1080));process.exitCode=1;});
