'use strict';
// The site ZIP contains a verified PWA build plus the public Android channel.
// It never walks the workspace, signing directory, or personal app tree.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),Zip=require('jszip');
const release=require('../version.json'),web=require('../release/checksums.json');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const root=path.resolve(__dirname,'../..');
const webDir=path.join(root,'pwa/dist'),apkDir=path.join(root,'outputs/Android-Public-'+release.version);
const expected=['index.html','sw.js','manifest.json','apple-touch-icon.png','icon-192.png',
 'icon-512.png','icon-safe.png','island.svg','logo.svg','webp.wasm',
 ...Array.from({length:9},(_,i)=>'sample-'+(i+1)+'.webp')];
const file=(dir,name)=>{
 assert.equal(path.basename(name),name);
 const f=path.join(dir,name);
 assert(fs.lstatSync(f).isFile(),name);
 return fs.readFileSync(f);
};
(async()=>{
 assert.match(release.version,/^\d+\.\d+\.\d+$/);
 const names=Object.keys(web.files);
 for(const re of [/^app-[a-f0-9]{12}\.js$/,/^style-[a-f0-9]{12}\.css$/]){
  const matched=names.filter(name=>re.test(name));assert.equal(matched.length,1);
  expected.push(matched[0]);assert.ok(web.files[matched[0]].startsWith(matched[0].split('-')[1].split('.')[0]));
 }
 assert.deepEqual(names.sort(),expected.sort());
 assert.deepEqual(fs.readdirSync(webDir).sort(),expected);
 const entries=new Map();
 for(const f of expected){
  const b=file(webDir,f);assert.equal(digest(b),web.files[f],f);
  entries.set(f,b);
 }
 const worker=entries.get('sw.js').toString('utf8');
 assert(worker.includes(web.version)&&worker.includes(JSON.stringify(release)));
 const apk='Guyu-'+release.version+'-Android.apk';
 const allowed=[apk,'index.html','latest.json'].sort();
 assert.deepEqual(fs.readdirSync(apkDir).sort(),allowed);
 for(const f of allowed)entries.set('releases/'+f,file(apkDir,f));
 const binary=entries.get('releases/'+apk);
 const lookup=JSON.parse(entries.get('releases/latest.json').toString());
 assert.deepEqual(lookup,{schema:1,android:{...release,file:apk,sha256:digest(binary),bytes:binary.length}});
 const page=entries.get('releases/index.html').toString();
 assert(page.includes(apk)&&page.includes(lookup.android.sha256));
 const zip=new Zip();
 for(const [name,b] of entries)zip.file(name,b,{createFolders:false,date:new Date('2026-01-01T00:00:00Z')});
 const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:9}});
 const result=await Zip.loadAsync(bytes,{checkCRC32:true});assert.equal(Object.keys(result.files).length,entries.size);
 for(const [name,b] of entries)assert.deepEqual(await result.file(name).async('nodebuffer'),b);
 const dir=path.join(root,'outputs','谷屿-'+release.version);fs.mkdirSync(dir,{recursive:true});
 const destination=path.join(dir,'谷屿-'+release.version+'-站点发布包.zip');
 if(fs.existsSync(destination))assert(fs.lstatSync(destination).isFile());
 fs.writeFileSync(destination,bytes);
 console.log('PASS '+entries.size+' verified site files, SHA-256 '+digest(bytes));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
