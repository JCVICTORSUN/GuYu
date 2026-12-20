'use strict';
const M=Model;
const $=(sel,root=document)=>root.querySelector(sel);
const $$=(sel,root=document)=>Array.from(root.querySelectorAll(sel));
let main=$('#main');
const dock=$('#dock'),overlay=$('#overlay'),viewer=$('#photo');
const h=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const ic=(name,size=21,weight=1.9)=>`<svg aria-hidden="true" class="ic i-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round">${Paths[name]||''}</svg>`;
const btn=(act,body,cls='',key='',label='',extra='')=>`<button type="button" class="${cls}" data-act="${act}" data-key="${h(key)}" ${label?'aria-label="'+h(label)+'"':''} ${extra}>${body}</button>`;
const iconBtn=(act,name,label,cls='',key='',size=21)=>btn(act,ic(name,size),'icon-btn '+cls,key,label);
const decimalWidth=value=>Math.max(4.4,Math.min(11.4,(value||'0.00').length+.4));
const field=(key,label,placeholder,value,opts='')=>`<input autocomplete="off" spellcheck="false" data-field="${key}" aria-label="${h(label)}" placeholder="${h(placeholder)}" value="${h(value)}" ${opts}>`;
const pad=n=>M.two(n);
const idFor=prefix=>prefix+Date.now().toString(36)+Array.from(crypto.getRandomValues(new Uint32Array(2)),v=>v.toString(36)).join('');
const unique=arr=>Array.from(new Set(arr.filter(Boolean)));
const shortDate=(day,full=false)=>day?(full?day.replaceAll('-','.'):day.slice(2).replaceAll('-','.')):'日期待补';
const shortStatus=x=>x.status||'待确认';
const statusText=(s)=>s==='?'?'待确认':s;
const channelText=(s)=>s==='?'?'未填渠道':s;
const fileImg=(v,full=false)=>S.demo ? samplePath(v) : `/${full?'p':'t'}/${v}.webp`;
const pathImg=(key,alt,cls='',full=false,eager=false)=>key?`<img class="${cls}" alt="${h(alt)}" draggable="false" loading="${eager?'eager':'lazy'}" decoding="async" src="${fileImg(key,full)}">`:'';
function blankSession(){return {
 demo:false,nickname:"",guided:false,accepted:false,shortcut:"",missing:0,
 db:null,idx:null,rev:'',active:[],hidden:false,layout:'grid',lastBackup:'',prior:false,draft:null,
 stack:[],tabs:{},tab:'home',page:null,sheets:[],photo:null,edit:null,select:null,
 list:[],limit:28,busy:false,locked:false,toastTimer:0,undo:null,ready:false
};}
let S=blankSession();
const page=()=>S.page;
const sheet=()=>S.sheets[S.sheets.length-1]||null;
const thing=id=>S.idx.things.get(id);
const series=id=>S.idx.ip.get(id);
const ipName=id=>series(id)?.name||'未选择 IP';
const cash=(v,force=false)=>S.hidden&&!force?'••••':v===null?'待补价':'¥'+M.money(v);
const amount=(v,force=false)=>`<span class="currency">¥</span>${S.hidden&&!force?'••••':M.money(v)}`;
const topPrice=x=>`${x.group?'<small class="group-tag">合购</small>':''}<strong class="price ${x.fen===null?'unknown':''}">${x.fen===null?'待补价':amount(x.fen)}</strong>`;
const statusTag=(x,cls='')=>`<span class="status ${M.pending(x)?'pending':'arrived'} ${cls}"><i></i>${h(shortStatus(x))}</span>`;
function activeYears(){
  const years=new Set([M.today().slice(0,4)]);
  for(const x of S.active){
    if(x.day)years.add(x.day.slice(0,4));
    for(const line of M.sold(x))years.add(line.day.slice(0,4));
  }
  return Array.from(years).sort().reverse();
}
const statuses=()=>unique([...M.STATUS,...S.active.map(x=>x.status)]);
const channels=()=>unique([...M.CHANNEL,...S.active.map(x=>x.channel)]);
const basePage=type=>({
  home:{type:'home',f:M.defaultFilter(),search:false}, library:{type:'library',q:'',mode:'all',sort:'recent'},
  stats:{type:'stats',period:'',ip:'',rank:'ip',allRanks:false}, me:{type:'me'}
}[type]);
function avatar(p,key='',size=44) {
  let n=0;
  for(const c of p.name) n=(n+c.charCodeAt(0))%6;
  return `<span class="avatar shade-${n}" style="--av:${size}px">${key?pathImg(key,p.name):h(Array.from(p.name.trim())[0]?.toUpperCase()||'谷')}</span>`;
}
function setData(db) {
  S.db=M.validate(db);db.items.forEach(M.standardizePlatforms);
  S.idx=M.index(db);S.active=M.active(db);
}
function acceptNative(obj) {
  S.nickname=obj.nickname||'';S.guided=!!obj.guided;S.missing=obj.missing||0;
  setData(obj.data);S.rev=obj.revision;S.prior=!!obj.prior;S.lastBackup=obj.lastBackup||'';
  S.hidden=!!obj.hidden;S.layout=obj.layout==='list'?'list':'grid';
  S.draft=obj.draft?.item?.pics && obj.draft.revision===S.rev ? obj.draft:null;
  M.standardizePlatforms(S.draft?.item);
}
const promises=new Map();
let seq=0;
window.guyuReply=(id,error,result)=>{
  const rec=promises.get(id);
  if(!rec)return;
  promises.delete(id);
  error?rec.reject(new Error(error)):rec.resolve(result);
};
function native(op,data={}) {
  // No storage, file picker or export is available in a showcase.
  if(S.demo)return Promise.reject(Error('示例不读写个人收藏'));
  return new Promise((resolve,reject)=>{
    if(!window.GuziNative) return reject(Error('未能连接本地存储'));
    const n=++seq;
    promises.set(n,{resolve,reject});
    try {window.GuziNative.request(n,op,JSON.stringify(data));}
    catch(e) { promises.delete(n);reject(e); }
  });
}
function toast(msg,undo=null) {
  const area=$('#message');
  clearTimeout(S.toastTimer);
  S.undo=undo;
  area.innerHTML=`<aside class="toast">${h(msg)}${undo?btn('undo','撤销','undo'):''}</aside>`;
  S.toastTimer=setTimeout(()=>{area.innerHTML='';S.undo=null;},undo?4800:2700);
}
function fail(err){toast(err?.message||'操作未完成，请重试');}
async function task(label,worker) {
  if(S.busy||S.locked)return;
  S.busy=true;
  const el=$('#loading');
  const timer=setTimeout(()=>{el.innerHTML=`<div class="busy-screen"><div class="spinner"></div><b>${h(label)}</b></div>`;},220);
  try {return await worker();}
  finally {clearTimeout(timer);el.innerHTML='';S.busy=false;}
}
async function commit(fn,opts={}) {
  if(S.demo)throw Error('示例为只读展示');
  if(S.locked) throw Error('正在保存，请稍候');
  S.locked=true;
  try {
    const db=M.copy(S.db);
    fn(db);M.validate(db);
    const result=await native('save',{data:db,revision:S.rev,clearDraft:!!opts.clearDraft,clean:!!opts.clean});
    setData(db);S.rev=result.revision;
    if(opts.clearDraft)S.draft=null;
    if(S.edit&&!opts.clearDraft) queueDraft();
    if(S.undo){S.undo=null;$('#message').innerHTML='';}
  } finally {S.locked=false;}
}
async function pref(key,value){
  const prefs={layout:S.layout,hidden:S.hidden,[key]:value};
  if(!S.demo)await native('prefs',prefs);
  S[key]=value;render();
}
function push(next) {
  if(S.page) {
    S.page.scroll=main.scrollTop;
    S.stack.push(S.page);
  }
  S.page=next;S.select=null;S.sheets=[];
  render(0,['edit','quote'].includes(next.type)?'compose':'forward');
}
function popPage(){
  S.page=S.stack.pop()||S.tabs[S.tab]||basePage('home');
  S.sheets=[];S.select=null;
  render(S.page.scroll||0,'back');
}
function toTab(key,reset=false,options=null) {
  if(!Pager.order().includes(key))return;
  if(key!==S.tab && Pager.navigate(key,reset,options))return;
  if(!S.stack.length&&S.page) S.page.scroll=main.scrollTop;
  if(!S.tabs[key]||reset) S.tabs[key]=Object.assign(basePage(key),options);
  S.tab=key;S.page=S.tabs[key];S.stack=[];S.sheets=[];S.select=null;
  render(S.page.scroll||0);
}
function browse(f={},label='谷子明细',ip='') {
  push({type:'results',f:{...M.defaultFilter(),...f},label,ip,search:false});
}
function libraryDetail(id){
  if(!series(id))return;
  browse({ip:id},ipName(id),id);
}
function openItem(id) {
  const x=thing(id);
  if(!x)return;
  push({type:'item',id});
}
function show(s,replace=false) {
  Pager.stop();
  if(!S.undo && $('#message').firstChild)clearToast();
  if(typeof s==='string')s={type:s};
  const prior=sheet();
  if(prior && $('#sheetBody')) prior.scroll=$('#sheetBody').scrollTop;
  if(replace) S.sheets.pop();
  S.sheets.push(s);
  paintSheet(true);
}
function closeSheet(all=false) {
  if(all) S.sheets=[]; else S.sheets.pop();
  paintSheet(false);
}
function confirmBox(title,text,yes,run,danger=false) {
  show({type:'confirm',title,text,yes,run,danger});
}
function empty(name,title,tips='',button=''){
  return `<div class="empty"><span>${ic(name,36,1.6)}</span><strong>${h(title)}</strong>${tips?'<p>'+h(tips)+'</p>':''}${button}</div>`;
}
function searchbar(key,value,placeholder='搜索谷子、番剧、角色、渠道或备注',cancel=false) {
  return `<div class="search-row"><label class="search-box">${ic('Search',20)}${field(key,'搜索',placeholder,value,'type="search" enterkeyhint="search" maxlength="180"')}${btn('clear-query',ic('CircleX',17),'clear '+(value?'':'invisible'),key,'清空搜索')}</label>${cancel?btn('end-search','取消','link-btn'):''}</div>`;
}
function focusField(key,select=false) {
  const el=$(`[data-field="${key}"]`,sheet()?overlay:main);
  if(el) {el.focus({preventScroll:true});if(select)el.select();}
}
function changeContent(selector,html) {const root=$(selector);if(root)root.innerHTML=html;}
function footNav(){
  if(['welcome','guide'].includes(page().type))return '';
  if(S.demo)return sampleNav();
  if(['selling','quote'].includes(page().type))return Resale.footer(page());
  if(IPManager.active())return IPManager.bar();
  if(S.select){
    const n=S.list.filter(M.pending).length;
    return `<div class="action-bar">${btn('select-all',S.select.size===n?'取消全选':`全选 ${n} 条`,'outline')}${btn('arrive-selected',ic('PackageCheck',20)+'标为已到货'+(S.select.size?' · '+S.select.size:''),'primary grow','','',S.select.size?'':'disabled')}</div>`;
  }
  if(page().type==='edit') return `<div class="action-bar">${!S.edit.existing?btn('save-next','保存并继续','outline'):''}${btn('save',ic('Check',21,2.4)+(S.edit.existing?'保存修改':'保存谷子'),'primary grow')}</div>`;
  if(page().type==='item') {
    const x=thing(page().id);
    if(x.deleted) return `<div class="action-bar">${btn('purge',ic('Trash2',18)+'彻底删除','outline red',x.id)}${btn('recover',ic('RotateCcw',18)+'恢复记录','primary grow',x.id)}</div>`;
    return `<div class="action-bar">${btn('edit',ic('PencilLine',18)+'编辑','outline',x.id)}${M.pending(x)?btn('arrive',ic('PackageCheck',20)+'确认到货','primary grow',x.id):btn('repeat',ic('Plus',20)+'再记一条','primary grow',x.id)}</div>`;
  }
  if(page().type==='results') return `<div class="action-bar">${btn('add',ic('Plus',22,2.4)+(page().f.ip?'给这个 IP 记一笔':'记一笔'),'primary grow',page().f.ip)}</div>`;
  if(S.stack.length)return '';
  const nav=(key,icon,name)=>btn('tab',ic(icon,23,2)+`<span>${name}</span>`,'nav-item '+(S.tab===key?'chosen':''),key,name,S.tab===key?'aria-current="page"':'');
  return `<nav class="glass-nav">${nav('home','Home','首页')}${nav('library','LibraryBig','IP 库')}${btn('add',ic('Plus',29,2.55),'add-main','','记一笔')}${nav('stats','ChartColumn','统计')}${nav('me','CircleUserRound','我的')}</nav>`;
}
function itemsFor(p){
  return M.order(M.filter(S.active,p.f,S.idx),p.f.sort);
}
// A neighbouring tab is prepared without changing the selected tab, current
// filters, visible list or pagination. Only a committed change adopts its data.
function screenContent(p){
  const limit=p.limit||28;
  const list=p.type==='home'||p.type==='results'?itemsFor(p):[];
  const views={welcome:welcomeView,guide:guideView,home:collectionView,results:collectionView,library:libraryView,stats:statsView,me:meView,item:itemView,edit:editView,trash:trashView,deals:Resale.dealPage,selling:Resale.itemPage,quote:Resale.quotePage};
  return {html:views[p.type](p,list,limit),limit,list};
}
function render(y=main.scrollTop,entry='') {
  Pager.reset();
  const p=page(),content=screenContent(p);
  S.limit=content.limit;S.list=content.list;
  paintSampleBar();
  main.className='screen '+p.type;
  main.innerHTML=content.html;
  if(IPManager.active())IPManager.sync();
  dock.innerHTML=footNav();
  main.classList.toggle('no-dock',!dock.innerHTML);
  paintSheet(false);
  main.scrollTop=y;
  syncJump();
  Pager.sync();
  Motion.reveal(main,entry);
}
function syncJump(){
  const el=$('#jump');
  const needed=!['guide','welcome'].includes(page()?.type) && main.scrollTop>Math.max(560,main.clientHeight*.94) && !S.photo && !sheet() && !S.edit;
  if(needed&&!el.firstChild)el.innerHTML=iconBtn('jump-top','ArrowUp','返回顶部','float-top','',20);
  else if(!needed&&el.firstChild)el.innerHTML='';
}
function recalcList() {
  S.list=itemsFor(page());
  return M.sum(S.list);
}
function refreshCollection(){
  const meta=recalcList();
  S.limit=page().limit=28;
  changeContent('#listTools',listTools(meta));
  changeContent('#results',cards());
  changeContent('#counts',counts());
  dock.innerHTML=footNav();
}
function newSession(shortcut='') {
  S.tabs={home:basePage('home')};S.edit=null;S.page=S.tabs.home;S.tab='home';
  S.select=null;S.stack=[];S.sheets=[];
  if(shortcut==='new'&&!S.draft){
    main.scrollTop=0;beginNew();return;
  }
  if(shortcut==='waiting'&&!S.draft) S.page.f.state='pending';
  render(0);
}
