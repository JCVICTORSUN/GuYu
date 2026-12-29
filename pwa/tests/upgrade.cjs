'use strict';
// Serve two real releases, then a locally generated candidate that never goes online.
const {launch,viewport,engine}=require('./browser.cjs');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),Zip=require('jszip'),meta=require('../release/checksums.json');
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const types={js:'text/javascript',svg:'image/svg+xml',webp:'image/webp',css:'text/css',json:'application/json',png:'image/png',wasm:'application/wasm',html:'text/html'};
(async()=>{
 const previous=await Zip.loadAsync(fs.readFileSync(process.env.GUYU_PREVIOUS_PWA||path.resolve(__dirname,'../release/GuYu-PWA-1.4.0.zip')));
 const old=new Map();
 for(const file of Object.keys(previous.files))old.set(file,await previous.file(file).async('nodebuffer'));
 const now=new Map(Object.keys(meta.files).map(f=>[f,fs.readFileSync(path.join(__dirname,'../dist',f))]));
 const next=new Map(now),html=next.get('index.html');
 next.set('index.html',Buffer.from(html.toString().replace('<body>','<body data-localtest="ok">')));
 next.set('sw.js',Buffer.from(next.get('sw.js').toString().replace(meta.version,meta.version+'-next')
    .replace(sha(html),sha(next.get('index.html'))).replace('"code":13','"code":14').replace('"version":"1.4.1"','"version":"1.4.2"')));
 let current=old;
 const server=http.createServer((req,res)=>{
   const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
   if(['api/guyu/v1/first-open','api/guyu/v1/metric'].includes(file)&&req.method==='POST'){req.resume();res.writeHead(200,{'Content-Type':'application/json'});res.end('{"ok":true}');return;}
   const data=current.get(file)||old.get(file);
   if(!data){res.writeHead(404);res.end();return;}
   res.writeHead(200,{'Content-Type':types[file.split('.').pop()],'Cache-Control':'no-store','Content-Length':data.length});
   res.end(data);
 });
 let b;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/';
  b=await launch();const ctx=await b.newContext(viewport(393,852)),p=await ctx.newPage();
  p.setDefaultTimeout(18000);
  const errors=[],writes=[];

  p.on('request',r=>{if(/^https?:/.test(r.url())&&((r.method()!=='GET'&&!r.url().startsWith(url+'api/guyu/v1/'))||!r.url().startsWith(url)))writes.push(r.url());});
  p.on('pageerror',e=>{
    // WebKit can terminate a legacy 1.4.0 beacon on navigation. This can
    // only apply to the old script, never the candidate or other exceptions.
    const oldScript=Object.keys(previous.files).find(k=>/^app-.*[.]js$/.test(k));
    if(engine==='webkit'&&oldScript&&!now.has(oldScript)&&e.stack?.includes(oldScript+':')&&e.stack.includes('endSession')&&e.message.includes('/api/guyu/v1/metric due to access control checks.')){
      console.log('Previous build discarded its legacy unload beacon');return;
    }
    errors.push(e.message);
  });
  const idle=()=>p.waitForFunction(()=>typeof S!=='undefined'&&S.ready&&!S.busy&&!S.locked&&!!navigator.serviceWorker.controller);
  const btn=(n,k)=>p.locator('button:not([inert] *)[data-act="'+n+'"]'+(k==null?'':'[data-key="'+k+'"]')).first();
  const click=async(n,k)=>{await btn(n,k).click();await idle();};
  const fill=(k,v)=>p.locator('[data-field="'+k+'"]:not([inert] *)').first().fill(v);
  const swWait=()=>p.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting);
  const currentData=()=>p.evaluate('JSON.stringify({ledger:S.db,nickname:S.nickname,layout:S.layout,rev:S.rev})');
  await p.goto(url);await idle();
  await click('ask-agree');await click('agree');await fill('nickname','跨版测试');await click('save-nickname');await click('tour-end');
  await click('layout');await click('add');await click('choose-series');await fill('ip-search','旧版档案');await click('new-ip');await click('save-ip');
  await fill('name','纪念徽章');await fill('price','897.65');await fill('role','夏日、晨星');
  const got=p.waitForEvent('filechooser');await btn('photo').click();await(await got).setFiles(path.join(__dirname,'../site/sample-1.webp'));
  await p.waitForFunction(()=>S.edit?.item?.pics?.length===1&&!S.busy);await click('save');await click('back');
  const before=await currentData();
  const checkData=async()=>{
    await idle();assert.equal(await currentData(),before);
    await p.waitForFunction(()=>document.querySelector('button.goods img')?.naturalWidth>0);
  };
  await checkData();console.log('PASS real previous PWA has saved profile, item, price, roles and photo');
  current=now;
  await click('tab','me');
  if(await btn('update-open').count()){
    await click('update-open');await swWait();
    await p.waitForSelector('.sheet-software-update button[data-act=update-go]');
    const load=p.waitForEvent('load');await btn('update-go').click();await load;
  }else{
    await click('pwa-info');await click('pwa-check');await swWait();
    await click('pwa-update');const load=p.waitForEvent('load');await btn('confirm').click();await load;
  }
  await checkData();assert(await p.evaluate('typeof Updates!=="undefined"'));
  console.log('PASS previous -> 1.4.1 kept exact ledger, nickname, layout, revision and readable photo',engine);
  await p.waitForTimeout(1900);
  await p.evaluate(()=>localStorage.setItem('guyu:update:1',JSON.stringify({checked:Date.now()-48*3600000,auto:true})));
  current=next;await p.evaluate('Updates.schedule()');await swWait();
  await p.waitForSelector('.sheet-software-update button[data-act=update-go]');
  assert.match(await p.locator('.sheet-software-update').innerText(),/1\.4\.2/);
  await click('close');
  const mark=await p.evaluate(()=>localStorage.getItem('guyu:update:1'));
  assert(JSON.parse(mark).defer>0);
  // Hold a previous client open while re-opening the app. The browser itself
  // otherwise may activate the new worker when all clients have closed.
  const spare=await ctx.newPage();await spare.goto(url);await spare.waitForFunction(()=>typeof S!=='undefined'&&S.ready);
  await p.bringToFront();await p.reload();await checkData();await p.waitForTimeout(2100);
  assert.equal(await p.evaluate('!!sheet()'),false);
  assert.equal(await p.evaluate(()=>localStorage.getItem('guyu:update:1')),mark);
  await p.evaluate(()=>{const k='guyu:update:1';localStorage.setItem(k,JSON.stringify({checked:Date.now()-55*3600000,defer:Date.now()-47*3600000}));});
  await p.evaluate('Updates.schedule()');await p.waitForTimeout(1650);
  assert.equal(await p.evaluate('!!sheet()'),false);
  console.log('PASS cancel persisted, no renewed automatic check at hour 47');
  await click('tab','me');await click('update-open');await p.waitForSelector('[data-act=update-go]');
  await click('update-auto');
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('guyu:update:1')).auto),false);
  await click('update-auto');const loaded=p.waitForEvent('load');await btn('update-go').click();await loaded;
  await checkData();assert.equal(await p.evaluate('document.body.dataset.localtest'),'ok');
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('PASS manual override during cooldown and updated worker applies, two clients, no external writes');
 }finally{if(b)await b.close();server.close();server.closeAllConnections();}
})().catch(e=>{console.error(e.stack?.slice(0,1150));process.exitCode=1;});
