'use strict';
const {open}=require('./browser.cjs');
const M=require('../src/main/assets/ui/model.js');
const assert=require('node:assert/strict');
for(const [total,fee] of [[null,null],[0,0],[1,0],[83,0],[84,1],[249,1],[250,2],[251,2],[9999,60],[10000,60],[1000000,6000],[M.MAX_PRICE,60000000]]){
 assert.equal(M.xianyuFee(total),fee);
}
(async()=>{
 const {browser,start,p,state,errors,click,fill,back,eq,val,shot,fit}=await open(393,852);
 const item={...M.newItem('item','ip','2026-03-10'),name:'星光徽章',fen:30000,qty:15,status:'已到货'};
 const record=(id,fee)=>({id,day:'2026-07-01',qty:1,fen:10000,fee,platform:'闲鱼',ship:'included',post:0,buyerPost:0,note:''});
 item.sales=[record('legacy',0),record('legacy2',92)];
 Object.assign(state,{accepted:true,guided:true,nickname:'谷屿体验',data:{schema:1,series:[{id:'ip',name:'小岛来信',alias:''}],items:[item]}});
 const sale=async()=>{await click('thing');await click('res-item');};
 const field='main.querySelector("[data-field=trade-fee]")';
 const check=async(fee,net,ref=true,manual=false)=>{
    await eq(`[${field}.value,$("#tradeNet").textContent,$("#tradeFeeHelp").textContent.includes("闲鱼个人卖家 0.6% · 鱼小铺 1.6%"),!!$("[data-act=res-fee-auto]",main)]`,[fee,net,ref,manual]);
 };
 const snap=async label=>{
   await p.setViewportSize({width:412,height:915});
   await val('document.activeElement.blur();main.scrollTop=0');
   await shot('fee-'+label);await fit(label);
   await p.setViewportSize({width:393,height:852});
 };
 const layouts=async()=>{for(const [width,height] of [[320,640],[360,736],[430,932],[720,390],[393,852]]){
   await p.setViewportSize({width,height});await fit('fee '+width);
   await eq('Array.from(main.querySelectorAll("#tradeFeeHelp,.fee-reference,.fee-explain")).every(e=>e.scrollWidth<=e.clientWidth+1)',true);
 }};
 const abandon=async()=>{await back();if(await val('sheet()?.type==="confirm"'))await click('confirm');};
 const latest=()=>state.data.items[0].sales.at(-1);
 try{
  await start();await sale();await click('res-deal');await check('','—');
  await fill('trade-price','1');await check('0.01','¥0.99');
  await p.keyboard.type('0');await check('0.06','¥9.94');
  await p.keyboard.type('0');await check('0.60','¥99.40');await snap('100');await layouts();
  await fill('trade-post','8');await check('0.60','¥91.40');
  await click('res-ship','extra');await fill('trade-buyer','10');await check('0.60','¥101.40');await snap('extra');
  await click('res-ship','local');await check('0.60','¥99.40');
  await fill('trade-qty','5');await check('0.60','¥99.40');
  await fill('trade-fee','1.60');await check('1.60','¥98.40',true,true);await snap('manual');await layouts();
  await fill('trade-price','200');await check('1.60','¥198.40',true,true);
  await click('res-ship','included');await check('1.60','¥190.40',true,true);
  await click('res-platform','QQ群');await check('','¥192.00',false);
  await fill('trade-fee','2');await check('2','¥190.00',false);
  await click('res-platform','闲鱼');await check('1.60','¥190.40',true,true);
  await click('res-fee-auto');await check('1.20','¥190.80');
  await click('res-platform','QQ群');await check('2','¥190.00',false);
  await click('res-platform','闲鱼');await check('1.20','¥190.80');
  await click('res-ship','local');
  await fill('trade-fee','');await check('','¥200.00',true,true);
  await fill('trade-fee','0.001');await check('0.001','—',true,true);
  await click('res-save');await eq('page().type','quote');await click('res-fee-auto');
  await check('1.20','¥198.80');
  for(const [total,fee,net] of [['0','0.00','¥0.00'],['0.01','0.00','¥0.01'],['2.50','0.02','¥2.48'],['99.99','0.60','¥99.39'],['99999999.99','600000.00','¥99,399,999.99'],['.','', '—'],['1.234','','—'],['-10','','—'],['','','—'],['１００。００','0.60','¥99.40']]){
    await fill('trade-price',total);await check(fee,net);
  }
  await fill('trade-price','');await click('res-save');await eq('page().type','quote');
  await fill('trade-price','100');await fill('trade-qty','1');await click('res-save');
  assert.deepEqual([latest().fee,latest().feeMode,M.net(latest())],[60,'auto',9940]);
  const id=latest().id;
  await start();await sale();await click('res-edit-sale',id);await check('0.60','¥99.40');
  await fill('trade-price','150');await check('0.90','¥149.10');await snap('edit');
  await fill('trade-fee','0');await fill('trade-price','210');await check('0','¥210.00',true,true);
  await click('res-save');await start();await sale();await click('res-edit-sale',id);await check('0.00','¥210.00',true,true);
  await fill('trade-fee','1.23');await fill('trade-price','100');await click('res-save');
  assert.deepEqual([latest().fee,latest().feeMode,M.net(latest())],[123,'manual',9877]);
  await click('res-edit-sale',id);await check('1.23','¥98.77',true,true);await click('res-fee-auto');await click('res-save');
  assert.equal(latest().fee,60);
  await click('res-edit-sale','legacy');await check('0.00','¥100.00',true,true);
  await fill('trade-note','不回算旧账');await click('res-save');
  assert.equal(state.data.items[0].sales[0].fee,0);
  await click('res-edit-sale','legacy2');await check('0.92','¥99.08',true,true);await back();
  await click('res-deal');await fill('trade-price','100');
  for(const other of ['QQ群','微信群','线下','其他']){await click('res-platform',other);await check('','¥100.00',false);}
  await fill('trade-platform',' 闲鱼 ');await check('0.60','¥99.40');
  await fill('trade-platform','旧物集市');await check('','¥100.00',false);await abandon();
  await click('res-offer');await fill('trade-price','25');await fill('trade-qty','6');
  await check('','¥150.00',false);await click('res-save');
  await click('res-convert',state.data.items[0].offers[0].id);await check('0.90','¥149.10');
  await fill('trade-qty','4');await check('0.60','¥99.40');
  await click('step-qty','trade-qty-');await check('0.45','¥74.55');
  await fill('trade-price','100');await fill('trade-qty','2');await check('0.60','¥99.40');await click('res-save');
  assert.equal(latest().fee,60);assert.equal(latest().qty,2);
  await click('res-edit-offer',state.data.items[0].offers[0].id);await fill('trade-fee','0');await click('res-save');
  await click('res-convert',state.data.items[0].offers[0].id);await check('0.00','¥100.00',true,true);await back();
  await back();await back();await click('tab','me');await click('backup');await click('confirm');
  await click('res-hub');await click('res-export');await click('confirm');
  assert.equal(state.csv.split('\r\n').filter(s=>s.includes('"0.60","99.4"')).length,2);
  await click('res-item');await click('res-edit-sale',id);await fill('trade-fee','12');await click('res-save');
  await back();await back();await click('restore');await click('confirm');
  await eq('M.sold(S.active[0]).map(x=>x.fee)',[0,92,60,60]);
  await eq('M.sold(S.active[0]).at(-1).feeMode','auto');
  assert.deepEqual(errors,[]);console.log('PASS Xianyu 0.6%, manual overrides, shipping, reference, legacy fees, platform change, validation, 5 layouts, edits, conversion, CSV and backup');
 }catch(e){console.error(errors,await val('[page()?.type,sheet()?.type,$("#message").innerText]'));await shot('fee-fail');throw e;}
 finally{await browser.close();}
})().catch(e=>{console.error(e.stack.slice(0,1300));process.exitCode=1;});
