import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {geminiSalePhoto} from './src/gemini-sale-photo.mjs';
const b={nonConfidential:true,image:{mimeType:'image/jpeg',data:readFileSync(process.argv[2]).toString('base64')}};
const result=await geminiSalePhoto(process.env,b);const matched=result.items.filter(x=>/metformina/i.test(x.name)&&/500\s*mg/i.test(x.name+' '+x.strength));
assert.equal(matched.reduce((n,x)=>n+(x.quantity||0),0),4,'Quatro embalagens físicas, não 30 comprimidos nem códigos duplicados.');
assert.ok(matched.every(x=>x.unit==='pack'));console.log('GEMINI_SALE_REAL_API=true; four synthetic identical packages, physical count and identification.');
