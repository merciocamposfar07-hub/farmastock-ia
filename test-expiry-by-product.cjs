const assert=require('node:assert/strict'),fs=require('node:fs'),Core=require('./public/core.js');
const s=fs.readFileSync('public/central.js','utf8'),cut=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b));
const helpers=cut('function stockScopeProduct(','function stockVariantGroups('),totals=cut('function reportStockTotals(','function reportStockSummaryLines(');
const norm=v=>String(v??'').toLowerCase(),base={name:'Busonid',active:'Budesonida',form:'Spray',lab:'Teste',classification:'Referência',closed:1,perBox:12,open:0,openBoxes:[],loose:0,shelf:5,strips:0,depotStrips:0,manualUncounted:[],fraction:false,stripsPerPack:1,pillsPerStrip:1,shelfConfirmedAt:'2026-12-17T00:00:00Z'};
const fixtures=[{...base,id:'32a',strength:'32 mcg/dose',code:'32',lot:'A',expiry:'2027-08-31'},{...base,id:'32b',strength:'32 mcg/dose',code:'32',lot:'B',expiry:'2027-10-31',closed:0,shelf:3},{...base,id:'32c',strength:'32 mcg/dose',code:'32',lot:'C',expiry:'',closed:0,shelf:1},{...base,id:'50a',strength:'50 mcg/dose',code:'50',lot:'D',expiry:'2027-08-31',perBox:13}];
const before=JSON.stringify(fixtures),els={},get=id=>els[id]??={innerHTML:'',textContent:''};
const bindings={};
const renderInventory=new Function('Core','e','$','val','db','render','field','sel','refresh','has','bind','pages','pendingReceiptRows','document','setTimeout','clearTimeout','reportNameNorm','reportStockTotals','stockSearchResults','stockMatches','catalogStockAliases','catalogAliasMatch','run',
helpers+cut('function stockVariantGroups(','async function catalogStockAliases(')+cut('async function inventory(','async function transferStockView(')+';let viewVersion=0,syncDraw;const navOpen=()=>{},labelReadingsView=()=>{},history=()=>{},smartStockView=()=>{},photoInventoryView=()=>{};return inventory;')
(Core,String,get,id=>id==='search'?'Busonid':'all',{products:fixtures},()=>{},()=>'',()=>'',async()=>{},()=>true,()=>{},async()=>[],()=>[],{querySelectorAll:()=>[]},()=>0,()=>{},norm,new Function(totals+';return reportStockTotals')(),pool=>({items:pool,near:false}),()=>true,async()=>[],()=>false,fn=>fn);
let pdf,xlsx;
const exportsFn=new Function('Core','reportMedicineGroups','has','reportProductBlock','salesDesignation','category','downloadTextPdf','saveReportWorkbook',helpers+totals+cut('function stockReportRows(','async function quickReportsView(')+';return exportSelectedStock;')(Core,products=>[{name:'Busonid',entries:products.map(p=>({p}))}],()=>true,(p,lines)=>({lines}),()=>'',()=>'',(...args)=>pdf=args,(...args)=>xlsx=args);
(async()=>{
 await renderInventory(false,'Busonid');const cards=get('results').innerHTML.split('<section class="stock-product">').slice(1);assert.equal(cards.length,2);
 assert.match(cards[0],/<h3>Busonid · 32 mcg\/dose[^<]*<\/h3><div class="stock-lot"><p class="stock-expiry"><strong>Validade: <time datetime="2027-08-31">31\/08\/2027/);
 assert.match(cards[1],/<h3>Busonid · 50 mcg\/dose[^<]*<\/h3><div class="stock-lot"><p class="stock-expiry"><strong>Validade: <time datetime="2027-08-31">31\/08\/2027/);
 assert.equal((cards[0].match(/class="stock-expiry"/g)||[]).length,3);assert.match(cards[0],/31\/10\/2027/);assert.match(cards[0],/Validade: A conferir/);assert.doesNotMatch(cards[1],/31\/10\/2027|Lote: C|Validade: A conferir/);
 assert.ok(cards[0].indexOf('31/10/2027')<cards[0].lastIndexOf('Detalhes e ações deste lote'));assert.doesNotMatch(cards.join(''),/Próxima validade|cartela/i);
 assert.match(cards[0],/Lote: B[\s\S]*?Embalagens inteiras de spray: 3/);assert.match(cards[1],/Lote: D[\s\S]*?Embalagens inteiras de spray: 13/);
 await exportsFn(fixtures,'Produto pesquisado','pdf');const blocks=pdf[2].filter(x=>x&&typeof x==='object'&&x.lines);assert.equal(blocks.length,4);
 assert.match(blocks[0].lines[0],/32 mcg/);assert.match(blocks[0].lines[1],/31\/08\/2027.*Lote: A/);assert.match(blocks[1].lines[1],/31\/10\/2027.*Lote: B/);assert.match(blocks[2].lines[1],/A conferir.*Lote: C/);assert.match(blocks[3].lines[0],/50 mcg/);assert.match(blocks[3].lines[1],/31\/08\/2027.*Lote: D/);
 await exportsFn(fixtures,'Produto pesquisado','xlsx');const rows=xlsx[2][0].rows;assert.deepEqual(rows.slice(1).map(r=>[r[2],r[6],r[7]]),[['32 mcg/dose','A','31/08/2027'],['32 mcg/dose','B','31/10/2027'],['32 mcg/dose','C','A conferir'],['50 mcg/dose','D','31/08/2027']]);
 const {buildPurchasePlan,consultStock}=await import('./src/stock-intelligence.mjs'),date='2026-12-17',result={asOf:date,rows:consultStock([{name:'Busonid'}],fixtures,buildPurchasePlan(fixtures,[],[],[],[],date),date),historySaved:true};
 assert.equal(result.rows[0].variants.length,2);assert.deepEqual(result.rows[0].variants.flatMap(g=>g.lots.map(l=>[l.strength,l.lot,l.expiry])),fixtures.map(p=>[p.strength,p.lot,p.expiry]));
 const smart=new Function('Core','e','$','val','render','bind','run','api','has','reportClassStyle','stockExport','saveReportWorkbook',helpers+totals+cut('function smartStockLotProfile(','async function purchaseIntelligenceView(')+';let viewVersion=0;return smartStockView;')(Core,String,get,()=> 'Busonid',()=>{},(id,fn)=>bindings[id]=fn,fn=>fn,async()=>result,()=>true,c=>[c],(...args)=>pdf=args,(...args)=>xlsx=args);
 smart();bindings.smartDirect();await bindings.smartQuery();const smartHTML=get('smartResults').innerHTML;assert.equal((smartHTML.match(/class="stock-expiry"/g)||[]).length,4);assert.equal((smartHTML.match(/Validade: 31\/08\/2027/g)||[]).length,2);assert.match(smartHTML,/Validade: 31\/10\/2027/);assert.match(smartHTML,/Validade: A conferir/);assert.doesNotMatch(smartHTML,/<summary>Lotes e validades/);
 bindings.smartPDF();assert.equal(pdf[2].filter(x=>x==='Validade: 31/08/2027').length,2);
 bindings.smartExcel();const sr=xlsx[2][0].rows;assert.deepEqual(sr.slice(1).map(r=>[r[1],r[4],r[6]]),rows.slice(1).map(r=>[r[2],r[6],r[7]]));
 assert.equal(JSON.stringify(fixtures),before);
 console.log('EXPIRY_BY_PRODUCT=true; distinct 32/50 doses, same expiry displayed independently, multiple lots, missing expiry, exact per-lot quantities, actual search and smart UI, PDF and Excel, no stock mutation.');
})().catch(e=>{console.error(e);process.exitCode=1});
