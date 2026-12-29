'use strict';
let draftTimer=0;
function editorState(item,existing=false) {
  return {item:M.copy(item),existing,count:String(M.quantity(item)),price:M.decimal(item.pre?.deposit??item.fen),dirty:false,qqValue:item.channel==='QQ群'?item.detail:''};
}
function beginEdit(x,existing=false) {
  if(S.draft && !S.edit) {show({type:'draft',next:()=>beginEdit(x,existing)});return;}
  S.edit=editorState(x,existing);
  push({type:'edit'});
}
function beginNew(ip='',from=null) {
  const x=M.newItem(idFor('r'),ip);
  if(from){
    x.channel=from.channel;
    x.day=from.day||M.today();x.status=from.status||'暂不确定';
  }
  if(!from&&ip&&page().f?.ip===ip&&page().f?.role)x.role=page().f.role;
  beginEdit(x,false);
}
function queueDraft() {
  if(!S.edit)return;
  S.edit.dirty=true;
  clearTimeout(draftTimer);
  draftTimer=setTimeout(window.flushDraft,350);
}
window.flushDraft=()=>{
  clearTimeout(draftTimer);
  if(!S.edit?.dirty||S.locked||S.edit.saving)return Promise.resolve();
  const draft={...S.edit,revision:S.rev};
  return native('draft',{draft}).catch(()=>toast('草稿未能暂存，请及时保存'));
};
window.guyuRecovered=draft=>{
  if(S.demo||!S.accepted||!draft?.item||draft.revision!==S.rev)return;
  M.standardizePlatforms(draft.item);
  if(S.edit?.item.id===draft.item.id) {
    S.edit.item.pics=unique([...S.edit.item.pics,...draft.item.pics]).slice(0,20);
    queueDraft();changeContent('#editPhotos',editPhotos());
  } else if(S.draft?.item.id===draft.item.id) S.draft=draft;
  else if(!S.draft&&!S.edit&&!sheet()) {S.draft=draft;show('draft');}
};
async function discardEditor() {
  if(S.locked)return;
  S.locked=true;
  clearTimeout(draftTimer);
  try{
    await native('draft',{draft:null});
    S.draft=null;S.edit=null;popPage();
  }finally{S.locked=false;}
}
function editorBack(){
  if(!S.edit.dirty){discardEditor().catch(fail);return;}
  confirmBox('放弃这次编辑？','尚未保存的改动和新选的图片会被丢弃。','放弃编辑',discardEditor,true);
}
function resetSplit(x) {
  x.group='';x.fen=null;x.priceNote='';delete x.groupCost;
  S.edit.price='';
  queueDraft();render();
}
async function saveEdit(next=false,confirmed=false) {
  const e=S.edit;
  const x=M.copy(e.item);
  if(!x.ip||!series(x.ip)) { show({type:'ip-picker',for:'edit',q:'',selected:''});return; }
  if(!x.name.trim()){focusField('name');throw Error('请填写谷子名称');}
  try {
    x.fen=M.parseFen(e.price);
    if(x.fen===null)throw Error('请填写谷价，赠品可填 0');
  }
  catch(err) { focusField('price',true);throw err; }
  try { x.qty=M.parseCount(e.count??M.quantity(x)); }
  catch(err) { focusField('qty',true);throw err; }
  if(!M.validDay(x.day)){showDate();throw Error('请选择下单日期');}
  Collection.apply(e,x);
  if(e.existing&&e.item.pre&&!x.pre&&!confirmed){
    confirmBox('改为一次付清？','这会移除定金和尾款明细，把 '+cash(x.fen,true)+' 计入下单日。','确认修改',()=>saveEdit(next,true));return;
  }
  if(e.existing&&e.item.pre?.paid&&M.owing(x)&&!confirmed){
    confirmBox('撤回已付尾款？','本笔将仅保留定金实付，清除原补款日期和到货状态。','确认撤回',()=>saveEdit(next,true));return;
  }
  if(!M.owing(x)&&!x.status.trim()){show('status');throw Error('请选择到货状态');}
  if(x.group && !confirmed) {
    const old=thing(x.id);
    if(['ip','fen','day','channel','detail'].some(k=>x[k]!==old[k])) {
      const count=S.db.items.filter(a=>a.group===x.group).length;
      const warn=x.fen!==old.fen&&old.groupCost!==undefined?'改动合购总价会取消手动分摊，按件数重新估算。':'';
      confirmBox('同步这笔合购？','谷价、IP、日期和渠道会同步到同单的 '+count+' 条记录。'+warn,'同步保存',()=>saveEdit(next,true));
      return;
    }
  }
  clearTimeout(draftTimer);e.saving=true;
  try {
    await commit(db=>M.put(db,x),{clearDraft:true,clean:true});
  } catch(err) {e.saving=false;queueDraft();throw err;}
  S.edit=null;
  if(next) {
    const n=M.newItem(idFor('r'),x.ip,x.day);
    n.channel=x.channel;n.status=x.status||'未发货';
    S.edit=editorState(n);
    render(0);toast('已保存，继续记下一条');
  } else {
    popPage();
    if(!e.existing&&page().type==='home'&&!M.filter([x],page().f,S.idx).length){
      page().f=M.defaultFilter();page().search=false;render(0);
    }
    if(!e.existing&&page().type!=='item') {
      if(page().type==='home'||page().type==='results')main.scrollTop=0;
      openItem(x.id);
    } else if(!e.existing&&page().type==='item') {page().id=x.id;render(0);}
    toast(e.existing?'修改已保存':'已记入谷屿');
  }
}
async function choosePhotos(files=false) {
  const x=S.edit.item;
  const limit=20-x.pics.length;
  if(limit<1)throw Error('每条记录最多添加 20 张图片');
  await task('正在读取图片',async()=>{
    clearTimeout(draftTimer);
    const result=await native('photo',{files,limit,draft:{...S.edit,revision:S.rev}});
    if(!result){
      if(!S.edit.dirty)await native('draft',{draft:null});
      return;
    }
    const keys=unique(result.pics).filter(k=>!x.pics.includes(k));
    x.pics.push(...keys.slice(0,limit));
    queueDraft();
    await window.flushDraft();
    changeContent('#editPhotos',editPhotos());
    if(result.skipped || keys.length>limit)toast('已添加 '+Math.min(keys.length,limit)+' 张，其余图片无法读取或超出数量限制');
    else if(keys.length<result.pics.length)toast('相同图片只保留一份');
  });
}
function updatePhotos(i,asCover){
  const pics=S.edit.item.pics;
  const prev=pics.slice();
  const [chosen]=pics.splice(i,1);
  if(asCover)pics.unshift(chosen);
  queueDraft();changeContent('#editPhotos',editPhotos());
  if(!asCover) {
    const target=S.edit;
    toast('已移除图片',()=>{
      if(S.edit!==target||S.edit.item.pics.length!==prev.length-1)return;
      target.item.pics=prev;
      queueDraft();changeContent('#editPhotos',editPhotos());
    });
  }
}
function chooseSeries(kind,selected) {show({type:'ip-picker',for:kind,selected,q:''});}
function chooseIP(id) {
  const s=sheet();
  closeSheet();
  if(s.for==='edit'){
    S.edit.item.ip=id;queueDraft();render();
  } else if(s.for==='filter') {
    if(sheet().f.ip!==id)Collection.setRole(sheet().f,'');
    sheet().f.ip=id;paintSheet();
  } else if(s.for==='batch'){
    Collection.review([...S.select],{kind:'ip',ip:id});
  } else if(s.for==='stats'){
    page().ip=id;page().allRanks=false;
    page().rank=id?'channel':'ip';render(0);
  }
}
async function saveIP(){
  const s=sheet();
  const name=s.name.trim(),alias=s.alias.trim();
  if(!name){focusField('ip-name');throw Error('请填写 IP 名称');}
  const id=s.id||idFor('p');
  if(s.rename&&(!IPManager.active()||S.select.size!==1||!S.select.has(id)||!series(id)))throw Error('请重新选择 IP');
  await commit(db=>M.putIP(db,{id,name,alias}));
  closeSheet();
  if(s.rename)IPManager.end();
  else if(sheet()?.type==='ip-picker')chooseIP(id);
  else if(!s.id&&page().type==='library'){
    page().q='';page().mode='all';render(0);libraryDetail(id);
  } else render();
  toast(s.rename?'IP 名称已保存':s.id?'IP 已更新':'IP 已创建');
}
function clearIPFilters(ids){
  for(const tab of Object.values(S.tabs)){
    if(ids.has(tab.ip))tab.ip='';
    if(ids.has(tab.f?.ip)){tab.f.ip='';Collection.setRole(tab.f,'');}
  }
}
async function removeIP(id) {
  await commit(db=>M.removeIP(db,id));
  S.sheets=[];
  clearIPFilters(new Set([id]));
  popPage();toast('已删除 IP');
}
async function chooseOption(value) {
  const s=sheet();
  if(s.type==='status'&&!value.trim())throw Error('请选择到货状态');
  if(s.id) {closeSheet(true);await statusChange([s.id],value);return;}
  const e=S.edit,x=e.item;
  if(s.type!=='status')value=M.platformName(value);
  if(s.type==='status')x.status=value;
  else if(x.channel!==value) {
    if(x.channel==='QQ群')e.qqValue=x.detail;
    x.channel=value;
    x.detail=value==='QQ群'?e.qqValue||'':'';
  }
  closeSheet();queueDraft();render();
}
async function statusChange(ids,value) {
  if(!value.trim())throw Error('请选择到货状态');
  if(ids.some(id=>M.owing(thing(id))))throw Error('请补完尾款后再更改到货状态');
  const prev=new Map(ids.map(id=>[id,thing(id).status]));
  await commit(db=>{for(const x of db.items)if(prev.has(x.id))x.status=value;});
  S.select=null;
  render();
  toast(ids.length===1?'状态已更新':'已更新 '+ids.length+' 条记录',async()=>{
    await commit(db=>{for(const x of db.items)if(prev.has(x.id))x.status=prev.get(x.id);});
    render();toast('已撤销');
  });
}
function deleteItem(id) {
  confirmBox('移到回收站？','这条记录和关联的出谷信息会从收藏和统计中移除，可以在“我的”中一起恢复。','移到回收站',async()=>{
    const editing=!!S.edit;
    clearTimeout(draftTimer);
    await commit(db=>{db.items.find(x=>x.id===id).deleted=Date.now();},{clearDraft:editing,clean:editing});
    S.edit=null;
    S.sheets=[];
    if(editing && S.stack[S.stack.length-1]?.type==='item')S.stack.pop();
    while(S.stack.length&&S.stack[S.stack.length-1].id===id) S.stack.pop();
    popPage();
    toast('已移到回收站',async()=>{await recover(id,false);});
  },true);
}
async function recover(id,back=true) {
  await commit(db=>{db.items.find(x=>x.id===id).deleted=0;});
  if(back)popPage();else render();
  toast('谷子已恢复');
}
function purge(id) {
  const n=id?1:S.db.items.length-S.active.length;
  confirmBox(id?'彻底删除这条记录？':'清空回收站？',
   `将永久移除 ${n} 条已删除的记录。只在这些记录里使用的本机图片也会清理，此操作无法撤销。`,'彻底删除',async()=>{
    await commit(db=>{
      const affected=new Set(db.items.filter(x=>x.group&&x.deleted&&(!id||x.id===id)).map(x=>x.group));
      db.items=db.items.filter(x=>!x.deleted||(id&&x.id!==id));
      for(const x of db.items)if(affected.has(x.group))delete x.groupCost;
    },{clean:true});
    if(id)popPage();else render();
    toast('已彻底删除');
  },true);
}
function showPeriod(key='') {
  const y=(key&&key!=='?'?key:M.today()).slice(0,4);
  show({type:'period',year:y,key});
}
function setPeriod(key) {page().period=key;page().allRanks=false;render(0);Motion.bars();}
function showDate(target='day'){
  const day=target==='day'?S.edit.item.day:sheet().f[target];
  const month=(day||M.today()).slice(0,7);
  show({type:'date',target,title:target==='day'?'下单日期':target==='from'?'开始日期':'结束日期',day,month});
}
function setDay(day) {
  const s=sheet();
  if(!day&&(s.target==='day'||s.target==='trade'))throw Error('请选择日期');
  if(day&&!M.validDay(day))throw Error('请输入有效日期，如 20261219');
  closeSheet();
  if(Object.hasOwn(Collection.dateTitle,s.target)){Collection.setDate(s.target,day);return;}
  if(s.target==='trade'){
    page().day=day;page().dirty=true;render();
  } else if(s.target==='day') {
    S.edit.item.day=day;queueDraft();render();
  } else {
    const f=sheet().f;f[s.target]=day;f.missingDay=false;
    paintSheet();
  }
}
function typedDay(){
  const v=$('[data-field="exactDate"]').value.trim().normalize('NFKC');
  const m=v.match(/^(\d{4})[./-]?(\d{1,2})[./-]?(\d{1,2})$/);
  if(!m)throw Error('请输入有效日期，如 20261219');
  setDay(m[1]+'-'+pad(m[2])+'-'+pad(m[3]));
}
