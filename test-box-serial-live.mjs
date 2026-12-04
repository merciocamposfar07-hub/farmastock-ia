import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {geminiVision} from './src/gemini-vision.mjs';
const images=process.argv.slice(2).map(path=>({mimeType:'image/jpeg',data:readFileSync(path).toString('base64')}));
const out=await geminiVision(process.env,{purpose:'receipt-label',syntheticOnly:true,images});
assert.equal(out.photos.length,2);for(let i=0;i<2;i++){const item=out.photos[i].items.find(x=>/metformina/i.test(x.name));assert.ok(item);assert.equal(item.boxSerial,['516926I4G300132','516926I4G300364'][i]);assert.equal(item.ean,'7898148291267');assert.equal(item.perBox,100);}
console.log('BOX_SERIAL_REAL_API=true; two synthetic labels, distinct printed manufacturer serials and common EAN.');