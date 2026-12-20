'use strict';
// Everything in this file is synthetic. These visual-only IDs never refer to
// files in the user's directory. A new session owns the entire demo state.
const sampleButton=()=>btn('sample',ic('Images',16)+'看示例','sample-btn','','查看示例收藏');
const samplePath=id=>'sample-'+Number(id.slice(-2))+'.webp';
function sampleData(){
  const db={schema:1,series:[],items:[]};
  for(const [i,name] of ['海风邮局','星夜观测社','兔耳面包房'].entries())
    db.series.push({id:'sample'+i,name,alias:''});
  // Image, title, character, stage, weeks ago, approximate base price.
  const products=[
    [1,'海风纪念吧唧','澪','已到货',0,18],
    [2,'柠檬汽水立牌','小夏','已发货',1,46],
    [7,'可颂兔毛绒','小麦','未发货',3,68],
    [4,'观星亚克力挂件','望','已到货',6,25],
    [5,'月夜闪粉吧唧','紫月','可出库',8,22],
    [3,'落日双人色纸','澪 · 小夏','已到货',11,32],
    [8,'烘焙日立牌','麦芽','未到货',17,45],
    [6,'星空迷你画板','望 · 紫月','已到货',27,36],
    [9,'甜甜圈珐琅徽章','小麦','已到货',38,19]
  ];
  const prices=crypto.getRandomValues(new Uint16Array(products.length));
  const now=new Date();
  products.forEach(([pic,title,role,status,weeks,price],n)=>{
    const dt=new Date(now.getFullYear(),now.getMonth(),now.getDate()-weeks*7);
    const item=M.newItem('gift'+pic,'sample'+Math.floor((pic-1)/3),M.today(dt));
    const fen=price*100-400+prices[n]%1201;
    db.items.push({...item,name:title,role,status,fen,channel:M.CHANNEL[n%M.CHANNEL.length],
       note:pic===1?'海风系列，蓝色缎面闪粉款。':'',pics:[String(pic).padStart(64,'0')],star:pic===2||pic===9});
  });
  return M.validate(db);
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
    <span>${ic('Sparkles',15)} 虚构示例 · AI 配图</span>
    ${btn('exit-sample','退出示例'+ic('X',14),'sample-exit')}
  </div>`:'';
}
function sampleNav(){
  if(S.stack.length)return '';
  const nav=(key,icon,name)=>btn('tab',ic(icon,22)+`<span>${name}</span>`,'nav-item '+(S.tab===key?'chosen':''),key,name,S.tab===key?'aria-current="page"':'');
  return `<nav class="glass-nav sample-nav">${nav('home','Home','首页')}${nav('library','LibraryBig','IP 库')}${nav('stats','ChartColumn','统计')}</nav>`;
}
const sampleActions=new Set(('back jump-top close tab layout eye metric thing ip lib-mode ip-sort apply-ip-sort ip-stats search end-search clear-query sort apply-sort state filter filter-period filter-channel filter-status toggle-filter set-period date-from date-to filter-reset filter-ok unset reset more see go-image hide-photo photo-step zoom filter-ip stats-ip choose-ip date-choose date-written date-step period year-step year-pick period-choose stat-list rank more-ranks rank-detail stats-reset exit-sample').split(' '));
function sampleCanRun(act,k){
  return sampleActions.has(act)&&(act!=='tab'||['home','library','stats'].includes(k));
}
