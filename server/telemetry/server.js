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
   const x=await readBody(req),duration=Number(x.duration||0);
   if(!validId(x.id)||!validVersion(x.version)||!validPlatform(x.platform)||!validMetric(x.kind)||!Number.isInteger(duration)||duration<0||duration>3600)throw Error('bad metric');
   append(files.events,{kind:String(x.kind),id:hash(x.id),version:String(x.version),platform:String(x.platform),duration:Math.floor(duration/30)*30,at:new Date().toISOString()});return ok(res);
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
  if(u.pathname==='/admin/'||u.pathname==='/admin/index.html'){if(!admin(req,res))return;res.writeHead(200,{'content-type':'text/html; charset=utf-8',...common});return res.end(fs.readFileSync(path.join(root,'admin/index.html')))}
  if(u.pathname==='/admin/api/summary'){if(!admin(req,res))return;const e=read(files.events),f=read(files.feedback);const sessions=e.filter(x=>x.kind==='session_end');const durations=sessions.map(x=>Number(x.duration)||0);const out={downloads:e.filter(x=>x.kind==='download').length,firstOpens:new Set(e.filter(x=>x.kind==='first_open').map(x=>x.id)).size,sessionsStarted:e.filter(x=>x.kind==='session_start').length,sessionsEnded:sessions.length,avgSessionSeconds:durations.length?Math.round(durations.reduce((a,b)=>a+b,0)/durations.length):0,feedbacks:f.length,byVersion:{},byPlatform:{}};for(const x of e){out.byVersion[x.version]=(out.byVersion[x.version]||0)+1;out.byPlatform[x.platform]=(out.byPlatform[x.platform]||0)+1}return ok(res,out)}
  if(u.pathname==='/admin/api/feedback'&&req.method==='GET'){if(!admin(req,res))return;return ok(res,{items:read(files.feedback).slice(-200).reverse()})}
  if(u.pathname==='/admin/api/feedback/reply'&&req.method==='POST'){if(!admin(req,res))return;const x=await readBody(req);if(!validId(x.id)||String(x.reply||'').length>4000||!['new','working','done','expired'].includes(x.state))throw Error('bad reply');const a=read(files.feedback),i=a.findIndex(v=>v.id===x.id);if(i<0)return json(res,404,{ok:false});a[i]={...a[i],state:x.state,reply:String(x.reply||''),updatedAt:new Date().toISOString()};fs.writeFileSync(files.feedback,a.map(v=>JSON.stringify(v)).join('\n')+'\n','utf8');return ok(res)}
  return json(res,404,{ok:false});
 }catch{return json(res,400,{ok:false,message:'请求未完成'})}
});
server.listen(port,'127.0.0.1',()=>console.log('GuYu telemetry listening on 127.0.0.1:'+port));
