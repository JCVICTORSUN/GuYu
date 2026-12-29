'use strict';
// Purchase quantities, independent cross-platform listings and actual sales.
// Only a saved sale consumes stock. No network or account integration.
const Resale=(()=>{
  const platforms=['闲鱼','QQ群','微信群','线下'];
  const MAX=M.MAX_PIECES;
  const money=v=>v===null?'—':S.hidden?'••••':(v<0?'−':'')+'¥'+M.money(Math.abs(v));
  const signed=v=>v===null?'—':S.hidden?'••••':(v>0?'+':'')+money(v);
  const allQty=rows=>rows.reduce((n,x)=>n+M.quantity(x),0);
  const time=(a,b)=>a.day===b.day?0:a.day>b.day?-1:1;
  const validPrice=value=>{try{return M.parseFen(value);}catch{return null;}};
  const validQty=value=>{try{return M.parseCount(value);}catch{return 0;}};
  const averageCaption=x=>M.owing(x)?'待补尾款':x.fen===null?'待补买入价':
    x.group?(S.idx.costs.get(x.id)?.kind==='custom'?'分摊均价':'估算均价'):'买入均价';
  const increment=(key,count,max=MAX,label='购买数量')=>{
    const step=(dir,img,word)=>btn('step-qty',ic(img,18,2.3),'step-key',key+dir,word+label);
    return `<span class="quantity-box" data-quantity="${key}">${step('-','Minus','减少')}
      ${field(key,label,'1',count,`inputmode="numeric" maxlength="5" enterkeyhint="done" aria-valuemin="1" aria-valuemax="${max}"`)}
      ${step('+','Plus','增加')}</span>`;
  };
  function average(e){
    let n=validQty(e.count??M.quantity(e.item)),price=validPrice(e.price);
    if(!n)return '<span class="warning">数量请填 1 到 99999 的整数</span>';
    if(n===1)return '';
    if(e.item.group){
      if(price===null)return '填写合购总价后，按同单购买件数估算';
      const rows=S.db.items.filter(x=>x.group===e.item.group).map(x=>x.id===e.item.id?{...x,qty:n}:x);
      const pos=rows.findIndex(x=>x.id===e.item.id);
      if(pos<0)return '';
      const custom=rows[pos].fen===price&&S.idx.costs.get(e.item.id)?.kind==='custom';
      const amount=custom?rows[pos].groupCost:M.equalShares(rows,price)[pos];
      return '<span>合购 · 本款 '+n+' 件</span><strong>'+(custom?'分摊':'估算')+'均价 '+money(Math.round(amount/n))+' / 件</strong>';
    }
    if(e.plan?.mode==='presale'){
      if(!e.plan.settled||price===null||validPrice(e.plan.balance)===null)return '补齐尾款后，按实际总价计算均价';
      price+=validPrice(e.plan.balance);
    }
    if(price===null)return '填入这批谷子的总价，自动计算均价';
    return `<span>复数 · ${n} 件</span><strong>均价 ${price%n?'≈ ':''}¥${M.money(Math.round(price/n))} / 件</strong>`;
  }
  function quantityLine(e){
    return `<div class="form-row qty-line">${ic('Boxes',19)}<span class="field-name">数量</span>
      ${increment('qty',e.count??M.quantity(e.item))}</div>
      <div id="buyAvg" class="average-line" aria-live="polite">${average(e)}</div>`;
  }
  const avgLine=x=>{
    const q=M.quantity(x);
    if(q===1)return '';
    return `<div class="item-pieces">${ic('Boxes',15)}<b>复数 ${q} 件</b>
      <span>${M.owing(x)?'补款后计算均价':x.fen===null?'均价待补':averageCaption(x)+' '+(S.idx.costs.get(x.id)?.fen%q&&!S.hidden?'≈ ':'')+money(M.unitCost(x,S.idx.costs))+' / 件'}</span></div>`;
  };
  function summary(x){
    const st=M.stock(x);
    if(!st.left)return '已全部售出';
    if(st.ads&&st.moved)return '待卖 · 剩 '+st.left+' 件';
    if(st.ads)return st.ads>1?st.ads+' 处挂单':'待卖';
    if(st.moved)return '已售 '+st.moved+' 件';
    return '';
  }
  function badge(x){
    const label=summary(x);
    return label?`<span class="resale-flag ${M.stock(x).left?'':'gone'}">${label}</span>`:'';
  }
  function detailAction(x){
    if(S.demo||x.deleted)return '';
    const s=M.stock(x),desc=s.ads||s.deals?
      [s.ads?s.ads+' 处挂单':'',s.deals?'已售 '+s.moved+' 件':'',!s.left?'已售完':''].filter(Boolean).join(' · '):'挂单或登记售出';
    return btn('res-item',`<span class="res-mark">${ic('ArrowLeftRight',18)}</span>
      <b>出谷管理</b><span class="res-note">${desc}</span>${ic('ChevronRight',16)}`,'res-action',x.id);
  }
  function myRow(){
    const ads=S.active.filter(x=>x.offers?.length).length;
    const deals=S.active.reduce((sum,x)=>sum+M.stock(x).moved,0);
    return rowLink('ArrowLeftRight','出谷管理','res-hub','','','teal',
      [ads?ads+' 款待卖':'',deals?deals+' 件已售':''].filter(Boolean).join(' · '));
  }
  const thumb=x=>`<span class="res-thumb">${x.pics[0]?pathImg(x.pics[0],x.name||ipName(x.ip)):ic('Image',24)}</span>`;
  const nameOf=x=>h(x.name||x.role||ipName(x.ip));
  const roleOf=x=>h([ipName(x.ip),x.role].filter(Boolean).join(' · '));
  function smallHeader(x,extra=''){
    return `<div class="res-product">${thumb(x)}<div class="min grow">
      <b class="ell">${nameOf(x)}</b><div class="ell">${roleOf(x)}</div>
      <small>${extra||('买入 '+M.quantity(x)+' 件 · '+(x.group?'合购总价 ':M.quantity(x)>1?'均价 ':'谷价 ')+money(x.group?x.fen:M.unitCost(x)))}</small></div></div>`;
  }
  function moneyMetric(title,value){return `<span><b>${value}</b><small>${title}</small></span>`;}
  function openHub(mode='',period='',ip='',review=''){
    if(!mode)mode=S.active.some(x=>x.offers?.length)?'listed':S.active.some(x=>x.sales?.length)?'sold':'stock';
    push({type:'deals',mode,q:'',period,ip,order:'newest',review});
  }
  function dealPage(p){
    const controls=S.demo?'':iconBtn('res-export','FileDown','导出全部出谷明细','plain');
    return `${header('出谷管理',controls)}
      ${searchbar('trades',p.q,'搜谷子、IP、角色或平台')}
      <div id="dealResults">${dealResults(p)}</div>`;
  }
  function dealResults(p){
    const all=p.ip?(S.idx.byIP.get(p.ip)||[]):S.active;
    const terms=p.q.trim().split(/\s+/).map(M.norm).filter(Boolean);
    const has=(x,more='')=>{
      if(!terms.length)return true;
      const text=M.norm([ipName(x.ip),series(x.ip)?.alias,x.name,x.role,more].join('|'));
      return terms.every(k=>text.includes(k));
    };
    const open=M.order(all.filter(x=>M.stock(x).left&&has(x)),'desc');
    // A query for one marketplace should not quote another platform's
    // lower price. Group only matching offers; stock still belongs to x.
    const quotes=new Map();
    for(const x of all){
      const hits=M.offers(x).filter(r=>has(x,r.platform+' '+r.note));
      if(hits.length)quotes.set(x,hits.sort(time));
    }
    const ads=Array.from(quotes.keys()).sort((x,y)=>time(quotes.get(x)[0],quotes.get(y)[0]));
    const sold=p.mode==='sold',listed=p.mode==='listed';
    const matches=sold?M.tradeSummary(all,p.period,S.idx.costs).rows.filter(({x,r})=>has(x,r.platform+' '+r.note)):[];
    const sales=M.sortSales(matches.filter(t=>!p.review||(p.review==='missing'?t.paid===null:t.kind==='estimate')),p.order);
    const segment=(key,label)=>btn('res-mode',label,'segment '+(key===p.mode?'on':''),key,label,'aria-pressed="'+(key===p.mode)+'"');
    const tabs=S.demo?'<p class="res-small">示例成交 · 售价与费用仅用于演示</p>':`<div class="segments deal-tabs">${segment('listed','待卖') }${segment('sold','已售') }${segment('stock','可出谷')}</div>`;
    const meta=sold?SalesReview.overview(p,M.summarizeSales(sales)):'';
    const matched=sold?sales:listed?ads:open;
    const count=sold?sales.length+' 笔成交':listed?ads.length+' 款待卖':open.length+' 款可出';
    const why=sold?btn('review-sort',M.saleOrders[p.order]+ic('ArrowDownUp',15),'sort-btn deal-sort','','成交排序，'+M.saleOrders[p.order])
      :'<span>'+(listed?'同款多平台只计一次':'选一款记挂单或成交')+'</span>';
    const cue=`<div class="market-caption"><b>${count}</b>${why}</div>`;
    const choose=btn('res-mode','从收藏里选'+ic('ChevronRight',15),'button-soft','stock');
    const none=!S.active.length?empty('ShoppingBag','还没有谷子','收藏里的谷子都可以在这里登记出谷。',btn('add',ic('Plus',17)+'记一笔','primary')):
      sold&&p.review?empty('CircleCheck','当前范围没有需要核对的成交','',btn('review-filter','查看全部成交','outline')):
      p.q||p.ip||sold&&p.period?empty('SearchX','没有符合条件的记录','',btn('res-clear','清空筛选','outline')):
      sold?empty('Coins','还没有成交','在谷子详情中记录售出后，这里会显示实收。',choose):
      listed?empty('Tags','暂时没有挂单','同一款可以在不同平台设置不同价格。',choose):
      empty('PackageCheck','已全部售出','成交明细可以在「已售」中查看。');
    const card=(x,line=null)=>{
      const s=M.stock(x),ad=quotes.get(x)||[];
      const prices=ad.map(a=>a.fen),low=prices.reduce((n,v)=>Math.min(n,v),M.MAX_PRICE);
      const price=line?money(line.net):listed?money(low)+(prices.some(f=>f!==low)?' 起':''):money(M.unitCost(x,S.idx.costs));
      const desc=line?line.r.platform+' · '+line.r.qty+' 件 · '+shortDate(line.r.day,true)
        :listed?unique(ad.map(a=>a.platform)).join(' / ')+' · 剩 '+s.left+' 件':ipName(x.ip)+' · 剩 '+s.left+' 件';
      const cost=line?SalesReview.rowCost(line,p.order):'';
      const second=line?SalesReview.difference(line):'<small>'+(listed?'标价 / 件':averageCaption(x))+'</small>';
      return btn('res-item',`${thumb(x)}<span class="grow min"><b class="ell">${nameOf(x)}</b><small class="ell">${h(desc)}</small>${cost}</span>
        <span class="res-amount"><b>${price}</b>${second}</span>${ic('ChevronRight',15)}`,
        'market-row'+(line?' sold-row':''),x.id,'',line?'data-sale="'+h(line.r.id)+'"':'');
    };
    const max=p.limit||36;
    const list=matched.length?`<div class="glass market-items">${matched.slice(0,max).map(v=>sold?card(v.x,v):card(v)).join('')}</div>
        ${matched.length>max?btn('res-more','显示更多','link-btn wide'):''}`:none;
    return tabs+(p.ip?btn('res-no-ip',h(ipName(p.ip))+ic('X',14),'pill res-unset'):'')+meta+cue+list+
      `<p class="res-small">仅记录你在其他平台的出谷情况，不会发布商品或发起交易。</p>`;
  }

  function platformLogo(name){
    const index=platforms.indexOf(name);
    return `<span class="platform-mark tone-${index<0?4:index}">${index===1?'QQ':h(Array.from(name)[0])}</span>`;
  }
  function postageText(r){
    return [M.SHIPPING[r.ship],r.buyerPost?'另收 '+money(r.buyerPost):'',r.post?'寄出 '+money(r.post):'',r.fee?'手续费 '+money(r.fee):''].filter(Boolean).join(' · ');
  }
  function offerCard(r){
    return `<section class="glass resale-card">
      <div class="offer-top">${platformLogo(r.platform)}
       <div class="offer-title grow min"><b>${h(r.platform)}</b><small>${shortDate(r.day,true)} 挂单</small></div>
       <div class="offer-price"><b>${money(r.fen)}</b><small>每件 · 挂 ${r.qty} 件</small></div>
      </div>
      <div class="entry-detail">${postageText(r)}${r.note?'<p>'+h(r.note)+'</p>':''}</div>
      <div class="offer-foot"><span>预计实收 <b>${money(M.net(r,true))}</b></span>
       <div>${btn('res-edit-offer','编辑','button-soft slim',r.id)}${btn('res-convert','标记售出','primary slim',r.id)}</div>
      </div>
    </section>`;
  }
  function soldCard(line,focus){
    const {r}=line;
    return `<section class="glass resale-card sold-card${r.id===focus?' chosen-deal':''}">
      <div class="offer-top">${platformLogo(r.platform)}
       <div class="offer-title grow min"><b>${h(r.platform)}</b><small>${shortDate(r.day,true)} · 售出 ${r.qty} 件</small></div>
       <div class="offer-price"><b>${money(line.net)}</b>${SalesReview.difference(line)}</div>
      </div>
      <div class="entry-detail">成交 ${money(r.fen)} · ${postageText(r)}${r.note?'<p>'+h(r.note)+'</p>':''}</div>
      <div class="offer-foot"><span>${SalesReview.costText(line)}</span>
      ${S.demo?'':btn('res-edit-sale',ic('PencilLine',14)+'编辑','button-soft slim',r.id)}</div>
    </section>`;
  }
  function itemPage(p){
    const x=thing(p.id),s=M.stock(x),remaining=s.left;
    const cards=M.offers(x).slice().reverse().sort(time).map(offerCard).join('');
    const moved=M.saleRows(x,S.idx.costs).reverse().map(t=>soldCard(t,p.focus)).join('');
    return `${header('出谷管理',iconBtn('res-help','CircleHelp','出谷说明','plain'))}
      <section class="glass res-overview">
        ${smallHeader(x)}
        <div class="res-counters">${moneyMetric('剩余',s.left+' 件')}${moneyMetric('已售',s.moved+' 件')}${moneyMetric('累计实收',money(s.received))}</div>
        ${SalesReview.costButton(x)}
      </section>
      ${cards?`<div class="res-title"><h2>待卖 <em>${s.ads}</em></h2><span>${s.ads>1?'多处挂单共用库存':'按标价和费用预估'}</span></div>${cards}`:''}
      ${moved?`<div class="res-title"><h2>已售 <em>${s.deals}</em></h2><span>${remaining?'按成交日期':'这款已全部售出'}</span></div>${moved}`:''}
      ${!cards&&!moved?`<div class="res-empty">
        <div class="price-tag-art">${ic('Tags',38,1.75)}</div>
        <h2>准备出这款谷子？</h2>
        <p>还在等买家，点「添加挂单」。<br>已经成交，直接「记录售出」。</p>
        <small>同一款可以同时挂在多个平台。</small>
      </div>`:''}
      ${remaining&&s.ads?'<p class="res-small">其他平台也在卖？点「添加挂单」单独设置价格和邮费。</p>':''}`;
  }
  const platformOf=p=>M.platformName((p.custom?p.customName:p.platform).trim());
  const xianyuSale=p=>p.kind==='sales'&&platformOf(p)==='闲鱼';
  // Keep the manual value (including zero) separate from other platforms.
  // A null override means the live estimate follows the sale total.
  const feeText=p=>xianyuSale(p)?p.xyFee??M.decimal(M.xianyuFee(validPrice(p.price))):p.fee;
  function feeHelp(p){
    if(!xianyuSale(p))return (p.ship==='extra'?'商品价不含邮费。买家另付填入另收邮费，寄件花费填入寄件费。':p.ship==='included'?'商品价已包邮，只扣你支付的寄件费和手续费。':'自提不计邮费。')+' 费用按整单填，留空按 0 元。';
    const shipping={included:'包邮，扣除实际寄件费',extra:'另收邮费计入实收，寄件费另扣',local:'自提不计邮费'}[p.ship];
    const mode=p.xyFee===null?'<span>自动估算，可修改</span>':btn('res-fee-auto','恢复自动','fee-reset','','恢复按 0.6% 自动估算');
    return `<div class="fee-reference">参考：闲鱼个人卖家 0.6% · 鱼小铺 1.6%</div>
      <div class="fee-explain"><span>${shipping}</span>${mode}</div>`;
  }
  function openForm(kind,id='',source=''){
    if(S.draft){show({type:'draft',next:()=>openForm(kind,id,source)});return;}
    const x=thing(page().id),listed=kind==='offers',prior=(x[kind]||[]).find(a=>a.id===id);
    const ad=M.offers(x).find(a=>a.id===source),r=prior||ad;
    if(id&&!prior||source&&!ad)throw Error('记录已发生变化，请重新选择');
    const limit=Math.min(M.stock(x).left+(!listed&&prior?prior.qty:0),ad?ad.qty:MAX);
    if(limit<1)throw Error('这款已全部售出');
    const custom=r?!platforms.includes(r.platform):false;
    const number=k=>r&&r[k]?M.decimal(r[k]):'';
    const q={type:'quote',item:x.id,kind,source,editing:!!prior,entry:prior?.id||idFor('q'),limit,
      platform:r?.platform||'闲鱼',custom,customName:custom?r.platform:'',count:String(r?.qty||1),
      price:r?M.decimal(ad?M.gross(ad,true):r.fen):'',auto:!!ad,rate:ad?.fen,
      ship:r?.ship||'included',post:number('post'),buyerPost:number('buyerPost'),fee:number('fee'),
      note:r?.note||'',day:prior?.day||(ad?.day>M.today()?ad.day:(x.day>M.today()?x.day:M.today())),
      xyFee:null,dirty:false};
    if(xianyuSale(q)){
      // Preserve settled legacy amounts and explicit listing fees on conversion.
      const keep=prior?prior.feeMode!=='auto'||prior.fee!==M.xianyuFee(prior.fen):ad&&(ad.fee||ad.feeMode==='manual');
      if(keep)q.xyFee=M.decimal(r.fee);
      q.fee='';
    }else if(r?.feeMode==='manual'&&!r.fee)q.fee='0.00';
    push(q);
  }
  const fieldWidth=v=>Math.max(1,Math.min(11.5,(v||'0.00').length+.35));
  function priceRow(key,label,value,required=false,placeholder='0.00'){
    return `<label class="form-row money-row ${required?'required main-price':''}">${ic(key==='trade-fee'?'ReceiptText':key==='trade-price'?'Wallet':'Truck',18)}
     <span class="field-name">${label}</span><span class="res-currency">¥</span>
     ${field(key,label,placeholder,value,`inputmode="decimal" maxlength="11" enterkeyhint="done" style="width:${fieldWidth(value)}ch" ${required?'required':''}`)}</label>`;
  }
  function picker(action,values,chosen,cls=''){
    return `<div class="trade-chips ${cls}">${values.map(([key,label])=>btn(action,h(label),'trade-chip '+(chosen===key?'on':''),key,label,'aria-pressed="'+(chosen===key)+'"')).join('')}</div>`;
  }
  const quoteTitle=p=>p.kind==='offers'?p.editing?'编辑挂单':'添加挂单':p.editing?'编辑成交':'记录售出';
  function quotePage(p){
    const x=thing(p.item),ad=p.kind==='offers';
    const label=ad?'挂单数量':'售出数量';
    const keys=platforms.concat('其他').map(v=>[v,v]);
    return `${header(quoteTitle(p),p.editing?btn('res-remove',ad?'下架':'删除','link-btn red'):'')}
      <div class="glass res-form-product">${smallHeader(x,'本次最多 '+p.limit+' 件'+(M.unitCost(x,S.idx.costs)!==null?' · '+averageCaption(x)+' '+money(M.unitCost(x,S.idx.costs)):''))}</div>
      <section class="glass form-box">
        <div class="trade-options"><b>出谷平台</b>
        ${picker('res-platform',keys,p.custom?'其他':p.platform,'platforms')}
        ${p.custom?field('trade-platform','其他平台','填写平台名称',p.customName,'maxlength="80" class="res-custom" enterkeyhint="done"'):''}</div>
        <div class="form-row qty-line">${ic('Boxes',19)}<span class="field-name">${label}</span>
          ${increment('trade-qty',p.count,p.limit,label)}</div>
        ${priceRow('trade-price',ad?'标价 / 件':'成交总价',p.price,true)}
        <div id="tradePriceHint" class="trade-price-hint">${hint(p)}</div>
        ${arrowRow('CalendarDays',ad?'挂单日期':'成交日期',M.periodLabel(p.day),'res-date')}
      </section>
      <section class="glass form-box">
        <div class="trade-options"><b>邮费方式</b>
          ${picker('res-ship',Object.entries(M.SHIPPING),p.ship)}
        </div>
        ${p.ship==='extra'?priceRow('trade-buyer','另收邮费',p.buyerPost):''}
        ${p.ship!=='local'?priceRow('trade-post',ad?'预计寄件费':'实际寄件费',p.post):''}
        ${priceRow('trade-fee','手续费',feeText(p))}
        <div class="field-help" id="tradeFeeHelp">${feeHelp(p)}</div>
      </section>
      <section class="glass form-box"><label class="note-field"><span>${ic('NotebookPen',18)}备注</span>
        <textarea rows="2" maxlength="500" data-field="trade-note" aria-label="出谷备注" placeholder="选填，记录挂单或成交细节">${h(p.note)}</textarea></label></section>
      <p class="res-small">${ad?'只保存在本机，挂单不会扣减库存。':'保存后扣减库存，其他挂单最多保留剩余件数。售完会结束本机挂单，请自行在各平台下架。'}</p>`;
  }
  function hint(p){
    const n=validQty(p.count),price=validPrice(p.price);
    if(n<1||n>p.limit)return `<span class="warning">本次可填 1 到 ${p.limit} 件</span>`;
    if(p.kind==='offers')return price!==null?`共 ${n} 件 · 合计 ¥${M.money(n*price)}`:'按单件填写标价，可在其他平台单独定价';
    if(price!==null&&n>1)return '共 '+n+' 件 · 成交均价 '+(price%n?'≈ ':'')+'¥'+M.money(Math.round(price/n))+' / 件';
    return p.source?'已带入挂单价格，成交金额可修改':'填写本次售出的商品总价';
  }
  function readQuote(p){
    const amt=(value,label,required=false)=>{
      let num;
      try{num=M.parseFen(value);}catch{throw Error(label+'请填非负金额，最多两位小数');}
      if(required&&num===null)throw Error('请填写'+label);
      return num??0;
    };
    const ad=p.kind==='offers',qty=M.parseCount(p.count);
    if(qty>p.limit)throw Error('本次最多可填 '+p.limit+' 件');
    const r={id:p.entry,platform:platformOf(p),day:p.day,qty,
      fen:amt(p.price,ad?'标价':'成交总价',true),ship:p.ship,
      buyerPost:p.ship==='extra'?amt(p.buyerPost,'另收邮费'):0,post:p.ship==='local'?0:amt(p.post,'寄件费'),
      fee:amt(feeText(p),'手续费'),note:p.note.trim()};
    if(xianyuSale(p))r.feeMode=p.xyFee===null?'auto':'manual';
    else if(ad&&r.platform==='闲鱼'&&p.fee.trim())r.feeMode='manual';
    if(M.gross(r,ad)>M.MAX_PRICE)throw Error('总价不能超过 99999999.99 元');
    return r;
  }
  function estimate(p){
    try{
      const r=readQuote(p),n=M.net(r,p.kind==='offers');
      return (n<0?'−':'')+'¥'+M.money(Math.abs(n));
    }catch{return '—';}
  }
  function footer(p){
    if(p.type==='selling'&&M.stock(thing(p.id)).left)
      return `<div class="action-bar res-dock">${btn('res-offer',ic('Plus',18)+'添加挂单','outline grow')}${btn('res-deal',ic('Check',19)+'记录售出','primary grow')}</div>`;
    if(p.type==='quote')return `<div class="action-bar quote-dock"><div class="grow min">
        <small>${p.kind==='offers'?'预计实收':'本次实收'}</small><strong id="tradeNet" aria-live="polite">${estimate(p)}</strong></div>
        ${btn('res-save',p.editing?'保存修改':p.kind==='offers'?'保存挂单':'确认售出','primary')}</div>`;
    return '';
  }

  function updateFee(p,refreshHelp=false){
    const el=$('[data-field="trade-fee"]',main),fee=feeText(p);
    if(el&&el.value!==fee){el.value=fee;el.style.width=fieldWidth(fee)+'ch';}
    if(refreshHelp)changeContent('#tradeFeeHelp',feeHelp(p));
  }
  function updateQuote(p){
    const net=$('#tradeNet',dock),hintText=$('#tradePriceHint',main);
    if(net)net.textContent=estimate(p);
    if(hintText)hintText.innerHTML=hint(p);
  }
  function input(key,value){
    const p=page();
    if(key==='qty'||key==='price'){
      if(key==='qty'){S.edit.count=value;queueDraft();}
      const root=$('#buyAvg',main);if(root)root.innerHTML=average(S.edit);
      return;
    }
    if(key==='trades'){
      p.q=value;p.limit=36;changeContent('#dealResults',dealResults(p));main.scrollTop=0;return;
    }
    const k=({'trade-qty':'count','trade-platform':'customName','trade-price':'price',
      'trade-note':'note','trade-fee':'fee','trade-post':'post','trade-buyer':'buyerPost'})[key];
    if(!k||p.type!=='quote')return;
    const wasXy=xianyuSale(p),wasAuto=wasXy&&p.xyFee===null;
    if(k==='fee'&&wasXy)p.xyFee=value;
    else p[k]=value;
    p.dirty=true;
    if(['price','post','buyerPost','fee'].includes(k))$('[data-field="'+key+'"]',main).style.width=fieldWidth(value)+'ch';
    if(k==='price')p.auto=false;
    if(k==='count'&&p.auto&&validQty(p.count)){
      p.price=M.decimal(p.rate*validQty(p.count));
      const field=$('[data-field="trade-price"]',main);
      field.value=p.price;field.style.width=fieldWidth(p.price)+'ch';
    }
    const refresh=wasXy!==xianyuSale(p)||(k==='fee'&&wasAuto);
    if(refresh||k==='price'||k==='count')updateFee(p,refresh);
    updateQuote(p);
  }
  function step(k){
    const key=k.slice(0,-1),node=$('[data-field="'+key+'"]',main);
    if(!node)return;
    const max=Number(node.getAttribute('aria-valuemax')),v=validQty(node.value);
    const next=Math.min(max,Math.max(1,v+(k.endsWith('+')?1:-1)));
    if(v===next){if(next===max)toast('最多 '+max+' 件');return;}
    node.value=next;node.dispatchEvent(new Event('input',{bubbles:true}));Motion.pulse(node);
  }
  function back(){
    if(!page().dirty){popPage();return;}
    confirmBox('放弃这次填写？','未保存的出谷信息会丢失。','放弃填写',popPage,true);
  }
  async function save(){
    const p=page();
    if(p.type!=='quote')return;
    const entry=readQuote(p);
    if(!entry.platform){focusField('trade-platform');throw Error('请填写平台名称');}
    const ad=p.kind==='offers',old=thing(p.item);
    await commit(db=>{
      const x=db.items.find(a=>a.id===old.id);
      if(p.editing&&!x[p.kind]?.some(r=>r.id===p.entry))throw Error('这条记录已变化，请重新查看');
      M.putTrade(x,p.kind,entry,p.source);
    });
    const s=M.stock(thing(p.item));
    popPage();main.scrollTop=0;
    toast(p.editing?'修改已保存':ad?'挂单已保存':!s.left?'已全部售出，本机挂单已结束':'已售出 '+entry.qty+' 件，剩 '+s.left+' 件');
  }
  function remove(){
    const p=page(),ad=p.kind==='offers';
    confirmBox(ad?'下架这条挂单？':'删除这笔成交？',ad?'只移除本机的这条挂单，不会影响库存和其他平台。':
      '这笔成交的件数会退回库存，实收会重新计算。已下架或缩减的挂单不会自动恢复。',ad?'确认下架':'删除成交',async()=>{
      await commit(db=>M.removeTrade(db.items.find(x=>x.id===p.item),p.kind,p.entry));
      popPage();toast(ad?'已下架':'已恢复对应库存');
    },true);
  }
  function period(key){
    const p=page();p.period=key;p.limit=36;render(0);Motion.refresh($('#dealResults',main)||$('.rv-main',main));
  }
  function openPeriod(){
    const p=page(),all=p.ip?S.idx.byIP.get(p.ip)||[]:S.active;
    const periods=unique(all.flatMap(x=>[
      ...M.sold(x).map(r=>r.day.slice(0,7)),...(p.type==='review'?[x.day?.slice(0,7),x.pre?.day?.slice(0,7),x.pre?.paid?.slice(0,7)]:[])
    ])).sort().reverse();
    show({type:'sale-period',values:periods.filter(Boolean),current:p.period});
  }
  function periods(s){
    const years=unique(s.values.map(k=>k.slice(0,4)));
    return option('res-time','','全部时间',!s.current)+years.map(year=>`<div class="trade-period-list">
      ${option('res-time',year,year+' 年全年',s.current===year)}
      <div>${s.values.filter(v=>v.startsWith(year)).slice().reverse().map(v=>btn('res-time',Number(v.slice(5))+' 月','chip '+(s.current===v?'on':''),v)).join('')}</div>
    </div>`).join('');
  }
  async function action(act,k,el){
    const p=page();
    switch(act){
      case 'step-qty':step(k);break;
      case 'res-hub':openHub();break;
      case 'res-sold':openHub('sold',p.period,p.ip);break;
      case 'res-item':
        if(sheet())closeSheet(true);
        if(thing(k)&&!thing(k).deleted){
          const focus=el?.dataset.sale||'';
          push({type:'selling',id:k,focus});
          const selected=focus&&$('.chosen-deal',main);
          if(selected&&selected.offsetTop+selected.offsetHeight>main.clientHeight-110)
            main.scrollTop=Math.max(0,selected.offsetTop-90);
        }break;
      case 'res-mode':
        if(k===p.mode)break;
        p.mode=k;p.limit=36;render(0);Motion.refresh($('#dealResults',main));break;
      case 'res-clear':p.ip='';p.period='';p.q='';p.review='';p.limit=36;render(0);break;
      case 'res-no-ip':p.ip='';render(0);break;
      case 'res-period':openPeriod();break;
      case 'res-time':closeSheet();period(k);break;
      case 'res-more':p.limit=(p.limit||36)+36;changeContent('#dealResults',dealResults(p));break;
      case 'res-help':show('res-help');break;
      case 'res-export':
        if(!S.active.some(x=>x.offers?.length||x.sales?.length)){toast('还没有挂单或成交记录');break;}
        confirmBox('导出全部出谷明细？','导出所有在售挂单和成交，包括平台、日期、金额、费用与备注。表格不含图片，请妥善保存。','选择位置',
          ()=>task('正在导出',async()=>{if(await native('csv',{resale:true,text:M.tradeCsv(S.db)}))toast('出谷明细已导出');}));break;
      case 'res-offer':openForm('offers');break;
      case 'res-deal':openForm('sales');break;
      case 'res-convert':openForm('sales','',k);break;
      case 'res-edit-offer':openForm('offers',k);break;
      case 'res-edit-sale':openForm('sales',k);break;
      case 'res-platform':
        p.custom=k==='其他';p.platform=p.custom?p.customName:k;p.dirty=true;render();
        if(p.custom)focusField('trade-platform');break;
      case 'res-fee-auto':
        if(p.type!=='quote'||!xianyuSale(p))break;
        p.xyFee=null;p.dirty=true;updateFee(p,true);updateQuote(p);break;
      case 'res-ship':p.ship=k;p.dirty=true;render();break;
      case 'res-date':show({type:'date',target:'trade',title:p.kind==='offers'?'挂单日期':'成交日期',day:p.day,month:p.day.slice(0,7)});break;
      case 'res-save':await save();break;
      case 'res-remove':remove();break;
    }
  }
  return {quantityLine,avgLine,badge,allQty,myRow,detailAction,dealPage,itemPage,quotePage,footer,input,back,periods,action,
    openHub,money,signed,thumb,nameOf};
})();
