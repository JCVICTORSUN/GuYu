'use strict';
function closeTop(){
  const s=sheet();
  if(!s)return;
  if(s.cancel)s.cancel();
  closeSheet();
}
window.guyuBack=()=>{
  if(S.busy||S.locked||Pager.cancelDrag())return true;
  if(S.photo)hidePhoto();
  else if(sheet())closeTop();
  else if(page()?.type==='welcome')return false;
  else if(page()?.type==='guide')guideBack();
  else if(IPManager.active())IPManager.end();
  else if(S.select){S.select=null;render();}
  else if(page()?.type==='quote')Resale.back();
  else if(S.edit)editorBack();
  else if(page()?.search)endSearch();
  else if(S.stack.length)popPage();
  else if(S.tab!=='home')toTab('home');
  else if(page()?.f?.state||page()?.f?.q||page()?.f&&filterLabels(page().f).length) resetList();
  else if(S.demo)leaveSample();
  else if(main.scrollTop>100)main.scrollTo({top:0,behavior:Motion.allows()?'smooth':'auto'});
  else return false;
  return true;
};
function endSearch(){
  page().search=false;page().f.q='';S.select=null;render(0);
}
function resetList(){
  const p=page();
  p.f={...M.defaultFilter(),ip:p.ip||''};p.search=false;
  S.select=null;render(0);
}
function statFilter(p) { return {...M.range(p.period),ip:p.ip,basis:'paid'}; }
function statDetail(key){
  const p=page(),f=statFilter(p);
  if(key==='pending')f.state='pending';
  if(key==='missing')f.missingPrice=true;
  if(key==='undated')Object.assign(f,M.range('?'));
  browse(f,key==='pending'?'待到货':key==='missing'?'价格待补':key==='undated'?'日期待补':'谷子明细');
}
function filterClear(k){
  if(k==='date')Object.assign(page().f,M.range(''));
  else page().f[k]=M.defaultFilter()[k];
  if(k==='ip')Collection.setRole(page().f,'');
  S.select=null;render(0);
}
function updateFilter(k,v){
  const s=sheet();
  s.scroll=$('#sheetBody').scrollTop;
  s.f[k]=v;
  if(k==='status'){s.f.state='';if(v&&s.f.payment==='owing')s.f.payment='';}
  paintSheet();
}
function selectItem(id) {
  if(!S.select)return openItem(id);
  if(S.select.has(id))S.select.delete(id);else S.select.add(id);
  const el=$(`button.goods[data-key="${id}"]`);
  if(el)el.outerHTML=card(S.list.find(x=>x.id===id)||thing(id),0);
  dock.innerHTML=footNav();
}
function applyMetric(key){
  if(key==='owned') {
    toTab('library',true,{mode:'owned'});return;
  }
  const f={...M.defaultFilter(),state:key==='waiting'?'pending':''};
  page().search=false;page().f=f;S.select=null;render(0);
}
function meList(key) {
  if(key==='owing')browse({payment:'owing'},'待补尾款');
  else if(key==='stars')browse({star:true},'星标谷子');
  else if(key==='missing')browse({missingPrice:true},'价格待补');
  else if(key==='undated')browse({missingDay:true},'日期待补');
  else browse({state:'pending'},'待到货');
}
function exportData(csv){
  const title=csv?'导出表格明细':'备份到本地';
  const msg=csv?'导出当前收藏的文字明细、数量和出谷汇总，合购金额只在首条填写。表格不含图片和回收站，不能用于恢复。':'备份包含 IP、购买数量、挂单、成交、图片和回收站，不含未保存的草稿。ZIP 未加密，请保存到私密位置。';
  confirmBox(title,msg,'选择位置',()=>task('正在导出，请稍候',async()=>{
    const res=await native(csv?'csv':'export',csv?{text:M.csv(S.db)}:{});
    if(!res)return;
    if(!csv){S.lastBackup=res.lastBackup;render();}
    toast(csv?'已导出 CSV 明细':'已保存完整备份');
  }));
}
async function restorePreview(){
  await task('正在校验记录与图片',async()=>{
    const result=await native('inspect');
    if(!result)return;
    try {M.validate(result.data);}
    catch(err){await native('cancelInspect');throw err;}
    const summary=M.sum(M.active(result.data));
    show({type:'confirm',title:'恢复这份备份？',
      text:`已校验 ${result.data.series.length} 个 IP、${summary.count} 条收藏记录，谷价合计 ${cash(summary.fen)}。恢复会替换当前数据和草稿。当前记录将保留为一份可撤回的副本。`,
      yes:'确认恢复',danger:true,run:()=>applyBackup(false),
      cancel:()=>native('cancelInspect').catch(fail)});
  });
}
async function applyBackup(undo){
  await task('正在恢复',async()=>{
    const result=await native(undo?'undoRestore':'restore');
    acceptNative(result);newSession();
    toast(undo?'已撤回恢复':'备份已恢复');
  });
}
async function action(act,k,el){
  const p=page(),s=sheet();
  if(S.demo&&!sampleCanRun(act,k))return;
  if(['feedback','submit-feedback'].includes(act)||act.startsWith('support-'))return Telemetry.act(act,k);
  if(act.startsWith('col-'))return Collection.act(act,k);
  if(act.startsWith('update-'))return Updates.act(act);
  if(act.startsWith('review-'))return SalesReview.action(act,k);
  if(act==='step-qty'||act.startsWith('res-'))return Resale.action(act,k,el);
  switch(act){
    case 'ask-agree':show('privacy-start');break;
    case 'agree':await allowLocal();break;
    case 'decline':closeSheet(true);break;
    case 'privacy':case 'terms':case 'own-list':case 'share-list':case 'rename':show(act);break;
    case 'withdraw':await withdrawConsent();break;
    case 'save-nickname':await saveNickname();break;
    case 'tour':push({type:'guide',step:0,review:true});break;
    case 'tour-next':p.step=Math.min(lessons.length-1,p.step+1);render(0,'forward');break;
    case 'tour-end':await finishGuide();break;
    case 'sample':enterSample();break;
    case 'exit-sample':leaveSample();break;
    case 'back':window.guyuBack();break;
    case 'jump-top':main.scrollTo({top:0,behavior:Motion.allows()?'smooth':'auto'});break;
    case 'close':closeTop();break;
    case 'confirm':closeSheet();await s.run();break;
    case 'undo':{
      const undo=S.undo;S.undo=null;$('#message').innerHTML='';if(undo)await undo();break;
    }
    case 'tab':toTab(k,k===S.tab);break;
    case 'layout':await pref('layout',S.layout==='grid'?'list':'grid');break;
    case 'eye':await pref('hidden',!S.hidden);break;
    case 'metric':applyMetric(k);break;
    case 'thing':selectItem(k);break;
    case 'ip-manage':case 'ip-cancel':case 'ip-pick':case 'ip-all':case 'ip-clear':case 'ip-rename':case 'ip-delete':
      IPManager.action(act,k,el);break;
    case 'ip':if(!IPManager.active())libraryDetail(k);break;
    case 'lib-mode':p.mode=k;changeContent('#libraryResults',libraryResults());if(IPManager.active())IPManager.sync();Motion.refresh($('.ip-rows',main));break;
    case 'ip-sort':show('ip-sort');break;
    case 'apply-ip-sort':p.sort=k;closeSheet();render(0);break;
    case 'ip-stats':toTab('stats',true,{ip:k,rank:'channel'});break;
    case 'search':p.search=true;S.select=null;render(0);focusField('query');break;
    case 'end-search':endSearch();break;
    case 'clear-query':{
      const inp=$(`[data-field="${k}"]`,s?overlay:main);
      if(inp){inp.value='';inp.dispatchEvent(new Event('input',{bubbles:true}));inp.focus();}
      break;
    }
    case 'sort':show('sort');break;
    case 'apply-sort':p.f.sort=k;closeSheet();render(0);break;
    case 'state':{
      const old=p.f.state;
      if(k&&p.f.payment==='owing')p.f.payment='';
      p.f.state=k;p.f.status='';S.select=null;p.limit=28;render(0);
      if(old!==k)Motion.segment(old,k);
      break;
    }
    case 'filter':show({type:'filter',f:M.copy(p.f)});break;
    case 'filter-period':showPeriod(s.f.from?.slice(0,7));break;
    case 'filter-channel':updateFilter('channel',k);break;
    case 'filter-status':updateFilter('status',k);break;
    case 'toggle-filter':updateFilter(k,!s.f[k]);break;
    case 'set-period':Object.assign(s.f,M.range(k));paintSheet();break;
    case 'date-from':showDate('from');break;
    case 'date-to':showDate('to');break;
    case 'filter-reset':s.f={...M.defaultFilter(),ip:p.ip||'',q:p.f.q,sort:p.f.sort};paintSheet();break;
    case 'filter-ok':
      if(s.f.from&&s.f.to&&s.f.from>s.f.to)throw Error('开始日期应早于或等于结束日期');
      p.f=s.f;S.select=null;closeSheet();p.limit=28;render(0);break;
    case 'unset':filterClear(k);break;
    case 'reset':resetList();break;
    case 'more':moreCards();break;
    case 'select':
      if(!S.select&&S.draft){show({type:'draft',next:()=>action('select','').catch(fail)});return;}
      if(!S.select&&!S.list.length)throw Error('当前没有可选择的谷子');
      S.select=S.select?null:new Set();render();break;
    case 'select-all':{
      const ids=S.list.map(x=>x.id);
      S.select=new Set(S.select.size===ids.length?[]:ids);render();break;
    }
    case 'arrive-selected':{
      const ids=[...S.select];
      if(ids.some(id=>!M.pending(thing(id))))throw Error('请只选择待到货的谷子');
      if(ids.length)confirmBox('确认到货',`将选中的 ${ids.length} 条谷子一起标为“已到货”？`,'确认到货',()=>statusChange(ids,M.ARRIVED));
      break;
    }
    case 'arrive':await statusChange([k],M.ARRIVED);break;
    case 'star':await commit(db=>{const x=db.items.find(a=>a.id===k);x.star=!x.star;});
      render();Motion.pulse($('[data-act=star] svg',main));toast(thing(k).star?'已添加星标':'已取消星标');break;
    case 'item-menu':show({type:'item-menu',id:k});break;
    case 'item-status':show({type:'status',id:k},!!s);break;
    case 'add':beginNew(k);break;
    case 'repeat':if(s)closeSheet(true);beginNew(thing(k).ip,thing(k));break;
    case 'edit':if(s)closeSheet(true);beginEdit(thing(k),true);break;
    case 'save':await saveEdit();break;
    case 'save-next':await saveEdit(true);break;
    case 'resume':
      S.edit=S.draft;S.draft=null;S.edit.saving=false;S.edit.dirty=true;
      closeSheet(true);push({type:'edit'});break;
    case 'forget-draft':
      await native('draft',{draft:null});S.draft=null;closeSheet();if(s.next)s.next();break;
    case 'photo':case 'photo-files':await choosePhotos(act==='photo-files');break;
    case 'remove-pic':case 'cover':updatePhotos(+k,act==='cover');break;
    case 'see':showPhoto(+k);break;
    case 'go-image':moveToImage(+k);break;
    case 'hide-photo':hidePhoto();break;
    case 'photo-step':stepPhoto(+k);break;
    case 'zoom':S.photo?.zoom();break;
    case 'choose-series':chooseSeries('edit',S.edit.item.ip);break;
    case 'filter-ip':chooseSeries('filter',s.f.ip);break;
    case 'stats-ip':chooseSeries('stats',p.ip);break;
    case 'choose-ip':chooseIP(k);break;
    case 'new-ip':show({type:'ip-form',name:k.trim().slice(0,160),alias:''});break;
    case 'edit-ip':show({type:'ip-form',...series(k)});break;
    case 'save-ip':await saveIP();break;
    case 'remove-ip':confirmBox('删除这个 IP？',ipName(k)+' 将从 IP 库移除。','删除',()=>removeIP(k),true);break;
    case 'split':confirmBox('拆分这条记录？','当前条目的谷价将清空，原合购总额留在其余条目。请根据实际花费调整两边的金额。','拆分',()=>resetSplit(S.edit.item));break;
    case 'choose-channel':show('channel');break;
    case 'choose-status':show('status');break;
    case 'field-option':await chooseOption(k);break;
    case 'use-custom':{
      let value=$('[data-field="custom"]').value.trim();
      if(!value)throw Error('请先输入自定义内容');
      if(s.type==='channel')value=channels().find(c=>M.norm(c)===M.norm(value))||value;
      await chooseOption(value);break;
    }
    case 'date':showDate();break;
    case 'date-choose':setDay(k);break;
    case 'date-written':typedDay();break;
    case 'date-step':{
      const dt=new Date(+s.month.slice(0,4),+s.month.slice(5)-1+Number(k),1);
      if(dt.getFullYear()>=1900 && dt.getFullYear()<2200){s.month=M.today(dt).slice(0,7);paintSheet();}
      break;
    }
    case 'period':if(k==='picker')showPeriod(p.period);else setPeriod(k);break;
    case 'year-step':s.year=String(Math.min(2199,Math.max(1900,+s.year+Number(k))));paintSheet();break;
    case 'year-pick':s.year=k;paintSheet();break;
    case 'period-choose':closeSheet();
      if(sheet()?.type==='filter'){Object.assign(sheet().f,M.range(k));paintSheet();}else setPeriod(k);break;
    case 'stat-list':statDetail(k);break;
    case 'rank':p.rank=k;p.allRanks=false;render();Motion.bars(true);break;
    case 'more-ranks':p.allRanks=!p.allRanks;render();break;
    case 'rank-detail':{
      const f=statFilter(p);f[p.rank]=k;
      browse(f,p.rank==='ip'?ipName(k):channelText(k));break;
    }
    case 'stats-reset':p.ip='';p.rank='ip';p.allRanks=false;render(0);break;
    case 'delete':if(s)closeSheet(true);deleteItem(k);break;
    case 'recover':await recover(k);break;
    case 'purge':case 'empty-trash':purge(k);break;
    case 'me-list':meList(k);break;
    case 'trash':push({type:'trash'});break;
    case 'backup':case 'export-csv':exportData(act==='export-csv');break;
    case 'restore':await restorePreview();break;
    case 'previous':case 'about':case 'help':case 'license':show(act);break;
    case 'undo-restore':
      confirmBox('确认撤回恢复？','当前记录将替换为恢复前的副本，之后的修改将丢失。','撤回恢复',()=>applyBackup(true),true);break;
    case 'drop-backup':
      confirmBox('清理旧副本？','清理之后无法撤回上次恢复。当前记录和导出的 ZIP 不受影响。','清理',async()=>{
        await native('dropPrevious');S.prior=false;closeSheet(true);render();toast('已清理');
      },true);break;
    case 'retry':await boot();break;
  }
}
function inputChanged(el) {
  const key=el.dataset.field,v=el.value,s=sheet();
  if(!key)return;
  if(key.startsWith('review-'))return SalesReview.input(key,v);
  if(el.type==='search')el.parentElement.querySelector('.clear')?.classList.toggle('invisible',!v);
  if(Collection.input(key,v))return;
  if(key.startsWith("trade-")||key==="trades"||key==="qty"){Resale.input(key,v);return;}
  switch(key) {
    case 'nickname':
      if(page().type==='welcome')page().value=v;
      el.removeAttribute('aria-invalid');
      if($('#nameHelp')?.classList.contains('warn')){$('#nameHelp').classList.remove('warn');$('#nameHelp').textContent='最多 24 个字，仅保存在这台设备。';}
      break;
    case 'query':page().f.q=v;S.select=null;refreshCollection();main.scrollTop=0;break;
    case 'library':page().q=v;changeContent('#libraryResults',libraryResults());if(IPManager.active())IPManager.sync();break;
    case 'ip-search':s.q=v;changeContent('#pickerList',pickerResults(s));$('#sheetBody').scrollTop=0;break;
    case 'ip-name':s.name=v;break;
    case 'ip-alias':s.alias=v;break;
    case 'custom':s.custom=v;break;
    case 'price':S.edit.price=v;el.style.width=decimalWidth(v)+'ch';Resale.input(key,v);queueDraft();break;
    case 'role':case 'name':case 'note':case 'detail':S.edit.item[key]=v;queueDraft();break;
  }
}
// Account for the sticky action bar after Android resizes the viewport for the IME.
let focusTimer;
function revealFocus(){
  clearTimeout(focusTimer);
  focusTimer=setTimeout(()=>{
    const input=document.activeElement;
    if(!input?.matches('input,textarea'))return;
    const scroller=input.closest('.sheet-body')||main;
    const box=scroller.getBoundingClientRect(),field=input.getBoundingClientRect();
    const bottom=box.bottom-(scroller===main?dock.offsetHeight:0)-12;
    const top=box.top+10;
    if(field.bottom>bottom)scroller.scrollTop+=Math.min(field.bottom-bottom,Math.max(0,field.top-top));
    else if(field.top<top)scroller.scrollTop-=top-field.top;
  },120);
}
document.addEventListener('focusin',revealFocus);
window.addEventListener('resize',revealFocus);
document.addEventListener('input',e=>inputChanged(e.target));
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();window.guyuBack();return;}
  if(e.key!=='Enter'||e.isComposing||e.target.tagName!=='INPUT')return;
  const key=e.target.dataset.field;
  const act=({nickname:'save-nickname',custom:'use-custom',exactDate:'date-written','ip-alias':'save-ip','ip-name':'save-ip'})[key];
  if(act){e.preventDefault();if(!S.locked&&!S.busy)action(act,'').catch(fail);}
  else e.target.blur();
});
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');
  if(!el||el.disabled||S.locked||S.busy)return;
  e.preventDefault();
  const act=el.dataset.act;
  if(S.photo&&!viewer.contains(el))return;
  if(sheet()&&!overlay.contains(el)&&act!=='undo')return;
  action(act,el.dataset.key||'',el).catch(fail);
});
$('#pager').addEventListener('scroll',event=>{
  if(event.target!==main||!S.ready||Pager.dragging())return;
  syncJump();
  if(['home','results'].includes(page().type)&&main.scrollTop+main.clientHeight>=main.scrollHeight-820) moreCards();
},{passive:true,capture:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden)window.flushDraft();});
document.addEventListener('error',e=>{
  if(e.target instanceof HTMLImageElement) {
    e.target.classList.add('broken');
    e.target.alt='图片暂不可用';
  }
},true);
window.guyuShortcut=key=>{
  if(!S.ready||S.demo||S.busy||S.locked||S.edit||S.draft||S.photo||sheet())return;
  if(!S.guided||!S.nickname||page()?.type==='guide'){S.shortcut=key;return;}
  newSession(key);
};
function bootError(e){
  S.ready=false;S.sheets=[];paintSheet();dock.innerHTML='';
  main.innerHTML=empty('Database','本地数据未能打开',e.message,btn('retry','重新加载','primary'));
}
async function boot(){
  try{
    const access=await native('access');
    Motion.setEnabled(access.animations!==false);
    if(!access.accepted)showWelcome(true);
    else await openCollection();
  }catch(e){bootError(e);}
}
boot();
