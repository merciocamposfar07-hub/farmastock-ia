import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {geminiInventoryVideo} from './src/gemini-inventory-video.mjs';
const file=readFileSync(process.argv[2]);
const input={nonConfidential:true,scope:'shelf',video:{mimeType:'video/mp4',data:file.toString('base64')}};
let result;
for(let attempt=0;attempt<2;attempt++){
 try{result=await geminiInventoryVideo(process.env,input);break;}
 catch(err){if(!err.retryable||attempt===1)throw err;console.log('VIDEO_INVENTORY_TRANSIENT_RETRY: upstream temporarily unavailable, retrying after backoff.');await new Promise(r=>setTimeout(r,12000));}
}
assert.ok(result,'A resposta real do Gemini é obrigatória.');
const matched=result.items.filter(x=>/dipirona/i.test(x.name)&&/500\s*mg/i.test(x.name+' '+x.strength));
assert.equal(matched.length,1,'Produto e concentração devem ser identificados uma única vez.');
assert.equal(matched[0].visiblePacks,2,'Dois objetos visíveis repetidos ao longo do vídeo não podem ser multiplicados.');
assert.match(matched[0].lot,/A123/i);
assert.match(matched[0].expiry,/2030|\/30$/);
console.log('VIDEO_INVENTORY_REAL_API=true; synthetic MP4, live Gemini, repeated frames, two packages, lot and expiry verified.');
