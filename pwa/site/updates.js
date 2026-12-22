'use strict';
// Only signed Android releases and the same-origin PWA worker are update sources.
const Updates=(()=>{
  const version='1.4.0',code=12,web=typeof GuShell!=='undefined';
  const interval=48*60*60*1000;
  let state={phase:'idle',auto:true,checked:0,defer:0},pending=false,clock,watch,checking=false,serial=0;
  const safe=()=>S?.ready&&S.accepted&&S.guided&&!!S.nickname&&!S.demo;
  const onTop=()=>sheet()?.type==='software-update';
  const free=()=>safe()&&!S.edit&&!S.draft&&!S.locked&&!S.busy&&!S.photo&&!S.select&&!sheet()&&
    !document.hidden&&page()?.type===S.tab&&!page()?.search&&!Pager.dragging()&&!document.activeElement?.matches('input,textarea');
  const due=t=>!Number.isFinite(t)||t<=0||t>Date.now()+300000||Date.now()-t>=interval;
  const available=()=>state.phase==='available'||state.phase==='ready';
  const ago=()=>state.checked?new Date(state.checked).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'尚未检查';
  const label=()=>state.phase==='ready'?'待安装':state.phase==='available'?'发现新版':state.phase==='downloading'?'正在下载':'v'+version;
  function row(){
    return rowLink('RefreshCw','软件更新','update-open','','','',label());
  }
  function content(s){
    const {phase,release}=state,has=available(),down=phase==='downloading',prompt=s.prompt&&(has||down);
    const build=release?.version?' '+release.version:'';
    const title=checking?'正在检查更新…':({
      idle:'软件更新',current:'已是最新版本',available:'发现新版本'+build,
      downloading:'正在下载'+build,ready:'安装包已校验',error:'暂时无法更新',launching:'等待系统确认'
    })[phase]||'软件更新';
    let info='';
    if(!checking&&(has||down||phase==='launching')&&release){
      info=`<div class="update-info"><b>${h(release.version||'新版')}${release.bytes?' · '+(release.bytes/1048576).toFixed(2)+' MB':''}</b>
        ${release.notes?.length?'<ul>'+release.notes.map(line=>'<li>'+h(line)+'</li>').join('')+'</ul>':''}
        ${down?'<div class="update-meter"><i style="width:'+Math.min(100,Math.max(0,state.percent||0))+'%"></i></div>':''}</div>`;
    }
    const text=checking?'正在连接谷屿更新服务…':phase==='error'?state.message||'请检查网络后再试。':
      down?'由系统在后台下载。完成后回到谷屿即可确认安装。':
      phase==='ready'?'由安卓系统确认覆盖安装，原有账本和图片会保留。若系统要求，请先允许谷屿安装应用。':
      phase==='launching'?'按系统提示操作。如已取消，可返回这里重试。':
      web?(has?'新版已准备好。更新时会重新打开谷屿，原有账本和图标保留。':'网页应用会在联网时准备新版本，无需重装或重新添加图标。'):
      (has?'确认后从 guyu.jcvictor.com 下载安装包。安装前会核对签名与文件。':'仅连接谷屿站点检查版本。更新无需卸载，安装时由你确认。');
    const auto=`<button type="button" class="update-switch" role="switch" aria-checked="${!!state.auto}" data-act="update-auto"><span><b>每两天检查更新</b><small>关闭后仍可手动检查${web?'，浏览器仍会缓存新版':''}</small></span><span class="update-toggle ${state.auto?'on':''}"><i></i></span></button>`;
    const mainButton=checking?btn('update-check','正在检查…','primary wide','','','disabled'):
      down?btn('update-background','后台下载'+(state.percent?' · '+state.percent+'%':''),'primary wide'):
      has?btn('update-go',web?'更新并重新打开':phase==='ready'?'安装新版':'立即下载','primary wide'):
      btn('update-check',ic('RefreshCw',18)+'检查更新','primary wide');
    return [s.prompt&&has?'谷屿有新版本':'软件更新',`<div class="update-top"><div class="update-mark"><img src="logo.svg" alt=""></div>
      <div><h3>${h(title)}</h3><p>当前版本 ${version} · ${web?'网页应用':'Android'}</p></div></div>
      ${info}<p class="update-caption">${h(text)}</p>
      ${prompt?'':auto}
      ${mainButton}
      ${!checking&&has?btn('close','暂不更新 · 两天内不再提醒','link-btn wide'):''}
      ${!checking&&down?btn('update-cancel','取消下载','link-btn wide'):''}
      ${!prompt&&state.checked?'<p class="sheet-tip">上次检查 '+h(ago())+'</p>':''}`];
  }
  function refresh(){
    if(onTop())paintSheet();
    for(const r of $$('[data-act=update-open] .menu-end'))r.textContent=label();
  }
  const storageKey='guyu:update:1';
  function webPrefs(){
    try{const v=JSON.parse(localStorage.getItem(storageKey)||'{}');return {auto:v.auto!==false,checked:Number(v.checked)||0,defer:Number(v.defer)||0};}
    catch{return {auto:state.auto,checked:state.checked,defer:state.defer};}
  }
  function saveWeb(changes){
    const next={...webPrefs(),...changes};
    try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{}
    Object.assign(state,next);
  }
  async function preferences(change){
    if(web)saveWeb(change);
    else Object.assign(state,await native('updatePrefs',change));
    refresh();
  }
  function later(){
    pending=false;
    if(available()){
      state.defer=Date.now();
      preferences({defer:state.defer}).catch(fail);
    }
  }
  function present(prompt){
    if(onTop()){refresh();return;}
    pending=false;show({type:'software-update',prompt,cancel:later});
  }
  function notify(){
    if(!pending||!safe()||!available()||document.hidden)return;
    if(onTop()){pending=false;refresh();return;}
    if(free())present(true);
    else {clearTimeout(watch);watch=setTimeout(notify,1600);}
  }
  async function poll(){
    if(!safe()||document.hidden)return;
    clearTimeout(watch);
    const token=serial;
    try{
      const v=await native('updateState');
      if(!safe()||token!==serial)return;
      state={...state,...v};refresh();
      if(state.phase==='downloading'){watch=setTimeout(poll,1200);return;}
      if(state.phase==='ready'&&due(state.defer)){pending=true;notify();}
      if(state.phase==='error'&&!onTop())toast(state.message||'下载失败，请到软件更新重试');
    }catch(e){if(onTop())fail(e);}
  }
  async function check(manual){
    if(!safe()||checking)return;
    if(manual)clearTimeout(clock);
    if(manual){pending=false;present(false);}
    checking=true;const token=++serial;
    try{
      if(web)Object.assign(state,webPrefs());
      else Object.assign(state,await native('updateState'));
      if(!safe()||serial!==token)return;
      if(!web&&['ready','downloading'].includes(state.phase)){
        if(state.phase==='downloading')watch=setTimeout(poll,500);
        else pending=!manual&&due(state.defer);
        return;
      }
      if(!manual&&(!state.auto||!due(state.defer)||!due(state.checked)))return;
      refresh();
      if(web){
        saveWeb({checked:Date.now()});
        const v=await GuShell.checkVersion(code);
        if(!safe()||serial!==token)return;
        state={...state,...v};
      }else {
        const v=await native('updateCheck',{manual});
        if(!safe()||serial!==token)return;
        state={...state,...v};
      }
      if(!manual&&available()&&state.auto&&due(state.defer))pending=true;
    }catch(e){state={...state,phase:'error',message:e?.message||'无法连接更新服务，请稍后再试'};}
    finally{
      if(serial===token){
        checking=false;
        if(safe()){refresh();notify();}
      }
    }
  }
  function schedule(){
    clearTimeout(clock);
    if(!safe()||document.hidden)return;
    clock=setTimeout(()=>{if(!document.hidden){if(pending)notify();else check(false);}},900);
  }
  function reset(){
    clearTimeout(clock);clearTimeout(watch);pending=false;serial++;checking=false;
  }
  async function act(name){
    if(!safe())return;
    if(name==='update-open'||name==='update-check'){
      if(checking){present(false);return;}
      return check(true);
    }
    if(name==='update-auto'){
      if(!state.auto)await preferences({auto:true});
      else {pending=false;await preferences({auto:false});}
    }
    if(name==='update-background'){closeSheet();return;}
    if(name==='update-cancel'){
      clearTimeout(watch);++serial;
      state=await native('updateCancel');pending=false;refresh();return;
    }
    if(name!=='update-go'||checking||!available())return;
    if(S.edit||S.draft||S.busy||S.locked||page()?.type==='quote')throw Error('请先保存编辑或处理草稿');
    if(web){
      await GuShell.applyVersion();return;
    }
    clearTimeout(watch);pending=false;++serial;
    const install=state.phase==='ready';
    await task(install?'正在校验安装包':'正在准备下载',async()=>{
      try{
        const v=await native(install?'updateInstall':'updateDownload');
        state={...state,...v};
        if(v.permission)toast('完成系统授权后请回到谷屿，再点「安装新版」');
        if(v.phase==='downloading')watch=setTimeout(poll,600);
      }catch(e){fail(e);}
      refresh();
    });
  }
  window.guyuForeground=schedule;
  window.addEventListener('pageshow',schedule);
  window.addEventListener('online',()=>{if(due(state.checked)&&safe())schedule();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
  return {row,content,schedule,act,reset};
})();

