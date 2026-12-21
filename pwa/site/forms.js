'use strict';
function arrowRow(icon,label,value,act,emptyLabel='请选择',cls=''){
  return btn(act,`${ic(icon,19)}<span class="field-name">${h(label)}</span>
     <span class="row-value ${!value?'muted':''}">${value||h(emptyLabel)}</span>${ic('ChevronRight',16)}`,'form-row '+cls,'',label);
}
function editPhotos(){
  const x=S.edit.item;
  const add=btn('photo',ic(x.pics.length?'Plus':'ImagePlus',x.pics.length?23:29,1.8)+`<b>${x.pics.length?'继续添加':'从相册选图'}</b>`,'photo-add','','从相册选择图片');
  return `<div class="edit-gallery ${x.pics.length?'':'no-images'}">
    ${x.pics.map((k,i)=>`<div class="edit-photo">${btn('see',pathImg(k,'谷子图 '+(i+1)),'',i,'查看图片')}
     ${iconBtn('remove-pic','X','移除第 '+(i+1)+' 张图片','remove-photo',i,13)}
     ${i===0?'<small>封面</small>':btn('cover','设为封面','be-cover',i)}</div>`).join('')}
    ${x.pics.length<20?add:''}</div>
   <div class="photo-tips"><span>${x.pics.length?x.pics.length+' / 20 张 · 第一张为封面':'支持多张截图，也可以稍后补图'}</span>${x.pics.length<20?btn('photo-files',ic('FolderOpen',15)+'从文件选择','small-link'):''}</div>`;
}
function editView(){
  const e=S.edit,x=e.item;
  const hasQQ=x.channel==='QQ群';
  const plan=Collection.start(e),pre=plan.mode==='presale';
  const priceField=field('price',pre?'定金金额':'谷价','0.00',e.price,`required aria-required="true" inputmode="decimal" maxlength="11" enterkeyhint="done" style="width:${decimalWidth(e.price)}ch"`);
  return `${header(e.existing?'编辑谷子':'记一笔',e.existing?iconBtn('delete','Trash2','删除这条记录','plain danger-icon',x.id):'')}
    <section class="glass photo-form" id="editPhotos">${editPhotos()}</section>
    <section class="glass form-box">
     ${arrowRow('LibraryBig','番剧 / IP',x.ip?h(ipName(x.ip)):'','choose-series','搜索或新建 IP','required')}
     <label class="form-row required">${ic('Tag',19)}<span class="field-name">谷子名称</span>${field('name','谷子名称','如 夏日限定吧唧',x.name,'maxlength="500" required aria-required="true" enterkeyhint="next"')}</label>
     ${Collection.paymentHead(e)}
     <label class="form-row price-field required">${ic('Wallet',19)}<span class="field-name">${pre?'定金金额':x.group?'合购谷价':'总谷价'}</span>
       <div class="flex middle min grow">¥ ${priceField}</div></label>
     ${Collection.planBody(e)}
     ${Resale.quantityLine(e)}
     ${x.group?`<div class="bundle-info">${ic('Link2',16)}<span>同单合购，谷价、IP、下单日期和渠道会一起更新。</span>${btn('split','拆分','small-link')}</div>`:''}
    </section>
    <section class="glass form-box">
     ${arrowRow('ShoppingBag','购买渠道',h(x.channel),'choose-channel','选填，建议填写')}
     ${hasQQ?`<div class="qq-panel">
       <label class="qq-field">${ic('UsersRound',17)}${field('detail','群名或对方昵称','群名、群号或对方昵称（选填）',x.detail,'maxlength="500"')}
       </label>
     </div>`:''}
     ${arrowRow('CalendarDays','下单日期',x.day?M.periodLabel(x.day):'','date','选择下单日期','required')}
     ${pre&&!plan.settled?'':arrowRow('Package','到货状态',x.status?statusTag({...x,pre:undefined}):'','choose-status','请选择','required')}
    </section>
    <section class="glass form-box">
      ${Collection.roleField(e)}
      <label class="note-field"><span>${ic('NotebookPen',19)}备注</span><textarea data-field="note" aria-label="备注" maxlength="10000" rows="3" placeholder="选填，记录特典或其他细节">${h(x.note)}</textarea></label>
    </section>
    ${x.row?`<p class="source-line">原表第 ${x.row} 行 · 编辑只影响本机数据</p>`:''}`;
}
function option(act,key,text,selected=false,icon='',extra='') {
  return btn(act,`${icon?ic(icon,19):''}<span class="grow">${h(text)}</span>${extra}${selected?ic('Check',21,2.4):''}`,'option '+(selected?'on':''),key);
}
const sectionTitle=t=>`<h3 class="sheet-subhead">${h(t)}</h3>`;
function editOptions(s) {
  const status=s.type==='status';
  const arr=status?statuses():channels();
  const x=s.id?thing(s.id):S.edit.item;
  const current=status?x.status:x.channel;
  const ask=status?'其他到货状态':'其他购买渠道';
  return `<div class="choice-grid ${status?'statuses':''}">${arr.map(v=>{
      const t=status?`<i class="dot ${v===M.ARRIVED?'green':'orange'}"></i>`:'';
      return btn('field-option',t+h(v)+(v===current?ic('Check',15,2.5):''),'choice '+(v===current?'on':''),v);
    }).join('')}</div>
    <div class="custom-line">${field('custom',ask,ask,s.custom||'',`maxlength="${status?48:80}" enterkeyhint="done"`)}${btn('use-custom','使用','button-soft')}</div>
    ${status?'':btn('field-option','暂不填写渠道','text-muted wide')}
    ${status?'<p class="sheet-tip">除“已到货”外，所有状态都归入待到货。</p>':''}`;
}
function periodSheet(s) {
  let y=s.year;
  const years=unique([...activeYears(),y]).sort().reverse();
  const rows=page().type==='stats'&&page().ip?S.idx.byIP.get(page().ip)||[]:S.active;
  return `<div class="year-choose">${iconBtn('year-step','ChevronLeft','上一年','',-1,18)}
    <b>${y} 年</b>${iconBtn('year-step','ChevronRight','下一年','',1,18)}</div>
    <div class="scroll-x quick-years">${btn('period-choose','全部时间','chip','')}${years.map(k=>btn('year-pick',k+' 年','chip '+(k===y?'on':''),k)).join('')}${rows.some(x=>!x.day)?btn('period-choose','日期待补','chip','?'):''}</div>
    <div class="month-grid">${Array.from({length:12},(_,i)=>{
      const key=y+'-'+pad(i+1);
      const t=M.sum((page().type==='stats'||S.sheets.some(x=>x.type==='filter'&&x.f.basis==='paid'))?M.cashRows(rows,key):rows.filter(x=>x.day.startsWith(key)));
      return btn('period-choose',`<b>${i+1} 月</b><small>${t.count?cash(t.fen):'—'}</small>`,'month-tile '+(s.key===key?'on':''),key);
    }).join('')}</div>
    ${btn('period-choose','查看 '+y+' 全年','primary wide',y)}`;
}
function dateSheet(s) {
  const k=s.month,year=+k.slice(0,4),m=+k.slice(5);
  const lead=(new Date(year,m-1,1).getDay()+6)%7;
  const last=M.daysIn(year,m);
  return `<div class="year-choose">${iconBtn('date-step','ChevronLeft','上个月','',-1,18)}
    <b>${M.periodLabel(k)}</b>${iconBtn('date-step','ChevronRight','下个月','',1,18)}</div>
    <div class="calendar">${Array.from('一二三四五六日').map(v=>`<span>${v}</span>`).join('')}
    ${'<span></span>'.repeat(lead)}${Array.from({length:last},(_,i)=>{
      const d=k+'-'+pad(i+1);
      return btn('date-choose',i+1,'date-num '+(d===M.today()?'today ':'')+(d===s.day?'on':''),d,M.periodLabel(d));
    }).join('')}</div>
    <div class="custom-line date-input">${field('exactDate','输入'+(s.title||'日期'),'如 20261219',s.day,'maxlength="10" inputmode="numeric" enterkeyhint="done"')}${btn('date-written','确定','button-soft')}</div>
    <div class="dialog-actions">${['day','trade','paid','batchPaid'].includes(s.target)?btn('close','取消','outline'):btn('date-choose',Collection.dateTitle[s.target]?'清除日期':'不限日期','outline','')}${btn('date-choose','今天','primary',M.today())}</div>`;
}
function filterSheet(s) {
  const f=s.f;
  const range=(key,text)=>btn('set-period',h(text),'chip '+((!key&&!f.from&&!f.to&&!f.missingDay)||(key==='?'&&f.missingDay)||(key&&key!=='?'&&f.from===M.range(key).from&&f.to===M.range(key).to)?'on':''),key);
  const filters=(type,list,current)=>`<div class="chips">${[['','全部'],...list.map(v=>[v,v]),...(type==='filter-status'?(S.active.some(x=>!x.status&&!M.owing(x))?[['?','待确认']]:[]):[['?','未填渠道']])].map(([v,label])=>
    btn(type,h(label),'chip '+(current===v?'on':''),v)).join('')}</div>`;
  const toggle=(key,label)=>btn('toggle-filter',(f[key]?ic('Check',14,2.5):'')+label,'chip '+(f[key]?'on':''),key);
  const n=M.filter(S.active,f,S.idx).length;
  return `${!page().ip?arrowRow('LibraryBig','番剧 / IP',f.ip?h(ipName(f.ip)):'全部 IP','filter-ip'):''}
    ${Collection.filters(f)}
    <div class="sheet-headline">${sectionTitle(f.basis==='paid'?'付款时间':'下单时间')}${btn('filter-period',ic('CalendarDays',16)+'按月选择','small-link')}</div>
    ${S.active.some(x=>x.pre)?Collection.choice('col-basis',[['order','按下单日'],['paid','按付款日']],f.basis):''}
    <div class="chips">${range('','全部')}${range(M.today().slice(0,7),'本月')}${activeYears().slice(0,4).map(y=>range(y,y+' 年')).join('')}${S.active.some(x=>!x.day)?range('?','日期待补'):''}</div>
    <div class="range-inputs">${btn('date-from',h(f.from||'开始日期'),'date-select')}<span>至</span>${btn('date-to',h(f.to||'结束日期'),'date-select')}</div>
    ${f.payment==='owing'?'':sectionTitle('到货状态')+filters('filter-status',statuses(),f.status)}
    ${sectionTitle('购买渠道')}${filters('filter-channel',channels(),f.channel)}
    ${sectionTitle('更多条件')}<div class="chips">${toggle('star','已星标')}${S.active.some(x=>x.fen===null)?toggle('missingPrice','价格待补'):''}${toggle('hasNote','含备注或附图')}</div>
    <div class="filter-submit">${btn('filter-reset','重置','outline')}${btn('filter-ok',`查看 ${n} 条谷子`,'primary grow')}</div>`;
}
