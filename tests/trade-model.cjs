'use strict';
const assert=require('node:assert/strict');
const M=require('../src/main/assets/ui/model.js');
const make=(qty=1,fen=10000)=>({...M.newItem('stand','ip','2026-03-10'),qty,fen,name:'立牌'});
const db=x=>({schema:1,series:[{id:'ip',name:'小岛来信',alias:''}],items:[x]});
const r=(id,qty=1,fen=5000,more={})=>({id,qty,fen,platform:'闲鱼',day:'2026-07-02',ship:'included',buyerPost:0,post:0,fee:0,note:'',...more});
const reject=(x,operation)=>{
 const original=M.copy(x);
 assert.throws(operation);
 assert.deepEqual(x,original);
};
for(const raw of ['','  ',0,-1,'1.2',100000,'1e3','一','1 1','十个'])assert.throws(()=>M.parseCount(raw));
assert.equal(M.parseCount(' １５ '),15);assert.equal(M.parseCount('99999'),99999);
const oldMarket=['咸','鱼'].join(''),oldShop=['乐','库','淘'].join('');
const legacy={...make(2),channel:oldShop,rawChannel:oldShop,note:oldShop,detail:'昵称',name:oldMarket,offers:[r('legacy1',1,2500,{platform:oldMarket})],sales:[r('legacy2',1,1800,{platform:oldMarket})]};
M.standardizePlatforms(legacy);
assert.deepEqual([legacy.channel,legacy.rawChannel,legacy.offers[0].platform,legacy.sales[0].platform],['乐酷淘','乐酷淘','闲鱼','闲鱼']);
assert.deepEqual([legacy.note,legacy.name,legacy.detail],[oldShop,oldMarket,'昵称']);
assert.equal(M.norm(oldMarket),M.norm('闲鱼'));assert.equal(M.norm(oldShop),M.norm('乐酷淘'));
const single=make();delete single.qty;
M.validate(db(single));assert.equal(M.quantity(single),1);
const ledger=db(single),draft=M.copy(single);
M.putTrade(single,'sales',r('sale1'));
assert.deepEqual(M.stock(single),{qty:1,moved:1,left:0,received:5000,ads:0,deals:1});
assert.equal(M.tradeSummary([single],'2026-03').qty,0);
assert.equal(M.tradeSummary([single],'2026-07').delta,-5000);
assert.equal(M.sum([single]).fen,10000);
reject(single,()=>M.putTrade(single,'sales',r('twice')));
M.put(ledger,{...draft,name:'记错了，补上名称'});
assert.equal(M.stock(ledger.items[0]).received,5000);
reject(ledger,()=>M.put(ledger,{...draft,day:'2026-08-01'}));
M.removeTrade(ledger.items[0],'sales','sale1');
M.put(ledger,{...draft,sales:[r('stale')]});assert.equal(M.stock(ledger.items[0]).left,1);
const fresh={...db(null),items:[]};
M.put(fresh,{...draft,sales:[r('invalid')],offers:[r('unwanted')]});
assert.equal(M.stock(fresh.items[0]).ads,0);assert.equal(M.stock(fresh.items[0]).deals,0);
const x=make(15,30000);
assert.equal(M.unitCost(x),2000);assert.equal(M.sum([x]).fen,30000);
M.putTrade(x,'offers',r('a',6,2500,{day:'2026-05-02'}));
M.putTrade(x,'offers',r('b',15,2300,{platform:'QQ群',ship:'extra',buyerPost:800,post:600}));
assert.equal(M.net(x.offers[1],true),34700);
assert.equal(M.stock(x).left,15);assert.equal(M.tradeSummary([x]).received,0);
reject(x,()=>M.putTrade(x,'sales',r('a1',7),'a'));
reject(x,()=>M.putTrade(x,'sales',r('a1',1,100,{day:'2026-04-02'}),'a'));
reject(x,()=>M.putTrade(x,'sales',r('a',1)));
M.putTrade(x,'sales',r('a1',4,9600,{fee:150,post:800}),'a');
assert.equal(M.stock(x).left,11);assert.deepEqual(x.offers.map(y=>y.qty),[2,11]);
assert.equal(M.tradeSummary([x]).received,8650);assert.equal(M.tradeSummary([x]).delta,650);
reject(x,()=>M.putTrade(x,'sales',r('too_many',12)));
reject(x,()=>M.putTrade(x,'offers',r('a',12)));
reject(x,()=>M.putTrade(x,'sales',r('none',1),'missing'));
reject(x,()=>M.putTrade(x,'sales',r('a1',16)));
reject(x,()=>M.put(db(x),{...x,qty:14}));
M.putTrade(x,'sales',r('b1',11,25300,{platform:'QQ群',day:'2026-08-01',ship:'extra',buyerPost:800,post:600}),'b');
assert.deepEqual(M.stock(x),{qty:15,moved:15,left:0,received:34150,ads:0,deals:2});
M.removeTrade(x,'sales','b1');
assert.deepEqual(M.stock(x),{qty:15,moved:4,left:11,received:8650,ads:0,deals:1});
const original=M.copy(x);
for(const bad of [{id:''},{id:'Bad'},{platform:''},{platform:' '},{platform:'x'.repeat(81)},{day:'2026-02-28'},
 {day:'2026-06-31'},{qty:-1},{qty:2.5},{qty:0},{fen:null},{fen:0.2},{fen:-1},{fen:1e10},{fee:-10},
 {fee:'1'},{ship:'unknown'},{ship:'included',buyerPost:10},{ship:'local',post:10},{note:'a'.repeat(501)}]){
 reject(x,()=>M.putTrade(x,'sales',r('bad',1,100,bad)));
}
assert.deepEqual(original,x);
for(const bad of [{qty:0},{qty:1.1},{qty:null},{qty:'15'},{sales:[x.sales[0],x.sales[0]]},{offers:[r('a',12)]},{offers:{}},{sales:null}])
 assert.throws(()=>M.validate(db({...x,...bad})));
const gift=make(1,0);
M.putTrade(gift,'sales',r('s',1,0,{post:850,fee:25,note:'  =1+2',platform:'＠someone'}));
assert.equal(M.tradeSummary([gift]).delta,-875);
const csv=M.tradeCsv(db(gift));
assert.ok(csv.includes('"待卖"')===false&&csv.includes('"已售"')&&csv.includes('"\'  =1+2"')&&csv.includes('"\'＠someone"')&&csv.includes('"-8.75"'));
assert.equal(M.tradeSummary([{...gift,deleted:1}]).qty,0);
const assigned=M.tradeSummary([{...gift,group:'shared'}]);
assert.equal(assigned.paid,0);assert.equal(assigned.delta,-875);assert.equal(assigned.estimated,1);
for(const unknown of [{...gift,group:'shared',fen:null},{...gift,fen:null}]){
 const t=M.tradeSummary([unknown]);assert.equal(t.delta,null);assert.equal(t.paid,null);assert.equal(t.received,-875);
}
const thirds=make(3);
for(const month of [7,5,6])M.putTrade(thirds,'sales',r('s'+month,1,3900,{day:'2026-0'+month+'-05'}));
assert.deepEqual(M.saleRows(thirds).map(z=>z.paid),[3333,3334,3333]);
assert.equal(M.tradeSummary([thirds],'2026-06').paid,3334);
for(const n of [2,3,5,8,11,15,89,239,99999])for(const price of [1,9,100,999,9999999999]){
 const row=make(n,price);let k=0,left=n;
 while(left){
   const amount=Math.min(left,Math.max(1,Math.ceil(left/3)));
   M.putTrade(row,'sales',r('s'+(++k),amount,100));left-=amount;
 }
 assert.equal(M.tradeSummary([row]).paid,price);
 assert.equal(M.tradeSummary([row]).delta,k*100-price);
 assert.equal(M.sum([row]).fen,price);assert.equal(M.stock(row).left,0);
}
console.log('PASS legacy single, stale draft, 2 platforms, oversale protection, fee/net, negative totals, dates, exact rounding, CSV, corrupt input');
