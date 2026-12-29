'use strict';
const fs=require('node:fs'),path=require('node:path'),{webkit,chromium}=require('playwright');
const {strict:assert}=require('node:assert'),{local}=require('../tools/serve.cjs');
const engine=process.env.GUYU_ENGINE||'chromium';
const shots=process.env.GUYU_SHOTS;
const launch=()=>engine==='webkit'?webkit.launch({headless:true}):chromium.launch({headless:true,executablePath:process.env.CHROME});
const viewport=(width,height)=>({viewport:{width,height},isMobile:width<850,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',deviceScaleFactor:Number(process.env.GUYU_DPR)||1,acceptDownloads:true});
async function open(width=412,height=875){
 const service=await local(0,(req,res,f)=>{
   // WebKit may let keepalive requests bypass interception when closing a page.
   if(req.method!=='POST'||!['api/guyu/v1/metric','api/guyu/v1/first-open'].includes(f))return false;
   req.resume();res.writeHead(200,{'Content-Type':'application/json'});res.end('{"ok":true}');return true;
 });
 const url=service.url;
 let browser;
 try{browser=await launch();}catch(e){service.stop();throw e;}
 browser.on('disconnected',service.stop);
 const context=await browser.newContext(viewport(width,height)),p=await context.newPage(),errors=[],ops=[];
 let first=true,lastData,archive;
 const state={accepted:false,nickname:'',guided:false,data:{schema:1,items:[],series:[]},revision:'0',hidden:false,layout:'grid',prior:false,draft:null};
 p.setDefaultTimeout(13000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
 p.on('request',r=>{
   const u=new URL(r.url());
   const localMetric=u.origin===url&&u.pathname.startsWith('/api/guyu/v1/')&&r.method()==='POST';
   if(/^https?:/.test(r.url())&&(!r.url().startsWith(url)||(!['GET','POST'].includes(r.method())&&!localMetric)))errors.push('unexpected request: '+r.url());
 });
 await p.route('**/api/guyu/v1/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,state:'new',reply:''})}));
 await p.addInitScript(()=>{document.addEventListener('pointerdown',e=>window.testMouseID=e.pointerId,true);});
 const val=e=>p.evaluate(e);
 const idle=async()=>{await p.waitForFunction(()=>typeof S!=='undefined'&&S.ready&&!S.locked&&!S.busy,null,{polling:60});};
 const act=(name,k)=>p.locator('button:not([inert] *)[data-act="'+name+'"]'+(k===undefined?'':'[data-key="'+k+'"]')).first();
 const observe=async()=>{
   const r=await val('S.accepted&&!S.demo?({data:S.db,rev:S.rev,hidden:S.hidden,nickname:S.nickname,layout:S.layout}):null');
   if(r){
     if(lastData&&r.rev!==state.rev&&JSON.stringify(r.data)!==lastData)ops.push('save');
     lastData=JSON.stringify(r.data);Object.assign(state,r);
   }
 };
 const start=async()=>{
   const seed=(first&&state.accepted)||(!first&&lastData&&JSON.stringify(state.data)!==lastData);
   if(first){await p.goto(url);ops.push('access');}else await p.reload();
   await idle();
   if(seed){
     // Synthetic cases only, via the actual app's persistence bridge.
     await p.evaluate(async st=>{
       if(!S.accepted){await native('consent',{allow:true});await openCollection();}
       if(!S.nickname)await native('nickname',{value:st.nickname});
       await native('guided');
       await native('save',{data:st.data,revision:S.rev,clearDraft:true,clean:true});
     },state);
     await p.reload();await idle();
   }
   first=false;await observe();
 };
 const back=async()=>{await p.evaluate(()=>window.guyuBack());await idle();await observe();};
 const fill=async(k,v)=>p.locator(':is(textarea,input):not([inert] *)[data-field="'+k+'"]').first().fill(v);
 const click=async(name,k)=>{
   if(process.env.GUYU_TRACE)console.log(name,k,await val('[page()?.type,sheet()?.type,S.busy,S.locked,document.visibilityState]'));
   if(['photo','photo-files','restore'].includes(name)){
     const event=p.waitForEvent('filechooser');await act(name,k).click();
     const files= name==='restore' ? archive : ['sample-1.webp','sample-7.webp'].map(v=>path.resolve(__dirname,'../site',v));
     assert(files);await (await event).setFiles(files);
   }else await act(name,k).click();
   await idle();
   if(name==='confirm'&&await val('sheet()?.type==="pwa-save"')){
      const got=p.waitForEvent('download');await act('pwa-download').click();
      const download=await got;
      if(download.suggestedFilename().endsWith('.zip'))archive=await download.path();
      else state.csv=fs.readFileSync(await download.path(),'utf8');
      await idle();
   }
   await observe();
 };
 const eq=async(expr,expected)=>assert.deepEqual(await val(expr),expected,expr);
 const shot=async label=>{
   if(!shots)return;
   fs.mkdirSync(shots,{recursive:true});await p.waitForTimeout(310);
   await p.screenshot({path:path.join(shots,engine+'-'+label+'.png'),scale:'css',animations:'disabled'});
 };
 const fit=async label=>{
   await p.waitForTimeout(100);
   const leaks=await p.evaluate(()=>Array.from(document.querySelectorAll('main:not(.peer),.sheet,.sheet-body,.form-box,.primary,.sample-ribbon,.profile-person,.guide-body,.identity-panel,.topbar,.hero,.card,.form-row,.pwa-hint,.install-steps')).filter(x=>x.offsetWidth&&!x.closest('.retiring,.peer')&&((!x.classList.contains("hero")&&x.scrollWidth>x.clientWidth+3)||x.getBoundingClientRect().right>innerWidth+2||x.getBoundingClientRect().left< -2)).map(x=>[x.className,x.scrollWidth,x.clientWidth]));
   assert.deepEqual(leaks,[],label);
 };
 return {url,service,browser,context,p,ops,errors,state,idle,start,act,click,fill,val,eq,back,shot,fit,assert};
}
module.exports={open,launch,viewport,engine};
