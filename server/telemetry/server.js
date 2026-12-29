import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
const dataDir=process.env.GUYU_DATA_DIR||path.join(root,'data');
const adminToken=String(process.env.GUYU_ADMIN_TOKEN||'');
const port=Number(process.env.PORT||8787);
fs.mkdirSync(dataDir,{recursive:true});
const files={events:path.join(dataDir,'events.jsonl'),feedback:path.join(dataDir,'feedback.jsonl'),deletions:path.join(dataDir,'deletions.jsonl')};
const common={'cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(res,status,body)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8',...common});res.end(JSON.stringify(body));};
const readBody=req=>new Promise((resolve,reject)=>{let s='',n=0,done=false;req.on('data',c=>{if(done)return;n+=c.length;if(n>20000){done=true;reject(Error('too large'));req.destroy();}else s+=c});req.on('end',()=>{if(done)return;try{resolve(s?JSON.parse(s):{})}catch{reject(Error('bad json'))}});req.on('error',reject)});
const read=file=>fs.existsSync(file)?fs.readFileSync(file,'utf8').split(/\r?\n/).filter(Boolean).flatMap(s=>{try{return [JSON.parse(s)]}catch{return []}}):[];
const append=(file,item)=>fs.appendFileSync(file,JSON.stringify(item)+'\n','utf8');
const hash=x=>crypto.createHash('sha256').update(String(x)).digest('hex');
const validId=x=>/^[a-f0-9]{64}$/.test(String(x||''));
const validVersion=x=>/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(String(x||''));
const validPlatform=x=>/^(android|pwa)$/.test(String(x||''));
const validMetric=x=>/^(session_start|session_end)$/.test(String(x||''));
const validCategory=x=>/^(idea|bug|like|other)$/.test(String(x||''));
const same=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y)};
const authorized=req=>adminToken.length>=32&&same(req.headers.authorization||'',`Bearer ${adminToken}`);
const admin=(req,res)=>{if(!authorized(req)){json(res,401,{ok:false,message:'需要管理员授权'});return false}return true};
const originOk=req=>{const o=String(req.headers.origin||'');return !o||o==='https://guyu.jcvictor.com'||o==='http://localhost'||o==='http://127.0.0.1'};
const ok=(res,extra={})=>json(res,200,{ok:true,...extra});
// Fresh, random session IDs are scoped to one foreground interval. A retry
// after the server accepted a POST but the phone missed the reply is harmless.
const sessionKey=e=>[e.platform,e.personal?'personal':'normal',e.id].join(':');
const eventKey=e=>sessionKey(e)+':'+e.kind;
const sessionsSeen=new Set(read(files.events).filter(e=>e&&validMetric(e.kind)&&validId(e.id)).map(eventKey));
function recordMetric(x){
 const personal=x.platform==='android_personal';
 if(typeof x.id!=='string'||!validId(x.id)||typeof x.version!=='string'||!validVersion(x.version)
   ||typeof x.platform!=='string'||(!personal&&!validPlatform(x.platform))||typeof x.kind!=='string'||!validMetric(x.kind))throw Error('bad metric');
 const precise=Object.hasOwn(x,'durationMs');
 const raw=precise?x.durationMs:(x.duration===undefined&&x.kind==='session_start'?0:x.duration);
 if(typeof raw!=='number'||!Number.isFinite(raw)||raw<0)throw Error('bad duration');
 const ms=precise?raw:Math.round(raw*1000);
 // Sanity bound only. A foreground interval cannot predate the Unix epoch.
 if(!Number.isSafeInteger(ms)||ms>Date.now()||x.kind==='session_start'&&ms!==0)throw Error('bad duration');
 const e={kind:x.kind,id:hash(x.id),version:x.version,platform:personal?'android':x.platform,
   ...(personal?{personal:true}:{}),duration:ms/1000,at:new Date().toISOString()};
 // Preserve which observations came from the older 30-second clients.
 if(precise||!['1.3.1','1.4.0'].includes(e.version)||ms%30000!==0)e.durationMs=ms;
 const key=eventKey(e);
 if(sessionsSeen.has(key))return true;
 append(files.events,e);sessionsSeen.add(key);return false;
}
// Legacy receipt-time estimates are displayed separately. Never silently
// change a recorded duration or replace a missing end with the current time.
function aggregate(events,feedbacks){
 const empty=()=>({downloads:0,firstOpens:0,sessionsStarted:0,sessionsEnded:0,
  totalSessionMs:0,totalSessionSeconds:0,avgSessionSeconds:0,events:0,lastEventAt:null,lastSessionAt:null,seen:new Set(),
  legacyEnds:0,legacyReportedMs:0,legacyPaired:0,legacyMatchedMs:0,legacyEstimatedMs:0});
 const total=empty(),platformStats={android:empty(),pwa:empty()},personalStats=empty();
 const starts=new Map(),counted=new Set();
 for(const e of events)if(e?.kind==='session_start'&&validId(e.id)&&!starts.has(sessionKey(e)))starts.set(sessionKey(e),Date.parse(e.at));
 const byVersion=Object.create(null),byPlatform=Object.create(null);
 const add=(s,e)=>{
  s.events++;
  const at=typeof e.at==='string'&&Number.isFinite(Date.parse(e.at))?e.at:null;
  if(at&&(!s.lastEventAt||at>s.lastEventAt))s.lastEventAt=at;
  if(e.kind==='download')s.downloads++;
  if(e.kind==='first_open'&&e.id)s.seen.add(e.id);
  if(e.kind==='session_start')s.sessionsStarted++;
  if((e.kind==='session_start'||e.kind==='session_end')&&at&&(!s.lastSessionAt||at>s.lastSessionAt))s.lastSessionAt=at;
  if(e.kind==='session_end'){
   const ms=e.durationMs??Math.round(Number(e.duration)*1000);
   if(Number.isSafeInteger(ms)&&ms>=0&&ms<=Date.now()){
    s.sessionsEnded++;
    s.totalSessionMs+=ms;
    if(e.durationMs===undefined&&ms%30000===0){
     s.legacyEnds++;s.legacyReportedMs+=ms;
     const interval=Date.parse(e.at)-starts.get(sessionKey(e));
     // Only estimate within the original bucket. Reject network gaps,
     // unmatched, reversed or capped observations instead of inventing time.
     if(ms<3600000&&interval>=ms&&interval<ms+30000){
      s.legacyPaired++;s.legacyMatchedMs+=ms;s.legacyEstimatedMs+=interval;
     }
    }
   }
  }
 };
 for(const e of events){
  if(!e||typeof e!=='object'||!['download','first_open','session_start','session_end'].includes(e.kind))continue;
  if(validMetric(e.kind)&&validId(e.id)){
   const key=eventKey(e);if(counted.has(key))continue;counted.add(key);
  }
  add(total,e);
  if(Object.hasOwn(platformStats,e.platform))add(platformStats[e.platform],e);
  if(e.personal===true&&e.platform==='android')add(personalStats,e);
  const version=validVersion(e.version)?e.version:'other',platform=validPlatform(e.platform)?e.platform:'other';
  byVersion[version]=(byVersion[version]||0)+1;
  byPlatform[platform]=(byPlatform[platform]||0)+1;
 }
 for(const s of [total,...Object.values(platformStats),personalStats]){
  s.firstOpens=s.seen.size;delete s.seen;
  s.totalSessionSeconds=s.totalSessionMs/1000;
  s.avgSessionSeconds=s.sessionsEnded?Math.round(s.totalSessionMs/s.sessionsEnded)/1000:0;
 }
 return {...total,feedbacks,byVersion,byPlatform,platformStats,personalStats};
}
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url||'/',`http://${req.headers.host||'localhost'}`);
 if(req.method==='OPTIONS'){res.writeHead(204,{...common,'access-control-allow-origin':'https://guyu.jcvictor.com','access-control-allow-methods':'POST,GET,OPTIONS','access-control-allow-headers':'content-type,authorization'});return res.end()}
 if(!originOk(req))return json(res,403,{ok:false});
 try{
  if(req.method==='POST'&&u.pathname==='/api/guyu/v1/first-open'){
   const x=await readBody(req);if(!validId(x.id)||!validVersion(x.version)||!validPlatform(x.platform))throw Error('bad event');
   const e={kind:'first_open',id:hash(x.id),version:String(x.version),platform:String(x.platform),at:new Date().toISOString()};
   const prior=read(files.events).some(i=>i.kind===e.kind&&i.id===e.id);if(!prior)append(files.events,e);return ok(res,{deduped:prior});
  }
  if(req.method==='POST'&&u.pathname==='/api/guyu/v1/download'){
   const x=await readBody(req);if(!validVersion(x.version)||!validPlatform(x.platform))throw Error('bad download');
   append(files.events,{kind:'download',version:String(x.version),platform:String(x.platform),at:new Date().toISOString()});return ok(res);
  }
  if(req.method==='POST'&&u.pathname==='/api/guyu/v1/metric'){
   const deduped=recordMetric(await readBody(req));return ok(res,{deduped});
  }
  if(req.method==='POST'&&u.pathname==='/api/guyu/v1/feedback'){
   const x=await readBody(req),receipt=String(x.receipt||''),text=String(x.text||'').trim();
   if(!validId(receipt)||!validVersion(x.version)||!validPlatform(x.platform)||!validCategory(x.category)||!text||text.length>1200)throw Error('bad feedback');
   const id=hash(receipt),old=read(files.feedback).find(i=>i.id===id);if(old)return ok(res,{state:old.state,reply:old.reply||''});
   const item={id,category:x.category,text,version:String(x.version),platform:String(x.platform),submittedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),state:'new',reply:''};append(files.feedback,item);return ok(res,{state:item.state,reply:''});
  }
  if(req.method==='POST'&&u.pathname==='/api/guyu/v1/status'){
   const x=await readBody(req);if(!validId(x.receipt))throw Error('bad receipt');const item=read(files.feedback).find(i=>i.id===hash(x.receipt));return item?ok(res,{state:item.state,reply:item.reply||''}):ok(res,{state:'expired',reply:''});
  }
  if(req.method==='POST'&&u.pathname==='/api/guyu/v1/erase'){
   const x=await readBody(req);if(!validId(x.receipt))throw Error('bad receipt');const id=hash(x.receipt);append(files.deletions,{id,at:new Date().toISOString()});return ok(res,{removed:read(files.feedback).some(i=>i.id===id)});
  }
  if((req.method==='GET'||req.method==='HEAD')&&(u.pathname==='/admin/'||u.pathname==='/admin/index.html')){
   const page=fs.readFileSync(path.join(root,'admin/index.html'));
   const js=page.toString('utf8').match(/<script>([\s\S]*?)<\/script>/)?.[1]||'';
   const digest=crypto.createHash('sha256').update(js.replace(/\r\n?/g,'\n')).digest('base64');
   res.writeHead(200,{'content-type':'text/html; charset=utf-8',...common,
    'referrer-policy':'no-referrer','x-frame-options':'DENY',
    'content-security-policy':`default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`});
   return res.end(page)
  }
  if(u.pathname==='/admin/api/summary'){
   if(!admin(req,res))return;
   return ok(res,aggregate(read(files.events),read(files.feedback).length));
  }
  if(u.pathname==='/admin/api/feedback'&&req.method==='GET'){if(!admin(req,res))return;return ok(res,{items:read(files.feedback).slice(-200).reverse()})}
  if(u.pathname==='/admin/api/feedback/reply'&&req.method==='POST'){if(!admin(req,res))return;const x=await readBody(req);if(!validId(x.id)||String(x.reply||'').length>4000||!['new','working','done','expired'].includes(x.state))throw Error('bad reply');const a=read(files.feedback),i=a.findIndex(v=>v.id===x.id);if(i<0)return json(res,404,{ok:false});a[i]={...a[i],state:x.state,reply:String(x.reply||''),updatedAt:new Date().toISOString()};fs.writeFileSync(files.feedback,a.map(v=>JSON.stringify(v)).join('\n')+'\n','utf8');return ok(res)}
  return json(res,404,{ok:false});
 }catch{return json(res,400,{ok:false,message:'请求未完成'})}
});
server.listen(port,'127.0.0.1',()=>console.log('GuYu telemetry listening on 127.0.0.1:'+port));
