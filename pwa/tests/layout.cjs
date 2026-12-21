'use strict';
// Layout checks use a real disposable IndexedDB ledger on localhost.
const {open}=require('./browser.cjs');
(async()=>{
 const {browser,errors,p,state,idle,start,click,fill,eq,fit,assert,back,shot}=await open();
 let tag;
 const size=async(width,height)=>{await p.setViewportSize({width,height});await p.waitForTimeout(140);};
 const check=async id=>{tag=id;await fit(id);};
 const sizes=[[320,620],[360,700],[393,830],[412,855],[480,960],[540,960],[610,825],[640,800],[780,388]];
 const sweep=async page=>{
   for(const [width,height] of sizes){
     await size(width,height);await check(page+' '+width+'x'+height);
     if(page.startsWith('guide '))await eq(`(()=>{
       const stage=$('.guide-stage'),box=stage.getBoundingClientRect();
       if(!box.width)return true;
       const tag=stage.querySelector('small').getBoundingClientRect();
       // The whole label must be inside the rounded corner, even when overflow is clipped.
       const r=parseFloat(getComputedStyle(stage).borderBottomRightRadius);
       return Math.hypot(Math.max(0,tag.right-box.right+r),Math.max(0,tag.bottom-box.bottom+r))<=r+0.5;
     })()`,true);
     if(page==='example')await eq('Math.abs($(".sample-nav").getBoundingClientRect().left+$(".sample-nav").offsetWidth/2-innerWidth/2)<1',true);
   }
   await size(360,700);
 };
 try{
   await start();await sweep('start');await click('ask-agree');await sweep('privacy');await click('privacy');await sweep('policy');await back();
   await click('decline');await sweep('guest');await click('ask-agree');await click('agree');await sweep('username');
   await size(320,360);await fill('nickname','蓝色小岛上的一位收藏家'.repeat(2));await check('username keyboard');await click('save-nickname');
   await eq('page().type','guide');
   for(let j=0;j<3;j++){await sweep('guide '+j);await click(j===2?'tour-end':'tour-next');}
   await sweep('home');await click('sample');await sweep('example');
   await click('thing');await sweep('detail');await back();
   await click('tab','stats');await sweep('stats');
   await click('tab','library');await sweep('ip');await click('exit-sample');
   await click('tab','me');await sweep('profile');await click('share-list');await sweep('sharing');await back();
   await click('add');await sweep('editor');await click('choose-channel');await sweep('channels');
   await click('field-option','QQ群');await sweep('qq');
   await size(320,340);await fill('detail','手动填写');await check('qq keyboard');
   await click('choose-status');await check('status keyboard');await click('field-option','未到货');
   await size(393,830);await idle();assert.deepEqual(state.data.items,[]);assert.deepEqual(errors,[]);
   console.log('PASS layout across '+sizes.length+' screen sizes including landscape, two keyboard heights and long nickname');
 }catch(e){console.error('layout issue',tag,errors);await shot('layout-issue');throw e;}
 finally{await browser.close();}
})().catch(e=>{console.error(e.stack.slice(0,1100));process.exitCode=1;});
