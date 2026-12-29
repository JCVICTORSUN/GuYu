'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const sharp=require('sharp'),JSZip=require('jszip');
const base=path.resolve(__dirname,'..'),src=path.join(base,'site');
const target=path.resolve(base,'dist'),release=path.join(base,'release');
const read=f=>fs.readFileSync(path.join(src,f),'utf8').replace(/\r\n/g,'\n');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const out=new Map(),zip=new JSZip();
const add=(name,content)=>{
  assert.match(name,/^[a-z0-9-]+\.(js|css|html|json|svg|webp|wasm|png|txt)$/);
  assert(!out.has(name));out.set(name,Buffer.from(content));
};
const license=f=>fs.readFileSync(path.join(base,'licenses',f),'utf8');
const notices=['fflate.txt','webp-COPYING','webp-PATENTS','webp-AUTHORS'].map(x=>x+'\n'+license(x)).join('\n\n');
const allowScripts=('fflate icons model runtime views forms sheets editor viewer privacy welcome sample motion pager library trades review notices archive photos storage touch system collection updates telemetry app').split(' ').map(s=>s+'.js');
const allowStyles='theme pages forms adaptive public trades review collection motion mobile pwa'.split(' ').map(s=>s+'.css');
const fixed=new Date('2026-12-29T00:00:00Z');
(async()=>{
  let doc=read('index.html');
  const js=Array.from(doc.matchAll(/<script defer src="([\w.-]+)"><\/script>/g),m=>m[1]);
  const css=Array.from(doc.matchAll(/<link rel="stylesheet" href="([\w.-]+)">/g),m=>m[1]);
  assert.deepEqual(js,allowScripts);assert.deepEqual(css,allowStyles);
  assert(!doc.includes('guyu:'));
  // Do not silently regress to Android /p and /t URLs when syncing the UI.
  const runtime=read('runtime.js');
  assert(runtime.includes('data-local-pic=')&&runtime.includes('data-original=')&&runtime.includes('GuShell.sync()')&&!runtime.includes('const fileImg='),'Expected the PWA photo binding');
  assert(read('storage.js').includes('img[data-local-pic]')&&read('storage.js').includes('URL.createObjectURL('),'Missing IndexedDB photo loader');
  assert(!/android_personal|\br\d{3,}\b|oldBadge\(/.test(js.filter(s=>s!=='notices.js').map(read).join('\n')),'Non-public migration code');
  const code=js.map(x=>x==='notices.js'?'window.GuyuThirdParty='+JSON.stringify(notices)+';':read(x)).join('\n;\n');
  const style=css.map(read).join('\n');
  const scriptName='app-'+digest(code).slice(0,12)+'.js',styleName='style-'+digest(style).slice(0,12)+'.css';
  add(scriptName,code);add(styleName,style);
  doc=doc.replace(/\s*<script defer src="[\w.-]+"><\/script>/g,'').replace(/\s*<link rel="stylesheet" href="[\w.-]+">/g,'').replace('</head>','  <link rel="stylesheet" href="'+styleName+'">\n  <script defer src="'+scriptName+'"></script>\n</head>');
  add('index.html',doc);add('manifest.json',read('manifest.json'));
  for(const f of ['logo.svg','island.svg','webp.wasm',...Array.from({length:9},(_,i)=>'sample-'+(i+1)+'.webp')])add(f,fs.readFileSync(path.join(src,f)));
  const appicon=fs.readFileSync(path.join(__dirname,'AppIcon.png'));
  for(const w of [180,192,512])add(w===180?'apple-touch-icon.png':'icon-'+w+'.png',
    await sharp(appicon).resize(w,w).flatten({background:'#e5f7ff'}).png({compressionLevel:9}).toBuffer());
  const {data,info}=await sharp(appicon).resize(424,424).flatten({background:'#e5f7ff'}).png().toBuffer({resolveWithObject:true});
  add('icon-safe.png',await sharp(data).extend({top:44,right:44,bottom:44,left:44,extendWith:'copy'}).png({compressionLevel:9}).toBuffer());
  const assets=Object.fromEntries([...out].map(([file,b])=>[file,digest(b)]));
  const tpl=fs.readFileSync(path.join(__dirname,'worker.js'),'utf8').replace(/\r\n/g,'\n');
  const releaseInfo=require('../version.json');
  assert.match(releaseInfo.version,/^\d+\.\d+\.\d+$/);
  assert.equal(releaseInfo.version,require('../package.json').version);
  assert(Number.isSafeInteger(releaseInfo.code)&&releaseInfo.code>0);
  assert(read('updates.js').includes("version='"+releaseInfo.version+"',code="+releaseInfo.code+","));
  for(const name of ['views.js','sheets.js'])assert(read(name).includes(releaseInfo.version));
  const details=JSON.stringify(releaseInfo);
  const version=digest(JSON.stringify(assets)+tpl+details).slice(0,16);
  add('sw.js',tpl.replace('__BUILD__',version).replace('__ASSETS__',()=>JSON.stringify(assets)).replace('__RELEASE__',()=>details));
  for(const dir of [target,release]){
    if(fs.existsSync(dir))assert(!fs.lstatSync(dir).isSymbolicLink());
    fs.mkdirSync(dir,{recursive:true});
  }
  for(const f of fs.readdirSync(target)){
    if(!out.has(f)&&/^(app-[a-f0-9]{12}\.js|style-[a-f0-9]{12}\.css)$/.test(f))fs.unlinkSync(path.join(target,f));
    else if(!out.has(f))throw Error('请检查构建目录的其他文件 '+f);
  }
  for(const [file,b] of out){
    const p=path.join(target,file);
    if(fs.existsSync(p))assert(fs.lstatSync(p).isFile());
    fs.writeFileSync(p,b);zip.file(file,b,{date:fixed,unixPermissions:0o100644});
  }
  const output=await zip.generateAsync({type:'nodebuffer',platform:'UNIX',compression:'DEFLATE',compressionOptions:{level:9}});
  const file='GuYu-PWA-'+releaseInfo.version+'.zip';
  fs.writeFileSync(path.join(release,file),output);
  const meta={version,bytes:output.length,sha256:digest(output),files:{...assets,'sw.js':digest(out.get('sw.js'))}};
  fs.writeFileSync(path.join(release,'checksums.json'),JSON.stringify(meta,null,2)+'\n');
  console.log(version,out.size,'files',output.length,'bytes',meta.sha256);
})().catch(e=>{console.error(e);process.exitCode=1;});
