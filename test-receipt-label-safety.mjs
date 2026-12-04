import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {normalizeReceiptLabel} from './src/receipt-label-safety.mjs';
const require=createRequire(import.meta.url),GS1=require('./public/gs1.js'),Class=require('./public/product-classification.js');
const sample={name:'METFORMINA HCL',strength:'500 mg',presentation:'30 comprimidos',lab:'TEUTO',lot:'26472185',expiry:'AGO/2028',manufacture:'AGO/2026',ean:'17896112126475',perBox:30,boxes:50,volume:'0154'};
const text='METFORMINA HCL 500MG COMP C/30GEN\nTEUTO\nGENERICOS DE QUALIDADE\nQUANTIDADE (UN) 050\nVOLUME 0154\n(01)17896112126475(10)26472185(15)280800(92)0154';
const x=normalizeReceiptLabel(sample,text);assert.equal(x.perBox,50);assert.equal(x.boxes,null);assert.equal(x.unitsPerPack,30);assert.equal(x.ean,'');assert.equal(x.logisticGTIN,'17896112126475');assert.equal(x.commercialCandidate,'7896112126478');assert.equal(x.classification,'Genérico');
assert.equal(normalizeReceiptLabel(sample,'C/30 COMP\nVOLUME 0154').perBox,null);
assert.equal(normalizeReceiptLabel(sample,'QUANTIDADE (UN) 50\nUNID/CX 30').perBox,null);
assert.equal(normalizeReceiptLabel(sample,'QUANTIDADE (UN) 50',false).perBox,null);
assert.equal(normalizeReceiptLabel({...sample,ean:'7891721201806'},'UNID/CX 110').perBox,110);
const ui=readFileSync('public/fiscal-receiving.js','utf8'),a=ui.indexOf('async function confirmReceiptCommercialCode('),b=ui.indexOf('async function geminiConsolidatedReceipt(',a);
const confirm=new Function('FarmaGS1','FarmaProductClass','FarmaAnvisa',ui.slice(a,b)+';return confirmReceiptCommercialCode;')(GS1,Class,{});
const catalogue=JSON.parse(readFileSync('public/anvisa-catalog/ean/7896.json','utf8')).filter(r=>r[8]?.includes(x.commercialCandidate));
assert.ok(catalogue.length);const found=await confirm(x,async()=>({rows:catalogue,total:catalogue.length}));assert.equal(found.ean,'7896112126478');assert.equal(found.catalogConfirmed,true);
assert.equal((await confirm({...x,lab:'Outra empresa'},async()=>({rows:catalogue,total:catalogue.length}))).ean,'');
assert.ok(ui.includes('group.qty=1;'));assert.ok(!ui.includes('group.qty+=x.boxes||1'));
console.log('RECEIPT_LABEL_SAFETY=true; 30 internal units, 50 packs, no model box count, separate logistics GTIN, validated official EAN and generic classification.');

const prati=normalizeReceiptLabel({name:'METFORMINA CLD',strength:'500MG',perBox:30,boxes:1,quantityLabel:'Caixa com: 100 CT'},'METFORMINA CLD 500MG CPS\nCAIXA COM: 100 CT\nFAB 09/26 VAL 09/28');assert.equal(prati.perBox,100);assert.equal(prati.boxes,null);assert.equal(normalizeReceiptLabel({perBox:100},'CAIXA COM: 100 CT\nUNID/CX 50').perBox,null);console.log('RECEIPT_CARTON_CT=true; literal cartons, conflicting quantities rejected.');

for(const [volume,barcode] of [['0003','1378424600030'],['0002','1378424600020']]){const x=normalizeReceiptLabel({name:'Losartana 50MG CT BL 2X15',lab:'Brainfarma',distributor:'ACRIPEL PE',lot:'B26J0423',distributionShipment:'13784246',distributionVolume:volume,distributionBarcode:barcode,quantityLabel:'QUANTIDADE 0060 UN'},'QUANTIDADE 0060 UN');assert.equal(x.boxSerial,barcode);assert.equal(x.perBox,60);assert.equal(x.unitsPerPack,30);assert.equal(normalizeReceiptLabel({...x,distributionVolume:'0099'},'QUANTIDADE 0060 UN').boxSerial,'');}
console.log('ACRIPEL_LABEL=true; two separate distributor codes, confirmed shipment and volume, no EAN inference.');
