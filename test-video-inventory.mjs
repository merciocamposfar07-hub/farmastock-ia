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

 // Two direct entry points reuse the same inventory engine with fixed areas.
 const menuSource=ui.slice(ui.indexOf('function stockMenu('),ui.indexOf('function pharmaMenu('));
 const menuItems=[],opened=[];const noop=()=>{};
 let perms=new Set(['stock.read','stock.adjust']);
 const stockMenu=new Function('menu','has','invoiceV2','inventory','sale','alertsV6','purchaseIntelligenceView','photoInventoryView','ethicalShelfView',menuSource+';return stockMenu;')((title,items)=>{menuItems.splice(0,menuItems.length,...items)},p=>perms.has(p),noop,noop,noop,noop,noop,area=>opened.push(area),noop);
 stockMenu();assert.equal(menuItems.find(x=>x[0]==='depotShelfInventory')[1],'Prateleira do estoque');assert.equal(menuItems.find(x=>x[0]==='retailShelfInventory')[1],'Prateleira comercial');
 menuItems.find(x=>x[0]==='depotShelfInventory')[2]();menuItems.find(x=>x[0]==='retailShelfInventory')[2]();assert.deepEqual(opened,['depot-loose','shelf']);
 perms.delete('stock.adjust');stockMenu();assert.ok(!menuItems.some(x=>['depotShelfInventory','retailShelfInventory'].includes(x[0])));
 assert.ok(ui.includes("const area=fixedLocation||val('countLocation')")&&ui.includes("scope=area==='depot-loose'?'loose'"));
 const core=await import('./src/core.mjs');const before={closed:0,open:0,openBoxes:[],loose:50,shelf:8,strips:0,perBox:20,stripsPerPack:1,pillsPerStrip:1,min:0,target:0,popular:'no',fraction:false};
 const after=core.move(before,'replenish',5,'pack','');assert.equal(after.loose,45);assert.equal(after.shelf,13);assert.equal(core.balance(after),core.balance(before));assert.equal(core.balance(after),58);
 console.log('SHELF_SHORTCUTS_OK: separate entry points, permissions, location lock and stock-conserving transfer.');
