import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {geminiVision} from './src/gemini-vision.mjs';
import {stockWarnings} from './src/stock-warnings.mjs';
import {shelfPolicy,latestShelfProfile} from './src/core.mjs';
const Core=createRequire(import.meta.url)('./public/core.js');
const sample={name:'Dipirona',strength:'500 mg',visiblePacks:5,shelfCapacity:7,lot:'',expiry:''};
const parsed=await geminiVision({GEMINI_API_KEY:'test'},{purpose:'inventory',syntheticOnly:true,images:[{mimeType:'image/png',data:'YWJj'}]},async(url,req)=>{assert.match(JSON.parse(req.body).contents[0].parts[0].text,/embalagens comerciais VISÍVEIS/);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({photos:[{text:'Prateleira',items:[sample,{...sample,visiblePacks:4,shelfCapacity:3},{...sample,visiblePacks:0,shelfCapacity:8}]}]})}]}}]})});
assert.equal(parsed.photos[0].items[0].visiblePacks,5);assert.equal(parsed.photos[0].items[0].shelfCapacity,7);assert.equal(parsed.photos[0].items[0].lot,'');assert.equal(parsed.photos[0].items[1].shelfCapacity,null);assert.equal(parsed.photos[0].items[2].visiblePacks,null);assert.equal(parsed.photos[0].items[2].shelfCapacity,null);
const p={id:'photo-product',name:'Dipirona',strength:'500 mg',lab:'Teste',code:'7898148291267',lot:'A',expiry:'2030-12-31',closed:1,open:0,loose:0,shelf:2,strips:0,perBox:50,pillsPerStrip:1,stripsPerPack:1,min:0,target:0,shelfProfile:{capacity:5,source:'observed-count',observedAt:'2026-12-02T12:00:00Z'}};
const g={min:0,target:0,shelf:2,base:1,profile:p.shelfProfile};
for(const policy of [shelfPolicy,Core.shelfPolicy]){
 assert.deepEqual(policy(g,null),{min:2,target:5,capacity:5,adaptive:false,source:'observed-count'});
 assert.equal(policy(g,{days:20,daily:8}).target,5);
 assert.equal(policy(g,{days:20,daily:.3}).target,1);
 assert.equal(policy({...g,profile:{...p.shelfProfile,capacity:7}},{days:20,daily:8}).target,7);
 assert.equal(policy({...g,profile:{...p.shelfProfile,capacity:2}},{days:20,daily:8}).target,2);
}
const src=readFileSync('public/central.js','utf8'),i=src.indexOf('function stockPlan('),j=src.indexOf('async function stockActionReport(',i);
const plan=new Function('Core',src.slice(i,j)+';return stockPlan;')(Core);
assert.equal(plan([p],[],'2026-12-02').replenish[0].suggested,3);
assert.equal(plan([p],[{key:p.code,days:20,daily:.3,remaining:99}],'2026-12-02').replenish.length,0);
assert.equal(stockWarnings([p],'2026-12-02',[{key:p.code,days:20,daily:.3}]).filter(x=>x.type==='replenish').length,0);
assert.equal(plan([{...p,closed:0,loose:1}],[],'2026-12-02').replenish[0].suggested,1);
assert.equal(plan([{...p,expiry:'2026-12-01'}],[],'2026-12-02').replenish.length,0);
assert.ok(src.includes("navOpen(photoInventoryView)")&&src.includes("api('vision/inventory'")&&src.includes("api('inventory/photo-count'"));
console.log('PHOTO_INVENTORY_ADAPTIVE=true; simulated Gemini schema, no hidden counts, capacity bounds, high/low demand, FEFO stock limits and shared server/browser policy.');
