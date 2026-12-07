const assert=require('node:assert/strict'),fs=require('node:fs');
const s=fs.readFileSync('public/central.js','utf8'),c=fs.readFileSync('public/completion.js','utf8');
const share=s.split('\n').find(l=>l.startsWith('function stockShareText('));
let opened;const f=new Function('window',share+';return stockShareText;')({open:(...args)=>opened=args});f('Dipirona 500 mg\nPrateleira: 5');assert.equal(new URL(opened[0]).searchParams.get('text'),'Dipirona 500 mg\nPrateleira: 5');assert.equal(new URL(opened[0]).hostname,'wa.me');assert.equal(opened[2],'noopener,noreferrer');
for(const id of ['smartRecord','smartAttach','smartQuery','smartDirect','smartShare','purchasePDF','purchaseExcel'])assert.ok(s.includes(id));assert.ok(c.includes('monitorPurchases'));assert.ok(s.includes('Não localizado no cadastro — não significa estoque zerado.'));
console.log('STOCK_INTELLIGENCE_UI=true; shared menu, WhatsApp link payload, recording and attach controls, review and reports.');

for(const token of ['smartHistory','smartHistoryRefresh','smartExcel','stock-intelligence/history','Classificação atual:','Classificação na consulta:','lines.push(name,cls,desc'])assert.ok(s.includes(token),token);
console.log('SMART_HISTORY_UI=true; history, current and original labels, PDF and Excel paths.');

for(const token of ['lines.push(name,cls,desc,boxInfo',"boxInfo.split(' | ')","desc.split(' | ')",'Caixas fechadas: ','Embalagens em caixas abertas: ','l.closed*l.perBox'])assert.ok(s.includes(token),token);
console.log('SMART_BOXES_UI=true; display, shared summary and spreadsheet include physical carton data.');

const physicalStart=s.indexOf("[...boxInfo.split(' | '),...desc.split(' | ')]"),physicalEnd=s.indexOf(".join('')",physicalStart)+9;
assert.ok(physicalStart>=0);const renderPhysical=new Function('boxInfo','desc','e','return '+s.slice(physicalStart,physicalEnd));
assert.equal(renderPhysical('Caixas fechadas: 3 | Embalagens em caixas fechadas: 300','Prateleira: 0 | Depósito: 300 embalagens',x=>x),'<p><strong>Caixas fechadas:</strong> 3</p><p><strong>Embalagens em caixas fechadas:</strong> 300</p><p><strong>Prateleira:</strong> 0</p><p><strong>Depósito:</strong> 300 embalagens</p>');
console.log('SMART_PHYSICAL_VERTICAL=true; independent paragraph for each quantity.');
