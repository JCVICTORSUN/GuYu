'use strict';
// Shared by the Android UI and the headless regression tests. No browser dependencies.
const Model = (() => {
  const ARRIVED = '已到货';
  const STATUS = ['未发货', '未出货', '已出货', '已发货', '可出库', '未到货', ARRIVED, '暂不确定'];
  const CHANNEL = ['QQ群', '乐库淘', '闲鱼', '线下', '微信群'];
  const SORTS = {
    desc: '最新下单', asc: '最早下单', recent: '最近添加', high: '价格从高到低', low: '价格从低到高'
  };
  const defaultFilter = () => ({q:'', ip:'', state:'', status:'', channel:'', from:'', to:'', missingDay:false, missingPrice:false, hasNote:false, star:false, sort:'desc'});
  const copy = obj => JSON.parse(JSON.stringify(obj));
  const norm = str => (str || '').normalize('NFKC').trim().toLowerCase()
    .replace(/乐酷淘/g,'乐库淘').replace(/咸鱼/g,'闲鱼').replace(/[\s\-_·~!！?？。、&（）()]/g,'');
  const active = db => db.items.filter(x=>!x.deleted);
  const pending = x => x.status!==ARRIVED;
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
  const decimal = n => n==null?'':Math.floor(n/100)+'.'+two(n%100);
  const money = n => n==null?'待补':decimal(n).replace(/\B(?=(\d{3})+\.)/g,',');
  function index(db) {
    const ip = new Map(db.series.map(p=>[p.id,p]));
    const things = new Map(db.items.map(x=>[x.id,x]));
    const byIP = new Map(db.series.map(p=>[p.id,[]]));
    const keywords = new Map(), groups = new Map();
    for(const x of db.items) {
      const p=ip.get(x.ip);
      if(!x.deleted) byIP.get(x.ip).push(x);
      if(x.group && !x.deleted) {
        if(!groups.has(x.group)) groups.set(x.group,[]);
        groups.get(x.group).push(x);
      }
      keywords.set(x.id,norm([p.name,p.alias,x.name,x.role,x.channel,x.detail,x.rawChannel,x.note,x.day,x.status,decimal(x.fen)].join('|')));
    }
    return {ip,things,byIP,keywords,groups};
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
  function filter(list,f,idx) {
    const terms=f.q ? f.q.split(/\s+/).filter(Boolean).map(norm) : [];
    return list.filter(x=>{
      if(f.ip && x.ip!==f.ip) return false;
      if(f.state==='pending' && !pending(x) || f.state==='arrived' && pending(x)) return false;
      if(f.status && (x.status||'?')!==f.status) return false;
      if(f.channel && (x.channel||'?')!==f.channel) return false;
      if(f.missingDay && x.day || (f.from||f.to) && !x.day) return false;
      if(f.from&&x.day<f.from || f.to&&x.day>f.to) return false;
      if(f.missingPrice&&x.fen!==null || f.hasNote&&!x.note&&x.pics.length<2 || f.star&&!x.star) return false;
      if(terms.length && !terms.every(t=>idx.keywords.get(x.id).includes(t))) return false;
      return true;
    });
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
  function newItem(id,ip='',day=today()) {
    return {id,ip,name:'',role:'',fen:null,channel:'',detail:'',day,status:'未发货',note:'',pics:[],group:'',row:0,rawChannel:'',priceNote:'',deleted:0};
  }
  const shared = ['ip','fen','day','channel','detail','rawChannel','priceNote'];
  function put(db,form) {
    const x=copy(form);
    for(const k of ['role','name','detail','channel','note','status']) x[k]=x[k].trim();
    if(!db.series.some(p=>p.id===x.ip)) throw Error('请先选择一个 IP');
    if(!x.name) throw Error('请填写谷子名称');
    if(!Number.isSafeInteger(x.fen)||x.fen<0||x.fen>9999999999) throw Error('请填写有效谷价，赠品可填 0');
    if(!validDay(x.day)) throw Error('请填写有效的下单日期');
    if(!x.status) throw Error('请选择到货状态');
    const i=db.items.findIndex(y=>y.id===x.id);
    if(i<0) db.items.push(x);
    else {
      const old=db.items[i];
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
  function removeIP(db,id) {
    if(db.items.some(x=>x.ip===id)) throw Error('这个 IP 还有谷子，请先移走记录或检查回收站');
    db.series=db.series.filter(p=>p.id!==id);
  }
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
      check(x.star===undefined || typeof x.star==='boolean');
      check(Array.isArray(x.pics)&&x.pics.length<=20&&x.pics.every(v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v)),'图片索引有误');
      check(x.group===''||id(x.group));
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
    const quote=value=>{
      let s=String(value??'');
      if(/^[\s\u0000-\u001f]*[=\-+@＝＋－＠]/.test(s))s="'"+s;
      return '"'+s.replace(/"/g,'""')+'"';
    };
    const result=[['记录 ID','番剧 / IP','谷子名称','角色','谷价（元，不含邮费和手续费）','合购编号','购买渠道','群名或补充说明','下单日期','到货状态','备注','图片数','原表行号','星标']];
    for(const x of rows) {
      const billed=x.group&&seen.has(x.group);
      if(x.group)seen.add(x.group);
      result.push([x.id,idx.ip.get(x.ip).name,x.name,x.role,billed?'':decimal(x.fen),x.group,x.channel,x.detail,x.day,x.status,x.note,x.pics.length,x.row||'',x.star?'是':'']);
    }
    return '\ufeff'+result.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
  }
  return {ARRIVED,STATUS,CHANNEL,SORTS,nickname,defaultFilter,copy,norm,active,pending,today,two,daysIn,validDay,range,periodLabel,rangeLabel,
    parseFen,decimal,money,index,order,filter,sum,breakdown,ipList,newItem,put,putIP,removeIP,validate,csv};
})();
if(typeof module!=='undefined') module.exports=Model;
