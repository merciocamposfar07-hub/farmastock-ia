import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {geminiVision} from './src/gemini-vision.mjs';
const images=process.argv.slice(2).map(path=>({mimeType:'image/jpeg',data:readFileSync(path).toString('base64')}));
const out=await geminiVision(process.env,{purpose:'receipt-label',syntheticOnly:true,images});
assert.equal(out.photos.length,2);
for(let i=0;i<2;i++){const p=out.photos[i],x=p.items.find(z=>/losartana/i.test(z.name));assert.ok(x);assert.match(x.distributor,/acripel/i);assert.equal(x.boxSerial,['1378424600030','1378424600020'][i]);assert.equal(x.perBox,60);assert.notEqual(x.ean,x.boxSerial);}
console.log('ACRIPEL_REAL_API=true; two synthetic labels, distinct distributor barcodes, common product and quantity.');