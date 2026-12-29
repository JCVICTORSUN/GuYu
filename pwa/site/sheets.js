'use strict';
function ipPicker(s) {
  return `${searchbar('ip-search',s.q,'输入 IP 名称或别名')}
    <div id="pickerList">${pickerResults(s)}</div>`;
}
function pickerResults(s){
  return `<div class="picker-fixed">
    ${['edit','batch'].includes(s.for)?btn('new-ip',ic('Plus',18)+'新建 IP'+(s.q?'「'+h(s.q)+'」':''),'wide-create',s.q)
      :btn('choose-ip',ic('LibraryBig',18)+'全部 IP'+(!s.selected?ic('Check',19):''),'wide-create','')}
    </div>${ipRows(s.q,'all','recent',true,s.selected)}`;
}
function sheetContent(s) {
  if(s.type.startsWith('review-'))return SalesReview.sheetContent(s);
  if(s.type.startsWith('col-'))return Collection.sheets(s);
  if(s.type==='software-update')return Updates.content(s);
  if(s.type.startsWith('pwa-'))return GuShell.content(s);
  switch(s.type) {
    case 'privacy-start':return ['欢迎来到谷屿',privacyDialog()];
    case 'privacy':return ['隐私政策',privacyDetails()];
    case 'terms':return ['用户协议',termsDetails()];
    case 'own-list':return [ownList[0],infoList(ownList)];
    case 'share-list':return [shareList[0],infoList(shareList)];
    case 'rename':return ['修改用户名',renameForm()];
    case 'feedback':case 'support-list':case 'support-detail':case 'support-time':return Telemetry.content(s);
    case 'sort': return ['下单与价格排序',Object.entries(M.SORTS).map(([v,label])=>option('apply-sort',v,label,page().f.sort===v)).join('')];
    case 'ip-sort':return ['IP 排序',Object.entries(ipSorts).map(([v,label])=>option('apply-ip-sort',v,label,page().sort===v)).join('')];
    case 'filter':return ['筛选谷子',filterSheet(s)];
    case 'ip-picker':return ['选择 IP',ipPicker(s)];
    case 'ip-removal':return IPManager.confirmation(s);
    case 'ip-form':return [s.rename?'重命名 IP':s.id?'编辑 IP':'新建 IP',`<div class="stacked-form"><label>IP 名称${field('ip-name','IP 名称','请输入番剧或作品名',s.name,'maxlength="160"')}</label>
    <label>别名 <small>选填</small>${field('ip-alias','别名','简称、英文名或拼音首字母',s.alias,'maxlength="240" enterkeyhint="done"')}</label></div>
    ${s.id&&!s.rename&&!(S.idx.byIP.get(s.id)||[]).length?btn('remove-ip','删除这个 IP','link-btn red wide',s.id):''}
    ${btn('save-ip',s.id?'保存修改':'创建 IP','primary wide')}`];
    case 'status':case 'channel':return [s.type==='status'?'到货状态':'购买渠道',editOptions(s)];
    case 'date':return [s.title||'下单日期',dateSheet(s)];
    case 'period':return ['选择年 / 月',periodSheet(s)];
    case 'item-menu':return ['更多操作',
      option('edit',s.id,'编辑谷子',false,'PencilLine')+option('repeat',s.id,'按这笔信息再记一条',false,'Copy')+
      option('res-item',s.id,'出谷管理',false,'ArrowLeftRight')+
      (M.owing(thing(s.id))?option('col-settle',s.id,'补尾款',false,'Wallet'):option('item-status',s.id,'更改到货状态',false,'PackageCheck'))+
      btn('delete',ic('Trash2',19)+'移到回收站','option red',s.id)];
    case 'confirm':return [s.title,`<p class="dialog-copy">${h(s.text)}</p>
       <div class="dialog-actions">${btn('close','取消','outline')}${btn('confirm',h(s.yes),s.danger?'primary danger':'primary')}</div>`];
    case 'draft':return ['继续上次的记录？',`<p class="dialog-copy">上次离开时保留了一份未保存的草稿。</p>
       <div class="dialog-actions">${btn('forget-draft','丢弃草稿','outline red')}${btn('resume','继续编辑','primary')}</div>`];
    case 'previous':return ['恢复前的副本',`<p class="dialog-copy">上次恢复之前的记录和图片仍保存在本机。撤回恢复会替换当前所有记录，包括之后的修改。</p>
       ${btn('undo-restore','撤回上次恢复','primary wide')}${btn('drop-backup','清理旧副本','link-btn red wide')}`];
    case 'sale-period':return [page().type==='review'?'选择收支月份':'按成交日期筛选',Resale.periods(s)];
    case 'res-help':return ['出谷说明',`<div class="help-copy">
       <h3>挂单会减少库存吗？</h3><p>不会。可在多个平台分别记单件标价、数量和费用。所有挂单共用这款的剩余数量。请自行到相应平台调整商品，本应用只记录信息。</p>
       <h3>怎样记录部分售出？</h3><p>点挂单的「标记售出」，填本次售出的件数与成交总价。没挂单也能直接记录。成交后扣减库存，挂单最多保留剩余件数。全部售出后自动结束各平台挂单。</p>
       <h3>怎样看实际收到多少钱？</h3><p>实收为商品成交总价加另收邮费，再减实际寄件费和手续费。包邮价不另加邮费。金额下方显示实收减已售部分买入成本，绿色为赚，红色为亏。买入成本不含买入运费。</p>
       <h3>为什么有估算？</h3><p>合购按同一单每款的件数分配总价，标有「估」。知道各款原价时，可在出谷详情点「调整分摊」。缺价和未付尾款仍计入实收，补全前不算盈亏。</p>
       <h3>记错了怎么办？</h3><p>点编辑可改价、下架或删除成交。删除成交会恢复库存，不会重新挂单。买入花费按实付日期统计，实收按成交日统计。</p>
    </div>`];
    case 'help':return ['记录与统计说明',`<div class="help-copy">
       <h3>怎样切换页面？</h3><p>在首页、IP 库、统计和我的页面左右滑动，或直接点底部图标。点中间的「＋」记一笔。</p>
       <h3>怎样记一笔？</h3><p>点底部加号，搜索或新建 IP，填写谷子名称、谷价，确认下单日期和到货状态。图片、角色、渠道和备注都可稍后补充。“保存并继续”会沿用 IP、渠道、日期和状态。</p>
       <h3>怎么筛选或补填角色？</h3><p>角色可以手填，多个角色用顿号隔开。IP 详情可点角色名，首页「筛选」也能先选 IP 再选角色。点「管理」多选后可批量补空白、追加、替换角色或更改 IP。</p>
       <h3>预售怎么算？</h3><p>记一笔时选「预售定金」，填写定金，预计尾款和补款日可以稍后补。首页可直接看待补尾款，筛选「已付定金」包含所有预售。补完再跟踪到货。定金和实际尾款分别按付款日计入花费，未付的金额不计入。批量修改里的金额指每条记录的金额。</p>
       <h3>怎样更新？</h3><p>在「我的 → 软件更新」随时检查，也可以等打开时的提示。请先保存编辑，定期导出 ZIP。更新无需卸载或清空数据。</p>
       <h3>复数和均价怎么算？</h3><p>输入买入总谷价，按加减键或点数字输入件数。300 元买 15 件，均价就是 20 元。统计只记一次 300 元。均价保留两位小数，分批出谷会按累计件数分摊到分。</p>
       <h3>想出谷时怎么操作？</h3><p>在详情点「出谷管理」添加挂单或记录售出。每个平台的价格、邮费和手续费可以不同。「我的 → 出谷管理」可查看待卖、已售和剩余谷子，也能导出出谷表格。</p>
       <h3>如何查找群里买的谷子？</h3><p>选“QQ群”后可以填写群名、群号或对方昵称。在首页搜索这些内容就能找到记录。</p>
       <h3>怎么收货？</h3><p>待补尾款单独显示。付款完成后，除“已到货”外，其余状态都归入“待到货”。打开详情可以确认到货，也能在首页多选后一起确认。</p>
       <h3>怎样看花费？</h3><p>统计只计人民币谷价，不含邮费和手续费。赠品可填 0 元。选择年份或月份后点“看明细”，也可以按 IP 或渠道看排行。旧备份的合购记录每组只计一次。</p>
       <h3>换手机怎么办？</h3><p>先点“我的 → 备份到本地”，再在新设备安装谷屿，选择“从备份恢复”。恢复会替换当前收藏。导出的 CSV 不含图片，不能用于恢复。ZIP 没有加密，请妥善保管。</p>
     </div>`];
    case 'about':return ['关于谷屿',`<div class="about"><img src="logo.svg" alt=""><h2>谷屿</h2><p>1.4.1 · 网页应用 PWA</p><b>开发者　JCVICTOR</b></div>
      <div class="help-copy"><p>可以离线使用的谷子收藏手账。无需注册或登录。新用户从空白收藏开始，只读示例展示 3 部作品的 9 条实物收藏。界面图标使用 Lucide。</p><p>可用 ZIP 在安卓、iPhone 和电脑之间转移收藏。网页应用没有云同步，建议从桌面或主屏幕图标打开后再开始记账。</p>
      <p>联系开发者<br><span class="contact">${CONTACT}</span></p></div>
      ${btn('update-open',ic('RefreshCw',18)+'软件更新','outline wide')}
      ${btn('terms','用户协议','link-btn wide')}${btn('privacy','隐私政策','link-btn wide')}${btn('license','查看开源许可','link-btn wide')}`];
    case 'license':return ['开源许可',`<pre class="license">${h(window.LucideLicense+"\n\n"+window.GuyuThirdParty)}</pre>`];
    default:throw Error('未找到菜单');
  }
}
function paintSheet(opening=false) {
  const s=sheet();
  if(!s) {
    Motion.closeDialog(overlay);$('#sampleBar').removeAttribute('inert');
    main.removeAttribute('inert');dock.removeAttribute('inert');
    return;
  }
  const scroll=opening?s.scroll||0:$('#sheetBody')?.scrollTop||s.scroll||0;
  const [title,content]=sheetContent(s);
  const prior=overlay.sheet;
  overlay.sheet=s;
  main.setAttribute('inert','');dock.setAttribute('inert','');
  overlay.innerHTML=`<div class="veil" data-act="close"></div><section role="dialog" aria-modal="true" aria-label="${h(title)}" class="sheet sheet-${s.type}">
    <div class="handle"></div><header><h2>${h(title)}</h2>${iconBtn('close','X','关闭','close-btn','',18)}</header>
    <div class="sheet-body" id="sheetBody">${content}</div></section>`;
  $('#sheetBody').scrollTop=scroll;
  $('#sampleBar').setAttribute('inert','');
  if(opening && s.type==='ip-form') focusField('ip-name',!!s.rename);
  if(opening && s.type==='rename') focusField('nickname',true);
  if(s.type==='privacy-start')$('.sheet .close-btn',overlay)?.remove();
  if(prior!==s)Motion.openDialog(overlay,prior,opening);
}
