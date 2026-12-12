const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('public/central.js','utf8'),a=src.indexOf('function pendingReceiptRows('),b=src.indexOf('async function labelReadingsView(',a),c=src.indexOf('function managementSections('),d=src.indexOf('async function completeStockReport(',c);
const ctx={stockPlan:()=>({expiry:[{name:'A vencer',lot:'A',expiry:'2027-01-01',days:29,packs:12}],expired:[],replenish:[{name:'Repor',lot:'B',suggested:5}]})};vm.createContext(ctx);vm.runInContext(src.slice(a,b)+src.slice(c,d),ctx);
const rows=ctx.pendingReceiptRows([{id:'x',created_at:'2026-12-03',payload:JSON.stringify({labelReadings:[{name:'Losartana',qty:'1',perBox:'60'}]})}]);assert.equal(rows[0].physicalPacks,60);assert.equal(rows[0].pending,true);
const recovered=ctx.pendingReceiptRows([{id:'x',created_at:'2026-12-03',payload:JSON.stringify({labelReadings:[{qty:'1'}]}),resolved:JSON.stringify([{key:'pending-label:x:0',batchId:'y'}])}]);assert.equal(recovered[0].pending,false);
const sections=ctx.managementSections([],[],[{name:'Comprar',status:'urgente',stock:0,suggested:5,remaining:0,days:2,rotation:'Aprendendo'}],rows,'2026-12-03');assert.equal(sections.length,9);assert.equal(sections[0].rows[0][0],'A vencer');assert.equal(sections[3].rows[0][0],'Comprar');assert.equal(sections[8].rows[0][4],60);console.log('MANAGEMENT_REPORT=true; named actionable sections and pending physical balance.');

const archivedRows=[
 {id:'discarded',created_at:'2026-12-03',payload:JSON.stringify({labelReadings:[{name:'Metformina',qty:'1',perBox:'50'}]}),resolved:JSON.stringify([{key:'pending-label:discarded:0',batchId:'audit1',discarded:1}])},
 {id:'regularized',created_at:'2026-12-03',payload:JSON.stringify({labelReadings:[{name:'Losartana',qty:'1',perBox:'60'}]}),resolved:JSON.stringify([{key:'pending-label:regularized:0',batchId:'new-receipt'}])},
 {id:'still-active',created_at:'2026-12-03',payload:JSON.stringify({labelReadings:[{name:'Pendente',qty:'1',perBox:'10'}]})},
 {id:'canceled',created_at:'2026-12-03',canceled:1,payload:JSON.stringify({labelReadings:[{name:'Cancelado',qty:'1',perBox:'10'}]})}
];
const posted=[{batch_id:'new-receipt',created_at:'2026-12-03',quantity:1,unit:'box',after_data:JSON.stringify({name:'Losartana',perBox:60})},{batch_id:'valid-2',created_at:'2026-12-03',quantity:1,unit:'box',after_data:JSON.stringify({name:'Metformina',perBox:50})},{batch_id:'valid-3',created_at:'2026-12-03',quantity:1,unit:'box',after_data:JSON.stringify({name:'Glifage',perBox:110})},{batch_id:'canceled-posted',created_at:'2026-12-03',canceled:1,quantity:1,unit:'box',after_data:JSON.stringify({name:'Estornado'})}];
const active=ctx.receiptHistoryRows(posted,archivedRows);assert.equal(active.length,4);assert.ok(!active.some(x=>['discarded','regularized','canceled','canceled-posted'].includes(x.batchId)));
const audit=ctx.receiptHistoryRows(posted,archivedRows,true);assert.equal(audit.length,4);assert.ok(audit.some(x=>x.batchId==='discarded'&&x.status==='Descartado — duplicidade confirmada'));assert.ok(!audit.some(x=>x.active));console.log('ACTIVE_RECEIPT_HISTORY=true; discarded, canceled and converted rows excluded from active list and exports, separately retained for administrative audit.');

const source=src,cs=source.indexOf('function reportCurrentStock('),ce=source.indexOf('function downloadStockPdf(',cs),hs=source.indexOf('function reportPhysicalGroups('),he=source.indexOf('function reportCategoryRows(',hs);
const helpers=new Function('Core',source.slice(cs,ce)+source.slice(hs,he)+';return {reportCurrentStock,reportPhysicalSelection};')(require('./public/core.js'));
const p=(name,code,n,extra={})=>({name,code,lab:'Teste',strength:'50 mg',form:'comp',closed:0,perBox:50,open:0,loose:0,shelf:n,strips:0,stripsPerPack:2,pillsPerStrip:10,min:2,...extra});
const stock=[p('A','1',0),p('A','1',8),p('B','2',0),p('C','3',1),p('D','4',0,{strips:1}),p('E','5',0,{expiry:'2020-01-01',closed:1})];
assert.deepEqual(helpers.reportCurrentStock(stock).map(p=>p.name),['A','C','D','E']);
assert.deepEqual(helpers.reportPhysicalSelection(stock,'zero').map(p=>p.name),['B']);
assert.deepEqual(helpers.reportPhysicalSelection(stock,'low').map(p=>p.name),['C','D']);
assert.equal(helpers.reportPhysicalSelection([...stock,p('B','2',3)],'zero').length,0);
const pending=p('F','6',0,{manualInventory:true,perBox:null,stripsPerPack:null,pillsPerStrip:null,depotStrips:12,manualUncounted:['shelf']});
assert.deepEqual(helpers.reportCurrentStock([pending]).map(p=>p.name),['F']);
assert.equal(helpers.reportPhysicalSelection([pending],'zero').length,0);
assert.equal(helpers.reportPhysicalSelection([pending],'low').length,0);
assert.deepEqual(helpers.reportCurrentStock([p('G','7',0,{depotStrips:2})]).map(p=>p.name),['G']);
assert.ok(source.includes('downloadStockPdf(products));'));assert.ok(source.includes('data-section-pdf'));assert.ok(source.includes('reportCategoryRows'));
const monitor=fs.readFileSync('public/completion.js','utf8'),turn=fs.readFileSync('public/turnover.js','utf8');
for(const token of ['highTurn','lowTurn','noTurn','monitorTurn','reportPhysicalSelection'])assert.ok(monitor.includes(token));
assert.ok(turn.includes('const cat=val(\'turnFilter\'),selection=selected()'));assert.ok(turn.includes('Histórico insuficiente permanece separado'));
console.log('SPECIFIC_REPORTS=true; positive stock only, grouped zero/low physical balance, automatic reentry, filtered turnover PDF and per-section exports.');
