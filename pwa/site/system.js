'use strict';
const GuShell=(()=>{
  let installEvent=null,reg,ready=false,updating=false,persisted=null,usage='',broken=false;
  const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const android=/Android/i.test(navigator.userAgent);
  const embedded=/MicroMessenger|QQ\/|Weibo|FBAV/i.test(navigator.userAgent);
  const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  const size=x=>x<1024?x+' B':x<1048576?(x/1024).toFixed(1)+' KiB':x<1073741824?(x/1048576).toFixed(1)+' MiB':(x/1073741824).toFixed(2)+' GiB';
  const hasUpdate=()=>!!(reg?.waiting&&reg.active?.state==='activated'&&navigator.serviceWorker?.controller);
  const status=()=>hasUpdate()?'新版本已就绪':ready?'已可离线打开':broken?'需联网重试':'正在准备离线资源';
  function badge(){
    return btn('pwa-info',ic(standalone()?'CloudOff':'Smartphone',15)+'<span data-offline>'+status()+'</span>','local-badge');
  }
  function welcome(){
    if(standalone())return '';
    return btn('pwa-install',ic('Smartphone',20)+'<span><b>添加到主屏幕</b><small>先添加，再从图标打开记账</small></span>'+ic('ChevronRight',17),'pwa-hint');
  }
  function settingsRow(){
    return rowLink('Smartphone',standalone()?'离线与存储':'安装与离线使用','pwa-info',status(),'','teal');
  }
  function steps(os){
    const details={
      apple:['用 Safari 打开谷屿','点「分享」，找到「添加到主屏幕」','如有「作为网页 App 打开」，请保持开启，然后点「添加」'],
      android:['用 Chrome 或系统浏览器打开','点右上角「⋮」，选择「安装应用」或「添加到主屏幕」','确认添加后，从桌面的谷屿图标打开'],
      desktop:['用 Chrome 或 Edge 打开谷屿','点击地址栏右边的安装图标，或在浏览器菜单中选择安装','如果看不到安装选项，仍可在浏览器中正常使用']
    };
    const tabs=[['apple','iPhone'],['android','安卓'],['desktop','电脑']];
    return `<div class="platforms">${tabs.map(([id,v])=>btn('pwa-os',v,os===id?'selected':'',id,'','aria-pressed="'+(os===id)+'"')).join('')}</div>
      <ol class="install-steps">${details[os].map((s,i)=>'<li><i>'+(i+1)+'</i><span>'+h(s)+'</span></li>').join('')}</ol>`;
  }
  function content(s){
    if(s.type==='pwa-save'){
      const share=!!navigator.canShare?.({files:[s.file]});
      const apple=ios&&share;
      return [s.backup?'保存完整备份':'保存表格明细',`<div class="file-card">${ic(s.backup?'FileArchive':'FileSpreadsheet',27)}<span><b>${h(s.file.name)}</b><small>${size(s.file.size)} · 未加密</small></span></div>
        <p class="pwa-note">${apple?'在系统菜单中选择「存储到文件」，再选好保存位置。':'请在浏览器下载列表或「文件」中确认文件已保存。'}${s.backup?'建议另存一份到其他设备。':'CSV 不含照片，不能用于恢复。'}</p>
        ${apple?btn('pwa-share',ic('Share2',18)+'存储到文件或分享','primary wide'):''}
        ${btn('pwa-download',ic('Download',18)+'下载'+(s.backup?' ZIP 备份':' CSV 表格'),apple?'outline wide pwa-alt':'primary wide')}
        ${!apple&&share?btn('pwa-share','用系统分享…','link-btn wide'):''}`];
    }
    if(s.type==='pwa-install'){
      return ['添加到主屏幕',`<section class="install-help">
        <div class="install-face"><img src="apple-touch-icon.png" alt=""><div><b>谷屿</b><small>从主屏幕打开，离线也能记</small></div></div>
        ${embedded?'<p class="pwa-alert">请先用右上角菜单在系统浏览器中打开此网址。</p>':''}
        ${steps(s.os)}
        <p class="pwa-alert">浏览器和主屏幕应用可能各自保存数据。如果已经记过账，先在「我的」导出 ZIP，再到新入口恢复。</p>
        ${installEvent?btn('pwa-prompt','安装谷屿','primary wide'):btn('close','知道了','primary wide')}</section>`];
    }
    const safe=persisted===true?'已获浏览器持久存储':persisted===false?'由浏览器管理':'由系统管理';
    return [standalone()?'离线与存储':'安装与离线使用',`<div class="pwa-info">
      ${standalone()?'':welcome()}
      <div class="pwa-block"><strong>${ic(ready?'CheckCircle2':'Cloud',18)}<span data-offline>${status()}</span></strong>
      <p>${ready?'页面和示例已缓存在本机。首次使用新的主屏幕图标时，请先联网打开一次。':'请保持联网，等待离线资源准备完成。'}</p>
      ${hasUpdate()?btn('pwa-update','更新并重新打开','primary wide'):btn('pwa-check',ic('RefreshCw',16)+'检查更新','outline wide')}</div>
      <div class="pwa-block"><strong>${ic('HardDrive',18)}本机存储</strong>
      <p>${h(safe)}${usage?' · '+h(usage):''}</p><p>清理浏览器网站数据、无痕模式或空间不足都可能使账本丢失。没有云同步，请定期导出 ZIP 并确认文件已保存。</p>
      ${S.accepted&&persisted===false&&navigator.storage?.persist?btn('pwa-keep','申请持久存储','outline wide'):''}</div>
    </div>`];
  }
  const canGoBack=()=>!!(S.demo||S.photo||sheet()||S.stack.length||S.select||S.edit||IPManager.active()||
    page()?.search||page()?.type==='guide'||(S.tab&&S.tab!=='home')||
    (page()?.type==='home'&&(page().f?.state||page().f?.q||filterLabels(page().f).length)));
  // A single same-document step handles browser Back. Never trap a visitor
  // on an empty root page, or add one history item per swipe.
  let releasing=false,queued=false;
  function adapt(){
    queued=false;
    if(!S.ready||releasing||!page())return;
    const nested=canGoBack();
    try{
      if(nested&&!history.state?.guyuChild)history.pushState({guyuChild:true},'');
      else if(!nested&&history.state?.guyuChild){
        releasing=true;history.back();
      }
    }catch{}
  }
  function sync(){
    if(queued)return;queued=true;requestAnimationFrame(adapt);
  }
  window.addEventListener('popstate',()=>{
    if(releasing){releasing=false;sync();return;}
    if(!history.state?.guyuChild&&canGoBack()){
      if(document.activeElement?.matches('input,textarea'))document.activeElement.blur();
      else window.guyuBack?.();
    }
    sync();
  });
  const watch=new MutationObserver(sync);
  for(const x of [overlay,viewer,dock,$('#sampleBar')])watch.observe(x,{childList:true});
  function display(){
    for(const el of $$('[data-offline], [data-act="pwa-info"] small'))el.textContent=status();
    if(['pwa-info','pwa-install'].includes(sheet()?.type))paintSheet(false);
  }
  async function inspectStorage(){
    try{
      if(navigator.storage?.persisted)persisted=await navigator.storage.persisted();
      if(navigator.storage?.estimate){
        const info=await navigator.storage.estimate();
        if(Number.isFinite(info.usage))usage='约占 '+size(info.usage);
      }
    }catch{}
    display();
  }
  function present(result){
    if(result?.file)show({type:'pwa-save',...result});
  }
  async function deliver(share){
    const s=sheet();if(s?.type!=='pwa-save')return;
    await task('等待保存',async()=>{
      if(share){
        try{await navigator.share({files:[s.file]});}
        catch(e){if(e.name==='AbortError')return;throw Error('未能打开分享菜单，请改用下载按钮');}
      }else{
        const url=URL.createObjectURL(s.file),a=document.createElement('a');
        a.href=url;a.download=s.file.name;a.hidden=true;
        document.body.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),90000);
      }
      closeSheet();
      if(s.backup&&!GuStore.stale()){
        S.lastBackup=(await native('exported')).lastBackup;
        render();
      }
      toast(share?'请确认文件已保存':'已发起下载，请核对文件');
    });
  }
  async function act(name,k){
    switch(name){
      case 'pwa-install':show({type:'pwa-install',os:ios?'apple':android?'android':'desktop'});break;
      case 'pwa-os':sheet().os=k;paintSheet();break;
      case 'pwa-info':show('pwa-info');inspectStorage();break;
      case 'pwa-keep':
        try{persisted=await navigator.storage.persist();}catch{persisted=false;}
        display();toast(persisted?'已申请持久存储，请仍定期备份':'浏览器未授予持久存储，请定期备份');break;
      case 'pwa-prompt':{
        const prompt=installEvent;
        if(!prompt){display();return;}
        installEvent=null;
        try{await prompt.prompt();const r=await prompt.userChoice;if(r.outcome==='accepted')closeSheet(true);}
        finally{display();}break;
      }
      case 'pwa-update':
        if(S.edit||S.locked||S.busy||S.draft||page()?.type==='quote')throw Error('请先保存编辑或处理草稿');
        if(!reg?.waiting){display();return;}
        confirmBox('更新谷屿？','会重新打开网页，账本保留在当前设备。未完成的操作请先保存。','更新',applyVersion);break;
      case 'pwa-check':return Updates.act('update-open');
      case 'pwa-download':case 'pwa-share':await deliver(name==='pwa-share');break;
    }
  }
  function sizeWindow(){
    const vv=window.visualViewport;
    if(!vv||vv.scale>1.01)return;
    document.documentElement.style.setProperty('--visual',Math.round(vv.height)+'px');
    document.documentElement.style.setProperty('--vvtop',Math.max(0,Math.round(vv.offsetTop))+'px');
  }
  sizeWindow();
  for(const ev of ['scroll','resize'])window.visualViewport?.addEventListener(ev,sizeWindow,{passive:true});
  window.addEventListener('resize',sizeWindow,{passive:true});
  window.addEventListener('guyu-stale',()=>{
    $('#stale').innerHTML='<span>另一窗口已改动账本，请先保留本页未保存的内容。</span><button type="button">重新打开</button>';
    $('#stale button').onclick=()=>{
      if(!(S.edit?.dirty||page()?.dirty)||window.confirm('放弃本页未保存的内容并加载最新账本？'))location.reload();
    };
  });
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;display();});
  window.addEventListener('appinstalled',()=>{installEvent=null;display();toast('已添加谷屿，请从桌面图标打开');});
  async function install(){
    if(!('serviceWorker' in navigator)){broken=true;display();return;}
    try{
      // A browser may independently update a registration on navigation.
      // Do not explicitly re-register the same worker at every app launch.
      reg=await navigator.serviceWorker.getRegistration('./');
      const first=!reg?.active;
      if(!reg||(!reg.active&&!reg.installing&&!reg.waiting))reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
      const monitor=()=>{
        const worker=reg.installing;if(!worker)return;
        worker.addEventListener('statechange',()=>{
          if(worker.state==='redundant'&&!reg.active)broken=true;
          if(worker.state==='activated'){ready=true;broken=false;}
          display();
        });
      };
      monitor();reg.addEventListener('updatefound',monitor);
      navigator.serviceWorker.ready.then(()=>{
        // A completed first installation already fetched and verified this version.
        if(first){try{
          if(!localStorage.getItem('guyu:update:1'))localStorage.setItem('guyu:update:1',JSON.stringify({checked:Date.now()}));
        }catch{}}
        ready=true;broken=false;display();
      });
      display();
    }catch{broken=true;display();}
  }
  navigator.serviceWorker?.addEventListener('controllerchange',()=>{
    if(updating){updating=false;location.reload();}else{ready=true;display();}
  });
  window.addEventListener('online',()=>{if(!ready)install();});
  let firstInstall=window.top===window.self?install():null;
  function identify(worker){
    return new Promise(resolve=>{
      if(!worker)return resolve(null);
      const channel=new MessageChannel();
      const done=result=>{clearTimeout(timer);channel.port1.close();resolve(result);};
      const timer=setTimeout(()=>done(null),1700);
      channel.port1.onmessage=e=>done(e.data);
      try{worker.postMessage('release-info',[channel.port2]);}catch{done(null);}
    });
  }
  function untilInstalled(worker){
    if(!worker)return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const stop=()=>{clearTimeout(timer);worker.removeEventListener('statechange',test);};
      const test=()=>{
        if(worker.state==='redundant'){stop();reject(Error('未能完整校验新版，已保留当前版本'));}
        else if(['installed','activated'].includes(worker.state)){stop();resolve();}
      };
      const timer=setTimeout(()=>{stop();reject(Error('新版仍在准备中，请稍后重试'));},35000);
      worker.addEventListener('statechange',test);test();
    });
  }
  async function checkVersion(code){
    await firstInstall;
    if(!navigator.serviceWorker)throw Error('浏览器不支持离线更新，请用系统浏览器打开');
    if(!reg||(!reg.active&&!reg.installing))await install();
    if(!reg)throw Error('无法连接谷屿站点，请联网后再试');
    if(!reg.waiting){
      if(!navigator.onLine)throw Error('当前离线，联网后可以检查更新');
      if(!reg.installing){
        let timeout;
        try{
          await Promise.race([reg.update(),new Promise((_,reject)=>{timeout=setTimeout(reject,17000);})]);
        }catch{throw Error('暂时无法检查，请在联网后重试');}
        finally{clearTimeout(timeout);}
      }
      await untilInstalled(reg.installing);
    }
    const target=reg.waiting||reg.active;
    const info=await identify(target);
    if(reg.waiting||info?.code>code||info?.script&&info.script!==document.querySelector('script[src^="app-"]')?.getAttribute('src')){
      return {phase:'available',release:info||{version:'网页应用',notes:['新版已完成离线校验。']}};
    }
    if(!info||reg.installing)throw Error('尚未确认版本，请稍后重试');
    return {phase:'current',release:null};
  }
  async function applyVersion(){
    if(updating)return;
    if(S.draft||S.edit||S.locked||S.busy||page()?.type==='quote'||GuStore.stale())throw Error('请先保存编辑并处理草稿，或重新打开最新账本');
    if(!reg?.waiting){location.reload();return;}
    updating=true;
    S.busy=true;
    $('#loading').innerHTML='<div class="busy-screen"><div class="spinner"></div><b>正在切换版本</b></div>';
    try{reg.waiting.postMessage('activate');}catch{updating=false;S.busy=false;$('#loading').innerHTML='';throw Error('更新未完成，请重新检查');}
    setTimeout(()=>{if(updating){updating=false;S.busy=false;$('#loading').innerHTML='';if(!reg.waiting)location.reload();else toast('新版还在准备，请稍后重试');}},6500);
  }
  return Object.freeze({sync,act,content,welcome,settingsRow,badge,present,checkVersion,applyVersion});
})();
