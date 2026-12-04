const assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync('public/fiscal-reader.js','utf8');const i=source.indexOf('function label(text)'),j=source.indexOf('function ocrFinancial',i);const label=new Function('norm',source.slice(i,j)+';return label;')(s=>String(s).toLowerCase().trim());
const a=label('Produto: Glifage XR\nFornecedor: MERCK S/A\nDistribuidora: Panpharma\nLote: BR192267\nValidade: 30.06.2029');
assert.equal(a.lab,'');assert.equal(a.supplier,'MERCK S/A');assert.equal(a.distributor,'Panpharma');
const b=label('Laboratório: Merck\nFornecedor: Merck\nDistribuidor: Panpharma');
assert.equal(b.lab,'Merck');assert.equal(b.supplier,'Merck');assert.equal(b.distributor,'Panpharma');
const c=fs.readFileSync('public/fiscal-receiving.js','utf8');for(const k of ['labelSupplier','labelDistributor','gsupplier','gdistributor'])assert.ok(c.includes(k));assert.match(c,/receiptDetails:\{classification,manufacture,lab,supplier,distributor(?:,|\})/);assert.ok(c.includes('boxSerialKey:x.confirmedSerialKey'));
console.log('RECEIPT_COMPANIES_OCR=true');
