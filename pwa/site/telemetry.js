'use strict';
// Anonymous product metrics plus explicitly submitted feedback.
// No account, ledger, photos, search terms, username, IP or hardware ID.
const Telemetry=(()=>{
  const version='1.4.0',web=typeof GuShell!=='undefined',personal=false;
  const tags={idea:'功能建议',bug:'遇到问题',like:'好用之处',other:'其他'};
  const labels={unsent:'待重试',new:'已收到',working:'处理中',done:'已处理',expired:'已清理'};
  const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
  let busy=false,wait=0,active,delay=12000,session=0,sessionId='',sessionAt=0,sessionSent=false;
  const ready=()=>!personal&&S.accepted&&S.ready&&S.guided&&!S.demo;
  function reset(){
    endSession();session++;clearTimeout(wait);active?.abort();delay=12000;
  }
  const offline='暂时无法连接谷屿，请稍后重试';
  async function request(op,body){
    if(!ready())throw Error('当前不可用');
    if(!web)return native('supportNetwork',{op,...body});
    if(!['https://guyu.jcvictor.com'].includes(location.origin)&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname))throw Error('请在谷屿官网使用此功能');
    if(navigator.onLine===false)throw Error('当前离线，请联网后重试');
    const control=new AbortController(),timeout=setTimeout(()=>control.abort(),10500);
    if(op==='first-open'||op==='metric')active=control;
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
  async function metric(kind,duration=0){
    if(!ready()||!sessionId)return;
    try{await request('metric',{id:sessionId,kind,duration,platform:web?'pwa':'android',version});}
    catch{}
  }
  function startSession(){
    if(!ready()||sessionSent)return;
    sessionId=token();sessionAt=Date.now();sessionSent=false;
    sessionSent=true;void metric('session_start',0);
  }
  function endSession(){
    if(!sessionId||!sessionAt)return;
    const seconds=Math.min(3600,Math.max(0,Math.floor((Date.now()-sessionAt)/30000)*30));
    const id=sessionId;sessionId='';sessionAt=0;sessionSent=false;
    if(ready())void request('metric',{id,kind:'session_end',duration:seconds,platform:web?'pwa':'android',version}).catch(()=>{});
  }
  function choice(){return '';}
  function menu(){
    if(personal)return '';
    return rowLink('MessageCircle','反馈与建议','feedback','提建议、报问题或查看回复','','teal');
  }
  function privacyRow(){return '';}
  function settings(s){
    const msg=s.sent?'本机已完成一次统计，不再发送。':s.pending?'暂未送达，联网后会重试。':'未参与统计。以后打开也不会补记。';
    return ['首次打开统计',`<div class="feedback-head">${ic('ChartColumn',24)}<div><b>${s.pending?'等待联网':s.sent?'已完成':'未发送'}</b><p>${msg}</p></div></div>
      <div class="help-copy"><p>只有首次使用时勾选才会发送。内容仅含平台、版本和一次性随机码，用来避免重复计数。服务端按接收日期汇总。</p><p>不读取用户名、照片、金额或收藏。使用反馈功能与此选项无关。</p></div>
      ${s.pending?btn('support-cancel','取消待发送的统计','outline wide'):btn('close','知道了','primary wide')}`];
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
    if(s.type==='telemetry-settings')return settings(s);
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
    const s=sheet();
    if(act==='telemetry-settings')return;
    if(act==='support-cancel'){
      reset();await local('cancel');closeSheet();toast('已取消待发统计');return;
    }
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
  return {choice,firstOpen,startSession,endSession,menu,privacyRow,act,input,content,reset,version,token,personal};
})();

