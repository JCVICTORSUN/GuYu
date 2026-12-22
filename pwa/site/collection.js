'use strict';
// Roles and two-part purchases share the same UI and ledger in both clients.
const Collection=(()=>{
  const specific=(ip='')=>ip?(S.idx.byIP.get(ip)||[]):S.active;
  const fromSelection=()=>Array.from(S.select||[],thing).filter(x=>x&&!x.deleted);
  const toggle=(act,key,text,on)=>btn(act,h(text),'pick-tab '+(on?'on':''),key,'','aria-pressed="'+on+'"');
  const choice=(act,pairs,value)=>`<div class="pick-tabs">${pairs.map(([k,v])=>toggle(act,k,v,value===k)).join('')}</div>`;
  const chip=(act,key,name,on,count='')=>btn(act,`<span class="ell">${h(name)}</span>${count!==''?'<small>'+count+'</small>':''}`,'chip '+(on?'on':''),key,'','aria-pressed="'+on+'"');
  const roleLabel=f=>f.roleMissing?'未填角色':f.role||'全部角色';
  const payment=(x)=>x.pre?(M.owing(x)?'待补尾款':'已补尾款'):'一次付清';
  const fmt=day=>day?shortDate(day,true):'';
  function markRoles(text,root){
    const picked=new Set(M.roles(text).map(M.roleKey));
    for(const el of $$('[data-act="col-use-role"]',root)){
      const on=picked.has(M.roleKey(el.dataset.key));
      el.classList.toggle('on',on);el.setAttribute('aria-pressed',String(on));
    }
  }
  function tags(ip,value){
    if(!ip)return '';
    const rows=M.roleList(specific(ip)).entries.slice(0,12),picked=M.roles(value).map(M.roleKey);
    if(!rows.length)return '';
    return `<div class="role-hints scroll-x" aria-label="该 IP 的常用角色">${rows.map(r=>chip('col-use-role',r.name,r.name,picked.includes(M.roleKey(r.name)))).join('')}</div>`;
  }
  function roleField(e){
    return `<label class="form-row">${ic('UserRound',19)}<span class="field-name">角色名称</span>${field('role','角色名称','选填，多个用顿号隔开',e.item.role,'maxlength="500"')}</label>${tags(e.item.ip,e.item.role)}`;
  }
  function roleStrip(f,items){
    const {missing,entries}=M.roleList(items);
    if(!items.length)return '';
    const selected=f.role||f.roleMissing;
    const visible=entries.slice(0,5);
    if(f.role&&!visible.some(e=>M.roleKey(e.name)===M.roleKey(f.role)))visible.unshift({name:f.role,count:entries.find(v=>M.roleKey(v.name)===M.roleKey(f.role))?.count||0});
    return `<div class="role-lineup"><div class="scroll-x">
      ${chip('col-role-direct','','全部角色',!selected)}
      ${visible.map(r=>chip('col-role-direct',r.name,r.name,M.roleKey(f.role||'')===M.roleKey(r.name),r.count)).join('')}
      ${missing||f.roleMissing?chip('col-role-none','','未填角色',f.roleMissing,missing):''}
      </div>${btn('col-roles',ic('ChevronDown',17),'role-expand','','查看全部角色')}</div>`;
  }
  function roleResults(s){
    const {entries,missing}=M.roleList(specific(s.f.ip)),match=s.q.trim().normalize('NFKC').toLowerCase();
    const filtered=entries.filter(o=>M.roleKey(o.name).includes(match));
    return (!match?option('col-role-choose','','全部角色',!s.f.role&&!s.f.roleMissing,'UsersRound')+
      option('col-role-missing','','未填角色',!!s.f.roleMissing,'UserRound','<small>'+missing+' 条</small>'):'')+
      filtered.slice(0,s.limit).map(({name,count})=>option('col-role-choose',name,name,M.roleKey(s.f.role||'')===M.roleKey(name),'','<small>'+count+' 条</small>')).join('')+
      (filtered.length>s.limit?btn('col-role-more','显示更多','link-btn wide'):'')+
      (!filtered.length?'<p class="sheet-tip">'+(match?'没找到角色，试试别的名字。':'在谷子详情或批量管理里填写角色后，就能在这里选择。')+'</p>':'');
  }
  function shortcuts(p){
    const f=p.f;
    if(S.select)return '';
    const source=specific(f.ip),deposits=source.filter(x=>x.pre),amount=deposits.filter(M.owing).length;
    return (p.ip?roleStrip(f,source):'')+(deposits.length&&!f.payment?
      `<div class="due-shortcut">${btn('col-deposit',ic('ReceiptText',16)+'<b>已付定金</b><strong>'+deposits.length+'</strong>'+ic('ChevronRight',14),'','', '筛选全部已付定金的预售')}
       ${btn('col-owing',ic('Wallet',16)+'<b>待补尾款</b><strong>'+amount+'</strong>'+ic('ChevronRight',14),'','', '筛选待补尾款')}</div>`:'');
  }
  function filters(f){
    return arrowRow('UserRound','角色',h(roleLabel(f)),'col-roles')+
      sectionTitle('付款进度')+`<div class="chips">${[['','全部'],...Object.entries(M.paymentNames)].map(([k,label])=>chip('col-filter-pay',k,label,f.payment===k)).join('')}</div>`+
      (f.payment==='deposit'?'<p class="pay-hint">包含待补尾款和已经补完的预售。</p>':'');
  }

  // Saving the editor draft preserves both the original purchase and the typed values.
  function start(e){
    if(e.plan)return e.plan;
    const t=e.item.pre;
    return e.plan={mode:t?'presale':'full',depositDay:t?.day||'',balance:M.decimal(t?.balance),due:t?.due||'',paid:t?.paid||'',settled:!!t?.paid};
  }
  const priceInput=(key,label,value,placeholder,required=false)=>`<label class="form-row pay-value ${required?'required':''}">${ic('Wallet',18)}<span class="field-name">${h(label)}</span><div><span>¥</span>${field(key,label,placeholder,value,'inputmode="decimal" maxlength="11" enterkeyhint="done"'+(required?' required aria-required="true"':''))}</div></label>`;
  const dateTitle={depositDay:'定金日期',due:'预计补款日',paid:'补款日期',batchDay:'定金日期',batchPaid:'补款日期',batchDue:'预计补款日'};
  const dateRow=(key,day,placeholder='选填',required=false)=>btn('col-date',`${ic('CalendarDays',18)}<span class="field-name">${dateTitle[key]}</span><span class="row-value ${day?'':'muted'}">${h(fmt(day)||placeholder)}</span>${ic('ChevronRight',15)}`,'form-row '+(required?'required':''),key,dateTitle[key]);
  function paymentHead(e){
    if(e.item.group)return '';
    return `<div class="payment-head"><span>付款方式</span>${choice('col-plan',[['full','一次付清'],['presale','预售定金']],start(e).mode)}</div>`;
  }
  function preview(e){
    const t=start(e);if(t.mode==='full')return '';
    let d,b;
    try{d=M.parseFen(e.price);b=M.parseFen(t.balance);}catch{return '金额最多保留两位小数';}
    if(!d)return '定金按实际付款日计入花费';
    if(d+(b||0)>M.MAX_PRICE)return '定金和尾款合计超出上限';
    const sum=b==null?'':cash(d+b,true);
    return `<span>累计实付 <b>${cash(t.settled&&b!=null?d+b:d,true)}</b></span>${!t.settled&&sum?'<span>预计总价 '+sum+'</span>':t.settled&&b==null?'<span>请填写实付尾款</span>':''}`;
  }
  function planBody(e){
    const t=start(e);
    if(t.mode!=='presale')return '<div class="field-help">填整笔谷价，不含邮费和手续费。赠品填 0。</div>';
    return `<div class="pre-box">
      ${dateRow('depositDay',t.depositDay,'同下单日期')}
      <div class="payment-head"><span>尾款</span>${choice('col-paid',[['no','待补尾款'],['yes','已补尾款']],t.settled?'yes':'no')}</div>
      ${priceInput('balance',t.settled?'实付尾款':'预计尾款',t.balance,t.settled?'0.00':'选填',t.settled)}
      ${t.settled?dateRow('paid',t.paid,'请选择',true):dateRow('due',t.due)}
      <div class="pre-summary" id="payPreview" aria-live="polite">${preview(e)}</div>
      <p class="pay-hint">${t.settled?'定金和尾款分别计入各自的付款月份。':'只计已付定金，补完尾款后再跟踪到货。'}</p>
    </div>`;
  }
  function apply(e,x){
    const t=start(e);
    if(t.mode==='full'){
      delete x.pre;
      if(!x.status&&e.item.pre)x.status='未发货';
      return;
    }
    if(t.settled&&!M.validDay(t.paid))throw Error('请选择补款日期');
    M.setPayment(x,{deposit:x.fen,day:t.depositDay||x.day,balance:M.parseFen(t.balance),due:t.due||'',paid:t.settled?t.paid:''},x.status||'未发货');
  }
  function breakdown(x){
    const t=x.pre;if(!t)return '';
    const part=(name,fen,date,cls)=>`<div class="pay-part ${cls}"><i></i><b>${name}</b><small>${h(date)}</small><strong>${fen!==null?cash(fen):'金额待定'}</strong></div>`;
    return `<div class="payment-details"><div class="pay-top"><b>${ic('Wallet',16)}预售付款</b><span>${payment(x)}</span></div>
      ${part('定金',t.deposit,fmt(t.day),'done')}
      ${part(t.paid?'尾款':'待补',t.balance,t.paid?fmt(t.paid):t.due?'预计 '+fmt(t.due):'日期待定',t.paid?'done':'')}
      ${!t.paid&&t.due&&t.due<=M.today()?'<p>已到预计补款日，请核对商家通知。</p>':''}</div>`;
  }
  function batchBar(){
    const n=S.select.size,all=S.list.length;
    const available=n&&fromSelection().every(M.pending);
    return `<div class="action-bar batch-dock">${btn('select-all',n===all?'取消全选':'全选 '+all,'outline')}
     ${available?btn('arrive-selected',ic('PackageCheck',17)+'到货','outline','','标为已到货'):''}
     ${btn('col-batch','批量修改'+(n?' · '+n:''),'primary grow','','',n?'':'disabled')}</div>`;
  }
  function menu(){
    const rows=fromSelection(),n=rows.length;
    return ['批量修改 · '+n+' 条',`<div class="batch-list">
      ${rowLink('UserRound','设置角色','col-batch-role','补空白、追加角色或替换','','purple')}
      ${rowLink('LibraryBig','更改 IP','col-batch-ip','选择已有 IP 或新建')}
      ${rowLink('Wallet','登记或调整定金','col-batch-pre','填写定金、预计尾款和日期','','peach')}
      ${rowLink('ReceiptText','补尾款','col-batch-settle','按每条预计金额或统一金额结清','','teal')}</div>
      <p class="sheet-tip">修改前可以核对范围，保存后可立即撤销。</p>`];
  }
  function batchRole(s){
    const rows=fromSelection(),ips=unique(rows.map(x=>x.ip));
    return ['设置角色',`<div class="stacked-form"><label>角色名称${field('batch-role','角色名称','多个角色用顿号隔开',s.value,'maxlength="500"')}</label></div>
       ${ips.length===1?tags(ips[0],s.value):''}
       ${choice('col-role-mode',[['empty','只补空白'],['add','追加角色'],['replace','替换原有']],s.mode)}
       <p class="sheet-tip">${s.mode==='empty'?'将补充 '+rows.filter(x=>!M.roles(x.role).length).length+' 条空白记录，保留已填角色。':s.mode==='add'?'同一条记录里的相同角色只保留一次。':'选中记录的原角色将被替换。'}</p>
       ${btn('col-preview','下一步','primary wide')}`];
  }
  function paymentsSheet(s){
    const pay=s.kind==='settle',rows=s.ids.map(thing),one=rows.length===1;
    const known=rows.filter(x=>x.pre?.balance!=null);
    const amt=known.reduce((v,x)=>v+x.pre.balance,0);
    return [pay?(one?'补尾款':'批量补尾款'):'预售定金',`<section class="batch-money">
      <p class="pay-headline">${one?h(rows[0].name||ipName(rows[0].ip)):'已选 '+rows.length+' 条'}${pay&&known.length?'<small>已填预计尾款 '+cash(amt)+(known.length<rows.length?'，另有 '+(rows.length-known.length)+' 条待填':'')+'</small>':''}</p>
      ${pay?
      priceInput('batch-balance',one?'实付尾款':'每条尾款',s.balance,one?'实际支付':'沿用各条预计金额',one)+dateRow('batchPaid',s.batchPaid,'请选择',true)
      +`<p class="pay-hint">${one?'':'填金额会用于每一条。'}补款后进入「未发货」，可在详情修改到货状态。</p>`:
      priceInput('batch-deposit',one?'定金金额':'每条定金',s.deposit,'沿用各条已付金额')+dateRow('batchDay',s.batchDay,'沿用或同下单日')+
      priceInput('batch-balance','预计尾款',s.balance,'各条金额不变')+dateRow('batchDue',s.batchDue,'沿用或留空')+
      '<p class="pay-hint">填写的金额和日期逐条生效。留空时沿用原记录。补款前暂停跟踪到货。</p>'}
      ${btn('col-preview','核对金额','primary wide')}</section>`];
  }
  function paymentBatch(ids,kind){
    const rows=ids.map(thing),one=rows.length===1,first=rows[0]?.pre;
    if(kind==='settle'&&rows.some(x=>!M.owing(x)))throw Error('请先筛选待补尾款，再选择要补款的谷子');
    if(kind==='deposit'&&rows.some(x=>x.pre?.paid))throw Error('已补款的记录请在详情单独编辑');
    if(rows.some(x=>x.group))throw Error('合购记录请先拆分后再登记预售');
    show({type:'col-money',ids,kind,deposit:'',balance:one?M.decimal(first?.balance):'',
      batchDay:'',batchPaid:M.today(),batchDue:''});
  }
  function review(ids,change){
    if(!ids.length||S.demo)return;
    if(S.draft)throw Error('请先点加号处理上次未保存的草稿');
    const selected=new Set(ids),prev=S.db.items.filter(x=>selected.has(x.id));
    const draft={series:S.db.series,items:S.db.items.map(x=>selected.has(x.id)?{...x}:x)};
    const n=M.batch(draft,ids,change);
    const rows=draft.items.filter(x=>selected.has(x.id));
    const labels={ip:'更改 IP',role:'设置角色',deposit:'登记定金',settle:'补尾款'};
    let msg='';
    if(change.kind==='ip')msg='改为「'+ipName(change.ip)+'」，角色名称保持不变。';
    if(change.kind==='role')msg=({add:'追加',empty:'补填',replace:'替换为'})[change.mode]+'「'+M.roles(change.value).join('、')+'」。';
    if(change.kind==='settle')msg=fmt(change.day)+' 支付尾款共 '+cash(rows.reduce((sum,x)=>sum+x.pre.balance,0),true)+'。补款后累计实付 '+cash(M.sum(rows).fen,true)+'。';
    if(change.kind==='deposit'){
      const received=prev.filter(x=>x.status===M.ARRIVED).length;
      msg='选中记录的实付合计从 '+cash(M.sum(prev).fen,true)+' 变为 '+cash(M.sum(rows).fen,true)+'。'+(received?'其中 '+received+' 条已到货，':'')+'到货状态将重置为待补尾款。';
    }
    const rev=S.rev;
    confirmBox(labels[change.kind]+' · '+n+' 条',msg,'确认保存',async()=>{
      if(S.rev!==rev)throw Error('记录有变化，请重新核对');
      await commit(db=>M.batch(db,ids,change));S.select=null;S.sheets=[];render();
      const saved=S.rev;
      toast('已更新 '+n+' 条记录',async()=>{
        if(S.rev!==saved||sheet()||S.edit||S.demo||S.select)return;
        const old=new Map(prev.map(x=>[x.id,x]));
        await commit(db=>{db.items=db.items.map(x=>old.has(x.id)?old.get(x.id):x);});
        render();toast('已撤销');
      });
    });
  }
  function sheets(s){
    switch(s.type){
      case 'col-roles':return ['筛选角色',searchbar('role-search',s.q,'搜索已填角色')+'<div id="rolePicker">'+roleResults(s)+'</div>'];
      case 'col-batch':return menu();
      case 'col-role':return batchRole(s);
      case 'col-money':return paymentsSheet(s);
    }
    throw Error('请重新打开操作菜单');
  }
  function setPay(f,k){
    f.payment=k;
    if(k==='owing'){f.state='';f.status='';}
  }
  function setRole(f,k,missing=false){f.role=missing?'':k;f.roleMissing=missing;}
  function input(key,v){
    const s=sheet();
    if(key==='role-search'){s.q=v;s.limit=60;changeContent('#rolePicker',roleResults(s));$('#sheetBody').scrollTop=0;return true;}
    if(key==='role')markRoles(v,main);
    if(key==='batch-role'){s.value=v;markRoles(v,overlay);return true;}
    if(key==='batch-deposit'||key==='batch-balance'){s[key.slice(6)]=v;return true;}
    if(key==='balance'){start(S.edit).balance=v;changeContent('#payPreview',preview(S.edit));Resale.input('price',S.edit.price);queueDraft();return true;}
    if(key==='price'&&S.edit?.plan?.mode==='presale')changeContent('#payPreview',preview({...S.edit,price:v}));
    return false;
  }
  function setDate(k,day){
    if(k==='paid'||k==='batchPaid'){if(!day)throw Error('请选择补款日期');}
    if(k.startsWith('batch')){sheet()[k]=day;paintSheet();}
    else{start(S.edit)[k]=day;queueDraft();render();}
  }
  function act(name,k){
    const p=page(),s=sheet();
    switch(name){
      case 'col-roles':show({type:'col-roles',f:s?.type==='filter'?s.f:p.f,q:'',limit:60});break;
      case 'col-role-more':s.limit+=60;changeContent('#rolePicker',roleResults(s));break;
      case 'col-role-choose':case 'col-role-missing':
        setRole(s.f,k,name==='col-role-missing');closeSheet();
        if(sheet())paintSheet();else{S.select=null;p.limit=28;render(0);}break;
      case 'col-role-direct':case 'col-role-none':
        setRole(p.f,k,name==='col-role-none');S.select=null;p.limit=28;render(0);break;
      case 'col-deposit':case 'col-owing':p.f.state='';p.f.status='';setPay(p.f,name==='col-deposit'?'deposit':'owing');p.limit=28;S.select=null;render(0);break;
      case 'col-filter-pay':setPay(s.f,k);paintSheet();break;
      case 'col-basis':s.f.basis=k;paintSheet();break;
      case 'col-plan':case 'col-paid':{
        const e=S.edit,t=start(e);
        if(name==='col-plan'){
          if(t.mode===k)return;
          if(k==='full'){
            t.depositPrice=e.price;
            try{e.price=M.decimal(t.settled?(M.parseFen(e.price)||0)+(M.parseFen(t.balance)||0):M.parseFen(e.price));}catch{}
          }else if(t.depositPrice!=null)e.price=t.depositPrice;
          t.mode=k;
        }else{t.settled=k==='yes';if(t.settled&&!t.paid)t.paid=M.today();}
        if((t.mode==='full'||t.settled)&&!e.item.status)e.item.status='未发货';
        queueDraft();render();break;
      }
      case 'col-date':{
        const day=k.startsWith('batch')?s[k]||'':start(S.edit)[k]||'';
        const base=day||(k==='depositDay'?S.edit.item.day:'')||M.today();
        show({type:'date',target:k,title:dateTitle[k],day,month:base.slice(0,7)});break;
      }
      case 'col-use-role':{
        const inp=s?.type==='col-role'?$('[data-field=batch-role]'):$('.edit [data-field=role]');
        const values=M.roles(inp.value),has=values.some(v=>M.roleKey(v)===M.roleKey(k));
        const v=(has?values.filter(v=>M.roleKey(v)!==M.roleKey(k)):[...values,k]).join('、');
        if(v.length>500)throw Error('角色最多 500 字');
        inp.value=v;inp.dispatchEvent(new Event('input',{bubbles:true}));break;
      }
      case 'col-batch':if(S.select?.size)show('col-batch');break;
      case 'col-batch-role':show({type:'col-role',mode:fromSelection().some(x=>!M.roles(x.role).length)?'empty':'add',value:''});break;
      case 'col-role-mode':s.mode=k;paintSheet();break;
      case 'col-batch-ip':chooseSeries('batch','');break;
      case 'col-batch-pre':paymentBatch([...S.select],'deposit');break;
      case 'col-batch-settle':paymentBatch([...S.select],'settle');break;
      case 'col-settle':paymentBatch([k],'settle');break;
      case 'col-preview':
        if(s.type==='col-role')review([...S.select],{kind:'role',mode:s.mode,value:s.value});
        else {
          if(s.kind==='settle'&&s.ids.length===1&&M.parseFen(s.balance)===null)throw Error('请填写实付尾款');
          review(s.ids,{kind:s.kind,balance:M.parseFen(s.balance),deposit:M.parseFen(s.deposit),day:s.kind==='settle'?s.batchPaid:s.batchDay,due:s.batchDue});
        }break;
    }
  }
  return {shortcuts,filters,roleLabel,roleField,paymentHead,planBody,apply,breakdown,batchBar,review,
    sheets,act,input,choice,start,setDate,dateTitle,setRole};
})();

