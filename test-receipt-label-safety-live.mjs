import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {geminiVision} from './src/gemini-vision.mjs';
const image={mimeType:'image/jpeg',data:readFileSync(process.argv[2]).toString('base64')};
const result=await geminiVision(process.env,{purpose:'receipt-label',syntheticOnly:true,images:[image]});
const items=result.photos[0].items.filter(x=>/metformina/i.test(x.name));assert.equal(items.length,1);
const x=items[0];assert.equal(x.perBox,50);assert.equal(x.unitsPerPack,30);assert.equal(x.boxes,null);assert.equal(x.classification,'Genérico');assert.equal(x.logisticGTIN,'17896112126475');assert.equal(x.commercialCandidate,'7896112126478');assert.ok(!x.ean||x.ean==='7896112126478');assert.equal(x.lot,'26472185');
console.log('RECEIPT_TEUTO_REAL_API=true; reconstructed label, correct packaging hierarchy and logistics identifier.');
