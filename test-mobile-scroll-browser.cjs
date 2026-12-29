const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium,webkit}=require('playwright-core');
const read=p=>fs.readFileSync('public/'+p,'utf8'),src=read('central.js'),css=read('theme.css'),html=read('central.html');
const helpers=src.split('\n').filter(l=>/^const (field|sel)=/.test(l)).join('\n');
const catalogHelpers=src.slice(src.indexOf('async function catalogBarcodeProduct('),src.indexOf('function ethicalShelfCandidates('));
const manual=src.slice(src.indexOf('function manualInventoryNew('),src.indexOf('async function photoInventoryView('));
const fixture=`
const $=id=>document.getElementById(id),e=x=>String(x??''),val=id=>$(id).value;let viewVersion=0;
const db={products:[{id:'fixture',name:'Produto de teste com descrição longa',strength:'500 mg',form:'Comprimidos revestidos',lab:'Laboratório de teste',active:'Substância de teste',expiry:'2027-08-31',lot:'LOTE123',shelf:5,closed:1,perBox:10,open:2,loose:3,depotStrips:0,classification:'Genérico'}]};
let savedPayload=null,photoRequests=[],failOne=false;
const api=async(path,data)=>{if(path==='inventory/photo-count'&&data){savedPayload=data;return {ok:true};}if(path==='vision/product-metadata'){photoRequests.push(data.images.length);if(failOne){failOne=false;throw Error('Falha simulada');}const fields={};for(const [i,im] of data.images.entries()){const face=atob(im.data).trim(),f=(k,value)=>fields[k]={value,photos:[i+1]};if(face==='front'){f('name','ANLO TESTE');f('strength','5 mg');f('form','30 comprimidos');f('active','Anlodipino');}if(face==='bottom'){f('lot','AT123');f('expiry','08/2028');}if(face==='side'){f('lab','Laboratório Teste');f('classification','Genérico');}if(face==='back')f('code','7891721201806');if(face==='extra')f('manufacture','08/2026');if(face==='mixed')return {mixed:true,fields:{},conflicts:[],warnings:[]};}return {mixed:false,fields,conflicts:[],warnings:[]};}return {capturedAt:'2026-12-17T15:00:00Z'};},refresh=async()=>{},render=html=>{viewVersion++;$('view').innerHTML=html},bind=(id,fn)=>{$(id).onclick=fn},receiptClassOptions=()=>[['Genérico','Genérico'],['Referência','Referência']],receiptCommercialOrBlank=v=>v,geminiPrepareImage=async f=>btoa(await f.text()),verifyInventorySave=async()=>[{name:'ANLO TESTE'}],navBack=async()=>{},notify=()=>{},pollStock=()=>{};
const crypto={randomUUID:()=> 'fixture-photo-count-000000000001'};
window.getPhotoRequests=()=>photoRequests;window.getSavedPayload=()=>savedPayload;window.failPhotoOnce=()=>{failOne=true;};

`+helpers+'\n'+src.slice(src.indexOf('const stockInlineCounts='),src.indexOf('function stockInlineValue('))+'\n'+fs.readFileSync('public/fiscal-receiving.js','utf8').split('\n').find(l=>l.startsWith('function geminiExpiryDate('))+'\n'+catalogHelpers+'\n'+manual+`
window.openManual=manualInventoryProduct;
`;
const actualHtml=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace(/<link rel="stylesheet"[^>]*>/,'<style>'+css+'</style>').replace('src="/icon-512.png"','src="data:image/png;base64,'+fs.readFileSync('public/icon-512.png').toString('base64')+'"');
async function layout(page,where){
 const m=await page.evaluate(()=>{
  const main=document.querySelector('main'),view=document.querySelector('#view'),dock=document.querySelector('#quick'),r=main.getBoundingClientRect(),vr=view.getBoundingClientRect();
  const controls=[...view.querySelectorAll('input,button,select,summary,textarea')].filter(el=>el.getClientRects().length).map(el=>{const a=el.getBoundingClientRect();return {id:el.id||el.textContent,left:a.left,right:a.right,width:a.width,height:a.height}});
  return {width:innerWidth,viewport:document.documentElement.clientWidth,mainLeft:r.left,mainRight:r.right,viewLeft:vr.left,viewRight:vr.right,client:main.clientWidth,scrollWidth:main.scrollWidth,x:main.scrollLeft,rootX:scrollX,bodyWidth:document.body.scrollWidth,dockLeft:dock.getBoundingClientRect().left,dockRight:dock.getBoundingClientRect().right,mainBottom:r.bottom,dockTop:dock.getBoundingClientRect().top,overflowX:getComputedStyle(main).overflowX,controls};
 });
 assert.equal(m.overflowX,'hidden',where+' horizontal gesture must not scroll main');
 assert.ok(m.scrollWidth<=m.client+1,where+' main content overflow '+JSON.stringify(m));
 assert.ok(m.bodyWidth<=m.viewport+1&&m.mainLeft>=-1&&m.mainRight<=m.viewport+1,where+' page overflow');
 assert.ok(Math.abs(m.x)<=1&&Math.abs(m.rootX)<=1,where+' lateral drift');
 assert.ok(m.dockLeft>=0&&m.dockRight<=m.viewport+1&&m.mainBottom<=m.dockTop+1,where+' scanner bounds');
 for(const c of m.controls)assert.ok(c.left>=m.viewLeft-1&&c.right<=m.viewRight+1&&c.width>0,where+' control overflow '+JSON.stringify(c));
 return m;
}
(async()=>{
 const engine=process.env.SCROLL_ENGINE||'chromium';
 const browser=await (engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']}));
 try{for(const width of [320,375,390,430,768]){
  const page=await browser.newPage({viewport:{width,height:844},isMobile:width<768,hasTouch:true,deviceScaleFactor:1});
  await page.setContent(actualHtml);await page.addScriptTag({content:read('core.js')});await page.addScriptTag({content:read('product-classification.js')});await page.addScriptTag({content:fixture});
  await page.evaluate(()=>{for(const id of ['quick','toolbar','back','noticeBell','pharmacyName'])document.getElementById(id).hidden=false;document.getElementById('pharmacyName').textContent='Farmácia Barata do Trabalhador';document.getElementById('bell').textContent='🔔 Entradas (89) · ⚠ 1';return openManual('fixture');});
  for(const id of ['fixture',null]){
   await page.evaluate(id=>openManual(id,'Produto novo'),id);
   const details=page.locator('#mcMetaDetails');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();
   await layout(page,engine+' '+width+' '+id);
   await page.locator('[data-manual-step="mcQuantity"][data-delta="1"]').click();
   assert.equal(await page.locator('#mcQuantity').inputValue(),id?'6':'1');
   await page.locator('#mcMetaexpiry').scrollIntoViewIfNeeded();
   await page.locator('#mcMetaexpiry').fill('2027-09-30');
   await page.locator('#mcMetaname').fill('Produto editado');
   assert.equal(await page.locator('#mcMetaexpiry').inputValue(),'30/09/2027');
   const pos=await page.evaluate(()=>{const main=document.querySelector('main');main.scrollTop=350;main.scrollLeft=500;window.scrollTo(500,0);return main.scrollTop});
   assert.ok(pos>100,'vertical scroll preserved');
   await layout(page,engine+' '+width+' after focus and attempted lateral scroll');
   // A diagonal touch drag on the application must scroll vertically, never horizontally.
   if(engine==='chromium'&&width<768){
    const cdp=await page.context().newCDPSession(page),x=Math.round(width*.55),y=410;
    await page.evaluate(()=>document.querySelector('main').scrollTop=150);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=6;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-i*18,y:y-i*28}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForTimeout(400);
    assert.ok(await page.evaluate(()=>document.querySelector('main').scrollTop)>180,'diagonal gesture must scroll vertically');
    await layout(page,engine+' '+width+' after diagonal swipe');await cdp.detach();
   }
   // Validate the new editor independently of the original metadata panel.
   await page.locator('[data-physical-locations] summary').click();
   await page.locator('#mcLoc-shelf').fill('1 | Balcão 2');
   await layout(page,engine+' '+width+' location editor');
   await page.locator('[data-physical-locations] summary').click();
   await page.locator('#mcSave').scrollIntoViewIfNeeded();
   assert.ok(await page.locator('#mcSave').isVisible(),'save available');assert.ok(await page.locator('#mcCancel').isVisible(),'cancel available');assert.equal(await page.locator('#mcMetaexpiry').getAttribute('type'),'text');
   if(process.env.VISUAL_SCREENSHOTS&&width===390&&id)await page.screenshot({path:'/tmp/farma-r41-390-manual-'+engine+'.png'});
  }
  if(width===390){
   await page.evaluate(()=>openManual(null,'Anlo'));page.on('dialog',d=>d.accept());
   const face=(name)=>({name:name+'.jpg',mimeType:'image/jpeg',buffer:Buffer.from(name)});
   await page.locator('#mcPhotoCapture').setInputFiles(face('front'));await page.getByText(/1 foto.s. analisada.s/).waitFor();
   assert.equal(await page.locator('#mcMetaname').inputValue(),'ANLO TESTE');
   assert.equal(await page.locator('#mcMetaexpiry').inputValue(),'');
   await page.locator('#mcMetaactive').fill('Corrigido manualmente');
   await page.locator('#mcQuantity').fill('7');
   await page.locator('#mcPhotoFiles').setInputFiles(['bottom','side','back','extra'].map(face));
   await page.getByText(/5 foto.s. analisada.s/).waitFor();
   assert.equal(await page.locator('#mcMetaexpiry').inputValue(),'31/08/2028');
   assert.equal(await page.locator('#mcMetalot').inputValue(),'AT123');
   assert.equal(await page.locator('#mcMetalab').inputValue(),'Laboratório Teste');
   assert.equal(await page.locator('#mcMetacode').inputValue(),'7891721201806');
   assert.equal(await page.locator('#mcMetaclassification').inputValue(),'Genérico');
   assert.equal(await page.locator('#mcMetaactive').inputValue(),'Corrigido manualmente');
   assert.equal(await page.locator('#mcQuantity').inputValue(),'7');
   assert.equal(await page.locator('#mcClosed').inputValue(),'');
   assert.deepEqual(await page.evaluate(()=>getPhotoRequests()),[1,5]);
   assert.equal(await page.locator('[data-mc-photo-remove]').count(),5);
   await layout(page,engine+' five product photos');
   if(process.env.VISUAL_SCREENSHOTS){await page.locator('#mcPhotoCamera').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/farma-r43-390-product-photos-'+engine+'.png'});}
   await page.evaluate(()=>failPhotoOnce());await page.locator('[data-mc-photo-remove="1"]').click();
   await page.getByText(/Não foi possível analisar todas as fotos/).waitFor();
   assert.equal(await page.locator('#mcMetaexpiry').inputValue(),'');assert.equal(await page.locator('#mcMetaactive').inputValue(),'Corrigido manualmente');
   await page.locator('#mcPhotoRetry').click();await page.getByText(/4 foto.s. analisada.s/).waitFor();
   await page.locator('#mcPhotoCapture').setInputFiles(face('mixed'));await page.getByText(/fotos podem conter produtos ou lotes diferentes/).waitFor();
   assert.equal(await page.locator('#mcMetaexpiry').inputValue(),'');assert.equal(await page.locator('#mcQuantity').inputValue(),'7');
   await page.locator('[data-mc-photo-remove="4"]').click();await page.getByText(/4 foto.s. analisada.s/).waitFor();
   await page.locator('#mcPhotoCapture').setInputFiles(face('bottom'));await page.getByText(/5 foto.s. analisada.s/).waitFor();
   await page.locator('[data-physical-locations] summary').click();
   await page.locator('#mcLoc-shelf').fill('7 | Balcão 2');
   await page.locator('#mcSave').click();await page.waitForFunction(()=>!!getSavedPayload());
   const saved=await page.evaluate(()=>getSavedPayload());assert.equal(saved.rows.length,1);assert.equal(saved.rows[0].quantity,7);assert.deepEqual(saved.rows[0].locations,[{kind:'shelf',qty:7,place:'Balcão 2'}]);assert.equal(saved.rows[0].newProduct.expiry,'2028-08-31');assert.equal(saved.rows[0].newProduct.active,'Corrigido manualmente');assert.equal(saved.rows[0].closed,undefined);assert.ok(!JSON.stringify(saved).includes('inlineData'));
   await page.evaluate(()=>openManual('fixture'));await page.locator('#mcPhotoFiles').setInputFiles(['front','bottom'].map(face));
   await page.getByText(/identificação, dosagem ou lote diferente/).waitFor();assert.equal(await page.locator('#mcMetalot').inputValue(),'LOTE123');
   console.log('PRODUCT_PHOTOS_BROWSER=true',engine,'five photos, progressive autofill, manual edits and counts preserved, removal/retry, mixed rejection, single saved product');
  }
  // Intentionally wide tables use a distinct scroll region, never move the entire application.
  await page.evaluate(()=>{document.getElementById('view').insertAdjacentHTML('beforeend','<div class="tablewrap" id="fixtureWide"><table style="min-width:1000px"><tr><td>Relatório</td><td>Última coluna</td></tr></table></div>');const w=document.getElementById('fixtureWide');w.scrollLeft=200;});
  assert.ok(await page.locator('#fixtureWide').evaluate(el=>el.scrollWidth>el.clientWidth&&el.scrollLeft>0),'wide report must be horizontally usable');
  await layout(page,engine+' '+width+' wide report');
  await page.close();console.log('MOBILE_SCROLL_BROWSER=true',engine,width,'manual existing/new, fields and date, vertical scroll, lateral lock, wide report, dock');
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
