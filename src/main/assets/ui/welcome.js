'use strict';
const nicknameInput=value=>field('nickname','用户名','取一个喜欢的昵称',value,
  'maxlength="48" required aria-required="true" enterkeyhint="done" autocapitalize="off"');
function welcomeView(){
  const value=page().value??S.nickname;
  return `<section class="welcome-shell">
    <header class="welcome-head">${brand()}<span class="local-badge">${ic('CloudOff',14)}离线使用</span></header>
    <div class="welcome-center">
      <div class="welcome-art" aria-hidden="true"><div></div><img src="island.svg" alt=""></div>
      <h1>欢迎来到谷屿</h1>
      <p class="welcome-lead">把喜欢的谷子，一件件收藏起来。</p>
      <div class="glass identity-panel">
      ${S.accepted?`<label for="localName">用户名</label>
        <div class="name-input">${ic('UserRound',19)}${nicknameInput(value).replace('<input ','<input id="localName" ')}</div>
        <p class="nickname-tip" id="nameHelp">只在这台设备显示，可以随时在「我的」里修改。</p>
        ${btn('save-nickname','下一步'+ic('ArrowRight',19),'primary wide onboard-primary')}`:
        `<div class="guest-note">${ic('LockKeyhole',21)}<div><b>本地收藏，自己保管</b><p>不用注册，不用手机号。了解隐私政策后即可开始记账。</p></div></div>
        ${btn('ask-agree','查看说明并开始'+ic('ArrowRight',18),'primary wide onboard-primary')}`}
      </div>
      ${btn('sample',ic('Images',17)+'先看看示例'+ic('ChevronRight',14),'plain-sample')}
    </div>
    <footer class="welcome-footer">${btn('privacy','隐私政策','text-link')}<i></i>${btn('terms','用户协议','text-link')}</footer>
  </section>`;
}
function renameForm(){
  return `<div class="stacked-form"><label>用户名${nicknameInput(S.nickname)}</label></div>
      <p class="nickname-tip" id="nameHelp">可用昵称，最多 24 个字，仅保存在这台设备。</p>
      ${btn('save-nickname','保存用户名','primary wide onboard-primary')}`;
}
const lessons=[
  ['记下第一件谷子','点底部「＋」，搜索或新建 IP，填名称和总谷价。买了复数，改数量就能看均价。'],
  ['到货了，点一下就好','首页点「待到货」就能找到还没收到的谷子。收到后点详情确认到货。想出谷时，也能在详情里记挂单和成交。'],
  ['看花费，别忘了备份','在「统计」看花费和出谷实收。换机前，到「我的」导出 ZIP 备份。']
];
function guideArt(n){
  const plus=`<span class="guide-plus">${ic('Plus',30,2.6)}</span>`;
  if(n===0)return `<div class="walk-art gallery-art"><div class="guide-photo back-one"><img src="sample-4.webp" alt=""></div>
    <div class="guide-photo back-two"><img src="sample-2.webp" alt=""></div><div class="guide-photo front"><img src="sample-1.webp" alt="">${plus}</div></div>`;
  if(n===1)return `<div class="walk-art track-art"><div class="track-path"></div>
    <div class="delivery-card"><img src="sample-7.webp" alt=""><div><b>白色犬耳迷你立牌</b><span>${ic('Truck',14)} 待到货</span></div></div>
    <div class="delivery-check">${ic('PackageCheck',23)} 已到货</div></div>`;
  return `<div class="walk-art save-art"><div class="guide-chart"><b>月度花费</b>${ic('TrendingUp',21)}
    <div>${[36,50,72,44,81,62,98].map(x=>`<i style="height:${x}%"></i>`).join('')}</div></div>
    <span class="guide-archive">${ic('FileArchive',41,1.7)}<b>ZIP</b></span></div>`;
}
function guideView(){
  const n=page().step,[title,detail]=lessons[n];
  return `<section class="guide-shell">
    <header class="guide-top">${iconBtn('back','ArrowLeft','返回','plain')}<span>新手引导　${n+1} / 3</span>${btn('tour-end',page().review?'关闭':'跳过','link-btn')}</header>
    <div class="guide-body">
      <div class="guide-stage">${guideArt(n)}<small>${n<2?'实物示例':'示意图'}</small></div>
      <div class="step-dots">${lessons.map((_,i)=>`<i class="${i===n?'active':''}"></i>`).join('')}</div>
      <h1>${title}</h1><p>${detail}</p>
    </div>
    <footer>${btn(n===2?'tour-end':'tour-next',(n===2?(page().review?'完成':'开始收藏'):'下一步')+ic(n===2?'Check':'ArrowRight',19),'primary wide onboard-primary')}
      <p>可在「我的」里重新查看</p></footer>
  </section>`;
}
function showWelcome(prompt=false){
  S.page={type:'welcome',value:S.nickname};S.stack=[];S.sheets=[];S.tab='';S.ready=true;
  render(0);if(prompt)show('privacy-start');
}
async function saveNickname(){
  const rename=sheet()?.type==='rename';
  const input=$('[data-field="nickname"]',rename?overlay:main);
  if(!input||!S.accepted)return;
  let value;
  try {value=M.nickname(input.value);}
  catch(e){input.setAttribute('aria-invalid','true');const help=$('#nameHelp');help.textContent=e.message;help.classList.add('warn');input.focus();return;}
  input.blur();
  await task('正在保存',async()=>{
    await native('nickname',{value});S.nickname=value;
    if(rename){closeSheet();render();toast('用户名已更新');}
    else {S.page={type:'guide',step:0,review:false};render(0,'forward');}
  });
}
function guideBack(){
  if(page().step){page().step--;render(0,'back');}
  else if(page().review)popPage();
  else showWelcome();
}
function startCollection(){
  const shortcut=S.shortcut;S.shortcut='';
  newSession(shortcut);
  if(S.missing)toast(S.missing+' 张图片缺失，请从备份恢复');
  if(S.draft)show('draft');
  Updates.schedule();
  void Telemetry.firstOpen();
}
async function finishGuide(){
  if(page()?.type!=='guide')return;
  if(page().review){popPage();return;}
  await task('正在打开收藏',async()=>{
    await native('guided');S.guided=true;startCollection();
  });
}
async function openCollection(){
  const data=await native('load');
  acceptNative(data);S.shortcut=data.shortcut||'';S.ready=true;S.accepted=true;
  if(!S.nickname)showWelcome();
  else if(!S.guided){S.page={type:'guide',step:0,review:false};S.sheets=[];render(0);}
  else startCollection();
  await native('ready');
}
async function allowLocal(){
  if(S.accepted||sheet()?.type!=='privacy-start')return;
  await task('正在打开',async()=>{
    await native('consent',{allow:true,stats:!Telemetry.personal&&!!$('#countFirst')?.checked});closeSheet(true);
    try{await openCollection();}catch(e){bootError(e);}
  });
}
async function withdrawConsent(){
  if(!S.accepted)return;
  confirmBox('撤回隐私同意？','谷屿会返回欢迎页，暂停打开收藏。现有资料仍保留在本机，重新同意后可查看。','撤回同意',async()=>{
    await task('正在更新',async()=>{
      Telemetry.reset();await native('consent',{allow:false});
      Updates.reset();clearToast();S=blankSession();showWelcome();
    });
  },true);
}
