'use strict';
// Reuse the app's temporary selection state so Android Back and the horizontal
// pager behave the same way as in the collection's batch-receipt mode.
const IPManager=(()=>{
  const here=()=>S.ready&&!S.demo&&page()?.type==='library'&&S.tab==='library'&&!S.stack.length;
  const active=()=>here()&&!!S.select;
  const rows=()=>$$('#libraryResults [data-act="ip-pick"]',main);
  const reason=id=>S.idx.byIP.get(id)?.length?'收藏中有谷子':S.idx.recycledIPs.has(id)?'回收站有记录':'';

  function toolbar(){
    return `<header class="topbar ip-toolbar">
      ${btn('ip-cancel','取消','link-btn')}
      <div aria-live="polite" aria-atomic="true" id="ipSelection"></div>
      ${btn('ip-all','全选','link-btn')}
    </header>`;
  }
  function marker(p){
    const label=reason(p.id);
    return `${label?`<span class="ip-kept">${p.count?'仅可改名':'回收站有记录'}</span>`:''}
      <span class="ip-tick" aria-hidden="true">${ic('Check',15,3)}</span>`;
  }
  function bar(){
    const n=S.select.size;
    let available=0;
    for(const id of S.select)if(!reason(id))available++;
    const remove=n&&!available?btn('ip-delete',ic('CircleHelp',18)+'删除说明','outline','','查看无法删除的原因'):
      btn('ip-delete',ic('Trash2',18)+'删除'+(n>1?' · '+available:''),'primary danger','','删除 '+available+' 个空 IP',available?'':'disabled');
    return `<div class="action-bar ip-actions">
      ${n>1?btn('ip-clear','清空选择','outline'):btn('ip-rename',ic('PencilLine',18)+'重命名','outline','','重命名',n===1?'':'disabled')}
      ${remove}
    </div>`;
  }
  function sync(visible=rows()){
    if(!active())return;
    const n=S.select.size,shown=visible.reduce((a,r)=>a+Number(S.select.has(r.dataset.key)),0);
    const outside=n-shown;
    $('#ipSelection',main).innerHTML=`<strong>${n?'已选 '+n+' 个':'选择 IP'}</strong>${outside?`<small>含 ${outside} 个未显示的 IP</small>`:''}`;
    const all=$('[data-act=ip-all]',main);
    all.disabled=!visible.length;
    const checked=shown>0&&shown===visible.length;
    all.textContent=checked?'取消全选':'全选';
    all.setAttribute('aria-label',(checked?'取消选择':'全选')+'当前结果，共 '+visible.length+' 个 IP');
  }
  function switchMode(selection){
    const chips=$('.lib-chips',main)?.scrollLeft||0;
    S.select=selection;
    render();
    const node=$('.lib-chips',main);
    if(node)node.scrollLeft=chips;
  }
  function begin(id=''){
    if(!here()||S.select||!S.db.series.length||S.busy||S.locked||sheet()||S.photo||id&&!series(id))return;
    switchMode(new Set(id?[id]:[]));
    const row=$('[data-act=ip-pick][aria-checked=true]',main);
    if(row){
      // A long press on a deeply scrolled list must keep the chosen IP in sight.
      const top=$('.ip-toolbar',main).getBoundingClientRect().bottom+3;
      const delta=row.getBoundingClientRect().top-top;
      if(delta<0)main.scrollTop+=delta;
      Motion.pulse($('.ip-tick',row));
    }
    Motion.refresh($('.ip-actions',dock));
  }
  function end(){if(active())switchMode(null);}
  function select(act,id,el){
    const visible=rows();
    if(act==='ip-pick'){
      if(!el||!main.contains(el)||!series(id))return;
      if(S.select.has(id))S.select.delete(id);else S.select.add(id);
      el.setAttribute('aria-checked',String(S.select.has(id)));
      Motion.pulse($('.ip-tick',el));
    }else{
      // All applies to this search/filter only. Clear resets hidden selections too.
      const all=act==='ip-all'&&visible.some(r=>!S.select.has(r.dataset.key));
      if(act==='ip-clear')S.select.clear();
      for(const row of visible){
        const key=row.dataset.key;
        if(all)S.select.add(key);else S.select.delete(key);
        row.setAttribute('aria-checked',String(all));
      }
    }
    sync(visible);dock.innerHTML=bar();
  }

  function checkRemoval(){
    const targets=[],kept=[];
    for(const id of S.select){
      const why=reason(id);
      if(!series(id))throw Error('IP 已变化，请重新选择');
      (why?kept:targets).push({id,name:ipName(id),why});
    }
    const revision=S.rev;
    show({type:'ip-removal',targets,kept,run:()=>remove(targets.map(x=>x.id),revision)});
  }
  function confirmation({targets,kept}){
    const n=targets.length,protectedCount=kept.length;
    const title=n?'删除 '+n+' 个 IP？':'暂时无法删除';
    const tip=!n?'只能删除没有关联记录的 IP。请先将谷子移到其他 IP，或在回收站检查相关记录。':
      protectedCount?'只删除空 IP，保留另外 '+protectedCount+' 个有关联记录的 IP。':'所选 IP 没有关联记录，删除后将从 IP 库移除。';
    const entries=items=>items.map(p=>`<li><span>${h(p.name)}</span>
      <small class="${p.why?'':'red'}">${p.why||'将删除'}</small></li>`).join('');
    return [title,`<p class="dialog-copy">${tip}</p>
      <ul class="ip-review">${entries(targets)}${entries(kept)}</ul>
      ${n?`<div class="dialog-actions">${btn('close','取消','outline')}${btn('confirm','删除 '+n+' 个','primary danger')}</div>`:
        btn('close','知道了','primary wide')}`];
  }
  async function remove(ids,revision){
    if(!active()||!ids.length||S.rev!==revision||ids.some(id=>!S.select.has(id)))throw Error('IP 已变化，请重新选择');
    const before=S.db.series;
    await commit(db=>M.removeIPs(db,ids));
    const after=S.rev;
    clearIPFilters(new Set(ids));
    if(!S.db.series.length){page().q='';page().mode='all';}
    end();
    toast('已删除 '+ids.length+' 个 IP',async()=>{
      // No intervening write may be overwritten. Restore original order and aliases.
      if(S.rev!==after)throw Error('数据已更新，无法撤销');
      await commit(db=>{db.series=before;});
      render();toast('已恢复 '+ids.length+' 个 IP');
    });
  }
  function action(act,id,el){
    if(act==='ip-manage')return begin();
    if(!active())return;
    if(act==='ip-cancel')return end();
    if(['ip-pick','ip-all','ip-clear'].includes(act))return select(act,id,el);
    if(!S.select.size)return;
    if(S.draft){show({type:'draft',next:()=>action(act,id,el)});return;}
    if(act==='ip-delete')return checkRemoval();
    if(act==='ip-rename'&&S.select.size===1){
      const p=series(S.select.values().next().value);
      if(p)show({type:'ip-form',id:p.id,name:p.name,alias:p.alias,rename:true});
    }
  }
  return {active,toolbar,marker,bar,sync,begin,end,action,confirmation};
})();
