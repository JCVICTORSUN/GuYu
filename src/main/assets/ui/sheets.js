'use strict';
function ipPicker(s) {
  return `${searchbar('ip-search',s.q,'输入 IP 名称或别名')}
    <div id="pickerList">${pickerResults(s)}</div>`;
}
function pickerResults(s){
  return `<div class="picker-fixed">
    ${s.for==='edit'?btn('new-ip',ic('Plus',18)+'新建 IP'+(s.q?'「'+h(s.q)+'」':''),'wide-create',s.q)
      :btn('choose-ip',ic('LibraryBig',18)+'全部 IP'+(!s.selected?ic('Check',19):''),'wide-create','')}
    </div>${ipRows(s.q,'all','recent',true,s.selected)}`;
}
function qqRows(s) {
  const items=unique(S.active.slice().reverse().filter(x=>x.channel==='QQ群').map(x=>x.detail));
  return items.filter(v=>M.norm(v).includes(M.norm(s.q))).map(v=>option('pick-qq',v,v,S.edit.item.detail===v,'MessageCircle')).join('')||empty('SearchX','还没有匹配的群名');
}
function sheetContent(s) {
  switch(s.type) {
    case 'sort': return ['下单与价格排序',Object.entries(M.SORTS).map(([v,label])=>option('apply-sort',v,label,page().f.sort===v)).join('')+'<p class="sheet-tip">缺少日期或价格的记录排在相应排序的最后。</p>'];
    case 'ip-sort':return ['IP 排序',Object.entries(ipSorts).map(([v,label])=>option('apply-ip-sort',v,label,page().sort===v)).join('')];
    case 'filter':return ['筛选谷子',filterSheet(s)];
    case 'ip-picker':return ['选择 IP',ipPicker(s)];
    case 'ip-form':return [s.id?'编辑 IP':'新建 IP',`<div class="stacked-form"><label>IP 名称${field('ip-name','IP 名称','请输入番剧或作品名',s.name,'maxlength="160"')}</label>
    <label>别名 <small>选填</small>${field('ip-alias','别名','简称、英文名或拼音首字母',s.alias,'maxlength="240" enterkeyhint="done"')}</label></div>
    ${s.id&&!(S.idx.byIP.get(s.id)||[]).length?btn('remove-ip','删除这个 IP','link-btn red wide',s.id):''}
    ${btn('save-ip',s.id?'保存修改':'创建 IP','primary wide')}`];
    case 'qq':return ['最近使用的群或联系人',searchbar('qq-search',s.q,'搜索群名或昵称')+`<div id="qqList">${qqRows(s)}</div>`];
    case 'status':case 'channel':return [s.type==='status'?'到货状态':'购买渠道',editOptions(s)];
    case 'date':return [s.title||'下单日期',dateSheet(s)];
    case 'period':return ['选择年 / 月',periodSheet(s)];
    case 'item-menu':return ['更多操作',
      option('edit',s.id,'编辑谷子',false,'PencilLine')+option('repeat',s.id,'按这笔信息再记一条',false,'Copy')+
      option('item-status',s.id,'更改到货状态',false,'PackageCheck')+
      btn('delete',ic('Trash2',19)+'移到回收站','option red',s.id)];
    case 'confirm':return [s.title,`<p class="dialog-copy">${h(s.text)}</p>
       <div class="dialog-actions">${btn('close','取消','outline')}${btn('confirm',h(s.yes),s.danger?'primary danger':'primary')}</div>`];
    case 'draft':return ['继续上次的记录？',`<p class="dialog-copy">上次离开时保留了一份未保存的草稿。</p>
       <div class="dialog-actions">${btn('forget-draft','丢弃草稿','outline red')}${btn('resume','继续编辑','primary')}</div>`];
    case 'previous':return ['恢复前的副本',`<p class="dialog-copy">上次恢复之前的记录和图片仍保存在本机。撤回恢复会替换当前所有记录，包括之后的修改。</p>
       ${btn('undo-restore','撤回上次恢复','primary wide')}${btn('drop-backup','清理旧副本','link-btn red wide')}`];
    case 'help':return ['记录与统计说明',`<div class="help-copy">
       <h3>怎样快速记一笔？</h3><p>点底部的加号，选择截图，再搜索 IP。可以先在 IP 库里打开番剧，新记录就会带上这个 IP。连续记账时，点“保存并继续”能沿用渠道和日期。</p>
       <h3>什么时候算到货？</h3><p>只有“已到货”算到货。其余状态和未填状态都归入“待到货”。点详情的状态可以修改，也能在首页多选后一起确认。</p>
       <h3>花费怎么算？</h3><p>仅统计人民币谷价，不含邮费、手续费。¥0.00 是已知的零元，空价不计。日期待补的记录保留在总览中，不归入具体年月。原表的出售说明仍在备注，不从购买金额里扣减。</p>
       <h3>合购如何处理？</h3><p>原表同一格合价的谷子各有一条记录。在同一份统计中，匹配其中一条或多条都只计一次整单合价。按状态分别看时不要直接相加。编辑时可以拆分，需自行填写每条实际价格。</p>
       <h3>怎样换机？</h3><p>先在“我的”中备份到本地。将 ZIP 和安装包传到新手机，安装后选择“从备份恢复”。恢复会替换当前数据，导出的表格明细不能用于恢复。</p>
       <h3>图片和隐私</h3><p>从系统相册或文件选择后，会把图片副本保存在本机。备份和明细可能含私人信息，请妥善保管。</p>
     </div>`];
    case 'about':return ['关于谷屿',`<div class="about"><img src="logo.svg" alt=""><h2>谷屿</h2><p>1.0.0 · Android</p><b>开发者　JCVICTOR</b></div>
      <div class="help-copy"><p>离线的谷子收藏手账。无需注册或登录，无联网权限。此为 1.0.0 空账本归档版，首次安装没有任何收藏。</p><p>界面图标采用 Lucide，使用 ISC 与 MIT 许可。</p></div>
      ${btn('license','查看开源许可','link-btn wide')}`];
    case 'license':return ['开源许可',`<pre class="license">${h(window.LucideLicense)}</pre>`];
    default:throw Error('未找到菜单');
  }
}
function paintSheet(opening=false) {
  const s=sheet();
  if(!s) {
    overlay.innerHTML='';
    main.removeAttribute('inert');dock.removeAttribute('inert');
    return;
  }
  const scroll=opening?s.scroll||0:$('#sheetBody')?.scrollTop||s.scroll||0;
  const [title,content]=sheetContent(s);
  main.setAttribute('inert','');dock.setAttribute('inert','');
  overlay.innerHTML=`<div class="veil" data-act="close"></div><section role="dialog" aria-modal="true" aria-label="${h(title)}" class="sheet ${opening?'opening':''} sheet-${s.type}">
    <div class="handle"></div><header><h2>${h(title)}</h2>${iconBtn('close','X','关闭','close-btn','',18)}</header>
    <div class="sheet-body" id="sheetBody">${content}</div></section>`;
  $('#sheetBody').scrollTop=scroll;
  if(opening && s.type==='ip-form') focusField('ip-name',false);
}
