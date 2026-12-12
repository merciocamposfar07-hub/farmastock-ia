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

// Missing shelf count is unknown even if the numeric default is zero.
const never={...p,shelf:0,shelfProfile:undefined};
assert.equal(plan([never],[],'2026-12-02').replenish.length,0);
assert.equal(plan([never],[],'2026-12-02').shelfPending.length,1);
assert.equal(stockWarnings([never],'2026-12-02').filter(x=>x.type==='replenish').length,0);
const zero={...never,shelfConfirmedAt:'2026-12-02T12:00:00Z'};
assert.equal(plan([zero],[],'2026-12-02').replenish[0].suggested,2);
assert.equal(stockWarnings([zero],'2026-12-02').filter(x=>x.type==='replenish').length,1);
const partial={...never,id:'other-lot',lot:'B'};
assert.equal(plan([zero,partial],[],'2026-12-02').replenish.length,0);
assert.equal(stockWarnings([zero,partial],'2026-12-02').filter(x=>x.type==='replenish').length,0);
assert.equal(plan([zero,{...partial,expiry:'2026-12-01'}],[],'2026-12-02').replenish.length,1);
assert.equal(Core.balance(never),Core.balance(zero));
const {buildPurchasePlan}=await import('./src/stock-intelligence.mjs');
assert.equal(buildPurchasePlan([never],[],[],[],[],'2026-12-02')[0].replenish,null);
assert.equal(buildPurchasePlan([zero],[],[],[],[],'2026-12-02')[0].replenish,2);
assert.equal(buildPurchasePlan([zero,partial],[],[],[],[],'2026-12-02')[0].shelfConfirmed,false);
const photo=readFileSync('src/photo-inventory.mjs','utf8'),worker=readFileSync('src/worker.mjs','utf8');
assert.match(photo,/const target=joint&&x\.quantity==null\?p\.shelf:count\(x\.quantity\);/);
assert.match(photo,/after\.shelf=target;\s*after\.shelfConfirmedAt=date;/);
assert.ok(worker.includes('p.shelfConfirmedAt=b.shelfConfirmedAt;'));
console.log('SHELF_CONFIRMATION=true; unknown vs counted zero, partial lot coverage, expired lots excluded, same total stock, server/browser/purchase parity.');

const {photoInventory}=await import('./src/photo-inventory.mjs');
const nowDate=new Date().toISOString(), previous={...p,fraction:true,shelf:8,strips:5,closed:2,open:3,loose:4,openBoxes:[3]};
async function manualCount(values){
 let statements=[];
 const body={batchId:'batch-manual',confirmed:true,location:'both',scope:'all',source:'manual',capturedAt:nowDate,rows:[{productId:previous.id,expectedRevision:4,...values}]};
 const h={allow(){},body:async()=>body,result:v=>v,fail:(status,message)=>{throw Error(message)},stmt:(env,sql,...args)=>({sql,args}),one:async(env,sql)=>sql.includes('FROM products')?{revision:4,updated_at:nowDate,data:JSON.stringify(previous)}:null,text:x=>String(x??''),now:()=>nowDate,product:x=>x,classification:async()=> 'unknown',validGTIN:()=>true,uid:()=>true};
 await photoInventory({method:'POST'},{DB:{batch:async q=>{statements=q;return q.map(()=>({meta:{changes:0}}));}}},{id:'staff',name:'Teste'},h);
 return JSON.parse(statements.find(x=>x.sql.startsWith('INSERT INTO movements')).args[12]);
}
const jointCount=await manualCount({quantity:0,strips:7,loose:9});
assert.equal(jointCount.shelf,0);assert.equal(jointCount.strips,7);assert.equal(jointCount.loose,9);assert.equal(jointCount.closed,2);assert.equal(jointCount.open,3);assert.equal(jointCount.shelfConfirmedAt,nowDate);
const depotOnly=await manualCount({closed:0,depotStrips:11});assert.equal(depotOnly.depotStrips,11);assert.equal(depotOnly.strips,5);assert.equal(depotOnly.closed,0);assert.equal(depotOnly.shelf,8);assert.equal(depotOnly.strips,5);assert.equal(depotOnly.shelfConfirmedAt,undefined);
await assert.rejects(()=>manualCount({}),/pelo menos uma quantidade/);
console.log('MANUAL_JOINT_COUNT=true; two areas, omitted values preserved, explicit zero, audit movement.');

const {balance,conversionReady,physicalStock,validate}=await import('./src/core.mjs');
const unconverted={...previous,manualInventory:true,expiry:'',perBox:null,stripsPerPack:null,pillsPerStrip:null,depotStrips:12,min:0,target:0};
assert.equal(balance(unconverted),null);assert.equal(physicalStock(unconverted),true);assert.equal(conversionReady(unconverted),false);validate(unconverted);
assert.equal(balance({...previous,depotStrips:12})-balance(previous),12*previous.pillsPerStrip);
const metadataOnly=await manualCount({metadata:{lab:'Outro laboratório',expiry:''}});assert.equal(metadataOnly.lab,'Outro laboratório');assert.equal(metadataOnly.expiry,'');assert.equal(metadataOnly.shelf,8);
assert.equal(stockWarnings([unconverted],'2026-12-02').length,0);
const pendingPlan=buildPurchasePlan([unconverted],[],[],[],[],'2026-12-02')[0];assert.equal(pendingPlan.stock,null);assert.equal(pendingPlan.suggested,0);
console.log('MANUAL_OPTIONAL_FIELDS=true; unknown factors, physical stock, depot strips, metadata edits and guarded planning.');

const workerText=readFileSync('src/worker.mjs','utf8');
const normalizeProduct=new Function('Core','text','fail',workerText.slice(workerText.indexOf('function product(b,id)'),workerText.indexOf('function guideRecord'))+';return product;')(Core,x=>String(x??'').trim(),(status,message)=>{throw Error(message)});
let created;
const minimal={batchId:'manual-new',confirmed:true,location:'both',scope:'all',source:'manual',capturedAt:nowDate,rows:[{newProduct:{name:'Losartana'},quantity:8,strips:5,closed:2,depotStrips:12}]};
const helpers={allow(){},body:async()=>minimal,result:v=>v,fail:(status,message)=>{throw Error(message)},stmt:(env,sql,...args)=>({sql,args}),one:async()=>null,text:x=>String(x??''),now:()=>nowDate,product:normalizeProduct,classification:async()=> 'unknown',validGTIN:()=>true,uid:()=>true};
await photoInventory({method:'POST'},{DB:{batch:async q=>{created=JSON.parse(q.find(x=>x.sql.startsWith('INSERT INTO movements')).args[12]);return q.map(()=>({meta:{changes:0}}));}}},{id:'staff',name:'Teste'},helpers);
assert.equal(created.name,'Losartana');assert.equal(created.expiry,'');assert.equal(created.perBox,null);assert.equal(created.stripsPerPack,null);assert.equal(created.pillsPerStrip,null);assert.equal(created.shelf,8);assert.equal(created.strips,5);assert.equal(created.depotStrips,12);assert.equal(created.closed,2);assert.deepEqual(created.manualUncounted,['open','loose']);assert.equal(balance(created),null);
console.log('MANUAL_MINIMAL_CREATE=true; actual product normalization and separate physical counts.');
