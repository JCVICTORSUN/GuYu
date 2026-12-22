'use strict';
function header(title,actions='',back=true) {
  return `<header class="topbar ${back?'subbar':''}">${back?iconBtn('back','ArrowLeft','返回','plain'):''}<h1>${h(title)}</h1><div class="top-actions">${actions}</div></header>`;
}
function brand() {
  return `<div class="wordmark"><img src="logo.svg" alt="">谷屿</div>`;
}
const layoutButton=()=>S.layout==='grid'?iconBtn('layout','LayoutList','切换为列表'):iconBtn('layout','LayoutGrid','切换为网格');
const eye=()=>iconBtn('eye',S.hidden?'EyeOff':'Eye',S.hidden?'显示金额':'隐藏金额','eye','',17);
function counts(){
  const t=M.sum(S.active);
  const metric=(key,value,name)=>btn('metric',`<b>${value}</b><span>${name}${key==='waiting'?ic('ChevronRight',12,2.4):''}</span>`,'metric '+key,key);
  return metric('all',t.count,'谷子记录')+metric('owned',t.ips,'已收集 IP')+metric('waiting',t.waiting,'待到货');
}
function moneySize(fen){return S.hidden?'':fen>=100000000?'large-amount':fen>=10000000?'medium-amount':'';}
function homeHero(){
  const total=M.sum(S.active);
  return `<section class="hero">
    <div class="orbit"></div><img class="hero-art" src="island.svg" alt="" draggable="false">
    <div class="hero-heading">累计花费${eye()}</div>
    ${btn('tab',amount(total.fen),'hero-money '+moneySize(total.fen),'stats','查看花费统计')}
    <div class="metrics" id="counts">${counts()}</div>
  </section>`;
}
function ipSummary(id) {
  const p=series(id);
  if(!p)return '';
  const rows=S.idx.byIP.get(id)||[], t=M.sum(rows);
  const pic=M.order(rows,'desc').find(x=>x.pics.length)?.pics[0];
  return `<section class="ip-summary glass">
    <div class="flex middle gap">${avatar(p,pic,64)}<div class="grow min"><h2>${h(p.name)}</h2>${p.alias?`<p class="muted">${h(p.alias)}</p>`:''}</div>${S.demo?'':iconBtn('edit-ip','PencilLine','编辑 IP','plain',p.id,19)}</div>
    <div class="ip-totals">${btn('ip-stats',`<span>累计花费</span><b>${cash(t.fen)}${ic('ChevronRight',16)}</b>`,'',id)}
      <span><span>谷子记录</span><b>${t.count}</b></span><span><span>待到货</span><b>${t.waiting}</b></span>
    </div>
  </section>`;
}
function filterLabels(f,host=page()) {
  const labels=[];
  if(f.ip&&!host.ip) labels.push(['ip',ipName(f.ip)]);
  if(f.role||f.roleMissing)labels.push([f.roleMissing?'roleMissing':'role',Collection.roleLabel(f)]);
  if(f.payment)labels.push(['payment',M.paymentNames[f.payment]]);
  if(f.channel)labels.push(['channel',channelText(f.channel)]);
  if(f.status)labels.push(['status',statusText(f.status)]);
  if(f.missingDay||f.from||f.to)labels.push(['date',(f.basis==='paid'?'付款 · ':'')+M.rangeLabel(f)]);
  if(f.missingPrice)labels.push(['missingPrice','价格待补']);
  if(f.star)labels.push(['star','已星标']);
  if(f.hasNote)labels.push(['hasNote','含备注或附图']);
  return labels;
}
function listTools(meta,p=page(),list=S.list){
  const pieces=Resale.allQty(list);
  const f=p.f, labels=filterLabels(f,p);
  const seg=(id,name)=>btn('state',name,'segment '+(f.state===id?'on':''),id,name,`aria-pressed="${f.state===id}"`);
  const activeFilter=f.q||f.state||labels.length;
  const sortName={asc:'最早下单',desc:'最新下单',recent:'最近添加',high:'价格降序',low:'价格升序'}[f.sort];
  return `${Collection.shortcuts(p)}<div class="switch-row">
    <div class="segments">${seg('','全部')}${seg('pending','待到货')}${seg('arrived','已到货')}</div>
    ${btn('filter',ic('SlidersHorizontal',17)+'筛选'+(labels.length?`<i>${labels.length}</i>`:''),'filter-btn '+(labels.length?'on':''))}
  </div>
  ${labels.length?`<div class="filter-labels scroll-x">${labels.map(([key,label])=>btn('unset',h(label)+ic('X',13,2.4),'pill',key)).join('')}${btn('reset','清空','clear-text')}</div>`:''}
  <div class="list-caption">
    <div class="caption-main">${activeFilter||p.type==='results'?`<span>${meta.count} 条</span><em>·</em><strong>${cash(meta.fen)}</strong>`:`<h2>我的谷子</h2><span class="record-count">${meta.count}${pieces>meta.count?' 条 · '+pieces+' 件':''}</span>`}</div>
    <div class="list-buttons">${btn('sort',sortName+ic('ArrowDownUp',14),'sort-btn')}
      ${S.demo?'':btn('select',S.select?'取消':'管理','select-btn '+(S.select?'on':''),'',S.select?'取消多选':'批量管理谷子')}</div>
  </div>`;
}
function collectionView(p,list,limit){
  const home=p.type==='home',meta=M.sum(list);
  const tools=(home&&!p.search&&!S.demo?sampleButton():'')+(p.search?'':iconBtn('search','Search','搜索谷子'))+layoutButton();
  const top=home?`<header class="topbar">${brand()}<div class="top-actions">${tools}</div></header>`
    :header(p.ip?'IP 详情':p.label,tools);
  const search=p.search?searchbar('query',p.f.q,'搜索谷子、番剧、角色、渠道或备注',true):'';
  return `${top}${p.search?search:home?homeHero():p.ip?ipSummary(p.ip):''}
    <div id="listTools">${listTools(meta,p,list)}</div>
    <section id="results">${cards(p,list,limit)}</section>`;
}
function card(x,i){
  const p=series(x.ip), pending=M.pending(x)||M.owing(x), checked=S.select?.has(x.id);
  const pic=x.pics[0], more=x.pics.length-1;
  const title=x.name||p.name;
  const qty=M.quantity(x);
  const role=x.name ? [p.name,x.role].filter(Boolean).join(' · ') : x.role||x.channel||'';
  const caption=S.demo&&S.layout==='grid'?
    `<span>${h(p.name)}</span><span>${h(x.role)}</span>${pending?statusTag(x):''}`:h(role);
  const multi=S.select?`<span class="check-pic ${checked?'is-checked':''}">${ic(checked?'CircleCheck':'Circle',23,2.2)}</span>`:'';
  const badge=more>0?`<span class="more-photos">${ic('Images',12,2.1)}${x.pics.length}</span>`:'';
  const img=pic?pathImg(pic,title,'',false,i<6):`<div class="blank-art">${ic('Image',30,1.6)}</div>`;
  const status=statusTag(x);
  return btn('thing',`<div class="thumb">${img}${status}${badge}${multi}
     ${x.star?`<span class="star-badge">${ic('Star',14)}</span>`:''}</div>
    <div class="goods-content">
     <div class="goods-name"><b class="ell">${h(title)}</b>${qty>1?`<span class="qty-mark">×${qty}</span>`:''}${status}</div>
     <div class="goods-role ell">${caption||'&nbsp;'}</div>${Resale.badge(x)}
     ${x.part?'<div class="row-part">本期 · '+h(x.part)+'</div>':''}
     <div class="goods-foot"><div>${topPrice(x)}</div><time>${shortDate(x.partDay||x.day)}</time></div>
    </div>`,`goods ${!pending?'completed':''} ${checked?'chosen':''} ${M.owing(x)?'pre-order':''}`,
    x.id,`${title}，${role}，${cash(x.fen)}，${shortStatus(x)}`, S.select?'aria-pressed="'+!!checked+'"':'');
}
function cards(p=page(),list=S.list,limit=S.limit){
  if(!list.length) {
    const blank=!S.active.length || (p.ip && !S.idx.byIP.get(p.ip)?.length);
    return blank?empty('ShoppingBag','还没有谷子','选好番剧，写下名称和谷价，就能开始收藏。',btn('add',ic('Plus',18)+'记第一笔','primary',p.ip||'')):
      empty('SearchX','没有符合条件的谷子','试试换个关键词，或放宽筛选条件。',btn('reset','清空筛选','outline'));
  }
  return `<div class="cards ${S.layout} ${S.select?'selecting':''}">${list.slice(0,limit).map(card).join('')}</div>
    <div class="end" id="end">${endText(list,limit)}</div>`;
}
function endText(list=S.list,limit=S.limit){
  return limit>=list.length?`<span>已显示全部 ${list.length} 条</span>`:btn('more','显示更多','link-btn');
}
function moreCards(){
  const grid=$('.cards',main);
  if(!grid||S.limit>=S.list.length)return;
  const cut=S.limit;
  S.limit=page().limit=Math.min(S.limit+28,S.list.length);
  grid.insertAdjacentHTML('beforeend',S.list.slice(cut,S.limit).map((x,i)=>card(x,i+cut)).join(''));
  changeContent('#end',endText());
}
function ipRows(q,mode,sort,picker=false,selected=''){
  const rows=M.ipList(S.db,S.idx,q,mode,sort);
  const managing=!picker&&IPManager.active();
  const action=picker?'choose-ip':managing?'ip-pick':'ip';
  if(!S.db.series.length&&!q){
    return picker ? empty('LibraryBig','IP 库还是空的','先点上面的“新建 IP”，给喜欢的作品起个名字。') :
    empty('LibraryBig','还没有 IP','添加番剧或作品，以后记谷子时就能直接选。',btn('new-ip',ic('Plus',18)+'新建 IP','primary'));
  }
  return `<div class="ip-rows ${picker?'as-picker':''}">${rows.map(p=>btn(action,
    `${avatar(p,p.pic,picker?43:52)}<div class="ip-data"><b class="ell">${h(p.name)}</b>
      <span class="ell">${p.count?`${p.count} 条${p.waiting?`<em>·</em>${p.waiting} 条待到货`:''}`:'还没吃谷'}${p.alias?`<em>·</em>${h(p.alias)}`:''}</span></div>
     ${managing?IPManager.marker(p):picker?(selected===p.id?ic('Check',21,2.5):''):`<div class="ip-end">${p.count?`<strong>${cash(p.fen)}</strong>`:''}${ic('ChevronRight',16)}</div>`}`,
    'ip-row '+(selected===p.id?'chosen':''),p.id,'',
    managing?`role="checkbox" aria-checked="${S.select.has(p.id)}"`:'')).join('')||
    empty('SearchX',q?'没找到这个 IP':'没有符合条件的 IP','',picker||S.demo||managing?'':btn('new-ip',ic('Plus',17)+'新建 IP','outline',q.trim()))}</div>`;
}
function libraryResults(p=page()) {
  const sections=[['all','全部',S.db.series.length],['owned','有谷',M.sum(S.active).ips],['empty','未收集',S.db.series.length-M.sum(S.active).ips],['pending','待到货',M.sum(S.active.filter(M.pending)).ips]];
  return `<div class="lib-chips scroll-x">${sections.map(([key,name,n])=>btn('lib-mode',`${name}<small>${n}</small>`,'chip '+(p.mode===key?'on':''),key)).join('')}</div>
  <div class="sub-caption"><strong>${p.q?'搜索结果':'我的 IP'}</strong>${btn('ip-sort',h(ipSorts[p.sort])+ic('ArrowDownUp',14),'sort-btn')}</div>
  ${ipRows(p.q,p.mode,p.sort)}`;
}
const ipSorts={recent:'最近下单',cost:'花费最高',count:'记录最多',name:'名称排序'};
function libraryView(p){
  const controls=S.demo?'':(S.db.series.length?btn('ip-manage','管理','link-btn ip-manage','','管理 IP'):'')+
    btn('new-ip',ic('Plus',18,2.3)+'新建 IP','add-ip',p.q);
  return `${IPManager.active()?IPManager.toolbar():header('IP 库',controls,false)}
  ${searchbar('library',p.q,'搜索 IP 名称或别名')}
  <section id="libraryResults">${libraryResults(p)}</section>`;
}
function summaryChart(p,all) {
  const years=activeYears(), byYear=!p.period||p.period==='?';
  const key=p.period.slice(0,4);
  let buckets;
  if(byYear){
    buckets=years.slice().reverse().map(year=>({key:year,name:year,...M.sum(M.cashRows(all,year))}));
  } else {
    buckets=Array.from({length:12},(_,i)=>{
      const k=key+'-'+pad(i+1);
      return {key:k,name:(i+1)+'月',...M.sum(M.cashRows(all,k))};
    });
  }
  const max=Math.max(1,...buckets.map(b=>b.fen));
  const peak=buckets.find(b=>b.fen===max);
  if(byYear) return `<section class="glass chart-card"><div class="section-head"><h2>年度花费</h2><span>按实付日期</span></div>
    <div class="year-bars">${buckets.slice().reverse().map(b=>btn('period',
      `<div><b>${b.name} 年</b><span>${cash(b.fen)}${ic('ChevronRight',14)}</span></div><div class="track"><div style="width:${b.fen/max*100}%"></div></div>`,'year-row',b.key)).join('')}</div>
  </section>`;
  return `<section class="glass chart-card"><div class="section-head"><h2>${key} 年月度花费</h2>${btn('period',p.period.length===7?'查看全年':'切换年份'+ic('ChevronDown',13),'small-link',p.period.length===7?key:'picker')}</div>
    <div class="columns">${buckets.map(b=>btn('period',
      `<div class="col-track"><div class="col-fill" style="height:${b.fen/max*100}%"></div></div><span>${b.name.replace('月','')}</span>`,
      'month-col '+(p.period===b.key?'hot ':p.period.length===7?'dim ':'')+(b.fen===0?'zero':''),b.key,b.name+' '+cash(b.fen))).join('')}</div>
    <div class="chart-foot">${peak?`<span>${ic('TrendingUp',15)} ${peak.name}花费最高</span><b>${cash(peak.fen)}</b>`:'<span>本年尚无已填金额</span>'}</div>
    </section>`;
}
function ranks(p,rows,t) {
  const ip=p.rank==='ip';
  const list=M.breakdown(rows,x=>ip?x.ip:x.channel||'?');
  return `<section class="glass chart-card rank">
    <div class="section-head"><h2>花费排行</h2><div class="mini-seg">${btn('rank','按 IP',ip?'on':'','ip')}${btn('rank','按渠道',ip?'':'on','channel')}</div></div>
    ${list.slice(0,p.allRanks?list.length:6).map((r,i)=>{
      const name=ip?ipName(r.key):channelText(r.key), percent=t.fen?r.fen/t.fen*100:0;
      const pic=M.order(r.rows,'desc').find(x=>x.pics.length)?.pics[0];
      return btn('rank-detail',`<span class="rank-no">${pad(i+1)}</span>
        ${avatar({name},ip?pic:'',38)}<div class="rank-body min"><div><b class="ell">${h(name)}</b><strong>${cash(r.fen)}</strong></div>
        <div class="rank-proportion"><div class="track"><div style="width:${percent}%"></div></div><small>${r.count} 条 · ${percent.toFixed(1)}%</small></div></div>`,'rank-row',r.key);
    }).join('')||empty('ChartColumn','这段时间没有付款记录')}
    ${list.length>6?btn('more-ranks',(p.allRanks?'收起':'查看全部 '+list.length+' 项')+ic(p.allRanks?'ChevronUp':'ChevronDown',16),'expand'):''}
  </section>`;
}
function statsView(p){
  const source=p.ip?S.idx.byIP.get(p.ip)||[]:S.active;
  const rows=M.cashRows(source,p.period);
  const t=M.sum(rows);
  const trade=M.tradeSummary(source,p.period);
  const yearOptions=activeYears().slice(0,3);
  const year=p.period.slice(0,4);
  if(year && year!=='?' && !yearOptions.includes(year))yearOptions.unshift(year);
  return `${header('花费统计',btn('stats-ip',`<span class="ell">${p.ip?h(ipName(p.ip)):'全部 IP'}</span>${ic('ChevronDown',16)}`,'ip-switch'),false)}
   <div class="period-tabs scroll-x">
    ${btn('period','总览','time-chip '+(!p.period?'on':''),'')}
    ${yearOptions.map(y=>btn('period',y+' 年','time-chip '+(p.period===y?'on':''),y)).join('')}
    ${btn('period',ic('CalendarDays',16)+(p.period.length>4?M.periodLabel(p.period):'选月份'),'time-chip '+(p.period.length>4?'on':''),'picker')}
   </div>
   <section class="stats-hero hero">
     <div class="orbit"></div>
     <div class="hero-heading">${p.period?M.periodLabel(p.period)+'花费':'累计花费'}${eye()}</div>
     ${btn('stat-list',amount(t.fen),'hero-money '+moneySize(t.fen),'','查看谷子明细')}
     ${btn('stat-list','看明细'+ic('ArrowRight',15),'detail-link')}
     <div class="metrics">
       ${btn('stat-list',`<b>${t.count}</b><span>谷子记录</span>`,'metric')}
       ${btn('stat-list',`<b>${t.ips}</b><span>涉及 IP</span>`,'metric')}
       ${btn('stat-list',`<b>${t.waiting}</b><span>待到货${ic('ChevronRight',12)}</span>`,'metric waiting','pending')}
     </div>
   </section>
   <div class="stats-hints">${ic('Info',14)}<span>按实付日期统计，合购计一次${t.missing?'，':''}${t.missing?btn('stat-list',t.missing+' 条价格待补','tiny-link','missing'):''}</span>
   ${!p.period&&t.undated?btn('stat-list',t.undated+' 条日期待补'+ic('ChevronRight',12),'tiny-link push','undated'):''}</div>
   ${Resale.statsLink(p,source)}
   ${trade.qty?`<section class="glass sale-summary stats-trade-summary"><div class="sale-summary-top"><span>出谷统计</span><small>按成交日期 · ${trade.qty} 件</small></div><div class="trade-metrics"><span><b>${cash(trade.received)}</b><small>售出实收</small></span><span><b>${trade.paid===null?'待分摊':cash(trade.paid)}</b><small>对应买入成本</small></span><span><b>${trade.delta===null?'待分摊':cash(trade.delta)}</b><small>${trade.delta===null?'净支出待补':trade.delta<0?'净支出':'差额'}</small></span></div></section>`:''}
   ${S.active.length ? summaryChart(p,source)+ranks(p,rows,t) : empty('ChartColumn','还没有花费记录','记下第一笔后，就能按月份、IP 和渠道查看花费。',sampleButton())}
   ${p.ip?btn('stats-reset','返回全部 IP','outline wide'):''}`;
}
function itemView() {
  const x=thing(page().id),p=series(x.ip);
  const images=x.pics;
  const fieldRow=(icon,name,value,action='',key='')=>{
    const body=`${ic(icon,18)}<span>${h(name)}</span><b>${value}</b>${action?ic('ChevronRight',15):''}`;
    return action?btn(action,body,'detail-row',key):`<div class="detail-row">${body}</div>`;
  };
  const actions=x.deleted||S.demo?'':iconBtn('star','Star',x.star?'取消星标':'添加星标',x.star?'gold':'',x.id)+iconBtn('item-menu','Ellipsis','更多操作','',x.id);
  const group=x.group?(S.idx.groups.get(x.group)||[]).filter(a=>a.id!==x.id):[];
  return `${header(x.deleted?'已删除的谷子':'谷子详情',actions)}
    <section class="detail-photos">
    ${images.length?`<div class="photo-rail">${images.map((key,i)=>btn('see',pathImg(key,p.name,'',true,i===0),'detail-image',i,'放大第 '+(i+1)+' 张图片')).join('')}</div>
      <span class="zoom-hint">${ic('ZoomIn',15)} ${images.length>1?`<span id="detailIndex">1</span> / ${images.length}`:'查看大图'}</span>`:`<div class="blank-art">${ic('ImageOff',40,1.4)}未添加图片</div>`}
    </section>
    ${images.length>1?`<div class="photo-strip scroll-x">${images.map((k,i)=>btn('go-image',pathImg(k,'图片 '+(i+1)),i===0?'on':'',i)).join('')}</div>`:''}
    <section class="glass item-info">
      <div class="item-money"><div>${topPrice(x)}</div>${x.deleted||S.demo||M.owing(x)?statusTag(x):btn('item-status',statusTag(x)+ic('ChevronDown',15),'change-status',x.id)}</div>
      <h2>${h(x.name||p.name)}</h2>
      ${x.role?`<p class="role-line">${h(x.role)}</p>`:''}
      ${Resale.avgLine(x)}
      ${Collection.breakdown(x)}
      ${Resale.detailAction(x)}
      <div class="detail-rows">
       ${fieldRow('LibraryBig','所属 IP',h(p.name),x.deleted?'':'ip',p.id)}
       ${fieldRow('ShoppingBag','购买渠道',h(x.rawChannel||[x.channel,x.detail].filter(Boolean).join(' · ')||'未填写'))}
       ${fieldRow('CalendarDays','下单日期',x.day?M.periodLabel(x.day):'未填写')}
       ${x.priceNote?fieldRow('ReceiptText','原表价格',S.hidden?'••••':h(x.priceNote)):''}
      </div>
    </section>
    ${x.note||images.length>1?`<section class="glass note-card"><h3>${ic('NotebookPen',18)}备注与附图</h3>${x.note?`<p>${h(x.note)}</p>`:''}
      ${images.length>1?`<div class="attached">${images.slice(1).map((k,i)=>btn('see',pathImg(k,'附图 '+(i+1)),'',i+1)).join('')}</div>`:''}</section>`:''}
    ${x.group?`<section class="glass note-card"><h3>${ic('Link2',18)}合购记录</h3><p>这笔合购共 ${cash(x.fen)}，统计时仅计一次。修改谷价、IP、日期和渠道会同步到同单记录。</p>
      ${group.map(a=>btn('thing',pathImg(a.pics[0],a.role)+`<span class="ell">${h(a.role||p.name)}</span>${statusTag(a)}${ic('ChevronRight',15)}`,'group-row',a.id)).join('')}</section>`:''}
    <p class="source-line">${S.demo?'实物示例 · 原购买记录':x.row?'来源于 Excel 第 '+x.row+' 行':'本机添加'} · 谷价不含邮费和手续费</p>`;
}
function rowLink(icon,title,act,subtitle='',key='',tint='',trailing=''){
  return btn(act,`<span class="menu-icon ${tint}">${ic(icon,20)}</span><div class="grow min"><b>${h(title)}</b>${subtitle?`<small>${h(subtitle)}</small>`:''}</div>${trailing?`<span class="menu-end">${h(trailing)}</span>`:''}${ic('ChevronRight',16)}`,'menu-row',key);
}
function meView(){
  const total=M.sum(S.active), trash=S.db.items.length-S.active.length,owe=S.active.filter(M.owing).length;
  return `${header('我的','',false)}
  <section class="glass profile profile-person">
    <div class="app-logo"><img src="logo.svg" alt=""></div>
    <div class="grow min"><h2>${h(S.nickname)}</h2><p>${ic('LockKeyhole',13)} 仅保存在本机</p></div>
    ${iconBtn('rename','PencilLine','修改用户名','', '',18)}
  </section>
  <h3 class="group-title">我的收藏</h3>
  <section class="glass menu-list">
    ${rowLink('Star','星标谷子','me-list','','stars','sun',String(S.active.filter(x=>x.star).length))}
    ${rowLink('Package','待到货','me-list','','pending','peach',String(total.waiting))}
    ${owe?rowLink('Wallet','待补尾款','me-list','','owing','purple',String(owe)):''}
    ${total.missing?rowLink('ReceiptText','价格待补','me-list','','missing','purple',String(total.missing)):''}
    ${total.undated?rowLink('CalendarDays','日期待补','me-list','','undated','teal',String(total.undated)):''}
    ${Resale.myRow()}
    ${rowLink('Trash2','回收站','trash','','','grey',String(trash))}
  </section>
  <h3 class="group-title">数据管理</h3>
  <section class="glass menu-list">
    ${rowLink('DatabaseBackup','备份到本地','backup',S.lastBackup?'上次导出于 '+S.lastBackup:'完整记录和图片，换机前请先备份')}
    ${rowLink('FileArchive','从备份恢复','restore','仅支持谷屿导出的 ZIP 文件','','purple')}
    ${S.prior?rowLink('History','恢复前的副本','previous','可撤回上一次恢复或清理副本','','peach'):''}
    ${rowLink('FileSpreadsheet','导出表格明细','export-csv','可用 Excel 打开，不包含图片','','teal')}
  </section>
  <p class="local-note">${ic('ShieldCheck',16)}<span>收藏仅保存在本机。卸载或清除数据会丢失修改，请定期备份并妥善保管。</span></p>
  <section class="glass menu-list">
    ${rowLink('Images','看看示例','sample','仅供浏览，不影响你的收藏','','purple')}
    ${rowLink('BookOpen','新手引导','tour','','','teal')}
    ${rowLink('CircleHelp','记录与统计说明','help')}
    ${Telemetry.menu()}
  </section>
  <section class="glass menu-list policy-links">
    ${Updates.row()}
    ${Telemetry.privacyRow()}
    ${rowLink('ShieldCheck','隐私政策','privacy','','','teal')}
    ${rowLink('ReceiptText','用户协议','terms')}
    ${rowLink('ListChecks',ownList[0],'own-list','','','purple')}
    ${rowLink('Share2',shareList[0],'share-list','','','teal')}
    ${rowLink('Info','关于谷屿','about','','','grey','v1.4.0')}
  </section>
  <p class="signed">由 JCVICTOR 开发</p>`;
}
function trashView(){
  const items=S.db.items.filter(x=>x.deleted).sort((a,b)=>b.deleted-a.deleted);
  return `${header('回收站',items.length?btn('empty-trash','清空','link-btn red'):'')}
   ${items.length?`<p class="explanation">删除的谷子不参与统计。点开记录可以恢复或彻底删除。</p>
    <div class="cards list">${items.map(card).join('')}</div>`:empty('Trash2','回收站是空的')}`;
}
