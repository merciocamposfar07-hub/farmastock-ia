import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import './public/product-identity.js';
import {geminiSalePhoto} from './src/gemini-sale-photo.mjs';
const src=readFileSync('public/fiscal-receiving.js','utf8');
const plan=new Function('receiptCommercialOrBlank','geminiExpiryDate','receiptClassValue','FarmaProductClass','receiptSuggestedUse',src.slice(src.indexOf('function looseReceiptPlan('),src.indexOf('async function looseReceiptView('))+';return looseReceiptPlan;')(x=>x||'',x=>x||'',p=>p?.classification||'',{explicit:x=>x||''},()=> 'commercial');
const a={id:'a1',name:'Metformina',lab:'Prati',strength:'500 mg',presentation:'30 comprimidos',category:'Genérico',lot:'A',expiry:'2030-01-01',unitsPerPack:30,unit:'pack',quantity:4};
const b={...a,id:'b1',name:'Losartana',lab:'Teuto',strength:'50 mg',lot:'B',quantity:2};
const p=plan([a,b,{...b,id:'c1',lot:'',quantity:3}],[],'loose-test',['label-loose-photo:hash']);
assert.equal(p.items.length,3);assert.equal(p.items.reduce((n,x)=>n+x.qty,0),9);assert.ok(p.items.every(x=>x.unit==='pack'));assert.equal(p.labelReadings.length,0);assert.equal(p.newProducts[2].lot,'');assert.equal(p.newProducts[0].pillsPerStrip,30);
const again=plan([{...a,id:'new'}],p.newProducts,'loose-test2',['label-loose-photo:hash2']);assert.equal(again.newProducts.length,0);assert.equal(again.items[0].productId,'a1');
assert.throws(()=>plan([{...a,unit:'strip'}],[],'x',[]),/embalagens/);
const result=await geminiSalePhoto({GEMINI_API_KEY:'test'},{nonConfidential:true,image:{mimeType:'image/jpeg',data:'YWJj'}},async(url,req)=>{assert.match(JSON.parse(req.body).contents[0].parts[0].text,/Recebimento físico/);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({items:[a,b],unidentified:[],warnings:[]})}]}}]})},undefined,'loose-receipt');
assert.equal(result.items[0].unitsPerPack,30);assert.equal(result.items[0].quantity,4);
assert.match(src,/id="looseReceive"/);assert.match(src,/id="looseConfirm"/);
console.log('LOOSE_RECEIPT_UI=true; mixed items, existing lot, loose quantity, incomplete physical receipt, dedicated prompt.');

const recovered=plan([{...a,id:'recovered',lot:'',lab:'',strength:'',presentation:'',unitsPerPack:'',physicalConfirmed:true}],[],'recover',[]);assert.equal(recovered.labelReadings.length,0);assert.equal(recovered.items[0].qty,4);assert.equal(recovered.newProducts[0].pillsPerStrip,1);assert.equal(recovered.newProducts[0].fraction,false);assert.equal(recovered.newProducts[0].lot,'');const unidentified=plan([{...a,name:'Caixas de medicamento parcialmente visíveis',physicalConfirmed:true}],[],'unidentified',[]);assert.equal(unidentified.items.length,0);assert.equal(unidentified.labelReadings.length,1);console.log('PENDING_PACK_RECOVERY_OK');

const noExpiry=plan([{...a,id:'blank-date',lot:'',expiry:'',lab:'',presentation:'',unitsPerPack:'',quantity:23}],[],'blank-expiry',[]);
assert.equal(noExpiry.labelReadings.length,0);assert.equal(noExpiry.items[0].qty,23);assert.equal(noExpiry.newProducts[0].expiry,'');assert.equal(noExpiry.newProducts[0].manualInventory,true);
const dateVariants=plan([{...a,id:'same-lot-other-expiry',expiry:'2031-01-01'},{...a,id:'same-lot-no-expiry',expiry:''},{...a,id:'other-lab',lab:'Medley'}],[a],'date-variants',[]);
assert.equal(dateVariants.items.length,3);assert.equal(dateVariants.newProducts.length,3);assert.equal(dateVariants.newProducts[1].expiry,'');assert.equal(dateVariants.newProducts[2].lab,'Medley');
console.log('R55_OPTIONAL_LOT_AND_EXPIRY=true; physical quantity, distinct expiry and manufacturer preserved.');
