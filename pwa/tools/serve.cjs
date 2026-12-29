'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const base=path.resolve(__dirname,'..');
const types={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',png:'image/png',webp:'image/webp',json:'application/json',wasm:'application/wasm'};
function local(port=0,handleTestRequest=null){
  const allow=new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(base,'release/checksums.json'))).files));
  return new Promise((resolve,reject)=>{
    const srv=http.createServer((req,res)=>{
      const f=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
      if(handleTestRequest?.(req,res,f))return;
      res.setHeader('Cache-Control','no-cache');
      res.setHeader('X-Content-Type-Options','nosniff');
      if(!['GET','HEAD'].includes(req.method)||!allow.has(f)){
        res.writeHead(404);res.end();return;
      }
      const data=fs.readFileSync(path.join(base,'dist',f));
      res.writeHead(200,{'Content-Type':types[f.split('.').pop()],'Content-Length':data.length});
      res.end(data);
    });
    srv.on('error',reject);
    srv.listen(port,'127.0.0.1',()=>{
      const bound=srv.address().port;
      const pause=()=>new Promise(ok=>{if(!srv.listening)return ok();srv.close(ok);srv.closeAllConnections();});
      const resume=()=>new Promise(ok=>srv.listen(bound,'127.0.0.1',ok));
      resolve({url:'http://127.0.0.1:'+bound+'/',stop:pause,pause,resume});
    });
  });
}
if(require.main===module)local(Number(process.argv[2])||4173).then(({url})=>console.log('谷屿本机测试地址 '+url));
module.exports={local};
