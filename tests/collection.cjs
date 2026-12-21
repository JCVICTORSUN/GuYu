'use strict';
const {open}=require('./browser.cjs');
const m=require(require('fs').existsSync(__dirname+'/../site')?'../site/model.js':'../src/main/assets/ui/model.js');
const seed={
 schema:1,
 series:[{id:'p1',name:'星海日记',alias:''},{id:'p2',name:'初夏物语',alias:''}],
 items:[{...m.newItem('g1','p1','2026-01-01'),name:'夏日徽章',role:'千帆、杏',status:m.ARRIVED,fen:8000},
 {...m.newItem('g2','p1','2026-01-04'),name:'新年立牌',fen:10800},
 {...m.newItem('g3','p2','2026-01-12'),name:'日和明信片',role:'日和',fen:2200}]
};
(async()=>{
 const {browser,state,p,errors,click,fill,eq,back,fit,assert,val,start,shot,idle,act}=await open(393,852);
 p.setDefaultTimeout(13500);
 Object.assign(state,{accepted:true,guided:true,nickname:'星屿',data:m.copy(seed)});
 let step='setup';
 const widths=async tag=>{
   for(const [width,height] of [[320,660],[375,700],[470,915],[700,365],[393,852]]){
     await p.setViewportSize({width,height});await fit(tag);
     const leak=await val('Array.from(document.querySelectorAll(".pay-part,.role-lineup,.pick-tabs,.batch-dock,.update-switch,.pay-value,.role-expand,.pay-headline,.payment-details")).filter(x=>x.offsetWidth&&x.scrollWidth>x.clientWidth+3).map(x=>x.className)');
     assert.deepEqual(leak,[],tag+' '+width);
   }
   await shot(tag);
 };
 const day=async(k,d)=>{await click('col-date',k);await fill('exactDate',d);await click('date-written');};
 const select=async(...ids)=>{await click('select');for(const id of ids)await click('thing',id);await click('col-batch');};
 const commit=async()=>{await click('col-preview');await click('confirm');};
 const newPresale=async()=>{
   await click('add');await click('choose-series');await click('choose-ip','p1');await fill('name','海边亚克力立牌');
   await click('col-plan','presale');await fill('price','30');await fill('balance','70');await fill('qty','2');
   await click('date');await fill('exactDate','20251231');await click('date-written');
   await day('depositDay','20260105');await day('due','20260420');
   await click('col-use-role','千帆');await fill('role','千帆、日和');
 };
 try{
  await start();step='create and recover draft';
  await newPresale();
  await eq('!!document.querySelector("[data-act=choose-status]")',false);
  await val('document.querySelector(".payment-head").scrollIntoView({block:"start"})');
  await widths('01-presale');
  await val('window.flushDraft()');await start();await click('resume');
  await eq('[S.edit.plan.balance,S.edit.plan.depositDay,S.edit.plan.due,S.edit.item.role]',['70','2026-01-05','2026-04-20','千帆、日和']);
  await click('save');await eq('[S.active.length,S.active[3].fen,S.active[3].status,M.sum(S.active).waiting]',[4,3000,'',2]);
  const id=await val('S.active[3].id');
  await widths('02-detail');await back();await click('col-owing');await eq('S.list.length',1);await click('reset');
  step='roles within IP, exact match and batch role';
  await click('tab','library');await click('ip','p1');await widths('03-role');
  await click('col-role-direct','日和');await eq('S.list.map(x=>x.id)',[id]);
  await click('col-roles');await fill('role-search','杏');await click('col-role-choose','杏');await eq('S.list.map(x=>x.id)',['g1']);
  await click('col-role-direct','');await select('g2','g1');await widths('04-batch');await click('col-batch-role');
  await fill('batch-role','日和');await widths('05-assign');await commit();
  await eq('[thing("g1").role,thing("g2").role]', ['千帆、杏','日和']);
  await click('undo');await eq('thing("g2").role','');
  await select('g1','g2');await click('col-batch-role');await click('col-role-mode','add');await fill('batch-role','杏、日和');await commit();
  await eq('[thing("g1").role,thing("g2").role]',['千帆、杏、日和','杏、日和']);
  step='batch IP reassignment, scoped filters';
  await select('g1','g2');await click('col-batch-ip');await click('choose-ip','p2');await click('confirm');
  await eq('S.list.length',1);await eq('thing("g2").ip','p2');await back();await click('tab','home');
  await click('filter');await click('filter-ip');await click('choose-ip','p2');await click('col-roles');
  await click('col-role-choose','杏');await click('filter-ok');await eq('S.list.length',2);await click('reset');
  step='bulk deposit, individual and bulk settlement';
  await select('g2','g1');await click('col-batch-pre');await fill('batch-deposit','15.22');await fill('batch-balance','40');
  await day('batchDue','20260420');await commit();await eq('S.active.filter(M.owing).length',3);await eq('M.sum(S.active).waiting',1);
  await click('col-owing');await select('g1','g2');await click('col-batch-settle');
  await day('batchPaid','20260418');await widths('06-pay');await commit();
  await eq('S.list.length',1);await eq('[thing("g1").fen,thing("g2").status]',[5522,'未发货']);
  await click('thing',id);await click('col-settle');await day('batchPaid','20260104');
  await click('col-preview');await eq('sheet().type','col-money');await eq('S.active[3].fen',3000);
  await day('batchPaid','20260416');await commit();await eq('M.unitCost(S.active[3])',5000);
  await click('edit');await eq('S.edit.price','30.00');await fill('note','仅修改备注');await click('save');await eq('S.active[3].fen',10000);
  await click('edit');await eq('S.edit.price','30.00');await fill('balance','71.14');await click('save');
  await eq('S.active[3].fen',10114);await back();await click('reset');
  step='cash periods and drill-downs';
  await click('tab','stats');await click('period','2026');await click('period','2026-04');
  await eq('M.sum(M.cashRows(S.active,"2026-04")).fen',15114);await widths('07-month');await click('stat-list');
  await eq('[S.list.length,M.sum(S.list).fen]',[3,15114]);await eq('S.list.every(x=>x.part==="尾款")',true);await back();
  await click('period','2026-01');await click('stat-list');await eq('[S.list.length,M.sum(S.list).fen]',[4,8244]);await back();
  step='updates and data';
  await click('tab','me');await click('about');await click('update-open');
  await p.waitForFunction(()=>!!document.querySelector('[data-act=update-check]:not([disabled])'));
  await eq('!!document.querySelector(".update-top h3")?.innerText.includes("已是最新")',true);
  await widths('08-update');await back();await back();
  const snapshot=await val('JSON.stringify(S.db)');
  await click('backup');await click('confirm');await click('restore');await click('confirm');
  await eq('JSON.stringify(S.db)',snapshot);
  await start();await eq('JSON.stringify(S.db)',snapshot);assert.deepEqual(errors,[]);
  console.log('PASS 1.4.0 roles and cross-IP, full/batch presale, date validation, totals, edited balance, draft, undo, ZIP, 5 widths, updates');
 }catch(e){
  console.error('FAIL',step,errors.slice(0,4),await val('[page()?.type,sheet()?.type,$("#message")?.innerText,$(".update-top")?.innerText]'));await shot('fail');throw e;
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack?.slice(0,960));process.exitCode=1;});
