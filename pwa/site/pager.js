'use strict';
// Two full-size screens share a single moving track. The neighbouring screen
// stays inert until release. Dragging and cancelling never mutate S.tabs.
const Pager=(()=>{
  const viewport=$('#pager'),track=$('#tabTrack');
  const tabs=['home','library','stats','me'],demoTabs=tabs.slice(0,3);
  const order=()=>S.demo?demoTabs:tabs;
  const offset=x=>`translate3d(${x}px,0,0)`;
  const pool=new Map();
  let owner=null,peer=null,drag=null,flight=null,frame=0,idle=0,blockClick=false;
  function root(){
    return S.ready&&page()?.type===S.tab&&order().includes(S.tab)&&!S.stack.length&&!S.select&&!S.edit;
  }
  const possible=()=>root()&&!S.photo&&!sheet()&&!S.locked&&!S.busy;
  const nextKey=dir=>order()[order().indexOf(S.tab)+dir];
  const dragging=()=>!!drag?.locked;

  function scrollState(p,node){
    p.scroll=node.scrollTop;
    p.rows=$$('.scroll-x',node).map(x=>x.scrollLeft);
  }
  function restoreScroll(slot){
    // A fresh page already starts at zero. Writing even zero after append
    // forces a full layout during the first pointermove on long lists.
    if(slot.p.scroll)slot.node.scrollTop=slot.p.scroll;
    if(slot.p.rows?.some(Boolean))$$('.scroll-x',slot.node).forEach((x,i)=>{x.scrollLeft=slot.p.rows[i]||0;});
  }
  function shield(node){
    node.removeAttribute('id');
    node.classList.add('peer');
    node.setAttribute('inert','');
    node.setAttribute('aria-hidden','true');
    node.removeAttribute('data-swipe');
  }
  function prepare(key,reset=false,options=null){
    const saved=pool.get(key);
    if(!reset&&!options&&saved&&saved.data===S.db&&(!S.tabs[key]||saved.p===S.tabs[key]))return saved;
    const p=reset||!S.tabs[key]?Object.assign(basePage(key),options):S.tabs[key];
    const {html,list,limit}=screenContent(p);
    const node=document.createElement('main');
    node.className='screen '+key;node.tabIndex=-1;
    shield(node);node.innerHTML=html;
    return {node,p,key,limit,list,data:S.db};
  }
  // Prepare at most two adjacent pages between frames. Cached DOM is always
  // discarded on a normal render (writes, filters, data swaps, layout or privacy).
  function cancelWarmup(){
    if(idle){cancelIdleCallback(idle);idle=0;}
  }
  function warm(){
    cancelWarmup();
    if(!root()||document.hidden||!Motion.allows()||!window.requestIdleCallback)return;
    const keys=[nextKey(1),nextKey(-1)].filter(Boolean);
    for(const key of pool.keys())if(!keys.includes(key))pool.delete(key);
    const key=keys.find(k=>!pool.has(k));
    if(!key)return;
    idle=requestIdleCallback(deadline=>{
      idle=0;
      if(!possible()||drag||flight||document.hidden)return;
      if(deadline.didTimeout||deadline.timeRemaining()>=6)pool.set(key,prepare(key));
      warm();
    },{timeout:720});
  }
  function dropPeer(keep=true){
    if(!peer)return;
    peer.node.remove();
    if(keep&&peer.data===S.db&&S.tabs[peer.key]===peer.p)pool.set(peer.key,peer);
    peer=null;
  }
  function place(dir,width,key=nextKey(dir),reset=false,options=null){
    if(peer?.key===key&&peer?.dir===dir&&!reset&&!options)return;
    dropPeer();
    if(!key)return;
    peer=prepare(key,reset,options);pool.delete(key);
    peer.dir=dir;
    peer.node.style.transform=offset(width*dir);
    track.append(peer.node);
    restoreScroll(peer);
  }
  function markMoving(enabled){
    viewport.classList.toggle('moving',enabled);
    track.classList.toggle('moving',enabled);
  }
  function paint(x){track.style.transform=offset(x);}
  function clearFrame(){if(frame){cancelAnimationFrame(frame);frame=0;}}
  function rest(){
    clearFrame();
    if(flight){flight.onfinish=flight.oncancel=null;flight.cancel();flight=null;}
    dropPeer();
    track.style.removeProperty('transform');
    track.classList.remove('dragging');markMoving(false);
    warm();
  }
  function releasePointer(){
    const d=drag;
    if(d?.hold)clearTimeout(d.hold);
    drag=null;
    return d;
  }
  function stop(){
    releasePointer();rest();
  }
  function reset(){
    stop();cancelWarmup();pool.clear();
    if(owner!==S){Motion.clearOld();owner=S;}
    for(const effect of main.getAnimations?.()||[])effect.cancel();
  }
  function sync(){
    main.toggleAttribute('data-swipe',root());
    warm();
  }
  function settle(start,width,committed,velocity=0){
    clearFrame();
    track.classList.remove('dragging');
    if(Math.abs(start)<.5||!Motion.allows()){rest();return;}
    const fraction=Math.min(1,Math.abs(start)/width);
    const boost=Math.min(1,Math.abs(velocity)/1.45);
    const duration=Math.round(committed?176+116*fraction-54*boost:175+65*fraction);
    const curve=committed?'cubic-bezier(.18,.8,.22,1)':'cubic-bezier(.19,.86,.28,1)';
    markMoving(true);
    track.style.removeProperty('transform');
    const a=track.animate([{transform:offset(start)},{transform:offset(0)}],{duration,easing:curve});
    flight=a;
    a.onfinish=a.oncancel=()=>{if(flight===a)rest();};
  }
  function adopt(x,width,velocity=0){
    const target=peer,dir=target.dir;
    const prev={node:main,key:S.tab,p:page(),list:S.list,limit:S.limit,data:S.db,dir:-dir};
    scrollState(prev.p,main);
    if(main.contains(document.activeElement))document.activeElement.blur();
    shield(main);
    prev.node.style.transform=offset(-dir*width);
    peer=prev;
    main=target.node;
    main.id='main';
    main.classList.remove('peer');
    main.removeAttribute('inert');main.removeAttribute('aria-hidden');
    main.style.removeProperty('transform');
    main.setAttribute('data-swipe','');
    S.tabs[target.key]=target.p;
    S.tab=target.key;S.page=target.p;S.limit=target.limit;S.list=target.list;
    for(const button of $$('.nav-item',dock)){
      const on=button.dataset.key===S.tab;
      button.classList.toggle('chosen',on);
      if(on){button.setAttribute('aria-current','page');Motion.pulse($('.ic',button));}
      else button.removeAttribute('aria-current');
    }
    // Rebase both coordinates together. The incoming page is now at x = 0,
    // but the first settling frame is exactly the last finger position.
    settle(x+dir*width,width,true,velocity);
    syncJump();
    if(S.tab==='stats')Motion.bars();
  }
  function navigate(key,resetTab,options){
    if(!root()||sheet()||S.photo||!order().includes(key)||key===S.tab)return false;
    stop();cancelWarmup();
    const dir=Math.sign(order().indexOf(key)-order().indexOf(S.tab)),width=viewport.clientWidth;
    place(dir,width,key,resetTab,options);adopt(0,width);return true;
  }
  function takeOver(){
    if(!flight)return 0;
    // A second swipe can pick up an unfinished glide, including a reversal.
    if(!peer||peer.key!==nextKey(peer.dir)){rest();return 0;}
    const matrix=getComputedStyle(track).transform;
    const x=matrix==='none'?0:new DOMMatrixReadOnly(matrix).m41;
    flight.onfinish=flight.oncancel=null;flight.cancel();flight=null;
    paint(x);return x;
  }
  function edge(x,w){
    const max=Math.min(34,w*.085);
    return Math.sign(x)*max*(1-Math.exp(-Math.abs(x)*.28/max));
  }
  function position(d,delta){
    const x=d.origin+delta,dir=x===0?0:-Math.sign(x);
    const key=dir?nextKey(dir):null;
    if(key){
      if(d.dir!==dir||!peer)place(dir,d.width,key);
      d.x=Math.max(-d.width,Math.min(d.width,x));
    } else {
      dropPeer();d.x=edge(x,d.width);
    }
    d.dir=dir;
    if(Motion.allows()&&!frame)frame=requestAnimationFrame(()=>{
      frame=0;
      if(drag===d)paint(d.x);
    });
  }
  function cancelDrag(){
    const d=releasePointer();
    if(!d?.locked)return false;
    blockClick=true;
    settle(d.x,d.width,false);return true;
  }
  function releaseVelocity(history){
    // Only the last continuous stroke should decide intent. Averaging the
    // outbound swipe with a fast reversal makes the page change on the way back.
    const last=history[history.length-1];
    let start=last,sign=0;
    for(let i=history.length-2;i>=0;i--){
      const older=history[i],dx=last.x-older.x;
      if(!sign&&Math.abs(dx)>5)sign=Math.sign(dx);
      if(sign&&sign*(start.x-older.x)<-4)break;
      start=older;
    }
    const dt=last.t-start.t;
    return sign&&dt>=8?(last.x-start.x)/dt:0;
  }
  function down(e){
    if(!e.isPrimary){cancelDrag();return;}
    blockClick=false;
    if(drag)cancelDrag();
    if(!possible()||e.button!==0||!viewport.contains(e.target))return;
    if(e.target.closest('input,textarea,select,label,[contenteditable],.search-box,.photo-strip,.photo-rail,#zoomArea'))return;
    const scroller=e.target.closest('.scroll-x');
    if(scroller&&scroller.scrollWidth>scroller.clientWidth+2)return;
    const bounds=viewport.getBoundingClientRect();
    // Leave the screen edge to the native iOS back recognizer.
    if(e.clientX-bounds.left<20||bounds.right-e.clientX<20||bounds.width<1)return;
    drag={id:e.pointerId,x0:e.clientX,y0:e.clientY,width:bounds.width,x:0,dir:0,
          origin:0,locked:false,history:[{x:e.clientX,t:e.timeStamp}]};
    // A hold and a page swipe share one pointer. Once movement wins, a
    // return to the original position cannot revive the hold timer.
    // On a busy WebKit thread a queued pointerdown can be older than the
    // long-press interval. Do not treat a stalled frame as intentional holding.
    const queueLag=performance.now()-e.timeStamp;
    if(S.tab==='library'&&!S.demo&&!(queueLag>280&&queueLag<60000)){
      const row=e.target.closest('button.ip-row[data-act="ip"]');
      if(!row||!main.contains(row))return;
      const d=drag,scroll=main.scrollTop;
      const heldAt=performance.now();
      d.hold=setTimeout(()=>{
        // Honor queued cancellation/scroll events before committing a long press,
        // and discard timers delivered far too late after a WebKit suspension.
        if(performance.now()-heldAt>820)return;
        requestAnimationFrame(()=>{
          if(drag!==d||d.locked||!possible()||document.hidden||!main.contains(row)||Math.abs(main.scrollTop-scroll)>3)return;
          blockClick=true;releasePointer();IPManager.begin(row.dataset.key);
        });
      },440);
    }
  }
  function record(d,e){
    const h=d.history;
    h.push({x:e.clientX,t:e.timeStamp});
    while(h.length>1&&e.timeStamp-h[0].t>100)h.shift();
  }
  // Direction is independent of the travel threshold. A short, flat swipe
  // should be easier, but a diagonal scroll must never get a velocity shortcut.
  function horizontal(dx,dy){return Math.abs(dx)>=Math.abs(dy)*1.55;}
  function move(e){
    const d=drag;
    if(!d||e.pointerId!==d.id)return;
    const dx=e.clientX-d.x0,dy=e.clientY-d.y0;
    if(!d.locked){
      if(Math.max(Math.abs(dx),Math.abs(dy))<9)return;
      // Vertical scrolling remains completely native, including inertial scroll.
      if(d.hold){clearTimeout(d.hold);d.hold=0;}
      if(!possible()){releasePointer();return;}
      if(!horizontal(dx,dy)){
        // Give a few noisy initial pixels a chance to settle, never lock
        // a predominantly vertical stroke later in the same gesture.
        if(Math.abs(dx)<=Math.abs(dy)*1.2||Math.abs(dx)>=15)releasePointer();
        return;
      }
      d.origin=takeOver();d.locked=true;
      cancelWarmup();blockClick=true;
      try {track.setPointerCapture(e.pointerId);}catch(_){}
      if(Motion.allows()){markMoving(true);track.classList.add('dragging');}
    } else if(Math.abs(dy)>=18&&Math.abs(dx)<Math.abs(dy)*1.3){
      // Cancel a turn toward vertical, even if the pointer later curves back.
      cancelDrag();return;
    }
    record(d,e);position(d,dx);
  }
  function up(e){
    const d=drag;
    if(!d||e.pointerId!==d.id)return;
    if(!d.locked){releasePointer();return;}
    if(!possible()){cancelDrag();return;}
    const dx=e.clientX-d.x0,dy=e.clientY-d.y0;
    if(!horizontal(dx,dy)){cancelDrag();return;}
    record(d,e);position(d,dx);
    releasePointer();
    const speed=releaseVelocity(d.history);
    const forward=-speed*d.dir,stretch=-dx*d.dir;
    const distance=Math.abs(d.x);
    const enough=distance>=Math.min(124,d.width*.215);
    const flick=forward>.44&&distance>=Math.max(22,d.width*.05);
    if(peer&&stretch>=12&&forward>-.38&&(enough||flick))adopt(d.x,d.width,speed);
    else settle(d.x,d.width,false);
  }
  document.addEventListener('contextmenu',e=>{
    if(!S.demo&&main.contains(e.target)&&e.target.closest('.library .ip-row'))e.preventDefault();
  });
  document.addEventListener('pointerdown',down,{capture:true,passive:true});
  document.addEventListener('pointermove',move,{capture:true,passive:true});
  document.addEventListener('pointerup',up,{capture:true,passive:true});
  document.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)cancelDrag();},true);
  track.addEventListener('lostpointercapture',e=>{if(e.target===track&&drag?.id===e.pointerId)cancelDrag();});
  document.addEventListener('click',e=>{
    if(blockClick&&e.detail&&e.isTrusted){
      blockClick=false;e.preventDefault();e.stopImmediatePropagation();
    }
  },true);
  window.addEventListener('resize',stop);
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){stop();cancelWarmup();pool.clear();}else warm();
  });
  return {order,dragging,stop,reset,sync,navigate,cancelDrag};
})();
