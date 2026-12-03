import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {geminiVision} from './src/gemini-vision.mjs';
import {reviewMissingCompanies} from './src/receipt-company-review.mjs';
const image={mimeType:'image/jpeg',data:readFileSync(process.argv[2]).toString('base64')};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function retryTemporary(fn){for(let i=0;i<2;i++){try{return await fn();}catch(err){if(!err.retryable||i===1)throw err;console.log('RECEIPT_PHOTO_TRANSIENT_RETRY: upstream unavailable; repeating the actual request after backoff.');await delay(18000);}}}
const result=await retryTemporary(async()=>{const out=await geminiVision(process.env,{purpose:'receipt-label',syntheticOnly:true,images:[image]});const failure=out.photos[0].companyReview?.providerFailure;if(failure?.retryable)throw Object.assign(Error('Temporary provider failure during company review'),{retryable:true});return out;});
const matching=result.photos[0].items.filter(x=>/glifage/i.test(x.name));
assert.equal(matching.length,1,'Etiquetas da mesma caixa devem produzir uma linha.');
const x=matching[0];assert.match(x.lab,/merck/i);assert.match(x.supplier,/merck/i);assert.match(x.distributor,/panpharma/i);assert.equal(x.perBox,110);
const second=await retryTemporary(async()=>{const out=await reviewMissingCompanies(process.env,image,{text:'Primeira leitura incompleta',items:[{...x,distributor:''}]});if(out.companyReview?.providerFailure?.retryable)throw Object.assign(Error('Temporary provider failure during focused photo review'),{retryable:true});return out;});
assert.equal(second.companyReview.attempted,true);assert.match(second.items[0].distributor,/panpharma/i);assert.equal(second.items[0].perBox,110);assert.equal(second.items[0].lot,x.lot);
console.log('RECEIPT_COMPANY_REVIEW_REAL_API=true; reconstructed two-label photo, three roles, one box line, live second pass recovered distributor.');
