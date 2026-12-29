'use strict';
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const {strict:assert}=require('node:assert');
const src=path.resolve(__dirname,'../src/main/assets');
const url='https://appassets.androidplatform.net';
const shotRoot=process.env.GUYU_SHOTS;
const blank=JSON.parse(fs.readFileSync(path.join(src,'seed/ledger.json'),'utf8'));
assert.deepEqual(blank,{schema:1,items:[],series:[]});
async function open(width=412,height=875){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
   args:['--disable-background-networking','--disable-sync','--disable-component-update','--no-first-run','--disable-default-apps','--disable-extensions','--no-default-browser-check']});
 const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',deviceScaleFactor:2,serviceWorkers:'block'});
 const p=await context.newPage();const errors=[],ops=[];
 const state={accepted:false,nickname:'',guided:false,data:blank,revision:'0',hidden:false,layout:'grid',prior:false,draft:null};
 let archived=null,previous=null;
 p.setDefaultTimeout(5500);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
 await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==url){errors.push('external request');return route.abort();}
   let f=u.pathname.slice(1);
   if(/^[pt]\/[0-9a-f]{64}\.webp$/.test(f))f='ui/sample-'+(f[2]==='1'?'6':f[2]==='2'?'7':'3')+'.webp';
   if(!/^ui\/[a-z0-9_-]+\.(html|js|txt|css|svg|webp)$/.test(f))return route.abort();
   return route.fulfill({path:path.join(src,f),headers:{'Cache-Control':'no-store'}});
 });
 await p.exposeFunction('__invoke',async(op,json)=>{
   const a=JSON.parse(json);
   ops.push(op);
   if(op==='access')return {accepted:state.accepted};
   if(op==='consent'){state.accepted=a.allow;state.stats=!!a.allow&&!!a.stats&&!state.guided;if(!a.allow)state.pending='';return {accepted:state.accepted};}
   if(!state.accepted)throw Error('ledger access before consent');
   if(op==='timingStatus'||op==='timingSet'){
     state.clock??={enabled:true,running:true,pending:0,elapsedMs:29123,lastMs:-1,sentAt:0,sentMs:-1};
     if(op==='timingSet'){
       assert.deepEqual(Object.keys(a),['enabled']);
       state.clock={enabled:a.enabled,running:a.enabled,pending:0,elapsedMs:0,lastMs:-1,sentAt:0,sentMs:-1};
     }else assert(Object.keys(a).every(k=>k==='retry'));
     return structuredClone(state.clock);
   }
   if(op==='supportLocal'){
     state.items??=[];
     if(a.op==='event')return {pending:state.pending||'',sent:!!state.sent,version:'1.4.1'};
     if(a.op==='ack'&&a.id===state.pending){state.pending='';state.sent=true;}
     if(a.op==='cancel')state.pending='';
     if(a.op==='list')return {items:structuredClone(state.items)};
     if(a.op==='save')state.items=[a.ticket,...state.items.filter(t=>t.receipt!==a.ticket.receipt)];
     if(a.op==='remove')state.items=state.items.filter(t=>t.receipt!==a.receipt);
     return {};
   }
   if(op==='supportNetwork'){
     if(!state.network)throw Error('network not enabled');
     return state.network(a);
   }
   switch(op){
    case 'updateState':case 'updateCheck':return {phase:'current',auto:true,checked:Date.now(),defer:0};
    case 'updatePrefs':return a;
    case 'load':return structuredClone({...state,network:undefined});
    case 'ready':break;
    case 'nickname':state.nickname=a.value;break;
    case 'guided':if(!state.guided&&state.stats)state.pending='a'.repeat(64);state.guided=true;break;
    case 'save':
     assert.equal(a.revision,state.revision);
     state.data=a.data;state.revision=String(+state.revision+1);if(a.clearDraft)state.draft=null;return {revision:state.revision};
    case 'draft':state.draft=a.draft;break;
    case 'prefs':Object.assign(state,a);break;
    case 'photo':return {pics:['a'.repeat(64),'b'.repeat(64)],skipped:0};
    case 'csv':state.csv=a.text;break;
    case 'export':archived=structuredClone(state.data);return {lastBackup:'2026-12-19'};
    case 'inspect':return {data:structuredClone(archived)};
    case 'restore':previous=state.data;state.data=archived;state.prior=true;state.draft=null;return state;
    case 'undoRestore':state.data=previous;state.prior=false;return state;
    case 'dropPrevious':state.prior=false;break;
    default:throw Error('Unexpected op '+op);
   }
   return {};
 });
 await p.addInitScript(()=>window.GuziNative={request:(id,op,json)=>window.__invoke(op,json).then(
   r=>window.guyuReply(id,null,r),e=>window.guyuReply(id,e.message))});
 const idle=async()=>{await p.waitForFunction(()=>typeof S!=='undefined'&&S.ready&&!S.locked&&!S.busy);};
 const start=async()=>{await p.goto(url+'/ui/index.html');await idle();};
 const act=(name,k)=>p.locator('button:not([inert] *)[data-act="'+name+'"]'+(k===undefined?'':'[data-key="'+k+'"]')).first();
 const click=async(name,k)=>{await act(name,k).click();await idle();};
 const fill=async(k,v)=>p.locator(':is(textarea,input):not([inert] *)[data-field="'+k+'"]').first().fill(v);
 const val=expr=>p.evaluate(expr);
 const eq=async(expr,expected)=>assert.deepEqual(await val(expr),expected,expr);
 const back=async()=>{await p.evaluate(()=>window.guyuBack());await idle();};
 const shot=async label=>{
   if(!shotRoot)return;
   await p.waitForTimeout(310);
   await p.screenshot({path:path.join(shotRoot,'pub-'+label+'.png'),scale:'css',animations:'disabled'});
 };
 const fit=async label=>{
   await p.waitForTimeout(100);
   const leaks=await p.evaluate(()=>Array.from(document.querySelectorAll('main,.sheet,.sheet-body,.form-box,.primary,.sample-ribbon,.profile-person,.guide-body,.identity-panel,.topbar,.hero,.card,.form-row')).filter(x=>x.offsetWidth&&((!x.classList.contains("hero")&&x.scrollWidth>x.clientWidth+3)||x.getBoundingClientRect().right>innerWidth+2||x.getBoundingClientRect().left< -2)).map(x=>[x.className,x.scrollWidth,x.clientWidth]));
   assert.deepEqual(leaks,[],label);
 };
 return {browser,context,p,ops,errors,state,idle,start,act,click,fill,val,eq,back,shot,fit,assert};
}
module.exports={open};
