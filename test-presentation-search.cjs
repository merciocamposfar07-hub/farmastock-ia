const assert=require('node:assert/strict'),fs=require('node:fs'),Core=require('./public/core.js');
const s=fs.readFileSync('public/central.js','utf8'),cut=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b));
const helpers=cut('function stockScopeProduct(','function stockVariantGroups('),totals=cut('function reportStockTotals(','function reportStockSummaryLines(');
const smart=cut('function smartStockLotProfile(','function smartStockView(');
const f=new Function('Core',helpers+totals+smart+';return {stockSummaryText,stockPhysicalText,stockUnitConflict,smartStockConsolidated,smartStockConsolidatedLines};')(Core);
const spray={id:'aerodini-fixture',name:'AERODINI 100MCG/JATO SPRAY C/200 DOSES',form:'SPRAY C/200 DOSES',strength:'100MCG/JATO',lab:'TEUTO',lot:'TESTE',expiry:'2027-06-30',closed:1,perBox:100,open:0,openBoxes:[],loose:0,shelf:0,strips:0,depotStrips:0,manualUncounted:['strips','depotStrips'],fraction:false,stripsPerPack:1,pillsPerStrip:1,shelfConfirmedAt:'2026-12-17T00:00:00Z'};
const original=JSON.stringify(spray);
assert.equal(f.stockSummaryText([spray],'depot'),'Embalagens inteiras de spray: 100');
assert.equal(f.stockSummaryText([spray],'shelf'),'Embalagens inteiras de spray: 0');
assert.equal(f.stockSummaryText([spray]),'Embalagens inteiras de spray: 100');
for(const scope of ['depot','shelf'])assert.doesNotMatch(f.stockPhysicalText(spray,scope).join(' '),/cartela/i);
for(const form of ['aerossol','gotas','xarope','pomada','creme','gel','ampola','solução','sachê','frasco','fralda'])assert.equal(Core.stockUnitProfile({...spray,name:'Teste',form,fraction:true}).cartelas,false,form);
const tablets={...spray,id:'tablet',name:'Dipirona',form:'Comprimidos em cartela',fraction:true,strips:3,depotStrips:2,manualUncounted:[]};
assert.match(f.stockSummaryText([tablets]),/Cartelas avulsas: 5/);assert.match(f.stockPhysicalText(tablets,'shelf').join(' '),/Cartelas avulsas de embalagens abertas: 3/);
const bottle={...tablets,form:'Comprimidos em frasco',strips:0,depotStrips:0};
assert.doesNotMatch(f.stockSummaryText([bottle]),/cartela/i);
const capsule={...spray,name:'Alenia',form:'60 cápsulas duras',fraction:false};assert.doesNotMatch(f.stockSummaryText([capsule]),/cartela/i);
const wrong={...spray,strips:4,fraction:true};assert.doesNotMatch(f.stockSummaryText([wrong]),/cartela/i);assert.match(f.stockSummaryText([wrong]),/Divergência de unidade/);assert.equal(wrong.strips,4);
assert.match(f.stockSummaryText([spray,tablets]),/Cartelas avulsas: 5/);assert.equal(JSON.stringify(spray),original);assert.equal(Core.balance(spray),100);
const lot={...spray,valid:true,openBoxCount:0,shelfConfirmed:true};
const t=f.smartStockConsolidated({variants:[{name:spray.name,form:spray.form,lots:[lot]}]});assert.equal(t.total,100);assert.equal(t.cartelas,false);assert.doesNotMatch(f.smartStockConsolidatedLines(t).join(' '),/cartela/i);
const t2=f.smartStockConsolidated({variants:[{name:tablets.name,form:tablets.form,lots:[{...tablets,valid:true,openBoxCount:0,shelfConfirmed:true}]}]});assert.equal(t2.cartelas,true);assert.equal(t2.strips,3);
const t3=f.smartStockConsolidated({variants:[{name:spray.name,form:spray.form,lots:[{...wrong,valid:true,openBoxCount:0,shelfConfirmed:true}]}]});assert.equal(t3.unitConflict,true);assert.doesNotMatch(f.smartStockConsolidatedLines(t3).join(' '),/cartela/i);
const fixtures=[spray,tablets];
let pdf=null,xlsx=null;
const groups=products=>[{name:'Grupo',entries:products.map(p=>({p}))}];
// Exercise the actual inventory search rendering, not just its helper.
const els={},get=id=>els[id]??={innerHTML:'',textContent:'',oninput:null,onchange:null};
const renderInventory=new Function('Core','e','$','val','db','render','field','sel','refresh','has','bind','pages','pendingReceiptRows','document','setTimeout','clearTimeout','reportNameNorm','reportStockTotals','stockSearchResults','stockMatches','catalogStockAliases','catalogAliasMatch','run','today','api',
 helpers+cut('function stockVariantGroups(','async function catalogStockAliases(')+cut('async function inventory(','async function transferStockView(')+';let viewVersion=0,syncDraw;const navOpen=()=>{},labelReadingsView=()=>{},history=()=>{},smartStockView=()=>{},photoInventoryView=()=>{};return inventory;')
 (Core,String,get,id=>id==='search'?'Aerodini':'all',{products:[{...spray,fraction:true}]},()=>{},()=>'',()=>'',async()=>{},()=>true,()=>{},async()=>[],()=>[],{querySelectorAll:()=>[]},()=>0,()=>{},v=>String(v??'').toLowerCase(),
 new Function(totals+';return reportStockTotals')(),(pool)=>({items:pool,near:false}),()=>true,async()=>[],()=>false,fn=>fn,()=> '2026-12-17',async()=>[]);
const exportsFn=new Function('Core','reportMedicineGroups','has','reportProductBlock','salesDesignation','category','downloadTextPdf','saveReportWorkbook',helpers+totals+cut('function stockReportRows(','async function quickReportsView(')+';return exportSelectedStock;')(Core,groups,()=>true,(p,lines)=>({lines}),()=>'',()=>'',(...args)=>pdf=args,(...args)=>xlsx=args);
(async()=>{
 await renderInventory(false,'Aerodini');assert.match(get('results').innerHTML,/100 embalagens de spray/);assert.doesNotMatch(get('results').innerHTML,/cartela|data-op="openpack"/i);assert.match(get('results').innerHTML,/30\/06\/2027/);
 await exportsFn([spray],'Produto pesquisado','pdf');assert.doesNotMatch(JSON.stringify(pdf),/cartela/i);assert.match(JSON.stringify(pdf),/spray/i);assert.match(JSON.stringify(pdf),/100/);
 await exportsFn([spray],'Produto pesquisado','xlsx');assert.doesNotMatch(JSON.stringify(xlsx),/cartela/i);assert.match(JSON.stringify(xlsx),/spray/i);
 await exportsFn(fixtures,'Produtos','xlsx');assert.match(JSON.stringify(xlsx),/Cartelas/);assert.match(JSON.stringify(xlsx),/Não se aplica/);
 assert.equal(JSON.stringify(spray),original);
 console.log('PRESENTATION_SEARCH=true; Aerodini 100 packages/0 commercial, no blister fields; liquid, cosmetic, bottle, capsule; confirmed blisters, legacy anomaly, qualified PDF/XLSX and smart totals; unchanged physical stock.');
})().catch(e=>{console.error(e);process.exitCode=1});
