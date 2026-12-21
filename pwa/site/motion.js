'use strict';
// Only position and opacity change over time. No animation delays the action
// itself, its disk write, the Android Back handler or keyboard focus.
const Motion=(()=>{
  const app=$('#app'),quiet=matchMedia('(prefers-reduced-motion: reduce)');
  const ease='cubic-bezier(.2,.78,.24,1)', quick='cubic-bezier(.16,.74,.25,1)';
  const active=new Set();
  let system=true,retired=null;
  function allows(){return system&&!quiet.matches&&typeof Element.prototype.animate==='function';}
  function animate(el,frames,duration,curve=ease,delay=0,after=null){
    if(!el||!allows()){after?.();return null;}
    const a=el.animate(frames,{duration,easing:curve,delay,fill:'backwards'});
    active.add(a);
    const finish=()=>{
      if(!active.delete(a))return;
      a.onfinish=a.oncancel=null;
      after?.();
    };
    a.onfinish=finish;a.oncancel=finish;
    return a;
  }
  function clearOld(){
    if(retired){retired.remove();retired=null;}
  }
  function preference(){
    app.toggleAttribute('data-still',!allows());
    if(!allows()){
      Pager.stop();
      for(const a of active){a.finish();a.cancel();}
      clearOld();
    }
  }
  function setEnabled(v){system=v!==false;preference();}
  if(quiet.addEventListener)quiet.addEventListener('change',preference);
  else quiet.addListener(preference);
  function reveal(el,kind){
    if(!kind||!allows())return;
    if(kind==='compose'){
      animate(el,[{opacity:.50,transform:'translate3d(0,46px,0)',easing:quick},
        {offset:.77,opacity:1,transform:'translate3d(0,-1.5px,0)',easing:ease},
        {opacity:1,transform:'none'}],280,'linear');
    } else {
      const back=kind==='back';
      animate(el,[{opacity:back ? .74 : .62,transform:`translate3d(${back?-12:20}px,0,0)`},
        {opacity:1,transform:'none'}],back?180:218);
    }
  }
  function refresh(el){
    animate(el,[{opacity:.72,transform:'translate3d(0,6px,0)'},{opacity:1,transform:'none'}],185);
  }
  function pulse(el){
    animate(el,[{transform:'scale(.92)',easing:ease},
      {offset:.5,transform:'translateY(-1.6px) scale(1.065)',easing:ease},
      {transform:'none'}],260,'linear');
  }
  function bars(rankOnly=false){
    if(!allows())return;
    if(!rankOnly)$$('.columns .month-col:not(.zero) .col-fill',main).forEach((el,i)=>{
      animate(el,[{transform:'scaleY(.45)'},{transform:'none'}],268,ease,i*7);
    });
    $$(rankOnly?'.rank .track>div':'.track>div',main).slice(0,10).forEach((el,i)=>{
      animate(el,[{transform:'scaleX(.55)'},{transform:'none'}],245,ease,i*9);
    });
  }
  function segment(previous,next){
    if(!allows())return;
    const parent=$('.segments',main);
    if(!parent)return;
    const keys=$$('.segment',parent).map(el=>el.dataset.key);
    const old=keys.indexOf(previous),selected=keys.indexOf(next);
    if(old<0||selected<0)return;
    const marker=document.createElement('i');
    marker.className='segment-indicator';marker.setAttribute('aria-hidden','true');
    parent.classList.add('sliding');parent.prepend(marker);
    const at=i=>`translate3d(${100*i}%,0,0)`;
    animate(marker,[{transform:at(old)},{transform:at(selected)}],238,'cubic-bezier(.22,.84,.26,1.04)',0,()=>{
      parent.classList.remove('sliding');marker.remove();
    });
    refresh($('#results',main));
  }
  function openDialog(host,prior,opening){
    clearOld();
    if(!allows())return;
    if(prior){
      animate($('.sheet-body',host),[{opacity:.58,transform:`translate3d(${opening?12:-10}px,0,0)`},
        {opacity:1,transform:'none'}],182);
      return;
    }
    animate($('.veil',host),[{opacity:0},{opacity:1}],175);
    animate($('.sheet',host),[
      {opacity:.52,transform:'translate3d(0,54px,0) scale(.99)',easing:quick},
      {offset:.76,opacity:1,transform:'scaleY(1.006)',easing:ease},
      {opacity:1,transform:'none'}
    ],272,'linear');
  }
  function closeDialog(host){
    if(!host.sheet)return;
    host.sheet=null;
    const panel=$('.sheet',host),veil=$('.veil',host);
    if(!panel||!allows()){host.replaceChildren();return;}
    // Detach the closing dialog from the action and focus paths immediately.
    // Reuse its nodes and don't clone form values, image URLs or event handlers.
    clearOld();
    const container=document.createElement('div'),body=$('.sheet-body',host);
    const scroll=body.scrollTop,style=getComputedStyle(panel);
    const from={opacity:style.opacity,transform:style.transform};
    const backdrop=getComputedStyle(veil).opacity;
    container.className='retiring';container.setAttribute('inert','');container.setAttribute('aria-hidden','true');
    $$('[id]',host).forEach(el=>el.removeAttribute('id'));
    container.append(veil,panel);app.append(container);retired=container;
    body.scrollTop=scroll;
    animate(veil,[{opacity:backdrop},{opacity:0}],142,'ease-out');
    animate(panel,[from,{opacity:0,transform:'translate3d(0,28px,0) scale(.994)'}],
      148,'cubic-bezier(.38,.04,.7,.4)',0,()=>{
        if(retired===container)clearOld();else container.remove();
      });
  }
  function photo(el,direction=0){
    const start=direction?`translate3d(${direction*22}px,0,0)`:'scale(.975)';
    animate(el,[{opacity:direction ? .6 : 0,transform:start},{opacity:1,transform:'none'}],direction?186:205);
  }
  return {allows,setEnabled,animate,reveal,pulse,refresh,bars,segment,openDialog,closeDialog,photo,clearOld};
})();
window.guyuMotion=Motion.setEnabled;
