const assert=require('node:assert/strict'),fs=require('node:fs');
const s=fs.readFileSync('public/central.js','utf8'),c=fs.readFileSync('public/completion.js','utf8');
const share=s.split('\n').find(l=>l.startsWith('function stockShareText('));
let opened;const f=new Function('window',share+';return stockShareText;')({open:(...args)=>opened=args});f('Dipirona 500 mg\nPrateleira: 5');assert.equal(new URL(opened[0]).searchParams.get('text'),'Dipirona 500 mg\nPrateleira: 5');assert.equal(new URL(opened[0]).hostname,'wa.me');assert.equal(opened[2],'noopener,noreferrer');
for(const id of ['smartRecord','smartAttach','smartQuery','smartDirect','smartShare','purchasePDF','purchaseExcel'])assert.ok(s.includes(id));assert.ok(c.includes('monitorPurchases'));assert.ok(s.includes('Não localizado no cadastro — não significa estoque zerado.'));
console.log('STOCK_INTELLIGENCE_UI=true; shared menu, WhatsApp link payload, recording and attach controls, review and reports.');

for(const token of ['smartHistory','smartHistoryRefresh','smartExcel','stock-intelligence/history','Classificação atual:','Classificação na consulta:','lines.push(name,cls,...dates,desc'])assert.ok(s.includes(token),token);
console.log('SMART_HISTORY_UI=true; history, current and original labels, PDF and Excel paths.');

for(const token of ['lines.push(name,cls,...dates,desc,boxInfo',"boxInfo.split(' | ')","desc.split(' | ')",'Caixas fechadas: ','Embalagens em caixas abertas: ','l.closed*l.perBox'])assert.ok(s.includes(token),token);
console.log('SMART_BOXES_UI=true; display, shared summary and spreadsheet include physical carton data.');

const physicalStart=s.indexOf("[...boxInfo.split(' | '),...desc.split(' | ')]"),physicalEnd=s.indexOf(".join('')",physicalStart)+9;
assert.ok(physicalStart>=0);const renderPhysical=new Function('boxInfo','desc','e','return '+s.slice(physicalStart,physicalEnd));
assert.equal(renderPhysical('Caixas fechadas: 3 | Embalagens em caixas fechadas: 300','Prateleira: 0 | Depósito: 300 embalagens',x=>x),'<p><strong>Caixas fechadas:</strong> 3</p><p><strong>Embalagens em caixas fechadas:</strong> 300</p><p><strong>Prateleira:</strong> 0</p><p><strong>Depósito:</strong> 300 embalagens</p>');
console.log('SMART_PHYSICAL_VERTICAL=true; independent paragraph for each quantity.');

const consolidatedStart=s.indexOf('function smartStockLotProfile('),consolidatedEnd=s.indexOf('function smartStockView(',consolidatedStart);
const totalsFn=new Function('Core',s.slice(consolidatedStart,consolidatedEnd)+';return {smartStockConsolidated,smartStockConsolidatedLines};')(require('./public/core.js'));
const carton={id:'one',valid:true,closed:3,perBox:100,open:0,loose:0,shelf:0,strips:0,openBoxCount:0,shelfConfirmed:false};
const otherCarton={...carton,id:'two',closed:1};
const grouped={variants:[{name:'LOSARTANA POTASSICA 50MG COMPRIMIDO REVESTIDO',lots:[carton]},{name:'LOSARTANA POTASSICA 50MG COMP REV C30',lots:[otherCarton]}]};
const original=JSON.stringify(grouped),tot=totalsFn.smartStockConsolidated(grouped);
assert.equal(tot.closed,4);assert.equal(tot.closedPacks,400);assert.equal(tot.total,400);assert.deepEqual(tot.sizes,[[100,4]]);assert.equal(tot.shelfConfirmed,false);assert.equal(JSON.stringify(grouped),original);
const summary=totalsFn.smartStockConsolidatedLines(tot);
assert.ok(summary.includes('TOTAL GERAL REGISTRADO: 400 embalagens comerciais inteiras'));
const mixed=totalsFn.smartStockConsolidated({variants:[{form:'comprimidos em cartela',lots:[carton,carton,{...otherCarton,perBox:50,open:18,openBoxCount:1,loose:3,shelf:2,strips:4},{...carton,id:'expired',valid:false}]}]});
assert.equal(mixed.closed,4);assert.equal(mixed.total,373);assert.equal(mixed.openBoxCount,1);assert.equal(mixed.strips,4);assert.equal(mixed.expiredLots,1);assert.deepEqual(mixed.sizes,[[50,1],[100,3]]);
assert.equal(totalsFn.smartStockConsolidated({variants:[{lots:[{...carton,openBoxCount:null}]}]}).openBoxCount,null);
assert.equal(totalsFn.smartStockConsolidated({variants:[{lots:[{...carton,perBox:undefined}]}]}),null);
for(const token of ['lines.push(\'\',heading,...summary','verticalLines','Consolidado por consulta'])assert.ok(s.includes(token),token);
const reportStart=s.indexOf('const reportBrand='),reportEnd=s.indexOf('function downloadStockPdf(',reportStart);
const report=new Function(s.slice(reportStart,reportEnd)+';return {reportMetadata,buildReportPdf};')();
const meta=report.reportMetadata('Consulta inteligente',{name:'Teste',role:'Administrador'},'test',new Date('2026-12-07T12:00:00Z'));
const pdf=report.buildReportPdf(meta,['Losartana potássica 50 mg','TOTAL CONSOLIDADO - LOSARTANA 50 MG',...summary],Uint8Array.from([255,216,255,217]));
assert.ok(pdf.includes('Caixas fechadas: 4'));assert.ok(pdf.includes('TOTAL GERAL REGISTRADO: 400 embalagens comerciais inteiras'));
console.log('SMART_CONSOLIDATED_REPORT=true; different descriptions, four cartons, 400 packages, mixed sizes, no double-counting, expired excluded, unchanged records, PDF total.');
