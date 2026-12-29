'use strict';
// Local-only sales review. All prices are integer fen, including
// negative net receipts. Filtering never changes a purchase's cost basis.
const SalesReview=(()=>{
  const {money,signed,thumb,nameOf}=Resale;
  const tone=n=>S.hidden||n===null?'':n>0?' up':n<0?' down':' flat';
  const approximate=(t)=>t.estimated&&!S.hidden?'≈ ':'';
  const known=(t,n)=>!t.priced?'—':approximate(t)+money(n);
  const profit=t=>!t.priced?'—':approximate(t)+signed(t.knownDelta);
  const tableValue=(v,caption,cls='')=>`<div><small>${caption}</small><b class="rv-number${cls}">${v}</b></div>`;
  function difference(t){
    const v=t.delta;
    const note=v===null?(t.kind==='owing'?'待补尾款':'缺买入价'):S.hidden?'••••':
      (t.kind==='estimate'?'估 ':'')+(v===0?'持平':signed(v));
    return `<small class="rv-delta${tone(v)}" aria-label="${v===null?note:'盈亏 '+note}">${note}</small>`;
  }
  function costText(t){
    return t.paid===null?(t.kind==='owing'?'补完尾款后计算成本':'买入价未填'):
      (t.kind==='estimate'?'估算成本 ':t.kind==='custom'?'分摊成本 ':'买入成本 ')+money(t.paid);
  }
  function rowCost(t,order){
    const gross=order==='high'||order==='low';
    return `<small class="rv-cost">${gross?'成交 '+money(t.r.fen)+' · ':''}${costText(t)}</small>`;
  }
  function flags(t,selected='',from='hub'){
    if(!t.unknown&&!t.estimated&&!selected)return '';
    const choice=(key,text)=>btn('review-filter',text+ic(selected===key?'X':'ChevronRight',13),
      'rv-flag'+(key===selected?' picked':''),selected===key?'':key);
    return `<div class="rv-flags">${selected?choice(selected,selected==='missing'?'仅看待补成本':'仅看合购估算'):
      (t.unknown?choice('missing',t.unknown+' 笔待补成本'):'')+(t.estimated?choice('estimate',t.estimated+' 笔合购估算'):'')}
      ${from==='hub'?btn('res-help',ic('CircleHelp',16),'rv-help','','计算说明'):''}</div>`;
  }
  function costButton(x){
    const basis=S.idx.costs.get(x.id);
    if(!basis||x.deleted||S.demo)return '';
    const group=!!x.group;
    const value=basis.fen===null?(basis.kind==='owing'?'已付定金 '+money(x.fen):'没有买入总价'):
      (group?basis.kind==='estimate'?'按件估算 ':'手动分摊 ':'买入成本 ')+money(basis.fen);
    const label=basis.kind==='owing'?'补尾款':basis.fen===null?'补买入价':group?'调整分摊':'修改买入价';
    if(x.pre?.paid)return btn('thing',`<span>${value}</span><b>原购买记录 ${ic('ChevronRight',14)}</b>`,'rv-correct',x.id);
    return btn(basis.kind==='owing'?'col-settle':'review-cost',`<span>${value}${group?' · '+M.quantity(x)+' 件':''}</span>
      <b>${label}${ic('ChevronRight',14)}</b>`,'rv-correct',x.id);
  }
  function overview(p,t){
    const partial=t.unknown?'已知':'';
    return `<section class="glass sale-summary rv-overview">
      <div class="sale-summary-top"><span>出谷实收</span>${btn('res-period',M.periodLabel(p.period)+ic('ChevronDown',14),'res-period')}</div>
      <div class="rv-amount"><strong>${money(t.received)}</strong>${btn('review-open',ic('ChartNoAxesCombined',16)+(p.q||p.review?'完整分析':'出谷分析'),'rv-link')}</div>
      <div class="rv-tally"><span>售出 ${t.qty} 件 · ${t.rows.length} 笔</span>${t.priced?`<span>${partial}盈亏 <b class="rv-number${tone(t.knownDelta)}">${profit(t)}</b></span>`:''}</div>
      ${flags(t,p.review)}
    </section>`;
  }
  function stats(p,t,buy){
    const flow=buy.fen-t.received;
    return `<section class="glass rv-stats">
      <div class="rv-heading"><h2>出谷统计</h2>${btn('review-open',ic('ChartNoAxesCombined',16)+'出谷分析'+ic('ChevronRight',13),'rv-link')}</div>
      ${btn('res-sold',`<span>按成交日 · ${t.qty} 件 · ${t.rows.length} 笔</span><b>成交明细 ${ic('ChevronRight',14)}</b>`,'rv-jump')}
      <div class="rv-grid">
        ${tableValue(money(t.received),'售出实收')}
        ${tableValue(money(flow),buy.missing?'净支出（已记）':'净支出')}
        ${tableValue(known(t,t.knownPaid),t.unknown?'已知买入成本':'对应买入成本')}
        ${tableValue(profit(t),t.unknown?'已知成交盈亏':'成交盈亏',tone(t.priced?t.knownDelta:null))}
      </div>
      ${flags(t,'','stats')}
      <div class="rv-note">净支出 = 同期已记实付 − 售出实收。${buy.missing?'有 '+buy.missing+' 条买入未填价格。':''}${t.unknown?'盈亏只计成本已知的 '+t.priced+' 笔。':''}</div>
    </section>`;
  }

  // One sheet handles a missing purchase price, a stand-alone correction or
  // the whole group. Never overwrite the group price with an individual share.
  function openCost(id){
    if(S.draft){show({type:'draft',next:()=>openCost(id)});return;}
    if(S.hidden){toast('已隐藏金额，请先在首页或出谷分析显示金额');return;}
    const x=thing(id);if(!x||x.deleted||x.pre)return;
    const rows=x.group?S.db.items.filter(i=>i.group===x.group):[x];
    const parts=rows.map(i=>M.decimal(S.idx.costs.get(i.id).fen));
    show({type:'review-cost',id,total:M.decimal(x.fen),rows,parts,manual:!!x.group&&S.idx.costs.get(x.id).kind==='custom'});
  }
  const safeFen=v=>{try{return M.parseFen(v);}catch{return null;}};
  function costHint(s){
    const total=safeFen(s.total);
    if(total===null)return '填写买入总价，赠品可以填 0 元。';
    if(!s.manual)return '自动按购买件数分配，合购总价只记一次。';
    const values=s.parts.map(safeFen);
    if(values.some(n=>n===null))return '请为每款填写金额，赠品可填 0。';
    const gap=total-values.reduce((v,n)=>n+v,0);
    return gap===0?'已分配完，合计与原总价一致。':(gap>0?'还差 ':'超出 ')+'¥'+M.money(Math.abs(gap));
  }
  function costSheet(s){
    const x=thing(s.id),group=!!x.group;
    const qty=s.rows.reduce((v,i)=>v+M.quantity(i),0);
    const inputPrice=(name,label,value)=>field(name,label,'0.00',value,'class="rv-input" inputmode="decimal" maxlength="11" enterkeyhint="done"');
    const title=group?'合购成本分摊':x.fen===null?'补买入价':'修改买入价';
    const total=group&&x.fen!==null?`<b>¥${M.money(x.fen)}</b>`:inputPrice('review-total','买入总价',s.total);
    const chips=[['auto','按件估算'],['manual','手动分摊']];
    const selector=`<div class="segments rv-mode">${chips.map(([k,label])=>btn('review-mode',label,'segment '+((k==='manual')===s.manual?'on':''),k)).join('')}</div>`;
    const list=s.rows.map((i,j)=>{
      const title=i.name||i.role||ipName(i.ip);
      const count=M.quantity(i)+' 件'+(i.deleted?' · 回收站':i.id===s.id&&group?' · 当前款':'');
      return `<div class="rv-allocation">${thumb(i)}<div class="min grow"><b>${h(title)}</b><small>${h([i.name&&i.role?i.role:'',count].filter(Boolean).join(' · '))}</small></div>
        ${group?s.manual?inputPrice('review-share-'+j,title+' 总成本',s.parts[j]):
          `<b data-part="${j}">${s.parts[j]?'¥'+M.money(safeFen(s.parts[j])):'—'}</b>`:''}</div>`;
    }).join('');
    return [title,`<div class="rv-cost-form">
      <label class="rv-total"><span>${group?'合购总价':'原买入总价'} · ${qty} 件</span>${total}</label>
      ${group?selector:''}${list}
      ${s.manual&&s.rows.length>1?btn('review-remainder','余款分给最后一款','small-link rv-last'):''}
      <p class="rv-note" id="rvHint" aria-live="polite">${group?costHint(s):'按整批总价填写。保存后会重算这款的全部成交，保留原成交日期和金额。'}</p>
      ${group?'<p class="rv-note">每行是该款全部件数的总成本。合购中未卖出的部分也会参与分摊。</p>':''}
      ${btn('review-save-cost',group?'保存分摊':'保存买入价','primary wide')}</div>`];
  }
  function input(key,value){
    const s=sheet();if(s?.type!=='review-cost')return;
    if(key==='review-total'){
      s.total=value;
      if(thing(s.id).group&&!s.manual){
        s.parts=M.equalShares(s.rows,safeFen(value)).map(M.decimal);
        $$('[data-part]',overlay).forEach((el,i)=>{el.textContent=s.parts[i]?'¥'+M.money(safeFen(s.parts[i])):'—';});
      }
    }else if(key.startsWith('review-share-'))s.parts[Number(key.slice(13))]=value;
    if(thing(s.id).group)$('#rvHint',overlay).textContent=costHint(s);
  }
  function remainder(s){
    const parts=s.parts.slice(0,-1).map(M.parseFen),total=M.parseFen(s.total);
    if(total===null||parts.includes(null))throw Error('先填写合购总价和前面几款的金额');
    const rest=total-parts.reduce((a,b)=>a+b,0);
    if(rest<0)throw Error('已超过合购总价');
    s.parts[s.parts.length-1]=M.decimal(rest);paintSheet();
  }
  async function saveCost(s){
    const total=M.parseFen(s.total),parts=s.manual?s.parts.map(M.parseFen):null;
    const x=thing(s.id);
    const write=async()=>{
      await commit(db=>M.setCosts(db,s.id,total,parts));
      closeSheet(true);render();toast(x.group?'已更新合购分摊':'已更新买入价');
    };
    if(total===null)throw Error('请填写买入总价');
    if(!x.group&&x.fen!==null&&x.fen!==total){
      confirmBox('修改原买入总价？','将从 ¥'+M.money(x.fen)+' 改为 ¥'+M.money(total)+'。这款的历史花费和成交盈亏会一起更新。','确认修改',write);
    }else if(!s.manual&&x.group&&S.idx.costs.get(x.id).kind==='custom'){
      confirmBox('恢复按件估算？','手动分摊会被替换，合购总价不变。','确认恢复',write);
    }else await write();
  }
  function sheetContent(s){
    if(s.type==='review-cost')return costSheet(s);
    if(s.type==='review-sort')return ['成交排序',Object.entries(M.saleOrders).map(([k,label])=>option('review-order',k,label,page().order===k)).join('')+
      '<p class="rv-note">成交价是商品成交总价，列表右侧是扣除费用后的实收。盈亏排序时，缺成本的记录排在最后。</p>'];
    throw Error('未找到菜单');
  }

  const names={received:'实收',qty:'件数',fen:'成交额',delta:'盈亏'};
  const measure=(t,metric)=>metric==='delta'?t.priced?t.knownDelta:null:t[metric];
  const measureText=(t,metric)=>metric==='qty'?t.qty+' 件':metric==='delta'?profit(t):money(t[metric]);
  function chart(p,periods){
    const metric=p.metric,year=p.period.slice(0,4);
    const title=year?year+' 年月度出谷':'年度出谷';
    const buttons=Object.entries(names).map(([key,text])=>btn('review-metric',text,'rv-key '+(key===metric?'active':''),key,text,
      'aria-pressed="'+(key===metric)+'"')).join('');
    const mask=S.hidden&&metric!=='qty';
    const values=periods.map(b=>measure(b.sales,metric)||0);
    const scale=Math.max(1,...values.map(Math.abs));
    const max=Math.max(0,...values),min=Math.min(0,...values),span=Math.max(1,max-min);
    const baseline=mask||min===0?0:-min*100/span;
    const width=t=>mask?0:Math.abs(measure(t,metric)||0)*100/scale;
    const peak=periods.filter(b=>b.sales.qty&&measure(b.sales,metric)!==null).sort((a,b)=>measure(b.sales,metric)-measure(a.sales,metric))[0];
    const annual=periods.slice().reverse().map(({sales:t,key})=>btn('review-period',
      `<div><b>${key} 年</b><span>${t.qty} 件 · ${t.rows.length} 笔</span><b>${measureText(t,metric)}</b>${ic('ChevronRight',14)}</div>
        <span class="rv-track"><i class="${measure(t,metric)<0?'rv-low':''}" style="width:${width(t)}%"></i></span>`,'rv-year',key)).join('');
    const monthly=year?`<div class="rv-columns">${periods.map(({sales:t,key},i)=>{
      const v=measure(t,metric),chosen=p.period===key;
      const height=mask?0:Math.abs(v||0)*100/span,bottom=baseline-(v<0?height:0);
      return btn('review-period',`<span><i class="${mask?'':v<0?'rv-low':metric==='delta'?'rv-rise':''}" style="height:${height}%;bottom:${bottom}%"></i></span><small>${i+1}</small>`,
        'rv-column '+(chosen?'picked':p.period.length===7?'dim':''),key,(i+1)+' 月 '+names[metric]+measureText(t,metric),'aria-pressed="'+chosen+'"');
    }).join('')}${baseline?`<i class="rv-zero" aria-hidden="true" style="top:calc(${(1-baseline/100)*101}px)"></i>`:''}</div>`:'';
    const caption=year&&peak&&!mask?`<div class="rv-peak">${ic('TrendingUp',15)}${+peak.key.slice(5)} 月${names[metric]}最高
      <b>${measureText(peak.sales,metric)}</b></div>`:'';
    return `<section class="glass rv-panel"><div class="rv-heading"><h2>${title}</h2>${year?btn('review-period',p.period.length===7?'查看全年':'全部年份','small-link',p.period.length===7?year:''):''}</div>
      <div class="rv-switch">${buttons}</div>${year?monthly:annual}
      ${mask?'<p class="rv-note">已隐藏金额</p>':caption}
      ${metric==='delta'?'<p class="rv-note">按已知成本计算，负数用红色表示。合购估算计入盈亏。</p>':''}
      </section>`;
  }
  function periodList(p,buckets){
    const monthly=!!p.period,rows=buckets.slice().reverse().filter(b=>b.sales.qty||b.purchases.count);
    if(!rows.length)return '';
    return `<section class="glass rv-panel rv-history"><div class="rv-heading"><h2>${monthly?'月度':'年度'}收支</h2><small>点金额看明细</small></div>
      <div class="rv-line rv-label"><span>${monthly?'月份':'年份'}</span><span>买入实付</span><span>出谷实收</span></div>
      ${rows.map(({key,purchases:b,sales:t})=>`<div class="rv-line ${key===p.period?'selected':''}">
        ${btn('review-period',monthly?+key.slice(5)+' 月':key,'rv-period-name',key)}
        ${b.count?btn('review-buys',`<b>${money(b.fen)}</b><small>${b.count} 条${b.missing?' · 有缺价':''}</small>`,'rv-entries',key,M.periodLabel(key)+'买入明细'):'<span>—</span>'}
        ${t.qty?btn('review-sales',`<b>${money(t.received)}</b><small>${t.qty} 件 · ${t.rows.length} 笔</small>`,'rv-entries rv-sales',key,M.periodLabel(key)+'成交明细'):'<span>—</span>'}
        </div>`).join('')}</section>`;
  }
  function insights(p,t){
    if(!t.rows.length)return '';
    const platforms=new Map(),ips=new Map();
    for(const line of t.rows){
      for(const [map,k] of [[platforms,M.platformName(line.r.platform)],[ips,line.x.ip]]){
        if(!map.has(k))map.set(k,[]);
        map.get(k).push(line);
      }
    }
    const byIP=!p.ip&&p.board!=='platform';
    const ranking=Array.from(byIP?ips:platforms,([key,lines])=>({key,t:M.summarizeSales(lines)}))
      .sort((a,b)=>b.t.received-a.t.received||b.t.qty-a.t.qty);
    const leaders=ranking.slice(0,p.expanded?ranking.length:5).map(({key,t:b},i)=>{
      const body=`<span class="rv-rank">${i+1}</span><span class="grow min"><b class="ell">${h(byIP?ipName(key):key)}</b>
        <small>${b.qty} 件 · ${b.rows.length} 笔</small></span>
        <span><b>${money(b.received)}</b><small class="rv-number${tone(b.priced?b.knownDelta:null)}">${b.unknown?'已知 ':''}${profit(b)}</small></span>`;
      return byIP?btn('review-ip',body+ic('ChevronRight',14),'rv-leader',key):`<div class="rv-leader">${body}</div>`;
    }).join('');
    const board=S.hidden?'':`<section class="glass rv-panel">
       <div class="rv-heading"><h2>出谷排行</h2><small>实收 / 盈亏</small></div>
       ${p.ip?'':`<div class="rv-switch">${btn('review-board','按 IP','rv-key '+(byIP?'active':''),'ip')}${btn('review-board','按平台','rv-key '+(!byIP?'active':''),'platform')}</div>`}
       ${leaders}${ranking.length>5?btn('review-expand',p.expanded?'收起':'查看全部 '+ranking.length+' 项','expand'):''}
       </section>`;
    const rows=[['成交总额',money(t.fen)],['另收邮费',money(t.buyerPost)],['寄件费',money(t.post)],['平台手续费',money(t.fee)]];
    return `<section class="glass rv-panel"><div class="rv-heading"><h2>成交表现</h2><small>${t.priced} 笔有成本</small></div>
      <div class="rv-win">${[[t.won,'赚','up'],[t.even,'持平','flat'],[t.lost,'亏','down']].map(([n,label,cls])=>`<span>${label} <b class="rv-number ${cls}">${S.hidden?'••':n}</b> 笔</span>`).join('')}</div>
      <div class="rv-grid">${tableValue(money(Math.round(t.received/t.qty)),'平均每件实收')}${tableValue(money(Math.round(t.received/t.rows.length)),'平均每笔实收')}</div>
    </section>${board}
    <section class="glass rv-panel"><div class="rv-heading"><h2>实收怎么算</h2><small>整单计费</small></div>
      ${rows.map(([title,v])=>`<div class="rv-sum"><span>${title}</span><b>${v}</b></div>`).join('')}
      <div class="rv-sum rv-result"><span>出谷实收</span><b>${money(t.received)}</b></div>
      <p class="rv-note">成交总额加另收邮费，扣除寄件费和平台手续费。买入成本按已售件数分配，不含买入邮费。</p>
    </section>`;
  }
  function screen(p){
    const source=p.ip?S.idx.byIP.get(p.ip)||[]:S.active;
    const trade=M.tradeSummary(source,p.period,S.idx.costs),buy=M.sum(M.cashRows(source,p.period));
    const buckets=M.tradePeriods(source,p.period.slice(0,4),S.idx.costs);
    return `${header('出谷分析',eye()+iconBtn('res-help','CircleHelp','出谷说明','plain'))}
      ${p.ip?btn('review-no-ip',h(ipName(p.ip))+ic('X',14),'pill res-unset'):''}
      <section class="glass sale-summary rv-main">
        <div class="sale-summary-top"><span>出谷实收</span>${btn('res-period',M.periodLabel(p.period)+ic('ChevronDown',14),'res-period')}</div>
        <strong>${money(trade.received)}</strong>
        ${btn('review-sales',`<span>已售 ${trade.qty} 件 · ${trade.rows.length} 笔</span><b>查看成交 ${ic('ChevronRight',14)}</b>`,'rv-jump',p.period)}
        <div class="rv-grid">
          ${tableValue(known(trade,trade.knownPaid),trade.unknown?'已知买入成本':'对应买入成本')}
          ${tableValue(profit(trade),trade.unknown?'已知成交盈亏':'成交盈亏',tone(trade.priced?trade.knownDelta:null))}
          ${buy.count?btn('review-buys',`<small>同期已记实付 ${ic('ChevronRight',12)}</small><b class="rv-number">${money(buy.fen)}</b>`,'rv-paid',p.period,'查看同期买入明细'):tableValue(money(buy.fen),'同期已记实付')}
          ${tableValue(money(buy.fen-trade.received),'同期净支出')}
        </div>
        ${flags(trade,'','detail')}
        ${buy.missing||trade.unknown?`<p class="rv-note">${trade.unknown?'盈亏仅计已知成本。':''}${buy.missing?'净支出未计入 '+buy.missing+' 条未填的买入价。':''}</p>`:''}
      </section>
      ${chart(p,buckets)}${periodList(p,buckets)}${insights(p,trade)}
      <p class="res-small">买入按实付日，出谷按成交日。净支出为同期已记实付减出谷实收。负数表示当期回款更多。</p>
      ${btn('jump-top',ic('ArrowUp',16)+'返回顶部','expand')}`;
  }
  async function action(act,key){
    const p=page(),s=sheet();
    switch(act){
      case 'review-sort':show('review-sort');break;
      case 'review-order':
        if(!Object.hasOwn(M.saleOrders,key))return;
        p.order=key;closeSheet();render(0);Motion.refresh($('.market-items',main)||main);break;
      case 'review-open':push({type:'review',period:p.period||'',ip:p.ip||'',metric:'received'});break;
      case 'review-filter':
        if(p.type!=='deals'){Resale.openHub('sold',p.period,p.ip,key);break;}
        p.review=key;p.limit=36;render(0);break;
      case 'review-no-ip':p.ip='';render(0);break;
      case 'review-ip':push({type:'review',ip:key,period:p.period,metric:p.metric});break;
      case 'review-board':p.board=key;p.expanded=false;render();break;
      case 'review-expand':p.expanded=!p.expanded;render();break;
      case 'review-period':p.period=key;render(0);break;
      case 'review-metric':p.metric=key;render();break;
      case 'review-sales':Resale.openHub('sold',key,p.ip);break;
      case 'review-buys':browse({...M.range(key),ip:p.ip,basis:'paid'},M.periodLabel(key)+'买入');break;
      case 'review-cost':openCost(key);break;
      case 'review-remainder':remainder(s);break;
      case 'review-mode':
        if(s.manual===(key==='manual'))return;
        s.manual=key==='manual';
        if(!s.manual)s.parts=M.equalShares(s.rows,safeFen(s.total)).map(M.decimal);
        paintSheet();break;
      case 'review-save-cost':await saveCost(s);break;
    }
  }
  return {overview,stats,rowCost,costText,difference,costButton,screen,input,sheetContent,action};
})();
