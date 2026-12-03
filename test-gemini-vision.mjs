import assert from 'node:assert/strict';
import {geminiVision} from './src/gemini-vision.mjs';
const env={GEMINI_API_KEY:'test'}, im={mimeType:'image/png',data:'YWJj'}, b={syntheticOnly:true,images:[im,im]};
let calls=0;
const mock=async(url,req)=>{calls++;assert.match(url,/gemini-3\.1-flash-lite:/);assert.equal(JSON.parse(req.body).contents[0].parts.length,3);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({photos:[{text:'LOTE A123'},{text:'LOTE B456'}]})}]}}]})};
assert.equal((await geminiVision(env,b,mock)).photos[1].text,'LOTE B456');
await assert.rejects(()=>geminiVision(env,{...b,syntheticOnly:false},mock),{status:400});
await assert.rejects(()=>geminiVision(env,{...b,images:[{...im,data:'!'}]},mock),{status:400});
assert.equal(calls,1);
await assert.rejects(()=>geminiVision(env,b,async()=>new Response('',{status:429}),async()=>{}),{status:503});
await assert.rejects(()=>geminiVision(env,b,async()=>Response.json({})),{status:502});
console.log('Gemini: lote, validação e falhas OK');

let attempts=0;const recovered=await geminiVision(env,b,async(url,req)=>{if(++attempts===1)return new Response('',{status:503});assert.match(url,/gemini-flash-lite-latest:/);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({photos:[{text:'LOTE A123'},{text:'LOTE B456'}]})}]}}]})});assert.equal(recovered.engine,'gemini-flash-lite-latest');assert.equal(attempts,2);

const companyResult=await geminiVision(env,{syntheticOnly:true,images:[im]},async(url,req)=>{assert.match(JSON.parse(req.body).contents[0].parts[0].text,/distributor/);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({photos:[{text:'Fornecedor: MERCK S/A; Panpharma',items:[{name:'Glifage XR',lab:'Merck',supplier:'MERCK S/A',distributor:'Panpharma'}]}]})}]}}]})});assert.equal(companyResult.photos[0].items[0].supplier,'MERCK S/A');assert.equal(companyResult.photos[0].items[0].distributor,'Panpharma');assert.equal(companyResult.photos[0].items[0].lab,'Merck');console.log('RECEIPT_COMPANIES_GEMINI_MOCK=true');
