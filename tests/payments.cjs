'use strict';
const assert=require('node:assert/strict');
const M=require(require('fs').existsSync(__dirname+'/../site')?'../site/model.js':'../src/main/assets/ui/model.js');
const series=[{id:'ia',name:'初夏',alias:''},{id:'ib',name:'冬日',alias:''}];
const full=(id,role='',fen=1199)=>({...M.newItem(id,'ia','2025-12-25'),status:M.ARRIVED,role,fen,name:'纪念徽章'});
const a=full('ra','千帆，日和、 千帆',2010),b=full('rb','',3567),c=full('rc','CHIHAYA、千帆',721);
c.ip='ib';
const db={schema:1,series,items:[a,b,c]};
const find=f=>M.filter(M.active(db),{...M.defaultFilter(),...f},M.index(db));
assert.deepEqual(M.roleList([a,b]),{missing:1,entries:[{name:'千帆',count:1},{name:'日和',count:1}]});
assert.deepEqual(find({role:'千帆',ip:'ia'}),[a]);
assert.deepEqual(find({role:'帆'}),[]);assert.deepEqual(find({role:'chihaya'}),[c]);
assert.deepEqual(find({roleMissing:true}),[b]);
assert.equal(M.batch(db,['ra','rb'],{kind:'role',value:'千帆',mode:'empty'}),1);
assert.equal(a.role,'千帆，日和、 千帆');assert.equal(b.role,'千帆');
M.batch(db,['ra','rb'],{kind:'role',mode:'add',value:'日和'});
assert.equal(a.role,'千帆、日和');assert.equal(b.role,a.role);
M.batch(db,['rb'],{kind:'ip',ip:'ib'});assert.equal(b.ip,'ib');
const unmodified=M.copy(db);
for(const x of [{kind:'ip',ip:'missing'},{kind:'role',mode:'replace',value:'、'},{kind:'deposit',day:'2025-12-23'},{kind:'deposit',deposit:0},{kind:'settle',balance:10,day:'2026-02-20'}]){
  assert.throws(()=>M.batch(db,['ra','rb'],x));assert.deepEqual(db,unmodified);
}
M.batch(db,['ra','rb'],{kind:'deposit',day:'2026-01-03',due:'2026-04-10'});
assert.equal(M.sum(find({state:'arrived'})).count,1);
assert.equal(M.sum(find({state:'pending'})).count,0);assert.equal(M.sum(find({payment:'owing'})).fen,5577);
assert.deepEqual(find({payment:'deposit'}),[a,b]);assert.equal(M.unitCost(a),null);
assert.equal(M.sum(M.cashRows([a,b],'2025')).fen,0);
assert.equal(M.sum(find({...M.range('2025'),basis:'order'})).fen,6298);
assert.equal(M.sum(find({...M.range('2026-01'),basis:'paid'})).fen,5577);
M.batch(db,['ra'],{kind:'deposit',balance:4101});
const modified=M.copy(db);
for(const change of [{kind:'settle',day:'2026-04-04'},{kind:'settle',day:'2026-01-02',balance:1200}]){
  assert.throws(()=>M.batch(db,['ra','rb'],change));assert.deepEqual(modified,db);
}
M.batch(db,['rb'],{kind:'deposit',balance:10002});
M.batch(db,['ra','rb'],{kind:'settle',day:'2026-04-03'});
M.validate(db);assert.equal(M.sum(M.cashRows(db.items,'2026-04')).fen,14103);
assert.equal(M.sum(M.cashRows(db.items,'2026')).fen,19680);
assert.equal(M.sum(db.items).fen,20401);
assert.equal(M.sum(db.items).waiting,2);assert.equal(M.unitCost(a),6111);
assert.deepEqual(find({payment:'settled'}),[a,b]);assert.equal(find({payment:'owing'}).length,0);
assert.throws(()=>M.batch(db,['ra'],{kind:'settle',day:'2026-04-10',balance:99}));
assert.match(M.csv(db),/实付尾款/);assert.match(M.csv(db),/"41.01","2026-04-03"/);
const split=M.copy(db);M.setPayment(split.items[0],{deposit:1,day:'2025-12-31',balance:1,due:'',paid:'2026-01-01'});
assert.equal(M.cashRows(split.items,'2025')[0].fen,1);assert.equal(M.cashRows(split.items,'2026')[0].fen,1);
assert.equal(M.cashRows(split.items,'')[0].fen,2);
for(const bad of [{balance:null},{paid:'2025-01-01'},{deposit:0},{day:'2026-02-30'},{deposit:6999},{due:'abc'}]){
  const d=M.copy(db);Object.assign(d.items[0].pre,bad);assert.throws(()=>M.validate(d));
}
const g={schema:1,series,items:[{...full('x'),group:'g'},{...full('y'),group:'g'}]};
assert.throws(()=>M.batch(g,['x'],{kind:'ip',ip:'ib'}));
assert.throws(()=>M.batch(g,['x','y'],{kind:'deposit'}));
M.batch(g,['x','y'],{kind:'ip',ip:'ib'});M.validate(g);
assert.equal(M.sum(g.items).fen,1199);assert.equal(g.items[1].ip,'ib');
console.log('PASS roles, mixed batch atomicity, date and arrival rules, cross-month and cross-year cash, grouped rows, CSV and validation');
