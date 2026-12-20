'use strict';
// Chromium receives the same touch input used for scroll / pan arbitration.
// This deliberately does not call the pager methods.
async function touch(p){
 const session=await p.context().newCDPSession(p);
 const wait=ms=>p.waitForTimeout(ms);
 const send=(type,touches,timestamp)=>session.send('Input.dispatchTouchEvent',{
   type,timestamp,touchPoints:touches.map(([x,y,id=1])=>({x,y,id,radiusX:3,radiusY:3,force:.7}))
 });
 const start=(x,y)=>send('touchStart',[[x,y]]);
 const move=(x,y)=>send('touchMove',[[x,y]]);
 const end=()=>send('touchEnd',[]);
 const cancel=()=>send('touchCancel',[]);
 const slide=async(x,y,dx,dy=0,n=7,pause=14)=>{
   await start(x,y);
   for(let i=1;i<=n;i++){await wait(pause);await move(x+dx*i/n,y+dy*i/n);}
   await end();
 };
 const idle=async()=>{
   await p.waitForFunction(()=>!document.getElementById('pager').classList.contains('moving')&&
     !document.querySelector('#tabTrack .peer')&&!document.querySelector('.retiring')&&!S.busy&&!S.locked);
 };
 return {send,start,move,end,cancel,slide,wait,idle};
}
module.exports={touch};
