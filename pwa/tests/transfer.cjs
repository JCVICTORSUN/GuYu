'use strict';
// Uses synthetic fixtures written by offline.cjs, never a personal ledger.
const {open,engine}=require('./browser.cjs');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),JSZip=require('jszip');
const crypto=require('node:crypto');
const dir=process.env.GUYU_TMP||os.tmpdir();
const from=engine==='webkit'?'chromium':'webkit';
const source=path.join(dir,'roundtrip-'+from+'.zip');
const android=path.join(dir,'java-android-'+from+'.zip');
const sum=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 const {browser,p,errors,start,click,act,state,idle,val,eq,assert,shot}=await open(393,852);
 try{
  const fixture=await JSZip.loadAsync(fs.readFileSync(source),{checkCRC32:true});
  const originals=new Map();
  for(const [name,f] of Object.entries(fixture.files))originals.set(name,await f.async('nodebuffer'));
  assert.equal(sum(originals.get('ledger.json')),originals.get('ledger.sha256').toString());
  const initial=JSON.parse(originals.get('ledger.json').toString());
  assert.equal(initial.items[0].qty,15);assert.equal(initial.items[0].pics.length,2);
  const files=[source];
  if(fs.existsSync(android)){
    const z=await JSZip.loadAsync(fs.readFileSync(android),{checkCRC32:true});
    assert.deepEqual(Object.keys(z.files),Array.from(originals.keys()));
    for(const [k,b] of originals)assert.deepEqual(await z.file(k).async('nodebuffer'),b);
    files.push(android);
  }else if(process.env.GUYU_JAVA_TEST==='1')throw Error('Run Transfer.java first');
  Object.assign(state,{accepted:true,nickname:'新设备',guided:true});
  await start();
  for(const [i,file] of files.entries()){
    await click('tab','me');
    const select=p.waitForEvent('filechooser');await act('restore').click();
    await(await select).setFiles(file);await idle();
    assert.equal(await val('S.active.length'),0);
    await shot(i?'android-review':'transfer-review');
    await click('confirm');await idle();
    await p.reload();await idle();
    await eq('S.nickname','新设备');await eq('S.missing',0);await eq('S.db',initial);
    await eq('M.unitCost(S.active[0])',2000);
    await p.waitForFunction(()=>document.querySelector('.goods img')?.naturalWidth>0);
    await click('thing');await p.waitForFunction(()=>document.querySelector('.photo-rail img')?.naturalWidth>0);
    const hashes=await p.evaluate(async()=>{
       const out=[];
       for(const k of S.active[0].pics){
         const b=await GuStore.image(k,true);
         out.push(Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join(''));
       }
       return out;
    });
    assert.deepEqual(hashes,initial.items[0].pics);
    await p.reload();await idle();
    await click('tab','me');await click('previous');await click('undo-restore');await click('confirm');
    await eq('[S.active.length,S.db.series.length,S.nickname]',[0,0,'新设备']);
    console.log('PASS',from,'->',i?'Java streaming ZIP ->':'ZIP ->',engine,'2 WebP original hashes, ledger, nickname isolation and undo');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack?.slice(0,1060));process.exitCode=1;});
