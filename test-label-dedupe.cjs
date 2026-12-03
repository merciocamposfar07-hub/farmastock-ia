const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const f=fs.readFileSync('public/fiscal-receiving.js','utf8'),start=f.indexOf('function labelDuplicateKeys('),end=f.indexOf('function labelPriorText(',start),ctx={};vm.createContext(ctx);vm.runInContext(f.slice(start,end),ctx);
const photo={photoHash:'a'.repeat(64),text:'VOLUME 0154'};assert.deepEqual(Array.from(ctx.labelDuplicateKeys(photo,{volume:'0154'})),['label-photo:'+'a'.repeat(64)]);
const raw='CNPJ: 12.345.678/0001-90 REMESSA: ABC123 VOLUME 0154';
assert.ok(ctx.labelDuplicateKeys({text:raw},{volume:'0154'}).includes('label-shipment:12345678000190:ABC123:154'));
assert.ok(ctx.labelDuplicateKeys({text:raw.replace('0154','0155')},{volume:'0155'}).includes('label-shipment:12345678000190:ABC123:155'));
assert.equal(ctx.labelDuplicateKeys({text:'GTIN 17896714208562 VOLUME 0154'},{volume:'0154'}).length,0);
assert.ok(f.includes('volumeKeys:payload.volumeKeys'));assert.ok(f.includes('Descartar esta leitura'));console.log('LABEL_DEDUPE_UI=true; photo SHA, scoped volume, distinct physical boxes, no GTIN-only suppression.');
