'use strict';
const GuPhotos=(()=>{
  function error(msg){throw Error(msg);}
  function select(accept,multiple){
    // Run directly in the tap handler, before any IndexedDB transaction.
    return new Promise((resolve,reject)=>{
      const el=document.createElement('input');
      el.type='file';el.accept=accept;el.multiple=multiple;el.hidden=true;
      let finished=false,timer;
      const done=()=>{
        if(finished)return;
        finished=true;clearTimeout(timer);
        window.removeEventListener('focus',regain);
        const result=Array.from(el.files||[]);
        el.remove();resolve(result);
      };
      const regain=()=>{clearTimeout(timer);timer=setTimeout(done,1300);};
      if(!('oncancel' in el))window.addEventListener('focus',regain);
      el.addEventListener('change',done);el.addEventListener('cancel',done);
      document.body.append(el);
      try{el.click();}catch{reject(Error('请使用系统浏览器选择文件'));done();}
    });
  }
  async function decode(file){
    if(typeof createImageBitmap==='function'){
      try{return await createImageBitmap(file,{imageOrientation:'from-image'});}catch{}
    }
    const img=new Image(),url=URL.createObjectURL(file);
    try{
      img.src=url;await img.decode();
      return img;
    }finally{URL.revokeObjectURL(url);}
  }
  const canvasBlob=(canvas,type,q)=>new Promise(r=>canvas.toBlob(r,type,q));
  function draw(bitmap,limit){
    const w=bitmap.naturalWidth||bitmap.width,h=bitmap.naturalHeight||bitmap.height;
    if(!w||!h||w*h>100000000)error('图片尺寸过大');
    const ratio=Math.min(1,limit/Math.max(w,h));
    const c=document.createElement('canvas');
    c.width=Math.max(1,Math.floor(w*ratio));c.height=Math.max(1,Math.floor(h*ratio));
    c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);return c;
  }
  let codec,canEncode;
  async function wasm(){
    if(!codec){
      const req=await fetch('./webp.wasm',{credentials:'omit',cache:'no-cache'});
      if(!req.ok)error('图片编码器尚未缓存，请联网重试');
      const mod=await WebAssembly.instantiate(await req.arrayBuffer(),{});
      codec=mod.instance.exports;codec._initialize?.();
    }
    return codec;
  }
  async function convert(bitmap){
    if(canEncode!==false){
      const canvas=draw(bitmap,3072);
      try{
        const out=await canvasBlob(canvas,'image/webp',.925);
        canEncode=out?.type==='image/webp';
        if(canEncode)return out;
      }finally{canvas.width=canvas.height=0;}
    }
    // WebKit can decode WebP while exporting a PNG from canvas.toBlob.
    // Keep the same format, offline, for Android backup interoperability.
    const lib=await wasm(),c=draw(bitmap,1750),w=c.width,h=c.height;
    try{
      const where=lib.reserve(w,h);
      if(!where)error('图片过大');
      new Uint8Array(lib.memory.buffer,where,4*w*h).set(c.getContext('2d').getImageData(0,0,w,h).data);
      const size=lib.encode(),ptr=lib.result();
      if(!size||!ptr)error('无法转换图片');
      return new Blob([new Uint8Array(lib.memory.buffer,ptr,size)],{type:'image/webp'});
    }finally{lib.release();c.width=c.height=0;}
  }
  async function thumb(img){
    const c=draw(img,380);
    try{return await canvasBlob(c,'image/jpeg',.82);}
    finally{c.height=c.width=0;}
  }
  async function read(file,imported=false){
    if(!file?.size||file.size>64*1024*1024)error('请使用 64 MiB 以内的图片');
    const bitmap=await decode(file);
    try{
      const source=imported?file:await convert(bitmap);
      if(!source?.size||source.size>32*1024*1024)error('图片转换失败');
      const miniature=await thumb(bitmap);
      return {source,miniature:miniature||source};
    }finally{bitmap.close?.();}
  }
  async function collect(files,max){
    const pics=[],images=new Map();
    for(const file of files.slice(0,max)){
      try{
        const pair=await read(file),buf=new Uint8Array(await pair.source.arrayBuffer());
        if(!GuArchive.webp(buf))continue;
        const k=await GuArchive.hash(buf);
        pics.push(k);images.set(k,pair);
      }catch{}
    }
    if(!pics.length)error('无法读取图片，请使用常见的照片或截图格式，确保离线资源已下载');
    return {pics,images,skipped:files.length-pics.length};
  }
  return Object.freeze({select,read,collect});
})();
