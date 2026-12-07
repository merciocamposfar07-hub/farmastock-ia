const assert=require('node:assert/strict'),fs=require('node:fs');
const s=fs.readFileSync('public/central.js','utf8'),c=fs.readFileSync('public/completion.js','utf8');
const share=s.split('\n').find(l=>l.startsWith('function stockShareText('));
let opened;const f=new Function('window',share+';return stockShareText;')({open:(...args)=>opened=args});f('Dipirona 500 mg\nPrateleira: 5');assert.equal(new URL(opened[0]).searchParams.get('text'),'Dipirona 500 mg\nPrateleira: 5');assert.equal(new URL(opened[0]).hostname,'wa.me');assert.equal(opened[2],'noopener,noreferrer');
for(const id of ['smartRecord','smartAttach','smartQuery','smartDirect','smartShare','purchasePDF','purchaseExcel'])assert.ok(s.includes(id));assert.ok(c.includes('monitorPurchases'));assert.ok(s.includes('Não localizado no cadastro — não significa estoque zerado.'));
console.log('STOCK_INTELLIGENCE_UI=true; shared menu, WhatsApp link payload, recording and attach controls, review and reports.');

for(const token of ['smartHistory','smartHistoryRefresh','smartExcel','stock-intelligence/history','Classificação atual:','Classificação na consulta:','lines.push(name,cls,desc'])assert.ok(s.includes(token),token);
console.log('SMART_HISTORY_UI=true; history, current and original labels, PDF and Excel paths.');

for(const token of ['lines.push(name,cls,desc,boxInfo','e(boxInfo)','Caixas fechadas: ','Embalagens em caixas abertas: ','l.closed*l.perBox'])assert.ok(s.includes(token),token);
console.log('SMART_BOXES_UI=true; display, shared summary and spreadsheet include physical carton data.');
