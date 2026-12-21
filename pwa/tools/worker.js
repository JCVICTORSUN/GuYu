'use strict';
const here=self.registration.scope;
const name='guyu-static-',version=name+'__BUILD__';
const offline=__ASSETS__,resolve=f=>new URL(f,here).href;
const paths=new Map(Object.keys(offline).map(f=>[resolve(f),f]));
const digest=async r=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
async function checked(f){
  const req=await fetch(resolve(f),{cache:'no-store',credentials:'omit',redirect:'error'});
  if(!req.ok||await digest(req.clone())!==offline[f])throw Error('资源校验失败 '+f);
  return req;
}
const keys=Object.keys(offline);
async function complete(cache){
  if((await cache.keys()).length!==keys.length)return false;
  for(const file of keys){
    const response=await cache.match(resolve(file));
    if(!response?.ok||await digest(response)!==offline[file])return false;
  }
  return true;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  // The build hash isolates this candidate from the currently active cache.
  // Reusing a partially written cache after an interrupted install may lose
  // entries when WebKit replaces a previous cache record. Start a fresh one.
  if(await caches.has(version)&&!await complete(await caches.open(version))){
    await caches.delete(version);
  }
  const cache=await caches.open(version);
  if(!await complete(cache)){
    try{
      for(let i=0;i<keys.length;i+=4){
        const batch=keys.slice(i,i+4);
        const replies=await Promise.all(batch.map(checked));
        const written=await Promise.allSettled(batch.map((f,j)=>cache.put(resolve(f),replies[j])));
        const failed=written.find(r=>r.status==='rejected');
        if(failed)throw failed.reason;
      }
      if(!await complete(cache))throw Error('离线资源未完整写入');
    }catch(error){
      await caches.delete(version).catch(()=>{});
      throw error;
    }
  }
  if(!self.registration.active)await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  await self.clients.claim();
  const names=(await caches.keys()).filter(k=>k.startsWith(name)&&k!==version);
  // Keep the immediate predecessor for open tabs during a manual update.
  for(const key of names.slice(0,-1))await caches.delete(key);
})()));
self.addEventListener('message',e=>{
  if(e.data==='release-info'&&e.ports[0]&&e.source&&new URL(e.source.url).origin===location.origin){
    e.ports[0].postMessage({...__RELEASE__,script:keys.find(k=>/^app-/.test(k))});
  }
  if(e.data==='activate'&&e.source&&new URL(e.source.url).origin===location.origin)e.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(here))return;
  const url=new URL(req.url);url.hash='';url.search='';
  const key=url.href===here?'index.html':paths.get(url.href);
  if(!key)return;
  event.respondWith((async()=>{
    const c=await caches.open(version),cached=await c.match(resolve(key));
    if(cached)return cached;
    const response=await checked(key);
    await c.put(resolve(key),response.clone()).catch(()=>{});
    return response;
  })());
});
