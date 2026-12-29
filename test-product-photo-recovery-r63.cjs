const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve('public'),source=fs.readFileSync(path.join(root,'central.js'),'utf8'),fiscal=fs.readFileSync(path.join(root,'fiscal-receiving.js'),'utf8');
const names=['receiptCommercialOrBlank','geminiExpiryDate'];
const shared=fiscal.split('\n').filter(l=>names.some(n=>l.startsWith('function '+n+'('))).join('\n')+'\n'+source.slice(source.indexOf('async function catalogBarcodeProduct('),source.indexOf('function catalogBarcodeMessage('))+'\n'+source.slice(source.indexOf('// Local, evidence-based recovery'),source.indexOf('function ethicalShelfCandidates('));
const front='GLAUB MD\ntartarato de brimonidina 0,1%\nSolução oftálmica estéril\nConteúdo: 5 mL\nGENOM União Química';
const bottom='L2537444\nF08/25\nV08/27';
const verify=r=>{assert.equal(r.mixed,false);const v=k=>r.fields[k]?.value;
assert.equal(v('name').toUpperCase(),'GLAUB MD');assert.match(v('active'),/TARTARATO DE BRIMONIDINA/i);assert.match(v('strength'),/0[,.]1\s*%/);assert.match(v('form'),/5\s*mL/i);assert.match(v('lab'),/UNIÃO QUÍMICA/i);assert.equal(v('classification'),'Similar');assert.equal(v('lot'),'2537444');assert.equal(v('manufacture'),'08/2025');assert.equal(v('expiry'),'08/2027');assert.deepEqual(r.fields.expiry.photos,[2]);for(const k of ['quantity','closed','shelf','perBox','code'])assert.equal(v(k),undefined,k);};
async function unit(){
 require('./public/gs1.js');require('./public/product-classification.js');require('./public/anvisa-catalog.js');
 const fetcher=async p=>{const file=path.join(root,p.replace(/^\.\//,''));return {ok:fs.existsSync(file),json:async()=>JSON.parse(fs.readFileSync(file,'utf8'))};};
 const get=globalThis.FarmaAnvisa.search;globalThis.FarmaAnvisa.search=(q,opts)=>get(q,{...opts,fetcher});
 const f=new Function(shared+'\nreturn {productPhotoTextDraft,mergeProductPhotoDraft,productPhotoDate,recoverProductPhotoDraft};')();
 const draft=await f.productPhotoTextDraft([front,bottom]);verify(draft);
 const partial=await f.productPhotoTextDraft([bottom]);assert.equal(partial.fields.name,undefined);assert.equal(partial.fields.expiry.value,'08/2027');assert.equal(f.productPhotoDate('31/02/2027'),'');assert.equal(f.productPhotoDate('13/27'),'');
 const contradiction=await f.productPhotoTextDraft([front,bottom,'L9999999\nV07/27']);assert.equal(contradiction.mixed,true);assert.deepEqual(contradiction.fields,{});
 assert.equal((await f.productPhotoTextDraft([front.replace('0,1%','7,5%'),bottom])).fields.name,undefined);
 const conflicting=f.mergeProductPhotoDraft({mixed:false,fields:{name:{value:'GLAUB MD'},lot:{value:'OTHER'}},conflicts:[]},draft);assert.equal(conflicting.fields.lot,undefined);assert.ok(conflicting.conflicts.includes('lot'));
 const cache=new Map();let count=0;
 const recovered=await f.recoverProductPhotoDraft(null,[{mimeType:'image/jpeg',data:'front'},{mimeType:'image/jpeg',data:'bottom'}],cache,()=>{},async im=>{count++;return im.endsWith(',front')?front:bottom;});
 verify(recovered);assert.equal(count,2);await f.recoverProductPhotoDraft(null,[{mimeType:'image/jpeg',data:'front'},{mimeType:'image/jpeg',data:'bottom'}],cache,()=>{},async()=>{throw Error('No repeated OCR');});
 assert.ok(source.includes("recognize(!!analysis&&!initial?.reanalyze)"));assert.ok(source.includes("images:images.slice(),analysis,reanalyze"));assert.ok(source.includes("recoverProductPhotoDraft(result,images,localOCR"));
 console.log('R63_PHOTO_TEXT_OK: official catalogue, printed variant and concentration, compact lot/manufacture/expiry, no invented EAN/stock, conflicting lots and invalid dates rejected, OCR cache.');
}
async function browser(){
 const {chromium}=require('playwright-core');
 const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+u.pathname);if(u.pathname==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset=utf-8><script src="/gs1.js"></script><script src="/product-classification.js"></script><script src="/anvisa-catalog.js"></script><script src="/photo-text.js"></script>');return;}if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}const type={'.js':'application/javascript','.wasm':'application/wasm','.json':'application/json','.gz':'application/octet-stream'}[path.extname(file)]||'application/octet-stream';res.setHeader('Content-Type',type);fs.createReadStream(file).pipe(res);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let br;try{br=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});const page=await br.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.addScriptTag({content:shared+'\nwindow.recoverPhotos=recoverProductPhotoDraft;'});
 const result=await page.evaluate(async({front,bottom})=>{
  const photo=(lines)=>{const c=document.createElement('canvas');c.width=1100;c.height=700;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#050505';lines.split('\n').forEach((line,i)=>{ctx.font=(i===0?'bold 76px':'49px')+' Arial';ctx.fillText(line,45,110+i*99);});return {mimeType:'image/jpeg',data:c.toDataURL('image/jpeg',.95).split(',')[1]};};
  const cache=new Map(),result=await window.recoverPhotos(null,[photo(front),photo(bottom)],cache,()=>{});
  return {result,ocr:[...cache.values()]};
 },{front,bottom});console.log('R63_OCR_FIXTURE_TEXT',JSON.stringify(result.ocr));verify(result.result);console.log('R63_BROWSER_OCR_OK: real local Tesseract, two synthetic faces, official catalogue, no Gemini call.');
 }finally{if(br)await br.close();await new Promise(resolve=>server.close(resolve));}
}
(async()=>{await unit();if(process.env.CHROME_PATH)await browser();})().catch(err=>{console.error(err);process.exitCode=1;});
