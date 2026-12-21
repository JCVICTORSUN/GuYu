'use strict';
// Playwright WebKit uses its own pointer input here. Touch hardware and iOS
// edge navigation are separate manual checks on the device.
async function touch(p){
 const wait=ms=>p.waitForTimeout(ms);
 const start=async(x,y)=>{await p.mouse.move(x,y);await p.mouse.down()};
 const move=(x,y)=>p.mouse.move(x,y);
 const end=()=>p.mouse.up();
 const cancel=async()=>{
   await p.evaluate(()=>document.dispatchEvent(new PointerEvent('pointercancel',{pointerId:window.testMouseID,isPrimary:true,pointerType:'mouse',bubbles:true})));
   await p.mouse.move(1,1);await p.mouse.up();
 };
 const slide=async(x,y,dx,dy=0,n=7,pause=14)=>{
   await start(x,y);
   for(let i=1;i<=n;i++){await wait(pause);await move(x+dx*i/n,y+dy*i/n);}
   await end();
 };
 const idle=async()=>{
   await p.waitForFunction(()=>!document.getElementById('pager').classList.contains('moving')&&
     !document.querySelector('#tabTrack .peer')&&!document.querySelector('.retiring')&&!S.busy&&!S.locked);
 };
 return {start,move,end,cancel,slide,wait,idle};
}
module.exports={touch};
