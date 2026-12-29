'use strict';
// Synthetic fixtures. No personal backup is required.
const M=require('../site/model.js'),{open}=require('./browser.cjs'),assert=require('node:assert/strict');
const line=(id,qty,fen,day)=>({id,qty,fen,day,ship:'included',platform:'闲鱼',fee:0,buyerPost:0,post:0,note:''});
const item=(id,name,qty)=>({...M.newItem(id,'test','2025-11-27'),name,group:'order',qty,fen:9600,status:'已到货'});
const items=[item('stand','星空系列 · 立牌',2),item('pin','星空系列 · 徽章',3),item('card','星空系列 · 透卡',1)];
M.putTrade(items[0],'sales',line('first',1,3800,'2026-02-11'));
M.putTrade(items[0],'sales',line('second',1,2200,'2026-04-04'));
M.putTrade(items[1],'sales',line('third',1,1500,'2026-06-13'));
const ledger={schema:1,items,series:[{id:'test',name:'星空来信',alias:''}]};
M.validate(ledger);
const original=M.tradeSummary(items);
assert.deepEqual([original.qty,original.received,original.paid,original.delta,original.estimated,M.sum(items).fen],[3,7500,4800,2700,3,9600]);
const trial=M.copy(ledger);
assert.throws(()=>M.setCosts(trial,'stand',9600,[6000,3000,599]));
assert.deepEqual(trial,ledger);
M.setCosts(trial,'stand',9600,[6000,3000,600]);
const t=M.tradeSummary(trial.items);
assert.deepEqual([t.delta,t.won,t.lost,t.paid],[500,2,1,7000]);
assert.equal(M.tradeSummary(trial.items,'2026-04').delta,-800);
assert.deepEqual(Object.keys(M.saleOrders),['newest','oldest','high','low','gain','loss']);
const g=[{r:{day:'2025-05-03',fen:1},delta:15},{r:{day:'2024-01-04',fen:2},delta:null},{r:{day:'2024-01-03',fen:3},delta:-20}];
for(const [k,order] of Object.entries({newest:'123',oldest:'321',high:'321',low:'123',gain:'132',loss:'312'}))
 assert.equal(M.sortSales(g,k).map(x=>x.r.fen).join(''),order);
const bought=M.tradePeriods(trial.items);
assert.deepEqual(bought.map(v=>[v.purchases.fen,v.sales.received,v.expense]),[[9600,0,9600],[0,7500,-7500]]);
const undo=M.copy(trial);
undo.items[1].deleted=1;assert.equal(M.tradeSummary(undo.items).paid,6000);
undo.items[1].deleted=0;assert.equal(M.tradeSummary(undo.items).paid,7000);
(async()=>{
 const {browser,click,errors,eq,state,p,start,fill,back,fit,shot,val}=await open(393,852);
 try{
   Object.assign(state,{nickname:'谷屿示例',guided:true,accepted:true,data:ledger});
   await start();await click('tab','stats');await click('res-sold');
   await click('review-sort');await eq("document.querySelectorAll('button[data-act=review-order]').length",6);
   await click('review-order','gain');await click('res-item','stand');await click('review-cost','stand');
   await fit('estimated');await click('review-mode','manual');await fill('review-share-0','60.00');await fill('review-share-1','30.00');
   await click('review-save-cost');await eq('sheet().type','review-cost');await eq('S.db.items[0].groupCost',undefined);
   await click('review-remainder');await val('document.activeElement.blur()');await p.waitForTimeout(2960);await fit('manual');await shot('group-cost');
   await click('review-save-cost');await eq('S.db.items.map(x=>x.groupCost)',[6000,3000,600]);
   await back();await click('res-export');await click('confirm');assert.match(state.csv,/手动分摊/);
   await back();await click('tab','me');await click('backup');await click('confirm');
   await click('restore');await click('confirm');await start();await eq('S.db.items.map(x=>x.groupCost)',[6000,3000,600]);
   await eq('M.tradeSummary(S.db.items).delta',500);
   await click('tab','stats');await click('review-open');await click('review-period','2026');await click('review-metric','delta');
   await eq("document.querySelectorAll('[data-act=review-period][data-key^=\"2026-\"]').length>=12",true);
   await click('review-period','2026-04');await eq("page().period",'2026-04');await fit('selected month');
   await click('review-sales','2026-04');await eq("document.querySelectorAll('.market-row').length",1);
   await click('res-item','stand');await click('review-cost','stand');await click('review-mode','auto');await click('review-save-cost');await click('confirm');
   await eq('S.db.items.every(x=>x.groupCost===undefined)',true);
   assert.deepEqual(errors,[]);console.log('PASS manual/automatic allocation, remainder, invalid sum rejected, six orders, ZIP/CSV, 12 months, partial stock and net profit');
 }catch(e){console.error(await val('[page()?.type,sheet()?.type,document.querySelector("#message").innerText]'));throw e;}
 finally{await browser.close();}
})().catch(e=>{console.error(e.stack.slice(0,750));process.exitCode=1;});
