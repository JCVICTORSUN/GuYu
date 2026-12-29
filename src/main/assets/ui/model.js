'use strict';
// Shared by the Android UI and the headless regression tests. No browser dependencies.
const Model = (() => {
  const ARRIVED = '已到货';
  const STATUS = ['未发货', '未出货', '已出货', '已发货', '可出库', '未到货', ARRIVED, '暂不确定'];
  const CHANNEL = ['QQ群', '乐酷淘', '闲鱼', '线下', '微信群'];
  const SORTS = {
    desc: '最新下单', asc: '最早下单', recent: '最近添加', high: '价格从高到低', low: '价格从低到高'
  };
  const defaultFilter = () => ({q:'', ip:'',role:'',roleMissing:false,payment:'',basis:'order', state:'', status:'', channel:'', from:'', to:'', missingDay:false, missingPrice:false, hasNote:false, star:false, sort:'desc'});
  const copy = obj => JSON.parse(JSON.stringify(obj));
  // Accept old spellings when searching. Never rewrite free text or names.
  const platformName=s=>typeof s==='string'?s.replace(/[闲咸閑閒][鱼魚]/g,'闲鱼').replace(/乐[库酷]淘/g,'乐酷淘'):s;
  function standardizePlatforms(item){
    if(!item)return;
    for(const k of ['channel','rawChannel'])if(typeof item[k]==='string')item[k]=platformName(item[k]);
    for(const k of ['offers','sales'])if(Array.isArray(item[k]))for(const r of item[k]){
      if(typeof r?.platform==='string')r.platform=platformName(r.platform);
    }
  }
  const norm = str => platformName((str || '').normalize('NFKC').trim().toLowerCase())
    .replace(/[\s\-_·~!！?？。、&（）()]/g,'');
  const active = db => db.items.filter(x=>!x.deleted);
  const owing = x => !!x.pre && !x.pre.paid;
  const pending = x => !owing(x) && x.status!==ARRIVED;
  const paymentNames={deposit:'已付定金',owing:'待补尾款',settled:'已补尾款',full:'一次付清'};
  const paymentLabel=x=>!x.pre?paymentNames.full:owing(x)?paymentNames.owing:paymentNames.settled;
  const roleKey=v=>v.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  function roles(value){
    const names=new Map();
    for(const raw of String(value||'').split(/[,，、;；\n]/)){
      const v=raw.trim(),k=roleKey(v);if(k&&!names.has(k))names.set(k,v);
    }
    return [...names.values()];
  }
  function roleList(rows){
    const names=new Map();let missing=0;
    for(const x of rows){
      if(x.deleted)continue;
      const tags=roles(x.role);if(!tags.length)missing++;
      for(const v of tags){
        const k=roleKey(v),entry=names.get(k)||{name:v,count:0};
        entry.count++;names.set(k,entry);
      }
    }
    return {missing,entries:[...names.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'zh-CN'))};
  }
  const two = n => String(n).padStart(2,'0');
  const today = (d=new Date()) => `${d.getFullYear()}-${two(d.getMonth()+1)}-${two(d.getDate())}`;
  const daysIn = (year,month) => new Date(+year,+month,0).getDate();
  function validDay(str) {
    return typeof str==='string' && /^(19|20|21)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(str)
      && +str.slice(-2)<=daysIn(str.slice(0,4),str.slice(5,7));
  }
  function range(key) {
    if (key==='?') return {from:'',to:'',missingDay:true};
    if (!key) return {from:'',to:'',missingDay:false};
    if (key.length===4) return {from:key+'-01-01',to:key+'-12-31',missingDay:false};
    if (key.length===7) return {from:key+'-01',to:key+'-'+daysIn(key.slice(0,4),key.slice(5)),missingDay:false};
    return {from:key,to:key,missingDay:false};
  }
  const periodLabel = key => {
    if (!key) return '全部时间';
    if (key==='?') return '日期待补';
    const [y,m,d] = key.split('-');
    return y+'年'+(m?+m+'月':'')+(d?+d+'日':'');
  };
  function rangeLabel(f) {
    if(f.missingDay) return '日期待补';
    if(!f.from&&!f.to) return '全部时间';
    if(f.from===f.to) return periodLabel(f.from);
    if(f.from && f.to) for (const len of [4,7]) {
      const key=f.from.slice(0,len), r=range(key);
      if(f.from===r.from && f.to===r.to) return periodLabel(key);
    }
    if (!f.to) return f.from+' 起';
    if (!f.from) return '截至 '+f.to;
    return f.from+' 至 '+f.to;
  }
  function parseFen(value) {
    const s = String(value).normalize('NFKC').trim().replace(/^[¥￥]\s*/,'').replace(/。/g,'.');
    if(!s) return null;
    if(!/^(?:\d{1,8}(?:\.\d{0,2})?|\.\d{1,2})$/.test(s)) throw Error('谷价请填写非负数字，最多两位小数');
    const [a,b=''] = s.split('.');
    return Number(a)*100+Number(b.padEnd(2,'0'));
  }
  const decimal = n => n==null?'':(n<0?'-':'')+Math.floor(Math.abs(n)/100)+'.'+two(Math.abs(n)%100);
  const money = n => n==null?'待补':decimal(n).replace(/\B(?=(\d{3})+\.)/g,',');
  function index(db) {
    const ip = new Map(db.series.map(p=>[p.id,p]));
    const things = new Map(db.items.map(x=>[x.id,x]));
    const byIP = new Map(db.series.map(p=>[p.id,[]]));
    const keywords = new Map(), groups = new Map(), recycledIPs=new Set();
    for(const x of db.items) {
      const p=ip.get(x.ip);
      if(!x.deleted) byIP.get(x.ip).push(x);else recycledIPs.add(x.ip);
      if(x.group && !x.deleted) {
        if(!groups.has(x.group)) groups.set(x.group,[]);
        groups.get(x.group).push(x);
      }
      keywords.set(x.id,norm([p.name,p.alias,x.name,x.role,x.channel,x.detail,x.rawChannel,x.note,x.day,x.status,decimal(x.fen),x.pre?.day,x.pre?.paid,x.pre?.due,paymentLabel(x),x.pre?'定金':''].join('|')));
    }
    return {ip,things,byIP,keywords,groups,recycledIPs,costs:costIndex(db.items)};
  }
  function compare(a,b) {
    return a===b ? 0 : a<b ? -1 : 1;
  }
  function order(arr, key) {
    const price = key==='high'||key==='low';
    if(key==='recent') return arr.slice().reverse();
    const field = price?'fen':'day';
    const direction = key==='desc'||key==='high'?-1:1;
    return arr.slice().reverse().sort((a,b)=>{
      const x=a[field], y=b[field];
      const missX=x===null||x==='', missY=y===null||y==='';
      if(missX||missY) return Number(missX)-Number(missY);
      return direction*compare(x,y);
    });
  }
  const hasRange=f=>!!(f.missingDay||f.from||f.to);
  const inRange=(day,f)=>f.missingDay?!day:!(f.from||f.to)||!!day&&(!f.from||day>=f.from)&&(!f.to||day<=f.to);
  // A projected row is a read-only view for a payment period. Never save it.
  // Group related instalments so a single item is counted once within the period.
  function project(x,f){
    if(!hasRange(f))return x;
    if(!x.pre||f.basis!=='paid')return inRange(x.day,f)?x:null;
    const t=x.pre,d=inRange(t.day,f),b=t.paid&&inRange(t.paid,f);
    if(!d&&!b)return null;
    const fen=(d?t.deposit:0)+(b?t.balance:0);
    return {...x,fen,part:d&&b?'定金及尾款':d?'定金':'尾款',partDay:b?t.paid:t.day};
  }
  function cashRows(rows,period){
    const f={...range(period),basis:'paid'};
    return hasRange(f)?rows.map(x=>project(x,f)).filter(Boolean):rows;
  }
  function filter(list,f,idx) {
    const terms=f.q ? f.q.split(/\s+/).filter(Boolean).map(norm) : [];
    const role=f.role?roleKey(f.role):'',result=[];
    for(const x of list){
      if(f.ip && x.ip!==f.ip)continue;
      if(role&&!roles(x.role).some(v=>roleKey(v)===role)||f.roleMissing&&roles(x.role).length)continue;
      if(f.payment==='deposit'&&!x.pre||f.payment==='owing'&&!owing(x)||f.payment==='settled'&&(!x.pre||owing(x))||f.payment==='full'&&x.pre)continue;
      if(f.state==='pending' && !pending(x) || f.state==='arrived' && (owing(x)||x.status!==ARRIVED))continue;
      if(f.status && (owing(x)||(x.status||'?')!==f.status))continue;
      if(f.channel && (x.channel||'?')!==f.channel)continue;
      if(f.missingPrice&&x.fen!==null || f.hasNote&&!x.note&&x.pics.length<2 || f.star&&!x.star)continue;
      if(terms.length && !terms.every(t=>idx.keywords.get(x.id).includes(t)))continue;
      const row=project(x,f);if(row)result.push(row);
    }
    return result;
  }
  // An Excel merged payment remains one charge within any matching result set.
  function sum(list) {
    let fen=0, waiting=0, missing=0, undated=0, paid=0;
    const ips=new Set(), seen=new Set();
    for(const x of list) {
      ips.add(x.ip);
      if(pending(x)) ++waiting;
      if(!x.day) ++undated;
      if(x.fen===null) { ++missing; continue; }
      if(x.group && seen.has(x.group)) continue;
      if(x.group) seen.add(x.group);
      fen+=x.fen;
      ++paid;
    }
    return {count:list.length,fen,waiting,missing,undated,paid,ips:ips.size};
  }
  function breakdown(list,fn) {
    const buckets=new Map();
    for(const x of list) {
      const k=fn(x);
      if(!buckets.has(k)) buckets.set(k,[]);
      buckets.get(k).push(x);
    }
    return Array.from(buckets,([key,rows])=>({key,rows,...sum(rows)})).sort((a,b)=>b.fen-a.fen||b.count-a.count);
  }
  function ipList(db,idx,q='',mode='all',sort='recent') {
    const term=norm(q);
    return db.series.filter(p=>!term || norm(p.name+'|'+p.alias).includes(term)).map(p=>{
      const rows=idx.byIP.get(p.id);
      const sorted=order(rows,'desc');
      const cover=sorted.find(x=>x.pics.length);
      return {...p,latest:sorted[0]?.day||'',pic:cover?.pics[0]||'',...sum(rows)};
    }).filter(p=>mode==='all'||(mode==='owned'?p.count>0:mode==='pending'?p.waiting>0:p.count===0))
      .sort((a,b)=>{
        if(sort==='name')return a.name.localeCompare(b.name,'zh-CN');
        if(sort==='cost')return b.fen-a.fen||b.count-a.count;
        if(sort==='count')return b.count-a.count||b.fen-a.fen;
        return compare(b.latest,a.latest)||b.count-a.count;
      });
  }

  // Legacy ledgers contain one item per row. The price is always the entire
  // purchase. Rounded unit values are for display only.
  const MAX_PIECES=99999;
  const MAX_PRICE=9999999999;
  const quantity=x=>x.qty===undefined?1:x.qty;
  const unitCost=(x,costs)=>{
    const amount=x.group?costs?.get(x.id)?.fen:x.fen;
    return amount==null||owing(x)?null:Math.round(amount/quantity(x));
  };
  function parseCount(raw) {
    const s=String(raw??'').normalize('NFKC').trim();
    if(!/^[0-9]{1,5}$/.test(s)||+s<1||+s>MAX_PIECES)throw Error('数量请填 1 到 99999 的整数');
    return +s;
  }
  const SHIPPING={included:'包邮',extra:'邮费另计',local:'自提'};
  const offers=x=>x.offers||[];
  const sold=x=>x.sales||[];
  const gross=(r,isOffer=false)=>r.fen*(isOffer?r.qty:1);
  // Six per thousand of the sale total only. Round once, in whole fen.
  const xianyuFee=fen=>fen==null?null:Math.floor((fen*6+500)/1000);
  const net=(r,isOffer=false)=>gross(r,isOffer)+r.buyerPost-r.fee-r.post;
  function stock(x){
    const qty=quantity(x),sales=sold(x),ads=offers(x);
    const moved=sales.reduce((n,r)=>n+r.qty,0);
    const received=sales.reduce((n,r)=>n+net(r),0);
    return {qty,moved,left:qty-moved,received,ads:ads.length,deals:sales.length};
  }
  function verifyTrades(x) {
    const qty=quantity(x);
    if(!Number.isInteger(qty)||qty<1||qty>MAX_PIECES)throw Error('数量请填 1 到 99999 的整数');
    if(x.offers===undefined&&x.sales===undefined)return;
    const seen=new Set();
    for(const key of ['sales','offers']){
      if(x[key]===undefined)continue;
      if(!Array.isArray(x[key]))throw Error('出谷记录格式不正确');
      const offer=key==='offers';
      for(const r of x[key]){
        if(!r||typeof r.id!=='string'||!/^[a-z][a-z0-9_-]{0,63}$/.test(r.id)||seen.has(r.id))throw Error('出谷记录编号重复或无效');
        seen.add(r.id);
        if(typeof r.platform!=='string'||!r.platform.trim()||r.platform.length>80)throw Error('请填写出谷平台');
        if(r.feeMode!==undefined&&!['auto','manual'].includes(r.feeMode))throw Error('手续费计算方式无效');
        if(typeof r.note!=='string'||r.note.length>500)throw Error('出谷备注最多 500 字');
        if(!validDay(r.day)||x.day&&r.day<x.day)throw Error((offer?'挂单':'成交')+'日期不能早于下单日期');
        if(!Number.isInteger(r.qty)||r.qty<1||r.qty>MAX_PIECES)throw Error('出谷数量必须为正整数');
        if(!Object.keys(SHIPPING).includes(r.ship)||r.ship!=='extra'&&r.buyerPost!==0||r.ship==='local'&&r.post!==0)
          throw Error('请检查邮费设置');
        if(!['fen','buyerPost','fee','post'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0&&r[k]<=MAX_PRICE)
          ||gross(r,offer)>MAX_PRICE)throw Error('请检查出谷金额，总价最高 99999999.99 元');
      }
    }
    const v=stock(x);
    if(v.left<0)throw Error('已售 '+v.moved+' 件，购买数量不能更少');
    if(offers(x).some(r=>r.qty>v.left))throw Error('挂单数量超过剩余 '+v.left+' 件，请先调整挂单');
  }
  // All platforms refer to the same physical stock. A listing does not
  // decrement it. On sale, cap every advertised quantity at what remains.
  function putTrade(item,kind,entry,from=''){
    if(!item||item.deleted)throw Error('无法修改已删除的谷子');
    if(!['offers','sales'].includes(kind))throw Error('未知的出谷操作');
    const r=copy(entry),rows=(item[kind]||[]).slice();
    r.platform=platformName(r.platform);
    const at=rows.findIndex(a=>a.id===r.id);
    const limit=stock(item).left+(kind==='sales'&&at>=0?rows[at].qty:0);
    if(!Number.isInteger(r.qty)||r.qty<1||r.qty>limit)throw Error('这次最多可'+(kind==='sales'?'售出':'挂出')+' '+limit+' 件');
    if(from){
      const ad=offers(item).find(a=>a.id===from);
      if(!ad||at>=0||kind!=='sales')throw Error('原挂单已变化，请重新选择');
      if(r.qty>ad.qty)throw Error('该挂单仅有 '+ad.qty+' 件');
      if(r.day<ad.day)throw Error('成交日期不能早于挂单日期');
    }
    if(at<0)rows.push(r);else rows[at]=r;
    const next={...item,[kind]:rows};
    if(kind==='sales'){
      const left=stock(next).left;
      next.offers=offers(item).map(a=>({...a,qty:Math.min(left,a.qty-(a.id===from?r.qty:0))})).filter(a=>a.qty>0);
    }
    verifyTrades(next);
    Object.assign(item,next);
  }
  function removeTrade(x,kind,id){
    if(!x||x.deleted||!['offers','sales'].includes(kind)||!x[kind]?.some(r=>r.id===id))throw Error('出谷记录不存在');
    x[kind]=x[kind].filter(r=>r.id!==id);
  }
  // Allocate once over the entire original purchase, before filtering by IP,
  // date, platform or sale. Soft-deleting a sibling cannot change old profits.
  function portion(fen,n,count){
    const product=fen*n;
    if(Number.isSafeInteger(product))return Math.round(product/count);
    return Number((BigInt(fen)*BigInt(n)+BigInt(Math.floor(count/2)))/BigInt(count));
  }
  function equalShares(members,total){
    if(total===null)return members.map(()=>null);
    const count=members.reduce((n,x)=>n+quantity(x),0);
    let used=0,paid=0;
    return members.map(x=>{
      used+=quantity(x);
      const to=portion(total,used,count),part=to-paid;
      paid=to;return part;
    });
  }
  function costIndex(items){
    const groups=new Map(),costs=new Map();
    for(const x of items){
      if(x.group){
        if(!groups.has(x.group))groups.set(x.group,[]);
        groups.get(x.group).push(x);
      }else costs.set(x.id,owing(x)?{fen:null,kind:'owing'}:
        {fen:x.fen,kind:x.fen===null?'missing':'price'});
    }
    for(const members of groups.values()){
      const total=members[0].fen;
      const custom=total!==null&&members.every(x=>Number.isSafeInteger(x.groupCost)&&x.groupCost>=0)
          &&members.reduce((v,x)=>v+x.groupCost,0)===total;
      const shares=custom?members.map(x=>x.groupCost):equalShares(members,total);
      members.forEach((x,i)=>costs.set(x.id,{fen:shares[i],kind:total===null?'missing':custom?'custom':'estimate'}));
    }
    return costs;
  }
  function setCosts(db,id,total,parts=null){
    const x=db.items.find(v=>v.id===id&&!v.deleted);
    if(!x||x.pre)throw Error('请先在买入记录里核对预售付款');
    const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_PRICE;
    if(!valid(total))throw Error('请填写这笔买入的总价，赠品可填 0');
    const members=x.group?db.items.filter(v=>v.group===x.group):[x];
    if(parts!==null){
      if(!x.group||!Array.isArray(parts)||parts.length!==members.length||!parts.every(valid))
        throw Error('请填完每款的买入成本，赠品可填 0');
      if(parts.reduce((v,n)=>v+n,0)!==total)throw Error('各款金额之和必须等于合购总价');
    }
    members.forEach((v,i)=>{
      if(v.fen!==total){v.fen=total;v.priceNote='';}
      if(parts===null)delete v.groupCost;else v.groupCost=parts[i];
    });
  }
  function saleRows(x,costs){
    let used=0;
    const basis=costs?.get(x.id)??(x.group?{fen:null,kind:'missing'}:costIndex([x]).get(x.id));
    const known=basis.fen!==null;
    const cost=n=>portion(basis.fen,n,quantity(x));
    return sold(x).slice().sort((a,b)=>compare(a.day,b.day)).map(r=>{
      const paid=known?cost(used+r.qty)-cost(used):null;
      used+=r.qty;
      const received=net(r);
      return {x,r,paid,net:received,delta:known?received-paid:null,kind:basis.kind};
    });
  }
  const saleOrders={
    newest:'成交日期 · 从晚到早',oldest:'成交日期 · 从早到晚',
    high:'成交价 · 从高到低',low:'成交价 · 从低到高',
    gain:'盈亏 · 从高到低',loss:'盈亏 · 从低到高'
  };
  function sortSales(rows,key='newest'){
    const metric=key==='gain'||key==='loss'?'delta':key==='high'||key==='low'?'fen':'day';
    const sign=['oldest','low','loss'].includes(key)?1:-1;
    const value=t=>metric==='fen'||metric==='day'?t.r[metric]:t[metric];
    return rows.slice().sort((a,b)=>{
      const x=value(a),y=value(b);
      if((x===null)!==(y===null))return x===null?1:-1;
      return sign*compare(x,y)||compare(b.r.day,a.r.day);
    });
  }
  function summarizeSales(rows){
    let qty=0,fen=0,received=0,post=0,fee=0,buyerPost=0,knownPaid=0,knownNet=0,unknown=0,estimated=0,won=0,lost=0,even=0;
    for(const {r,net,paid,delta,kind} of rows){
      qty+=r.qty;fen+=r.fen;received+=net;post+=r.post;fee+=r.fee;buyerPost+=r.buyerPost;
      if(paid===null){unknown++;continue;}
      knownPaid+=paid;knownNet+=net;
      if(kind==='estimate')estimated++;
      if(delta>0)won++;else if(delta<0)lost++;else even++;
    }
    const knownDelta=knownNet-knownPaid,charges=fee+post,priced=rows.length-unknown;
    if(![qty,fen,received,charges,buyerPost,knownPaid,knownNet,knownDelta].every(Number.isSafeInteger))throw Error('出谷合计超出范围');
    return {qty,fen,received,charges,post,fee,buyerPost,knownPaid,knownNet,knownDelta,priced,estimated,won,lost,even,
      paid:unknown?null:knownPaid,delta:unknown?null:knownDelta,unknown,rows};
  }
  function tradeSummary(list,period='',costs=costIndex(list)){
    const rows=[];
    for(const x of list){
      if(x.deleted||!x.sales?.length)continue;
      for(const line of saleRows(x,costs)){
        if(!period||line.r.day.startsWith(period))rows.push(line);
      }
    }
    rows.reverse().sort((a,b)=>compare(b.r.day,a.r.day));
    return summarizeSales(rows);
  }
  // Purchases use the actual payment month. Sales use the deal date and
  // already-allocated unit costs even when the order belongs to another year.
  function tradePeriods(list,year='',costs=costIndex(list)){
    const map=new Map(),size=year?7:4;
    const bucket=key=>{
      if(!map.has(key))map.set(key,{key,lines:[],buys:new Map()});
      return map.get(key);
    };
    if(year)for(let m=1;m<=12;m++)bucket(year+'-'+two(m));
    for(const x of list){
      if(x.deleted)continue;
      const dates=x.pre?[x.pre.day,x.pre.paid]:[x.day];
      for(const key of new Set(dates.filter(d=>d&&d.startsWith(year)).map(d=>d.slice(0,size)))){
        const payment=project(x,{...range(key),basis:'paid'});
        if(payment)bucket(key).buys.set(x.id,payment);
      }
      for(const line of saleRows(x,costs)){
        if(line.r.day.startsWith(year))bucket(line.r.day.slice(0,size)).lines.push(line);
      }
    }
    return [...map.values()].sort((a,b)=>compare(a.key,b.key)).map(({key,lines,buys})=>{
      const purchases=sum([...buys.values()]),sales=summarizeSales(lines);
      return {key,purchases,sales,expense:purchases.fen-sales.received};
    });
  }
  const csvQuote=value=>{
    let s=String(value??'');
    if(/^[\s\u0000-\u001f]*[=\-+@＝＋－＠]/.test(s)&&typeof value!=='number')s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  };
  const csvBuild=rows=>'\ufeff'+rows.map(row=>row.map(csvQuote).join(',')).join('\r\n')+'\r\n';
  function tradeCsv(db){
    const idx=index(db);
    const data=[['记录 ID','番剧 / IP','谷子名称','类型','日期','平台','数量','标价单价','商品总价','邮费方式','另收邮费','支付邮费','手续费','实收或预计实收','分摊谷价','差额','备注','成本依据']];
    for(const x of active(db)){
      const line=(r,ad,cost=null,delta=null,basis='')=>data.push([x.id,idx.ip.get(x.ip).name,x.name,ad?'待卖':'已售',r.day,platformName(r.platform),r.qty,
        ad?decimal(r.fen):'',decimal(gross(r,ad)),SHIPPING[r.ship],decimal(r.buyerPost),decimal(r.post),decimal(r.fee),
        net(r,ad)/100,decimal(cost),delta===null?'':delta/100,r.note,basis]);
      offers(x).forEach(r=>line(r,true));
      saleRows(x,idx.costs).forEach(t=>line(t.r,false,t.paid,t.delta,
        {price:'买入谷价',estimate:'按件估算',custom:'手动分摊',missing:'缺买入价',owing:'待补尾款'}[t.kind]));
    }
    return csvBuild(data);
  }
  function verifyPayment(x){
    if(x.pre===undefined)return;
    const t=x.pre,amount=v=>Number.isSafeInteger(v)&&v>=0&&v<=MAX_PRICE;
    if(!t||typeof t!=='object'||Array.isArray(t)||x.group||!validDay(x.day))throw Error('请先拆分合购并补全下单日期');
    if(!amount(t.deposit)||t.deposit<1)throw Error('定金必须大于 0 元');
    if(!validDay(t.day)||t.day<x.day)throw Error('定金日期不能早于下单日期');
    if(t.balance!==null&&!amount(t.balance))throw Error('请填写有效的尾款金额');
    if(t.due!==''&&(!validDay(t.due)||t.due<t.day))throw Error('预计补款日不能早于定金日期');
    if(t.paid!==''){
      if(!validDay(t.paid)||t.paid<t.day)throw Error('补款日期不能早于定金日期');
      if(t.balance===null)throw Error('请填写实付尾款');
      if(!x.status?.trim())throw Error('补完尾款后请选择到货状态');
    }else if(x.status!=='')throw Error('待补尾款时无需设置到货状态');
    if(t.deposit+(t.balance||0)>MAX_PRICE||x.fen!==t.deposit+(t.paid?t.balance:0))throw Error('预售实付合计与金额不符或超出范围');
  }
  function setPayment(x,plan,status='未发货'){
    const next={...x,pre:{...plan},fen:plan.deposit+(plan.paid?plan.balance:0),status:plan.paid?status:''};
    verifyPayment(next);
    if(x.fen!==next.fen)next.priceNote='';
    Object.assign(x,next);
  }
  function batch(db,ids,change){
    const selection=new Set(ids),rows=db.items.filter(x=>!x.deleted&&selection.has(x.id));
    if(!selection.size||selection.size!==rows.length)throw Error('请重新选择要修改的记录');
    const {kind}=change;
    if(kind==='ip'){
      if(!db.series.some(p=>p.id===change.ip))throw Error('请先选择目标 IP');
      const groups=new Set(rows.map(x=>x.group).filter(Boolean));
      if(db.items.some(x=>groups.has(x.group)&&!selection.has(x.id)))throw Error('请选齐同一合购的记录，或先拆分合购');
    }
    const mods=[];
    for(const old of rows){
      const x={...old};
      if(kind==='role'){
        const names=roles(change.value);
        if(!names.length)throw Error('请填写角色名称');
        if(change.mode==='empty'&&roles(x.role).length)continue;
        x.role=change.mode==='add'?roles([x.role,...names].join('、')).join('、'):names.join('、');
        if(x.role.length>500)throw Error('合并后角色超过 500 字，请减少角色');
      }else if(kind==='ip')x.ip=change.ip;
      else if(kind==='deposit'){
        if(x.pre?.paid)throw Error('选择中含已补款记录，请在详情单独编辑');
        const t=x.pre;
        setPayment(x,{deposit:change.deposit??t?.deposit??x.fen,day:change.day||t?.day||x.day,
          balance:change.balance??t?.balance??null,due:change.due||t?.due||'',paid:''});
      }else if(kind==='settle'){
        if(!owing(x))throw Error('请只选择待补尾款的谷子');
        if(!validDay(change.day))throw Error('请填写补款日期');
        setPayment(x,{...x.pre,balance:change.balance??x.pre.balance,paid:change.day},change.status||'未发货');
      }else throw Error('未知的批量操作');
      if(x.ip!==old.ip||x.role!==old.role||JSON.stringify(x.pre)!==JSON.stringify(old.pre))mods.push([old,x]);
    }
    if(!mods.length)throw Error('没有需要修改的记录');
    // Stage and validate every change before writing, even on the cloned ledger.
    for(const [old,x] of mods)Object.assign(old,x);
    return mods.length;
  }
  function newItem(id,ip='',day=today()) {
    return {id,ip,name:'',role:'',fen:null,qty:1,channel:'',detail:'',day,status:'未发货',note:'',pics:[],group:'',row:0,rawChannel:'',priceNote:'',deleted:0};
  }
  const shared = ['ip','fen','day','channel','detail','rawChannel','priceNote'];
  function put(db,form) {
    const x=copy(form);
    standardizePlatforms(x);
    for(const k of ['role','name','detail','channel','note','status']) x[k]=x[k].trim();
    if(!db.series.some(p=>p.id===x.ip)) throw Error('请先选择一个 IP');
    if(!x.name) throw Error('请填写谷子名称');
    if(!Number.isSafeInteger(x.fen)||x.fen<0||x.fen>9999999999) throw Error('请填写有效谷价，赠品可填 0');
    if(!validDay(x.day)) throw Error('请填写有效的下单日期');
    if(!owing(x)&&!x.status) throw Error('请选择到货状态');
    if(x.part||x.partDay)throw Error('请从原始记录编辑');
    verifyPayment(x);
    const i=db.items.findIndex(y=>y.id===x.id);
    // A purchase draft may predate a sale. Only putTrade/removeTrade can
    // change the transaction list, even when resuming an older draft.
    for(const key of ['offers','sales']){
      if(i>=0&&db.items[i][key]!==undefined)x[key]=db.items[i][key];
      else delete x[key];
    }
    verifyTrades(x);
    if(i<0) db.items.push(x);
    else {
      const old=db.items[i];
      if(!x.group||x.group!==old.group||x.fen!==old.fen){
        delete x.groupCost;
        if(old.group)for(const v of db.items)if(v.group===old.group)delete v.groupCost;
      }else if(old.groupCost!==undefined)x.groupCost=old.groupCost;
      else delete x.groupCost;
      if(x.channel!==old.channel||x.detail!==old.detail) x.rawChannel='';
      if(x.fen!==old.fen) x.priceNote='';
      if(x.group) for(const y of db.items) if(y.group===x.group) for(const k of shared) y[k]=x[k];
      db.items[i]=x;
    }
  }
  function nickname(raw) {
    const v=String(raw??'').trim();
    if(!v.replace(/[\s\u00ad\u034f\u061c\u180e\u200b-\u200f\u2060-\u206f\ufeff\ufe0e\ufe0f]/gu,''))
      throw Error('请先填写用户名');
    if(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v))throw Error('请换一个用户名');
    if(Array.from(v).length>24)throw Error('用户名最多 24 个字');
    return v;
  }
  function putIP(db,p) {
    const name=p.name.trim(),alias=p.alias.trim();
    if(!name) throw Error('请填写 IP 名称');
    if(db.series.some(x=>x.id!==p.id && norm(x.name)===norm(name))) throw Error('IP 库里已有这个名字');
    const i=db.series.findIndex(x=>x.id===p.id);
    if(i===-1) db.series.push({id:p.id,name,alias});
    else db.series[i]={id:p.id,name,alias};
  }
  function removeIPs(db,ids) {
    const selected=new Set(ids);
    if(!selected.size)throw Error('请先选择 IP');
    // Validate the complete set before changing it. Trash still needs its IP to restore.
    if(db.items.some(x=>selected.has(x.ip)))throw Error('这个 IP 还有谷子，请先移走记录或检查回收站');
    const left=db.series.filter(p=>!selected.has(p.id));
    if(left.length+selected.size!==db.series.length)throw Error('IP 已变化，请重新选择');
    db.series=left;
  }
  function removeIP(db,id) {removeIPs(db,[id]);}
  function validate(db) {
    const check=(v,msg='数据格式不正确')=>{if(!v) throw Error(msg);};
    const id=v=>typeof v==='string' && /^[a-z][a-z0-9_-]{0,63}$/.test(v);
    const str=(v,len)=>typeof v==='string' && v.length<=len;
    check(db && db.schema===1 && Array.isArray(db.series) && Array.isArray(db.items),'无法识别这个备份版本');
    check(db.series.length<=50000 && db.items.length<=100000,'记录数超出当前版本限制');
    const ips=new Set(), items=new Set(), groups=new Map();
    for(const p of db.series) {
      check(id(p.id)&&!ips.has(p.id)&&str(p.name,160)&&p.name.trim()&&str(p.alias,240),'IP 信息有误');
      ips.add(p.id);
    }
    for(const x of db.items) {
      check(id(x.id)&&!items.has(x.id)&&ips.has(x.ip),'谷子与 IP 的关联有误');
      items.add(x.id);
      check(x.fen===null||(Number.isSafeInteger(x.fen)&&x.fen>=0&&x.fen<=9999999999),'谷价超出范围');
      check(x.day===''||validDay(x.day),'下单日期有误');
      check(Number.isSafeInteger(x.deleted)&&x.deleted>=0&&Number.isSafeInteger(x.row)&&x.row>=0);
      check(['name','role','detail','rawChannel','priceNote'].every(k=>str(x[k],500))&&str(x.note,10000)
        &&str(x.status,48)&&str(x.channel,80),'文字过长或部分记录格式错误');
      verifyTrades(x);verifyPayment(x);
      check(x.star===undefined || typeof x.star==='boolean');
      check(Array.isArray(x.pics)&&x.pics.length<=20&&x.pics.every(v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v)),'图片索引有误');
      check(x.group===''||id(x.group));
      if(x.groupCost!==undefined)check(!!x.group&&Number.isSafeInteger(x.groupCost)&&x.groupCost>=0&&x.groupCost<=MAX_PRICE,'合购分摊金额有误');
      if(x.group) {
        const first=groups.get(x.group);
        if(first) check(shared.every(k=>first[k]===x[k]),'同一笔合购的金额、日期或渠道不一致');
        else groups.set(x.group,x);
      }
    }
    return db;
  }
  // One price per merged purchase in the CSV. Treat all user text as literal in Excel.
  function csv(db,rows=active(db)) {
    const idx=index(db),seen=new Set();
    const result=[['记录 ID','番剧 / IP','谷子名称','角色','谷价（元，不含邮费和手续费）','合购编号','购买渠道','群名或补充说明','下单日期','到货状态','备注','图片数','原表行号','星标','购买数量','均价（元）','剩余数量','挂单数','已售数量','出谷实收（元）','付款方式','定金（元）','定金日期','约定尾款（元）','预计补款日','实付尾款（元）','补款日期','待付尾款（元）']];
    for(const x of rows) {
      const billed=x.group&&seen.has(x.group);
      if(x.group)seen.add(x.group);
      result.push([x.id,idx.ip.get(x.ip).name,x.name,x.role,billed?'':decimal(x.fen),x.group,platformName(x.channel),x.detail,x.day,x.status,x.note,x.pics.length,x.row||'',x.star?'是':'',
        quantity(x),decimal(unitCost(x)),stock(x).left,offers(x).length,stock(x).moved,stock(x).received/100,
        paymentLabel(x),decimal(x.pre?.deposit),x.pre?.day||'',decimal(x.pre?.balance),x.pre?.due||'',
        x.pre?.paid?decimal(x.pre.balance):'',x.pre?.paid||'',owing(x)?decimal(x.pre.balance):'']);
    }
    return csvBuild(result);
  }
  return {owing,roles,roleKey,roleList,paymentNames,paymentLabel,setPayment,verifyPayment,batch,cashRows,ARRIVED,STATUS,CHANNEL,SORTS,platformName,standardizePlatforms,nickname,defaultFilter,copy,norm,active,pending,today,two,daysIn,validDay,range,periodLabel,rangeLabel,
    MAX_PIECES,MAX_PRICE,SHIPPING,quantity,parseCount,unitCost,offers,sold,gross,net,xianyuFee,stock,verifyTrades,putTrade,removeTrade,saleRows,tradeSummary,tradeCsv,
    costIndex,equalShares,setCosts,saleOrders,sortSales,summarizeSales,tradePeriods,
    parseFen,decimal,money,index,order,filter,sum,breakdown,ipList,newItem,put,putIP,removeIP,removeIPs,validate,csv};
})();
if(typeof module!=='undefined') module.exports=Model;
