'use strict';
// Anonymous product metrics plus explicitly submitted feedback.
// Metrics are described in the privacy policy and are sent without a prompt.
// No account, ledger, photos, search terms, username, IP or hardware ID.
const Telemetry=(()=>{
  const version='1.4.1',web=typeof GuShell!=='undefined',personal=false;
  const tags={idea:'功能建议',bug:'遇到问题',like:'好用之处',other:'其他'};
  const labels={unsent:'待重试',new:'已收到',working:'处理中',done:'已处理',expired:'已清理'};
  const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
  let busy=false,wait=0,active,delay=12000,session=0;
  const ready=()=>!personal&&S.accepted&&S.ready&&S.guided&&!S.demo;
  function reset(){
    session++;clearTimeout(wait);active?.abort();delay=12000;
  }
  const offline='暂时无法连接谷屿，请稍后重试';
  async function request(op,body){
    if(!ready())throw Error('当前不可用');
    if(!web)return native('supportNetwork',{op,...body});
    if(!['https://guyu.jcvictor.com'].includes(location.origin)&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname))throw Error('请在谷屿官网使用此功能');
    if(navigator.onLine===false)throw Error('当前离线，请联网后重试');
    const control=new AbortController(),timeout=setTimeout(()=>control.abort(),10500);
    if(op==='first-open')active=control;
    try{
      const response=await fetch('/api/guyu/v1/'+op,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:control.signal});
      if(!response.ok||!response.headers.get('content-type')?.startsWith('application/json'))throw Error(String(response.status));
      const data=await response.json();if(data?.ok!==true)throw Error(offline);
      return data;
    }catch(e){
      if(e.message==='429')throw Error('操作过于频繁，请稍后再试');
      throw Error(offline);
    }finally{clearTimeout(timeout);if(active===control)active=null;}
  }
  async function firstOpen(){
    if(busy||!ready()||document.hidden)return;
    clearTimeout(wait);busy=true;
    const generation=session;
    let retry=false;
    try{
      const p=await native('supportLocal',{op:'event'});
      if(!p.pending||!ready()||session!==generation)return;
      const res=await request('first-open',{id:p.pending,platform:web?'pwa':'android',version:p.version});
      if(res.ok!==true)throw Error(offline);
      if(generation===session)await native('supportLocal',{op:'ack',id:p.pending});
      delay=12000;
    }catch{retry=true;}
    finally{
      busy=false;
      if(retry&&generation===session&&ready()){
        wait=setTimeout(firstOpen,delay);
        delay=Math.min(delay*3,900000);
      }
    }
  }
  // The Activity handles both boundaries on Android, including photo pickers.
  function startSession(){}
  function endSession(){}
  function choice(){return '';}
  function menu(){
    if(personal)return '';
    return rowLink('MessageCircle','反馈与建议','feedback','提建议、报问题或查看回复','','teal');
  }
  function compose(s){
    const type=s.category||'idea';
    return ['反馈与建议',`<div class="feedback-head">${ic('MessageCircle',24)}<div><b>想和开发者说点什么？</b><p>提交后，可在这台设备上查看回复。</p></div></div>
     <div class="support-tags">${Object.keys(tags).map(k=>btn('support-tag',tags[k],type===k?'picked':'',k,'','aria-pressed="'+(type===k)+'"')).join('')}</div>
     <div class="support-write"><textarea aria-label="反馈内容" data-field="feedback" placeholder="${type==='bug'?'在哪一步遇到了问题？当时看到了什么？':'比如，希望能按角色导出一份收藏清单…'}" maxlength="1200">${h(s.text||'')}</textarea><small id="fbCount">${(s.text||'').length} / 1200</small></div>
     <p class="support-tip">只发送你填写的文字、分类、版本、平台和独立回执码。请勿填写姓名、群号、联系方式或账本内容。</p>
     ${btn('submit-feedback',ic('Send',18)+'发送反馈','primary wide')}
     ${btn('support-list',ic('Inbox',19)+'我的反馈与回复'+(s.count?'（'+s.count+'）':'')+ic('ChevronRight',15),'link-btn wide support-link')}
     <div class="support-contact">也可发邮件至 ${CONTACT}</div>`];
  }
  function history(s){
    if(!s.items.length)return ['我的反馈',empty('Inbox','还没有反馈','发送建议后，从这里查看处理进度。',btn('close','返回','outline'))];
    return ['我的反馈',`<p class="support-tip">点一条反馈查看最新回复。仅这台设备保留回执，清除应用数据后无法找回。</p>
      <div class="support-history">${s.items.map((t,i)=>btn('support-detail',`<span><b>${tags[t.category]}</b><small>${h(t.day)}</small><em>${t.reply?'已回复':labels[t.state]}</em></span><p>${h(t.text)}</p>`,'support-item',i)).join('')}</div>`];
  }
  function detail(s){
    const t=s.ticket,unsent=t.state==='unsent',expired=t.state==='expired';
    return ['反馈详情',`<div class="feedback-head">${ic(unsent?'CloudOff':t.reply?'MessageCircle':'CheckCircle2',24)}<div><b>${t.reply?'开发者已回复':labels[t.state]}</b><p>${tags[t.category]} · ${h(t.day)}</p></div></div>
     <section class="support-copy"><b>我的反馈</b><p>${h(t.text)}</p></section>
     ${t.reply?`<section class="support-copy reply"><b>JCVICTOR · 开发者</b><p>${h(t.reply)}</p></section>`:''}
     <p class="support-tip" role="status">${h(s.error||(expired?'这条反馈已从服务器清理。':unsent?'本机已保留文字。请联网后重试，重复提交同一回执只会计一次。':t.reply?'回复已保存在本机。':'稍后在「我的反馈与回复」里打开这条消息即可查看回复。'))}</p>
     ${expired?'':btn('support-refresh',ic(unsent?'Send':'RefreshCw',18)+(unsent?'重试发送':'刷新回复'),'outline wide')}
     ${btn('support-erase','删除这条反馈','link-btn red wide')}`];
  }
  function content(s){
    if(s.type==='support-time')return UsageSheet.content(s);
    if(s.type==='support-list')return history(s);
    if(s.type==='support-detail')return detail(s);
    return compose(s);
  }
  const local=(op,more={})=>native('supportLocal',{op,...more});
  function remember(t){return local('save',{ticket:t});}
  async function refresh(s,send=false){
    const t=s.ticket;
    if(t.state==='expired'||(!send&&t.state==='unsent'))return;
    s.error='';
    try{
      const data=await request(send?'feedback':'status',send?
        {receipt:t.receipt,category:t.category,text:t.text,version:t.version,platform:web?'pwa':'android'}:{receipt:t.receipt});
      if(!data.ok||!['new','working','done','expired'].includes(data.state)||typeof data.reply!=='string'||data.reply.length>4000)throw Error(offline);
      const copy={...t,state:data.state,reply:data.reply};
      await remember(copy);s.ticket=copy;
      for(const parent of S.sheets)if(parent.items)parent.items=parent.items.map(x=>x.receipt===copy.receipt?copy:x);
    }catch(e){s.error=e?.message||offline;}
    if(sheet()===s)paintSheet();
  }
  async function act(act,k){
    if(!ready())return;
    if(['support-time','support-switch','support-retry'].includes(act))return UsageSheet.act(act);
    const s=sheet();
    if(act==='feedback')return show({type:act,count:(await local('list')).items.length,category:'idea',text:''});
    if(act==='support-tag'){if(Object.hasOwn(tags,k)){s.category=k;paintSheet();}return;}
    if(act==='support-list')return show({type:act,items:(await local('list')).items});
    if(act==='submit-feedback'){
      const text=$('[data-field="feedback"]',overlay)?.value.trim();
      if(!text)throw Error('请先写下反馈内容');
      if(text.length>1200)throw Error('反馈请控制在 1200 字以内');
      await task('正在发送反馈',async()=>{
        const t={receipt:token(),text,category:s.category,version,day:M.today(),reply:'',state:'unsent'};
        await remember(t);
        s.text='';s.count++;show({type:'support-detail',ticket:t});
        await refresh(sheet(),true);
      });return;
    }
    if(act==='support-detail'){
      const t=s.items[Number(k)];if(!t)return;
      show({type:act,ticket:t});
      if(t.state!=='unsent')await task('正在查看回复',()=>refresh(sheet()));
      return;
    }
    if(act==='support-refresh')return task('正在连接',()=>refresh(s,s.ticket.state==='unsent'));
    if(act==='support-erase'){
      const t=s.ticket;
      confirmBox('删除这条反馈？','会同时删除服务器上的反馈、回复和本机回执。操作无法撤回。','确认删除',()=>task('正在删除',async()=>{
        if(t.state!=='expired'){
          const result=await request('erase',{receipt:t.receipt});
          if(!result.ok)throw Error(offline);
        }
        await local('remove',{receipt:t.receipt});
        closeSheet(true);toast('反馈已删除');
      }),true);
    }
  }
  function input(key,v){
    if(key!=='feedback')return false;
    const s=sheet();if(s?.type==='feedback'){s.text=v;$('#fbCount').textContent=v.length+' / 1200';}
    return true;
  }
  window.addEventListener('online',()=>{firstOpen();startSession();});
  window.addEventListener('pageshow',()=>{firstOpen();startSession();});
  window.addEventListener('pagehide',endSession);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)endSession();else {firstOpen();startSession();}});
  window.guyuSupportResume=()=>{firstOpen();startSession();};
  return {choice,firstOpen,startSession,endSession,menu,privacyRow:()=>UsageSheet.menu(),act,input,content,reset,version,token,personal};
})();


'use strict';
// This sheet reads local counters only. The local timer owns the clock,
// persisted pending events, fixed destination and transport.
const UsageSheet=(()=>{
  const menu=()=>rowLink('Clock','会话计时','support-time','查看本机前台时长和发送状态','','teal');
  function duration(ms){
    if(!Number.isSafeInteger(ms)||ms<0)return '暂无';
    const h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000),s=(ms%60000)/1000;
    return [h?h+' 小时':'',m?m+' 分':'',s||ms===0?s+' 秒':''].filter(Boolean).join(' ');
  }
  function when(ms){
    if(!ms)return '暂无';
    const d=new Date(ms);
    const pad=v=>String(v).padStart(2,'0');
    return pad(d.getMonth()+1)+' 月 '+pad(d.getDate())+' 日 '+[d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join(':');
  }
  function rows(t){
    const list=[['上次前台时长',duration(t.lastMs)],['上次确认的时长',duration(t.sentMs)],
      ['服务器确认时间',when(t.sentAt)],['待发送事件',t.pending+' 条']];
    return list.map(([k,v])=>`<div><span>${k}</span><strong>${h(v)}</strong></div>`).join('');
  }
  function content(s){
    const t=s.snapshot;
    watch(s);
    return ['会话计时',`<section class="time-banner">
      <span>${ic('Clock',16)}${t.enabled?'本次前台时长':'已关闭计时'}</span>
      <strong id="timeNow">${t.enabled?duration(t.elapsedMs):'—'}</strong>
      <p>${t.enabled?'切到后台时结算，计入 Android 和总计。':'重新开启后，从当前时刻开始记录。'}</p>
    </section>
    ${t.enabled?`<div class="time-list" id="timeRows">${rows(t)}</div>`:''}
    <p class="time-note">开始和结束各记一条事件，断网可补发。只发送本次随机码、版本、平台、事件类型和时长。账本、金额、用户名和照片都留在本机。</p>
    ${t.enabled?btn('support-retry',ic('RefreshCw',17)+'刷新并重试待发送事件','outline wide'):''}
    ${btn('support-switch',t.enabled?'关闭计时':'开启计时',t.enabled?'link-btn wide':'primary wide')}`];
  }
  let tick=0;
  function watch(s){
    clearTimeout(tick);
    if(!s.snapshot.enabled)return;
    tick=setTimeout(async()=>{
      if(sheet()!==s||!S.accepted)return;
      if(!document.hidden){
        try{
          const t=await native('timingStatus');
          if(sheet()!==s||!S.accepted)return;
          s.snapshot=t;
          if(!t.enabled){paintSheet();return;}
          const time=$('#timeNow'),list=$('#timeRows');
          if(time)time.textContent=duration(t.elapsedMs);
          if(list)list.innerHTML=rows(t);
        }catch{/* Do not block collection use if the native sheet was closed. */}
      }
      if(sheet()===s)watch(s);
    },1000);
  }
  async function act(action){
    if(!S.accepted||S.demo)return;
    const s=sheet();
    if(action==='support-time'){
      const snapshot=await native('timingStatus');
      if(sheet()!==s||page().type!=='me')return;
      show({type:'support-time',snapshot});return;
    }
    if(s?.type!=='support-time')return;
    if(action==='support-retry'){
      const snapshot=await native('timingStatus',{retry:true});
      if(sheet()!==s)return;
      s.snapshot=snapshot;paintSheet();
      toast(snapshot.pending?'已请求重试，请查看确认时间':'没有待发送的事件');return;
    }
    if(action==='support-switch'){
      const change=async enabled=>{
        const snapshot=await native('timingSet',{enabled});
        if(sheet()!==s)return;
        s.snapshot=snapshot;paintSheet();
      };
      if(s.snapshot.enabled)confirmBox('关闭会话计时？','将停止本次计时，清空本机待发送事件和计时状态。已发送的统计和本机账本不受影响。','关闭计时',()=>change(false));
      else await change(true);
    }
  }
  return {menu,act,content};
})();
