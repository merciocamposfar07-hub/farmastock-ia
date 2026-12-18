import assert from 'node:assert/strict';
import {buildPurchasePlan,consultStock,interpretStock,matchesRequest} from './src/stock-intelligence.mjs';
const date='2026-12-03',p={id:'a',name:'Metformina 500 mg',active:'metformina',strength:'500 mg',form:'30 comprimidos',lab:'Lab A',code:'123',lot:'L1',expiry:'2030-01-01',closed:1,perBox:10,open:0,loose:0,shelf:2,strips:0,stripsPerPack:3,pillsPerStrip:10,min:0,target:0};
const other={...p,id:'b',code:'456',name:'Metformina 850 mg',strength:'850 mg',shelf:0,closed:0};const old={...p,id:'c',lot:'L2',expiry:'2026-12-01',closed:10,shelf:0};const prods=[p,other,old];const vendors=[{product_id:'a',supplier:'Fabricante A',distributor:'Distribuidora A',created_at:'2026-12-03'},{product_id:'a',supplier:'Fornecedor antigo',created_at:'2026-12-01'}];
let plan=buildPurchasePlan(prods,[],vendors,[],[],date);
assert.equal(plan.find(g=>g.key==='123').stock,12);assert.equal(plan.find(g=>g.key==='123').mean,null);assert.equal(plan.find(g=>g.key==='123').rotation,'Aprendendo');assert.equal(plan.find(g=>g.key==='456').status,'urgente');assert.equal(plan.find(g=>g.key==='123').vendor,'Distribuidora A');
assert.ok(matchesRequest(p,{name:'Metformina 0,5 g com 30 comprimidos'}));assert.ok(!matchesRequest(p,{name:'Metformina 850 mg'}));assert.ok(!matchesRequest(p,{name:'Metformina 500 mg com 60 comprimidos'}));
const rows=consultStock([{name:'Metformina 500 mg'},{name:'Metformina 850 mg'},{name:'Desconhecido'}],prods,plan,date);assert.equal(rows[0].variants.length,1);assert.equal(rows[0].variants[0].shelf,2);assert.equal(rows[0].variants[0].expired,100);assert.equal(rows[1].variants[0].stock,0);assert.equal(rows[2].status,'not-inventoried');
const early=buildPurchasePlan(prods,[{key:'123',days:3,sold:270,daily:90}],vendors,[],[],date).find(g=>g.key==='123');assert.equal(early.mean,null);assert.equal(early.remaining,null);assert.equal(early.demandReady,false);assert.equal(early.suggested,0);assert.equal(early.status,'acompanhar');
plan=buildPurchasePlan(prods,[{key:'123',days:7,sold:630,daily:90,demandSource:'sales'}],vendors,[{code:'123',expected:20,received:0,delivery:'2026-12-04'}],[{supplier:'Distribuidora A',days:2}],date);
const a=plan.find(g=>g.key==='123');assert.equal(a.mean,3);assert.equal(a.remaining,4);assert.equal(a.buyDate,date);assert.equal(a.lead,2);assert.equal(a.beforeDeadline,20);assert.equal(a.suggested,1);assert.equal(a.provisional,false);
// Reproduce the screenshot: 39 packages, an immature rate that formerly
// projected roughly 23,752 packages. No forecast until seven days observed.
const thirtyNine={...p,closed:0,loose:39,shelf:0,min:0,target:0};
for(const days of [.001,1,6.99]){const x=buildPurchasePlan([thirtyNine],[{key:p.code,days,sold:23791/12*days*30,demandSource:'counts'}],[],[],[],date)[0];assert.equal(x.stock,39);assert.equal(x.rotation,'Aprendendo');assert.equal(x.demandReady,false);assert.equal(x.status,'acompanhar');assert.equal(x.suggested,0);assert.equal(x.mean,null);assert.equal(x.remaining,null);}
const empty=buildPurchasePlan([{...thirtyNine,loose:0}],[{key:p.code,days:1,sold:999999}],[],[],[],date)[0];assert.equal(empty.status,'urgente');assert.equal(empty.suggested,2);assert.equal(empty.purchaseBasis,'minimum');
console.log('R45_PURCHASE_GUARD=true; 39 packages not critical on immature forecast; real zero still urgent; seven-day forecast and supplier orders preserved.');
const mock=await interpretStock({GEMINI_API_KEY:'mock'},{nonConfidential:true,audio:{mimeType:'audio/ogg',data:'YWJj'}},async(url,req)=>{assert.equal(JSON.parse(req.body).contents[0].parts[1].inlineData.mimeType,'audio/ogg');return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({transcript:'Dipirona',requests:[{name:'Dipirona',strength:'500 mg'}]})}]}}]})});assert.equal(mock.requests[0].strength,'500 mg');await assert.rejects(()=>interpretStock({},{nonConfidential:false}),e=>e.status===400);
console.log('STOCK_INTELLIGENCE_UNIT=true; cold start, progressive demand, distinct doses and package sizes, expired stock, supplier, pending orders, audio mock.');

const pending={...p,classification:'Medicamento (categoria a confirmar)',closed:6,perBox:10,shelf:0};const corrected={...pending,classification:'Genérico'};
const lookup=q=>consultStock([{name:'Metformina 500 mg'}],q,buildPurchasePlan(q,[],[],[],[],date),date)[0].variants[0];
assert.equal(lookup([pending]).classification,pending.classification);assert.equal(lookup([corrected]).classification,'Genérico');assert.equal(lookup([corrected]).stock,60);assert.equal(lookup([corrected]).lots[0].id,p.id);assert.equal(lookup([corrected,{...old,classification:'Similar'}]).classification,'Classificações diferentes — conferir por lote');assert.equal(lookup([corrected,{...old,classification:'Similar'}]).lots[1].classification,'Similar');
console.log('SMART_CLASSIFICATION=true; corrected current class, mixed lots not misclassified, unchanged physical stock.');

const physical=[{...p,closed:3,perBox:100,open:18,openBoxes:[18],loose:5,shelf:2},{...p,id:'different-size',lot:'L3',closed:2,perBox:50,open:7,openBoxes:[7],loose:0,shelf:0},old];
const beforePhysical=JSON.stringify(physical),boxResult=lookup(physical);
assert.equal(boxResult.closed,5);assert.equal(boxResult.closedPacks,400);
assert.deepEqual(boxResult.boxSizes,[{perBox:50,count:2},{perBox:100,count:3}]);
assert.equal(boxResult.open,25);assert.equal(boxResult.openBoxCount,2);assert.equal(boxResult.loose,5);assert.equal(boxResult.depot,430);
assert.equal(boxResult.lots.find(l=>l.id==='c').valid,false);
assert.equal(boxResult.lots.find(l=>l.id==='a').closed,3);
assert.equal(lookup([{...physical[0],openBoxes:null}]).openBoxCount,null);
assert.equal(JSON.stringify(physical),beforePhysical);
console.log('SMART_PHYSICAL_BOXES=true; exact carton count, mixed capacities, opened cartons, legacy unknown, expired separation, no stock mutation.');
