import assert from 'node:assert/strict';
import {deriveCountDemand,summarizeCounts} from './src/count-demand.mjs';
import {buildPurchasePlan} from './src/stock-intelligence.mjs';
import {promotionReasons} from './src/promotion-alerts.mjs';
import {analyzeTurnover} from './src/turnover.mjs';
const now=Date.parse('2026-12-05T15:00:00Z'),date='2026-12-05',day=86400000;
const p={id:'manual-a',code:'123',name:'Metformina',lab:'Prati',strength:'500 mg',form:'30 comprimidos',expiry:'2035-01-01',lot:'A',closed:0,open:0,loose:1000,shelf:0,strips:0,perBox:50,stripsPerPack:1,pillsPerStrip:30,min:0,target:0};
let n=0;const row=(type,b,a,d,reason='Conferência física')=>({id:String(++n),product_id:p.id,expected_revision:n,type,reason,before_data:JSON.stringify({...p,loose:b}),after_data:JSON.stringify({...p,loose:a}),created_at:new Date(now-d*day).toISOString()});
let rows=[row('create',0,1000,10),row('adjust',1000,600,6),row('receive',600,800,5),row('adjust',800,200,0)];
let c=summarizeCounts(deriveCountDemand(rows,[],now).get(p.id),now);
assert.equal(c.estimatedPacks,1000);assert.equal(c.days,10);assert.equal(c.estimated,30000);
const stock={...p,loose:200};const f={key:p.code,days:c.days,sold:c.estimated,estimatedSold:c.estimated,registeredSold:0,demandSource:'counts'};
let plan=buildPurchasePlan([stock],[f],[],[],[],date)[0];assert.equal(plan.mean,100);assert.equal(plan.remaining,2);assert.equal(plan.status,'urgente');assert.equal(plan.provisional,true);assert.ok(plan.suggested>0);
const low={...stock,id:'low',code:'456',name:'Shampoo',loose:50};const lowC={...c,estimatedPacks:1,estimated:30,days:10,months:{'2026-12':1}};
const turn=analyzeTurnover([{...stock,packs:200},{...low,packs:50}],[{id:p.id,months:{},first:rows[0].created_at,lastSale:null,hasRecorded:false,count:c},{id:low.id,months:{},first:rows[0].created_at,lastSale:null,hasRecorded:false,count:lowC}],now);
assert.equal(turn.find(x=>x.key==='123').status,'Alto giro');assert.equal(turn.find(x=>x.key==='456').status,'Baixo giro');
assert.ok(promotionReasons(low,{countBased:true,countDays:10,daily:.1},date).some(x=>x.key==='excess-count'));
const overlap=[{key:p.code,created_at:new Date(now-8*day).toISOString(),reconciled_at:new Date(now-7*day).toISOString()}];
assert.equal(summarizeCounts(deriveCountDemand(rows,overlap,now).get(p.id),now).estimatedPacks,600);
assert.equal(summarizeCounts(deriveCountDemand([row('adjust',100,50,3),row('adjust',50,25,0,'Perda / avaria')],[],now).get(p.id),now).estimatedPacks,0);
assert.equal(summarizeCounts(deriveCountDemand([row('create',0,100,12),row('sell',100,60,6),row('adjust',60,60,0)],[],now).get(p.id),now).estimatedPacks,0);
const z=summarizeCounts(deriveCountDemand([row('create',0,100,31),row('adjust',100,100,0)],[],now).get(p.id),now);assert.equal(z.zeroDays,30);
assert.equal(analyzeTurnover([{...stock,packs:200}],[{id:p.id,months:{},first:'2025-01-01',lastSale:null,hasRecorded:false,count:summarizeCounts(null,now)}],now)[0].status,'Histórico insuficiente');
console.log('COUNT_DEMAND=true; no sales, receipts accounted, forecast, high/low turnover, promotions, pending sales exclusion, losses, zero observations and insufficient history.');

// R45: no consumption from inline corrections, transfers, unclassified edits
// or a rapid recount, while periodic counts remain usable.
for(const reason of ['Inventário físico por prateleira comercial e estoque — manual — contagem confirmada','Inventário físico por prateleira comercial e estoque — manual — contagem confirmada — correção de cadastro e saldo','Conferência física — dados cadastrais conferidos','Transferência interna','Ajuste administrativo']) {
 const v=summarizeCounts(deriveCountDemand([row('create',0,1000,10),row('adjust',1000,39,0,reason)],[],now).get(p.id),now);assert.equal(v.estimatedPacks,0,reason);
}
const rapid=summarizeCounts(deriveCountDemand([row('create',0,1000,.001),row('adjust',1000,39,0)],[],now).get(p.id),now);assert.equal(rapid.estimatedPacks,0);assert.equal(rapid.days,0);
const periodic=summarizeCounts(deriveCountDemand([row('create',0,1000,8),row('adjust',1000,950,0,'Inventário físico por prateleira comercial e estoque — manual — contagem confirmada — conferência periódica')],[],now).get(p.id),now);assert.equal(periodic.estimatedPacks,50);assert.equal(periodic.days,8);
console.log('R45_COUNT_GUARD=true; historic ambiguous joint edits, explicit correction, transfers and rapid recounts excluded; periodic physical counts preserved.');

// Run the actual forecast SQL with historical sale conversions and current
// corrected packaging factors, without altering any production database.
const {DatabaseSync}=await import('node:sqlite'),{stockForecast}=await import('./src/extras.mjs');
const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE products(id TEXT,data TEXT); CREATE TABLE movements(id TEXT,product_id TEXT,type TEXT,unit TEXT,quantity INTEGER,before_data TEXT,after_data TEXT,created_at TEXT,reason TEXT,expected_revision INTEGER,batch_id TEXT);');
const current={...p,loose:39,perBox:1,stripsPerPack:1,pillsPerStrip:1},old={...current,loose:1000,stripsPerPack:2,pillsPerStrip:30};
db.prepare('INSERT INTO products VALUES(?,?)').run(p.id,JSON.stringify(current));const add=(id,type,unit,qty,b,a,age,reason)=>db.prepare('INSERT INTO movements VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,p.id,type,unit,qty,JSON.stringify(b),JSON.stringify(a),new Date(Date.now()-age*day).toISOString(),reason,Number(id),id);
add('1','create','pack',1000,{...old,loose:0},old,8.1,'Recebimento inicial');
add('2','sell','pack',3,old,{...old,loose:997},2,'Venda');
add('3','sell','strip',2,{...old,loose:997,strips:2},{...old,loose:997,strips:0},1,'Venda');
add('4','adjust','physical',0,old,current,.001,'Inventário físico por prateleira comercial e estoque — manual — contagem confirmada — correção de cadastro e saldo');
const stmt=(_env,sql,...args)=>({all:async()=>({results:db.prepare(sql).all(...args)}),first:async()=>db.prepare(sql).get(...args)||null});
const [f45]=await stockForecast({}, {stmt,one:(env,sql,...args)=>stmt(env,sql,...args).first(),today:()=>date});
assert.equal(f45.sold,4);assert.equal(f45.registeredSold,4);assert.equal(f45.estimatedSold,0);assert.equal(f45.days,8);assert.equal(f45.daily,.5);assert.equal(f45.stock,39);assert.equal(buildPurchasePlan([current],[f45],[],[],[],date)[0].suggested,0);db.close();
console.log('R45_SALE_CONVERSION=true; actual SQL preserves historical pack/strip equivalents after conversion edit; no fictitious consumption.');
