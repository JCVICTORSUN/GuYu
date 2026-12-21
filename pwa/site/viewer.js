'use strict';
function showPhoto(i,direction=0) {
  const item=S.edit?.item||thing(page().id);
  if(!item?.pics[i])return;
  const photos=item.pics;
  S.photo={photos,i,scale:1,x:0,y:0};
  renderPhoto();
  Motion.photo($(direction?'#zoomArea':'.lightbox',viewer),direction);
}
function renderPhoto(){
  const p=S.photo;
  viewer.innerHTML=`<section class="lightbox" role="dialog" aria-label="查看大图">
    <div class="light-top">${iconBtn('hide-photo','X','关闭大图','plain')}<span>${p.i+1} / ${p.photos.length}</span>${iconBtn('zoom','ZoomIn','放大或还原','plain')}</div>
    <div id="zoomArea">${pathImg(p.photos[p.i],'谷子图片','zoomed',true,true)}</div>
    <div class="light-bottom">${p.photos.length>1?iconBtn('photo-step','ChevronLeft','上一张','',-1):''}
       <span>双指缩放 · 双击放大</span>${p.photos.length>1?iconBtn('photo-step','ChevronRight','下一张','',1):''}</div>
  </section>`;
  const area=$('#zoomArea'),img=$('.zoomed',area);
  const points=new Map();
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  function transform(){
    const scale=p.scale;
    const maxX=Math.max(0,(img.offsetWidth*scale-area.clientWidth)/2);
    const maxY=Math.max(0,(img.offsetHeight*scale-area.clientHeight)/2);
    p.x=clamp(p.x,-maxX,maxX);
    p.y=clamp(p.y,-maxY,maxY);
    img.style.transform=`translate3d(${p.x}px,${p.y}px,0) scale(${scale})`;
  }
  let baseDist=1,startScale=1,baseX,baseY,baseMid,x0,y0,t0,gesture=false,lastTap=0;
  const xy=e=>({x:e.clientX,y:e.clientY});
  function pair(){
    const [a,b]=points.values(),r=area.getBoundingClientRect();
    return {d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x-r.left-r.right)/2,y:(a.y+b.y-r.top-r.bottom)/2};
  }
  p.zoom=point=>{
    if(p.scale>1){p.scale=1;p.x=p.y=0;}
    else {
      p.scale=2.6;
      const rect=area.getBoundingClientRect();
      if(point){p.x=(rect.left+rect.width/2-point.x)*1.6;p.y=(rect.top+rect.height/2-point.y)*1.6;}
    }
    transform();
  };
  area.onpointerdown=e=>{
    area.setPointerCapture(e.pointerId);
    points.set(e.pointerId,xy(e));
    if(points.size===1){gesture=false;x0=e.clientX;y0=e.clientY;t0=Date.now();}
    else if(points.size===2){
      gesture=true;startScale=p.scale;
      baseX=p.x;baseY=p.y;baseMid=pair();baseDist=baseMid.d;
    }
  };
  area.onpointermove=e=>{
    if(!points.has(e.pointerId))return;
    const last=points.get(e.pointerId);
    points.set(e.pointerId,xy(e));
    if(points.size===2){
      const now=pair();
      p.scale=clamp(startScale*now.d/baseDist,1,6);
      const ratio=p.scale/startScale;
      p.x=now.x+(baseX-baseMid.x)*ratio;p.y=now.y+(baseY-baseMid.y)*ratio;
    } else if(points.size===1&&p.scale>1){
      p.x+=e.clientX-last.x;p.y+=e.clientY-last.y;
    }
    transform();
  };
  area.onpointercancel=e=>{points.delete(e.pointerId);gesture=true;};
  area.onpointerup=e=>{
    points.delete(e.pointerId);
    if(points.size||gesture)return;
    const dx=e.clientX-x0,dy=e.clientY-y0,now=Date.now();
    if(Math.max(Math.abs(dx),Math.abs(dy))<12&&now-t0<350){
      if(now-lastTap<350){p.zoom(xy(e));lastTap=0;}else lastTap=now;
    } else if(p.scale===1&&Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy))stepPhoto(dx<0?1:-1);
    else if(p.scale===1&&dy>85&&Math.abs(dx)<dy*.7)hidePhoto();
  };
}
function stepPhoto(offset){
  const p=S.photo;
  if(!p||p.photos.length<2)return;
  showPhoto((p.i+offset+p.photos.length)%p.photos.length,offset);
}
function hidePhoto(){
  if(S.photo && $('.photo-rail')) moveToImage(S.photo.i,false);
  S.photo=null;viewer.innerHTML='';
}
function moveToImage(i,smooth=true) {
  const rail=$('.photo-rail');
  if(rail)rail.scrollTo({left:i*rail.clientWidth,behavior:smooth&&Motion.allows()?'smooth':'auto'});
}
document.addEventListener('scroll',event=>{
  const rail=event.target;
  if(!rail.classList?.contains('photo-rail'))return;
  const i=Math.round(rail.scrollLeft/Math.max(1,rail.clientWidth));
  changeContent('#detailIndex',String(i+1));
  $$('.photo-strip button').forEach((el,k)=>el.classList.toggle('on',i===k));
},true);
