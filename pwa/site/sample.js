'use strict';
// Only the nine approved, individual purchases are included. No local
// contacts, remarks, worksheet coordinates or original image IDs travel here.
const sampleButton=()=>btn('sample',ic('Images',16)+'看示例','sample-btn','','查看示例收藏');
const samplePath=id=>'sample-'+Number(id.slice(-2))+'.webp';
const showcaseItems=[
  {"ip":"GIRLS BAND CRY","role":"井芹仁菜","day":"2026-10-02","fen":2751,"channel":"线下","status":"已到货","name":"红格领带插画卡"},
  {"ip":"GIRLS BAND CRY","role":"安和昴","day":"2026-09-06","fen":3500,"channel":"线下","status":"已到货","name":"薄荷绿连衣裙亚克力立牌"},
  {"ip":"缘结甘神家","role":"甘神夕奈","day":"2026-09-27","fen":2000,"channel":"闲鱼","status":"已到货","name":"冬装亚克力立牌"},
  {"ip":"缘结甘神家","role":"甘神夕奈","day":"2026-02-03","fen":3931,"channel":"乐酷淘","status":"已到货","name":"粉色女仆装亚克力立牌"},
  {"ip":"缘结甘神家","role":"甘神朝姬","day":"2026-02-03","fen":2038,"channel":"乐酷淘","status":"已到货","name":"和服礼物款亚克力立牌"},
  {"ip":"摇曳百合","role":"船见结衣","day":"2026-08-15","fen":8600,"channel":"闲鱼","status":"已到货","name":"水手服联名亚克力立牌"},
  {"ip":"摇曳百合","role":"船见结衣","day":"2026-08-04","fen":1150,"channel":"QQ群","status":"未发货","name":"白色犬耳迷你立牌"},
  {"ip":"摇曳百合","role":"赤座灯里","day":"2026-02-19","fen":2056,"channel":"乐酷淘","status":"已到货","name":"Hello Kitty 联名徽章"},
  {"ip":"摇曳百合","role":"池田千岁","day":"2026-02-19","fen":1515,"channel":"乐酷淘","status":"已到货","name":"双子星联名徽章"}
];
function sampleData(){
  const titles=unique(showcaseItems.map(r=>r.ip));
  const series=titles.map((name,n)=>({id:'sample'+n,name,alias:''}));
  const items=showcaseItems.map((r,n)=>({
    ...M.newItem('gift'+(n+1)),...r,ip:series[titles.indexOf(r.ip)].id,
    pics:[String(n+1).padStart(64,'0')]
  }));
  // Illustrative resale entries are isolated in the read-only sample.
  const examples=[
    [0,'2026-12-23',3600,'闲鱼',0],[1,'2026-12-13',4100,'QQ群',800],
    [2,'2026-11-16',2800,'闲鱼',0],[3,'2026-09-21',3500,'线下',0],
    [4,'2026-06-26',2500,'QQ群',0],[7,'2026-04-18',2980,'闲鱼',0]
  ];
  for(const [i,day,fen,platform,post] of examples)
    M.putTrade(items[i],'sales',{id:'demosale'+i,day,qty:1,fen,platform,post,ship:'extra',
      fee:platform==='闲鱼'?M.xianyuFee(fen):0,buyerPost:0,note:''});
  return M.validate({schema:1,series,items});
}
let personalSession=null;
function clearToast(){
  clearTimeout(S.toastTimer);S.undo=null;$('#message').innerHTML='';
}
function enterSample(){
  if(S.demo||S.edit||sheet()||S.photo||S.locked||S.busy)return;
  const data=sampleData();
  clearToast();
  personalSession={state:S,y:main.scrollTop};
  S=blankSession();S.demo=true;S.ready=true;
  setData(data);newSession();
}
function leaveSample(){
  if(!S.demo||!personalSession)return;
  if(S.photo)hidePhoto();
  clearToast();
  const {state,y}=personalSession;
  personalSession=null;S=state;
  render(y);
}
function paintSampleBar(){
  $('#app').classList.toggle('showcase',S.demo);
  $('#sampleBar').innerHTML=S.demo?`<div class="sample-ribbon">
    <span>${ic('Sparkles',15)} 实物示例 · 仅供浏览</span>
    ${btn('exit-sample','退出示例'+ic('X',14),'sample-exit')}
  </div>`:'';
}
function sampleNav(){
  if(S.stack.length)return '';
  const nav=(key,icon,name)=>btn('tab',ic(icon,22)+`<span>${name}</span>`,'nav-item '+(S.tab===key?'chosen':''),key,name,S.tab===key?'aria-current="page"':'');
  return `<nav class="glass-nav sample-nav">${nav('home','Home','首页')}${nav('library','LibraryBig','IP 库')}${nav('stats','ChartColumn','统计')}</nav>`;
}
const sampleActions=new Set(('back jump-top close tab layout eye metric thing ip lib-mode ip-sort apply-ip-sort ip-stats search end-search clear-query sort apply-sort state filter filter-period filter-channel filter-status toggle-filter set-period date-from date-to filter-reset filter-ok unset reset more see go-image hide-photo photo-step zoom filter-ip stats-ip choose-ip date-choose date-written date-step period year-step year-pick period-choose stat-list rank more-ranks rank-detail stats-reset exit-sample col-roles col-role-more col-role-choose col-role-missing col-role-direct col-role-none col-filter-pay col-basis col-deposit col-owing res-sold res-item res-period res-time res-no-ip res-more res-clear res-help review-open review-sort review-order review-no-ip review-ip review-board review-expand review-period review-metric review-sales review-buys').split(' '));
function sampleCanRun(act,k){
  return sampleActions.has(act)&&(act!=='tab'||['home','library','stats'].includes(k));
}
