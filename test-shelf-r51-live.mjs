import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {geminiProductMetadata} from './src/gemini-product-metadata.mjs';
const images=process.argv.slice(2).map(f=>({mimeType:'image/jpeg',data:readFileSync(f).toString('base64')}));
const r=await geminiProductMetadata(process.env,{mode:'batch',nonConfidential:true,images});
console.log('R51 synthetic group output:',JSON.stringify(r.groups));
const value=(g,k)=>String(g?.fields[k]?.value??'');
assert.equal(r.groups.length,3);
const a=r.groups.find(g=>g.photos.includes(1)),b=r.groups.find(g=>g.photos.includes(2)),c=r.groups.find(g=>g.photos.includes(3));
assert.ok(a&&b&&c&&a!==b&&a!==c&&b!==c);
for(const g of [a,b]){assert.match(value(g,'name'),/budesonida/i);assert.match(value(g,'form'),/spray|nasal|doses/i);}
assert.match(value(a,'lab'),/ALFA/i);assert.match(value(b,'lab'),/BETA/i);assert.match(value(c,'lab'),/GAMA/i);
assert.match(value(c,'name'),/hidratante/i);assert.match(value(c,'form'),/50\s*g/i);
assert.equal(value(a,'lot').toUpperCase(),'AL123');assert.equal(value(b,'lot').toUpperCase(),'BE456');
console.log('SHELF_R51_GEMINI_LIVE=true; two spray medicines of different laboratories and one cosmetic recognized separately in one session.');
