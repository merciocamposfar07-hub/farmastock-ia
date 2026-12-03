import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {geminiInventoryVideo,reviewVideoItems} from './src/gemini-inventory-video.mjs';
const p={name:'Dipirona',strength:'500 mg',lab:'Teste',presentation:'20 comp',lot:'A',expiry:'12/2030',visiblePacks:5,shelfCapacity:7,uncertain:false};
let r=reviewVideoItems([p,p,{...p,lot:'B',visiblePacks:3}]);assert.equal(r.items.length,2);assert.equal(r.items[0].visiblePacks,5);assert.equal(r.items[0].uncertain,true);
r=reviewVideoItems([p,{...p,visiblePacks:7,expiry:'01/2031'}]);assert.equal(r.items[0].visiblePacks,null);assert.equal(r.items[0].expiry,'');assert.equal(r.items[0].uncertain,true);
r=reviewVideoItems([{...p,lot:'',expiry:'',visiblePacks:null,closedBoxes:2,perBox:50}]);assert.equal(r.items[0].expiry,'');assert.equal(r.items[0].closedBoxes,2);assert.equal(r.items[0].perBox,50);assert.equal(r.items[0].loosePacks,null);assert.equal(r.items[0].uncertain,true);
const result=await geminiInventoryVideo({GEMINI_API_KEY:'mock'},{nonConfidential:true,scope:'shelf',video:{mimeType:'video/quicktime',data:'YWJj'}},async(url,req)=>{const parts=JSON.parse(req.body).contents[0].parts;assert.equal(parts[1].inlineData.mimeType,'video/quicktime');assert.match(parts[0].text,/Não some contagens de quadros/);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({items:[p]})}]}}]})});assert.equal(result.items[0].expiry,'12/2030');assert.equal(result.items[0].visiblePacks,5);
await assert.rejects(()=>geminiInventoryVideo({GEMINI_API_KEY:'mock'},{nonConfidential:false,scope:'shelf',video:{mimeType:'video/mp4',data:'YWJj'}}),e=>e.status===400);
const ui=readFileSync('public/central.js','utf8');for(const s of ['countVideo','countVideoAttach','depot-loose','depot-bulk',"api('vision/inventory-video'","api('vision/inventory'","api('inventory/photo-count'"])assert.ok(ui.includes(s));
console.log('VIDEO_INVENTORY_UNIT=true; video bytes, duplicate observations, uncertainty, dates, box conversion and preserved photo path.');

const input={nonConfidential:true,scope:'shelf',video:{mimeType:'video/mp4',data:'YWJj'}};
let retries=0;const delays=[];
const recovered=await geminiInventoryVideo({GEMINI_API_KEY:'mock'},input,async()=>{retries++;if(retries<3)return new Response('',{status:503});return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({items:[p]})}]}}]});},async ms=>{delays.push(ms);});
assert.equal(retries,3);assert.deepEqual(delays,[1200,5000]);assert.equal(recovered.items[0].visiblePacks,5);
retries=0;await assert.rejects(()=>geminiInventoryVideo({GEMINI_API_KEY:'mock'},input,async()=>{retries++;return new Response('',{status:400});},async()=>{}),e=>e.upstreamStatus===400&&e.retryable===false);assert.equal(retries,1);
retries=0;await assert.rejects(()=>geminiInventoryVideo({GEMINI_API_KEY:'mock'},input,async()=>{retries++;return new Response('',{status:503});},async()=>{}),e=>e.upstreamStatus===503&&e.retryable===true);assert.equal(retries,3);
console.log('VIDEO_INVENTORY_RETRY=true; transient failures recovered, terminal failures bounded, invalid request not retried.');
