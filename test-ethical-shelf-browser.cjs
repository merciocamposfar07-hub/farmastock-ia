const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright-core');
const source=fs.readFileSync('public/central.js','utf8'),fiscal=fs.readFileSync('public/fiscal-receiving.js','utf8');
const helpers=source.slice(source.indexOf('function ethicalShelfProducts('),source.indexOf('async function transferStockView('));
const shared=source.split('\n').filter(l=>/^function (stockMatches|stockVariantGroups|stockExpiryLabel|stockLotsInOrder)\(/.test(l)).join('\n');
const fiscalHelpers=fiscal.split('\n').filter(l=>/^function (receiptCommercialOrBlank|geminiExpiryDate)\(/.test(l)).join('\n');
const p={id:'ethical',name:'Marca Teste',active:'Furosemida',strength:'40 mg',form:'20 comprimidos',lab:'Teste',classification:'Medicamento de referência',lot:'F1',expiry:'2027-12-31',code:'7891721201806',closed:4,perBox:50,open:16,openBoxes:[16],loose:0,shelf:34,strips:0,depotStrips:0,fraction:false,stripsPerPack:2,pillsPerStrip:10,min:1,target:10};
const fixture=`
const $=id=>document.getElementById(id),e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),val=id=>$(id).value,reportNameNorm=v=>String(v??'').toLowerCase(),salesDesignation=()=> 'commercial',today=()=> '2026-12-18';
const db={products:${JSON.stringify([p,{...p,id:'generic',name:'Genérico Teste',classification:'Genérico'}])},sound:false};
let viewVersion=0,syncDraw,stream,timer,requests=[],calls=[],permissions=new Set(['stock.read','stock.sell','stock.adjust','reports.read']);
const has=k=>permissions.has(k),refresh=async()=>{},stop=()=>{clearInterval(timer);stream?.getTracks().forEach(t=>t.stop());stream=null},render=html=>{stop();viewVersion++;$('view').innerHTML=html},field=(id,label,value,type)=>'<label for="'+id+'">'+label+'</label><input id="'+id+'" type="'+type+'" value="'+e(value)+'">',run=fn=>async ev=>{ev?.preventDefault();await fn(ev)},bind=(id,fn)=>{if($(id))$(id).onclick=run(fn)},navOpen=fn=>fn(),navBack=()=>ethicalShelfView(),stockSummaryText=()=>'',stockSearchResults=(pool,q)=>({items:pool.filter(p=>[p.name,p.active,p.code].some(v=>v.toLowerCase().includes(q.toLowerCase())))});
const sale=(auto,id,back)=>{calls.push(['sale',auto,id,typeof back]);db.products=db.products.map(x=>x.id===id?Core.move(x,'sell',4,'pack','commercial'):x);return back()},operation=()=>{},manualInventoryProduct=()=>{},beep=()=>{},exportSelectedStock=(rows,title,format,scope)=>calls.push(['report',format,scope,rows.map(x=>x.id)]);
const geminiPrepareImage=async file=>btoa(await file.text());
let mixed=false;
const api=async(path,data)=>{requests.push([path,data.images.length]);const keys=data.images.map(im=>atob(im.data));const fields={};if(keys.includes('front'))Object.assign(fields,{name:{value:'Marca Teste'},strength:{value:'40 mg'},lab:{value:'Teste'},form:{value:'20 comprimidos'},classification:{value:'Medicamento de referência'}});if(keys.includes('barcode'))fields.code={value:'7891721201806'};if(keys.includes('lot'))fields.lot={value:'F1'};if(keys.includes('expiry'))fields.expiry={value:'12/2027'};return {mixed,fields,conflicts:[]}};
Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>new MediaStream()},configurable:true});globalThis.FarmaBarcode={detect:async()=>[{rawValue:'7891721201806'}]};
`+shared+'\n'+fiscalHelpers+'\n'+helpers+`
window.openEthical=perms=>{if(perms)permissions=new Set(perms);return ethicalShelfView()};window.getState=()=>({requests,calls,products:db.products});window.setMixed=v=>{mixed=v};
`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  for(const width of [320,390,768]){
   const page=await browser.newPage({viewport:{width,height:844}});page.on('dialog',d=>d.accept());
   await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+fs.readFileSync('public/theme.css','utf8')+'</style><main id="view"></main>');
   for(const name of ['core','gs1','product-identity','product-classification'])await page.addScriptTag({path:'public/'+name+'.js'});
   await page.addScriptTag({content:fixture});await page.evaluate(()=>openEthical());
   const item=page.locator('.ethical-product');await item.waitFor();
   assert.equal(await item.count(),1);assert.match(await item.textContent(),/216/);assert.match(await item.textContent(),/34/);assert.match(await item.textContent(),/250/);
   assert.equal(await page.getByText('Genérico Teste',{exact:true}).count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow '+width);
   await page.locator('#ethSearch').fill('Furosemida');assert.equal(await item.count(),1);
   await page.locator('#ethSearch').fill('genérico');assert.equal(await item.count(),0);
   await page.locator('#ethSearch').fill('');
   await page.locator('#ethAllPdf').click();await page.locator('[data-eth-xlsx]').click();
   assert.deepEqual((await page.evaluate(()=>getState())).calls,[['report','pdf','all',['ethical']],['report','xlsx','all',['ethical']]]);
   await page.locator('#ethScan').click();await page.waitForFunction(()=>document.querySelector('#ethRead')?.textContent.includes('7891721201806'));
   assert.equal(await item.count(),1);
   for(const [i,name] of ['front','barcode','lot','expiry'].entries()){
    await page.locator('#ethCapture').setInputFiles({name:name+'.jpg',mimeType:'image/jpeg',buffer:Buffer.from(name)});
    await page.waitForFunction(n=>document.querySelector('#ethStatus')?.textContent.startsWith(n+' foto(s) da mesma embalagem'),i+1);
   }
   assert.match(await page.locator('#ethRead').textContent(),/12\/2027/);
   assert.equal(await page.locator('.manual-photo-row').count(),4);
   assert.deepEqual((await page.evaluate(()=>getState())).requests.map(x=>x[1]),[1,2,3,4]);
   assert.equal((await page.evaluate(()=>getState())).products[0].shelf,34);
   await page.locator('[data-eth-sale]').click();await page.waitForFunction(()=>document.querySelector('.ethical-product')?.textContent.includes('246'));
   assert.equal((await page.evaluate(()=>getState())).products[0].shelf,30);
   assert.equal((await page.evaluate(()=>getState())).calls.filter(x=>x[0]==='sale').length,1);
   await page.evaluate(()=>openEthical(['stock.read']));assert.equal(await page.locator('#ethCamera,[data-eth-sale],#ethAllPdf').count(),0);assert.equal(await page.locator('.ethical-product').count(),1);
   await page.close();
  }
  console.log('ETHICAL_SHELF_BROWSER=true; 320/390/768, scanner, four-photo identification, manual search, PDF/XLSX scope, explicit sale and read-only; isolated fixture.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
