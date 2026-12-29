'use strict';
// No user data is stored by the service worker. The ledger, undo snapshot
// and photo deltas succeed or fail as one IndexedDB transaction.
const GuStore=(()=>{
  const name='guyu-collection',enc=new TextEncoder(),photos=new Set(),urls=new Map();
  const fail=msg=>{throw Error(msg)};
  const empty=()=>({data:{schema:1,series:[],items:[]},nickname:'',guided:false,
    hidden:false,layout:'grid',lastBackup:'',previous:null,draft:null,revision:'initial'});
  let db=null,account=null,permission=false,version=0,pending=null,serial=Promise.resolve(),broadcast=null;
  let outdated=false;
  function release(el){
    el.onload=null;el.onerror=null;
    if(urls.has(el)){URL.revokeObjectURL(urls.get(el));urls.delete(el);}
  }
  function clear(){
    for(const el of urls.keys())release(el);
    photos.clear();urls.clear();account=null;pending=null;
  }
  // WebKit can stall a transaction that includes an encoded canvas Blob.
  // Store bytes separately, and read only the visible thumbnails or originals.
  async function image(key,full=false){
    if(!permission||!photos.has(key))return null;
    const name=full?'photos':'thumbs';
    const bytes=await transaction([name],false,(st,set)=>{
      const r=st(name).get(key);r.onsuccess=()=>set(r.result);
    });
    if(!bytes||!(bytes.size||bytes.byteLength))return full?null:image(key,true);
    // Some earlier WebKit builds stored the WebP original in place of a
    // JPEG thumbnail. Keep serving both formats from the local object stores.
    const webp=full||bytes.type==='image/webp'||(bytes instanceof ArrayBuffer&&GuArchive.webp(new Uint8Array(bytes)));
    return new Blob([bytes],{type:webp?'image/webp':'image/jpeg'});
  }
  const loading=new WeakSet();
  async function attach(el,original=false){
    const key=el.dataset.localPic;
    if(!key||!el.isConnected||urls.has(el)||loading.has(el))return;
    const full=original||el.dataset.original==='1';
    loading.add(el);
    const failed=()=>{
      if(!el.isConnected||el.dataset.localPic!==key)return;
      el.classList.add('broken');el.alt='图片暂不可用';
    };
    try{
      const b=await image(key,full);
      if(!b||!permission)throw Error();
      if(!el.isConnected||urls.has(el)||el.dataset.localPic!==key)return;
      const href=URL.createObjectURL(b);
      if(el.dataset.caption===undefined)el.dataset.caption=el.alt;
      // The intersection observer already made the visibility decision.
      // Avoid a second native lazy-load gate on iPhone.
      el.loading='eager';
      el.onload=()=>{if(urls.get(el)===href){el.classList.remove('broken');el.alt=el.dataset.caption;}};
      el.onerror=()=>{
        if(urls.get(el)!==href)return;
        release(el);
        if(!full)void attach(el,true);else failed();
      };
      urls.set(el,href);el.src=href;
    }catch{failed();}
    finally{loading.delete(el);}
  }
  const lazy=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting){lazy.unobserve(e.target);attach(e.target);}
  },{rootMargin:'400px 240px'}):null;
  function find(node){
    if(node.nodeType!==1)return [];
    return node.matches('img[data-local-pic]')?[node]:node.querySelectorAll('img[data-local-pic]');
  }
  new MutationObserver(changes=>{
    for(const c of changes){
      for(const node of c.removedNodes)for(const el of find(node))if(!el.isConnected){
        lazy?.unobserve(el);
        release(el);
      }
      for(const node of c.addedNodes)for(const el of find(node))if(el.isConnected){
        if(!lazy||el.loading==='eager')attach(el);else lazy.observe(el);
      }
    }
  }).observe(document.getElementById('app'),{childList:true,subtree:true});
  const stale='其他窗口已更新收藏。请先保留本页未保存的内容，再重新打开谷屿。';
  function conflict(){
    if(outdated)return;
    outdated=true;
    window.dispatchEvent(new Event('guyu-stale'));
  }
  const initial={allow:false,version:0};
  async function connect(){
    if(db)return;
    if(!window.isSecureContext||!window.crypto?.subtle)fail('请通过 HTTPS 打开谷屿。');
    if(!window.indexedDB||!window.structuredClone)fail('请更新系统浏览器，或换用 Safari、Chrome、Edge。');
    db=await new Promise((ok,no)=>{
      const req=indexedDB.open(name,1);
      req.onupgradeneeded=()=>{
        const d=req.result;
        d.createObjectStore('meta');d.createObjectStore('ledger');d.createObjectStore('photos');d.createObjectStore('thumbs');
      };
      req.onerror=()=>no(Error('无法开启本机存储。请检查浏览器设置或退出无痕浏览。'));
      req.onblocked=()=>no(Error('请关闭其他谷屿窗口后重试'));
      req.onsuccess=()=>ok(req.result);
    });
    db.onversionchange=()=>{db.close();db=null;conflict();};
    db.onclose=()=>{db=null;conflict();};
    if('BroadcastChannel' in window){
      try{
        broadcast=new BroadcastChannel('guyu-changes');
        broadcast.onmessage=e=>{if(e.data>version)conflict();};
      }catch{}
    }
  }
  function transaction(stores,write,perform){
    if(!db)fail('请重新打开谷屿');
    return new Promise((ok,no)=>{
      const tx=db.transaction(stores,write?'readwrite':'readonly');
      const store=s=>tx.objectStore(s);
      let result,message;
      tx.oncomplete=()=>ok(result);
      tx.onabort=()=>no(Error(message||(tx.error?.name==='QuotaExceededError'?'存储空间不足，原记录未改动。请先备份并释放设备空间。':'本机存储操作中断，原记录未改动，请重试')));
      const stop=m=>{message=m;tx.abort();};
      try{perform(store,r=>{result=r},stop);}catch(e){stop(e.message);}
    });
  }
  async function access(){
    await connect();
    const meta=await transaction(['meta'],false,(st,set)=>{
      const r=st('meta').get('local');r.onsuccess=()=>set(r.result||initial);
    });
    permission=meta.allow;version=meta.version;outdated=false;
    return {accepted:permission};
  }
  async function load(){
    let keys=[];
    const next=await transaction(['ledger','photos','meta'],false,(st,set,stop)=>{
      const m=st('meta').get('local');
      m.onsuccess=()=>{
        if(!m.result?.allow||m.result.version!==version)return stop(stale);
        const r=st('ledger').get('v1');
        r.onsuccess=()=>set(r.result||empty());
        const all=st('photos').getAllKeys();
        all.onsuccess=()=>{keys=all.result;};
      };
    });
    M.validate(next.data);
    clear();account=next;
    for(const key of keys)photos.add(key);
    return pack();
  }
  let shortcut=['new','waiting'].includes(new URL(location.href).searchParams.get('go'))?
    new URL(location.href).searchParams.get('go'):'';
  function pack(){
    const {previous,...active}=account;
    const missing=[...GuArchive.refs(account.data)].filter(k=>!photos.has(k)).length;
    const r=structuredClone({...active,shortcut,prior:!!previous,missing});
    shortcut='';return r;
  }
  async function put(changes,added=new Map(),clean=false,allow=permission,stats=false){
    if(outdated)fail(stale);
    const next=changes===null?account:{...account,...changes};
    const removed=[];
    if(clean){
      const live=GuArchive.refs(next.data);
      for(const k of next.draft?.item?.pics||[])live.add(k);
      if(next.previous)for(const k of GuArchive.refs(next.previous))live.add(k);
      for(const k of photos.keys())if(!live.has(k))removed.push(k);
    }
    const v=version+1;
    const binary=new Map();
    for(const [key,pair] of added){
      binary.set(key,[await pair.source.arrayBuffer(),await pair.miniature.arrayBuffer()]);
    }
    await transaction(['meta','photos','thumbs','ledger'],true,(st,set,stop)=>{
      const meta=st('meta'),req=meta.get('local');
      req.onsuccess=()=>{
        const saved=req.result||initial;
        if(saved.version!==version||saved.allow!==permission){conflict();return stop(stale);}
        try{
          const local={...saved,allow,version:v};
          if(!allow){delete local.pending;delete local.offer;}
          else if(changes===null){local.offer=!saved.finished;}
          if(changes?.guided){
            if(!account.guided&&!saved.finished&&saved.offer){
              local.pending=Telemetry.token();local.firstVersion=Telemetry.version;
            }
            local.finished=true;delete local.offer;
          }
          meta.put(local,'local');
          if(changes!==null)st('ledger').put(next,'v1');
          for(const [k,[full,mini]] of binary){st('photos').put(full,k);st('thumbs').put(mini,k);}
          for(const k of removed){st('photos').delete(k);st('thumbs').delete(k);}
        }catch{stop('未能写入本机存储，请检查可用空间');}
      };
    });
    account=next;permission=allow;version=v;
    try{broadcast?.postMessage(v);}catch{}
    for(const k of removed)photos.delete(k);
    for(const key of added.keys())photos.add(key);
    if(!allow)clear();
  }
  async function revision(data){
    const json=enc.encode(JSON.stringify(M.validate(data)));
    if(json.length>32*1024*1024)fail('账本内容超过当前格式上限，原记录已保留');
    return GuArchive.hash(json);
  }
  // Support receipts are outside the ledger and never included in backups.
  function support(a){
    return transaction(['meta'],true,(st,set,stop)=>{
      const meta=st('meta'),r=meta.get('local');
      r.onsuccess=()=>{
        const m=r.result;
        if(!m?.allow||m.version!==version||!account.guided)return stop(stale);
        if(['event','ack','cancel'].includes(a.op)){
          if(a.op==='cancel'){delete m.pending;delete m.offer;meta.put(m,'local');}
          if(a.op==='ack'&&m.pending&&m.pending===a.id){delete m.pending;m.sent=true;meta.put(m,'local');}
          return set({pending:m.pending||'',version:m.firstVersion||'',sent:!!m.sent});
        }
        const q=meta.get('feedback');
        q.onsuccess=()=>{
          const items=q.result||[];
          if(a.op==='list')return set({items});
          if(a.op==='save'){
            const i=items.findIndex(x=>x.receipt===a.ticket.receipt);
            if(i!==-1)items[i]=a.ticket;
            else if(items.length>=30)return stop('本机已保留 30 条反馈，请先清理旧记录');
            else items.unshift(a.ticket);
            meta.put(items,'feedback');
          }else if(a.op==='remove')meta.put(items.filter(x=>x.receipt!==a.receipt),'feedback');
          else return stop('无法识别的操作');
          set({});
        };
      };
    });
  }
  async function command(op,a,picker){
    if(op==='access')return access();
    if(op==='consent'){
      await put(null,new Map(),false,a.allow===true,a.stats===true);
      return {accepted:permission};
    }
    if(!permission)fail('请先阅读并同意隐私说明');
    if(op==='load')return load();
    if(!account)fail('请重新打开收藏');
    switch(op){
      case 'supportLocal':return support(a);
      case 'ready':return {};
      case 'nickname':await put({nickname:M.nickname(a.value)});return {};
      case 'guided':if(!account.nickname)fail('请先填写用户名');await put({guided:true});return {};
      case 'prefs':await put({hidden:!!a.hidden,layout:a.layout==='list'?'list':'grid'});return {};
      case 'draft':
        if(a.draft&&a.draft.revision!==account.revision)fail(stale);
        await put({draft:a.draft},new Map(),!a.draft);return {};
      case 'photo':{
        if(a.draft.revision!==account.revision)fail(stale);
        await put({draft:a.draft});
        const files=await picker;
        if(!files.length)return null;
        const {pics,skipped,images}=await GuPhotos.collect(files,a.limit);
        const draft=structuredClone(account.draft);
        draft.dirty=true;
        draft.item.pics=[...new Set([...draft.item.pics,...pics])].slice(0,20);
        await put({draft},images);
        return {pics,skipped};
      }
      case 'save':{
        if(a.revision!==account.revision)fail(stale);
        const rev=await revision(a.data);
        for(const k of GuArchive.refs(a.data))if(!photos.has(k))fail('图片不完整，未覆盖原记录');
        await put({revision:rev,data:a.data,draft:a.clearDraft?null:account.draft},new Map(),a.clean);
        return {revision:rev};
      }
      case 'csv':case 'export':{
        const backup=op==='export';
        const body=backup?await GuArchive.make(account.data,k=>image(k,true)):
          new Blob([a.text],{type:'text/csv;charset=utf-8'});
        const prefix=backup?'谷屿备份':a.resale?'谷屿出谷明细':'谷屿明细';
        const file=new File([body],prefix+'-'+M.today()+(backup?'.zip':'.csv'),{type:body.type});
        return {file,backup};
      }
      case 'exported':{
        const lastBackup=M.today();await put({lastBackup});return {lastBackup};
      }
      case 'inspect':{
        pending=null;
        const [f]=await picker;if(!f)return null;
        const read=await GuArchive.inspect(f,b=>GuPhotos.read(b,true),(done,total)=>{
          const label=document.querySelector('#loading .busy-screen b');
          if(label)label.textContent='正在校验图片 '+done+' / '+total;
        });
        pending={...read,version};return {data:structuredClone(read.data)};
      }
      case 'cancelInspect':pending=null;return {};
      case 'restore':{
        if(!pending||pending.version!==version)fail('数据已变化，请重新选择备份');
        const {data,images}=pending;
        await put({data,revision:await revision(data),previous:account.data,draft:null},images,true);
        pending=null;return pack();
      }
      case 'undoRestore':{
        const data=account.previous;if(!data)fail('没有恢复前的副本');
        await put({data,revision:await revision(data),previous:null,draft:null},new Map(),true);
        return pack();
      }
      case 'dropPrevious':await put({previous:null},new Map(),true);return {};
      default:fail('暂不支持此操作');
    }
  }
  function request(n,op,json){
    const a=JSON.parse(json);
    let picker;
    if(permission&&account&&!outdated){
      if(op==='photo')picker=GuPhotos.select(a.files?'.jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.avif,.bmp':'image/*',a.limit>1);
      if(op==='inspect')picker=GuPhotos.select('.zip,application/zip,application/x-zip-compressed',false);
    }
    if(outdated&&!['access','csv','export','cancelInspect'].includes(op)){
      window.guyuReply(n,stale,null);return;
    }
    const job=serial.then(()=>command(op,a,picker));
    serial=job.then(result=>window.guyuReply(n,null,result),e=>window.guyuReply(n,e?.message||'本地操作失败',null));
  }
  async function recheck(){
    if(!db||outdated||!account)return;
    try{
      const v=await transaction(['meta'],false,(st,set)=>{
        const r=st('meta').get('local');r.onsuccess=()=>set(r.result?.version||0);
      });
      if(v>version){conflict();return;}
      // iOS may have evicted blob URLs while a page was suspended.
      for(const el of document.querySelectorAll('img[data-local-pic]')){
        if(el.classList.contains('broken')||(urls.has(el)&&el.complete&&!el.naturalWidth)){
          release(el);void attach(el);
        }
      }
    }catch{}
  }
  window.addEventListener('pageshow',e=>{if(e.persisted)recheck();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)recheck();});
  return Object.freeze({request,image,stale:()=>outdated});
})();
Object.defineProperty(window,'GuziNative',{value:GuStore});
