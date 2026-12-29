'use strict';
// Compatible with the Android streaming reader. Write the sizes in each
// header (Java rejects STORED entries with trailing data descriptors).
const GuArchive=(()=>{
  const MiB=1024*1024, maxPart=32*MiB, capacity=512*MiB;
  const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
  const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const table=Uint32Array.from({length:256},(_,i)=>{
    let c=i;
    for(let bit=0;bit<8;bit++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);
    return c>>>0;
  });
  function crc(data){
    let c=0xffffffff;
    for(let i=0;i<data.length;i++)c=table[(c^data[i])&255]^(c>>>8);
    return (c^0xffffffff)>>>0;
  }
  function check(ok,m='备份不完整或已损坏，原收藏未改动'){if(!ok)throw Error(m);}
  const refs=db=>new Set(db.items.flatMap(x=>x.pics));
  function webp(b){
    return b.length>=20&&String.fromCharCode(...b.subarray(0,4))==='RIFF'&&
      String.fromCharCode(...b.subarray(8,12))==='WEBP'&&
      (new DataView(b.buffer,b.byteOffset,12)).getUint32(4,true)+8===b.length;
  }
  // iOS Files may yield a transient file reference. Take a single snapshot
  // for normal backups, and reuse one bounded window for larger archives.
  async function readBlock(blob){
    try{
      const buf=await blob.arrayBuffer();
      if(buf.byteLength===blob.size)return new Uint8Array(buf);
    }catch{/* Retry the selected file with the browser's FileReader. */}
    const bytes=await new Promise((ok,no)=>{
      const r=new FileReader();
      r.onload=()=>ok(new Uint8Array(r.result));
      r.onerror=r.onabort=()=>no(r.error||new DOMException('ZIP','NotReadableError'));
      r.readAsArrayBuffer(blob);
    });
    if(bytes.byteLength!==blob.size)throw new DOMException('ZIP','NotReadableError');
    return bytes;
  }
  function reader(file){
    let block=null,offset=0;
    return async(start,n)=>{
      check(start>=0&&n>=0&&start+n<=file.size);
      if(!block||start<offset||start+n>offset+block.length){
        const small=file.size<=32*MiB;
        offset=small?0:start;
        block=await readBlock(small?file:file.slice(start,Math.min(file.size,start+Math.max(n,4*MiB))));
      }
      return block.subarray(start-offset,start-offset+n);
    };
  }
  const view=data=>new DataView(data.buffer,data.byteOffset,data.byteLength);
  const u16=(v,p)=>v.getUint16(p,true),u32=(v,p)=>v.getUint32(p,true);
  function writeZip(){
    const content=[],index=[];let size=0,offset=0,total=0;
    return {
      part(name,data,original=null){
        const label=enc.encode(name),n=data.length,stamp=crc(data);
        check(n>0&&n<=maxPart,'单个文件超过 32 MiB，未生成备份');
        check((total+=n)<=capacity,'一份备份最多包含 512 MiB 资料，原收藏未改动');
        check(index.length<65534,'文件数超过本版 ZIP 上限');
        const local=new Uint8Array(30+label.length),central=new Uint8Array(46+label.length);
        for(const [buf,d] of [[local,0],[central,2]]){
          const v=view(buf);
          v.setUint32(0,d?0x02014b50:0x04034b50,true);
          if(d)v.setUint16(4,20,true);
          v.setUint16(4+d,20,true);
          v.setUint16(12+d,0x21,true);
          v.setUint32(14+d,stamp,true);v.setUint32(18+d,n,true);v.setUint32(22+d,n,true);
          v.setUint16(26+d,label.length,true);buf.set(label,buf.length-label.length);
        }
        view(central).setUint32(42,offset,true);
        offset+=local.length+n;size+=central.length;
        content.push(local,original||data);index.push(central);
      },
      finish(){
        const e=new Uint8Array(22),v=view(e);v.setUint32(0,0x06054b50,true);
        v.setUint16(8,index.length,true);v.setUint16(10,index.length,true);
        v.setUint32(12,size,true);v.setUint32(16,offset,true);
        return new Blob([...content,...index,e],{type:'application/zip'});
      }
    };
  }
  async function make(db,photo){
    const json=enc.encode(JSON.stringify(M.validate(db))),out=writeZip();
    out.part('ledger.json',json);out.part('ledger.sha256',enc.encode(await hash(json)));
    for(const key of refs(db)){
      const blob=await photo(key);
      check(blob?.size,'有图片缺失，未生成不完整的备份');
      const bytes=new Uint8Array(await blob.arrayBuffer());
      check(webp(bytes)&&await hash(bytes)===key,'有图片损坏，请先检查原记录');
      out.part('images/'+key+'.webp',bytes,blob);
    }
    return out.finish();
  }
  // Read only the central directory and one member at a time. Never unpack
  // filesystem paths, execute scripts, or trust a compressed size as a limit.
  async function entries(file){
    check(file.size<=capacity+18*MiB,'这份备份超出本版可读取的容量');
    check(file.size>=22);
    const getBytes=reader(file);
    const tail=await getBytes(file.size-22,22),end=view(tail);
    check(u32(end,0)===0x06054b50&&!u32(end,4)&&!u16(end,20));
    const count=u16(end,10),size=u32(end,12),central=u32(end,16);
    check(count>=2&&count<65535&&count===u16(end,8)&&size<=16*MiB&&central+size+22===file.size);
    const bytes=await getBytes(central,size),v=view(bytes),result=new Map();
    let p=0,expanded=0;
    for(let i=0;i<count;i++){
      check(p+46<=size&&u32(v,p)===0x02014b50);
      const method=u16(v,p+10),packed=u32(v,p+20),len=u32(v,p+24),flags=u16(v,p+8);
      const nl=u16(v,p+28),extra=u16(v,p+30),note=u16(v,p+32),start=u32(v,p+42);
      check(!(flags&1)&&[0,8].includes(method)&&nl<=100&&p+46+nl+extra+note<=size);
      const name=dec.decode(bytes.subarray(p+46,p+46+nl));
      check(/^(?:ledger\.json|ledger\.sha256|images\/[a-f0-9]{64}\.webp)$/.test(name)&&!result.has(name));
      check(start+30+nl+packed<=central&&len&&len<=maxPart&&packed>0&&packed<=maxPart+MiB);
      check((expanded+=len)<=capacity,'备份解压后超过 512 MiB，原收藏未改动');
      result.set(name,{method,packed,len,start,nl,flags,crc:u32(v,p+16)});
      p+=46+nl+extra+note;
    }
    check(p===size);
    return {result,async read(name){
      const e=result.get(name);check(e);
      const head=await getBytes(e.start,30+e.nl),v=view(head);
      check(u32(v,0)===0x04034b50&&u16(v,6)===e.flags&&u16(v,8)===e.method);
      check(u16(v,26)===e.nl&&dec.decode(head.subarray(30))===name);
      const start=e.start+head.length+u16(v,28);
      check(start+e.packed<=central);
      const bytes=await getBytes(start,e.packed);
      const data=e.method===8?fflate.inflateSync(bytes,{out:new Uint8Array(e.len+1)}):bytes;
      check(data.length===e.len&&crc(data)===e.crc);
      return data;
    }};
  }
  async function inspect(file,prepare,progress){
    try{
      const {read,result}=await entries(file);
      check(result.get('ledger.sha256')?.len===64);
      const ledger=await read('ledger.json');
      check(await hash(ledger)===dec.decode(await read('ledger.sha256')));
      const data=M.validate(JSON.parse(dec.decode(ledger))),keys=refs(data);
      check(keys.size+2===result.size);
      const images=new Map();
      for(const key of keys){
        const bytes=await read('images/'+key+'.webp');
        check(webp(bytes)&&await hash(bytes)===key);
        images.set(key,await prepare(new Blob([bytes],{type:'image/webp'}),key));
        if(images.size===keys.size||images.size%5===0)progress?.(images.size,keys.size);
      }
      return {data,images};
    }catch(e){
      if(['NotFoundError','NotReadableError'].includes(e?.name))
        throw Error('暂时无法读取备份。请先将 ZIP 下载到本机，再重新选择。当前收藏已保留');
      if(e?.message?.includes('MiB')||e?.message?.includes('容量'))throw e;
      throw Error('备份校验失败，请选择谷屿导出的完整 ZIP。当前收藏已保留');
    }
  }
  return Object.freeze({make,inspect,hash,refs,webp});
})();
