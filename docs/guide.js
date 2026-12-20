const guide=document.querySelector('#walkthrough');
if(guide){
  const anchor=guide.querySelector('.tour-photo'),pic=anchor.querySelector('img'),note=guide.querySelector('[aria-live]');
  for(const btn of guide.querySelectorAll('.step')){
    btn.addEventListener('click',()=>{
      if(btn.getAttribute('aria-pressed')==='true')return;
      guide.querySelector('[aria-pressed=true]').setAttribute('aria-pressed','false');
      btn.setAttribute('aria-pressed','true');
      pic.classList.remove('pop');
      pic.alt=anchor.dataset.title=btn.dataset.title;
      anchor.href=pic.src='assets/'+btn.dataset.key+'.jpg';
      note.textContent=btn.dataset.desc;
      pic.onload=()=>pic.classList.add('pop');
    });
  }
}
