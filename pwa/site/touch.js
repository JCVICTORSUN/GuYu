'use strict';
(()=>{
  // A drag that ends inside the original button may still synthesize a
  // click in WebKit, especially in multi-select where paging is disabled.
  // Never consume a keyboard activation, a new pointer, or a text selection.
  let press=null;
  document.addEventListener('pointerdown',e=>{
    const button=e.isPrimary && e.target.closest('main button[data-act]');
    press=button?{id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,until:0}:null;
  },{capture:true,passive:true});
  function trackPress(e){
    if(!press||press.id!==e.pointerId)return;
    if(Math.max(Math.abs(e.clientX-press.x),Math.abs(e.clientY-press.y))>=10)press.moved=true;
    if(e.type!=='pointermove')press.until=performance.now()+460;
  }
  for(const name of ['pointermove','pointerup','pointercancel']){
    document.addEventListener(name,trackPress,{capture:true,passive:true});
  }
  document.addEventListener('click',e=>{
    if(press?.moved&&press.until>=performance.now()&&e.detail&&e.isTrusted&&e.target.closest('main button[data-act]')){
      press=null;e.preventDefault();e.stopImmediatePropagation();
    }
  },true);
  // A locale using the decimal comma may show a comma-only iOS keypad.
  // Preserve invalid grouping such as 1,234 for the shared validator to reject.
  document.addEventListener('input',e=>{
    const t=e.target;
    if(!e.isComposing&&['price','balance','batch-deposit','batch-balance','trade-price','trade-fee','trade-buyer','trade-post'].includes(t.dataset?.field)&&/^\d{0,8}[,，]\d{0,2}$/.test(t.value)){
      const caret=t.selectionStart;
      t.value=t.value.replace(/[,，]/,'.');
      if(caret!=null)t.setSelectionRange(caret,caret);
    }
  },true);
  window.addEventListener('pagehide',()=>window.flushDraft?.());
  window.visualViewport?.addEventListener('resize',()=>window.revealFocus?.(),{passive:true});
})();
