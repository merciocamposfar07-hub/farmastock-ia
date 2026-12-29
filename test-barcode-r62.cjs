const assert=require('node:assert/strict'),fs=require('node:fs'),FarmaGS1=require('./public/gs1.js'),FarmaProductClass=require('./public/product-classification.js'),FarmaAnvisa=require('./public/anvisa-catalog.js');
const src=fs.readFileSync('public/central.js','utf8'),fiscal=fs.readFileSync('public/fiscal-receiving.js','utf8');
const cut=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
const receipt=fiscal.split('\n').find(s=>s.startsWith('function receiptCommercialOrBlank('));
const {catalogBarcodeProduct,productBarcodePrefill,catalogBarcodeMessage,manualExpiryText,manualExpiryISO}=new Function('FarmaGS1','FarmaProductClass',receipt+'\n'+cut('async function catalogBarcodeProduct(','function ethicalShelfCandidates(')+'\n'+cut('function manualExpiryText(','function manualProductPhotoMarkup(')+';return {catalogBarcodeProduct,productBarcodePrefill,catalogBarcodeMessage,manualExpiryText,manualExpiryISO}')(FarmaGS1,FarmaProductClass);
const code='7896006290629',shard=JSON.parse(fs.readFileSync('public/anvisa-catalog/ean/7896.json','utf8'));
const row=shard.find(r=>r[0]==='C'&&r[8].includes(code));assert(row);
const search=(rows)=>async()=>({total:rows.length,rows});
const fetcher=async path=>{const filename=path.replace('./','public/');const data=JSON.parse(fs.readFileSync(filename,'utf8'));return {ok:true,json:async()=>data}};
(async()=>{
 const exact=await catalogBarcodeProduct(code,(q,opts)=>FarmaAnvisa.search(q,{...opts,fetcher}));
 assert.equal(exact.status,'matched');assert.equal(exact.name,'GLAUB');assert.equal(exact.active,'TARTARATO DE BRIMONIDINA');assert.equal(exact.strength,'2 MG/ML');assert.equal(exact.classification,'Similar');assert.match(exact.form,/5 ML/);assert.match(exact.lab,/UNIÃO QUÍMICA/);assert.equal(exact.lot,undefined);assert.equal(exact.expiry,undefined);
 const draft=productBarcodePrefill({code,source:'barcode'},exact,code);assert.deepEqual([draft.name,draft.code,draft.lot,draft.expiry],['GLAUB',code,'','']);assert(!('quantity' in draft));assert.match(catalogBarcodeMessage(exact),/Anvisa\/CMED/);
 const other=[...row];other[1]='Outro produto';assert.equal((await catalogBarcodeProduct(code,search([row,other]))).status,'ambiguous');assert.equal((await catalogBarcodeProduct(code,search([row,row]))).status,'matched');assert.equal((await catalogBarcodeProduct(code,search([]))).status,'unmatched');assert.equal((await catalogBarcodeProduct(code,async()=>{throw Error('offline')})).status,'unavailable');assert.equal((await catalogBarcodeProduct('000',search([row]))).status,'invalid');
 assert.equal(manualExpiryText('2027-09-30'),'30/09/2027');assert.equal(manualExpiryISO('30/09/2027'),'2027-09-30');assert.equal(manualExpiryISO(''),'');assert.throws(()=>manualExpiryISO('31/09/2027'),/inválida/);
 console.log('R62_EAN_CMED_OK: exact real EAN, official metadata and category, ambiguity/offline safe, no invented lot/date/stock, ISO preservation.');
})().catch(e=>{console.error(e);process.exitCode=1});
