const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium,webkit}=require('playwright-core');
const read=p=>fs.readFileSync('public/'+p,'utf8'),src=read('central.js'),css=read('theme.css'),html=read('central.html');
const helpers=src.split('\n').filter(l=>/^const (field|sel)=/.test(l)).join('\n');
const manual=src.slice(src.indexOf('function manualInventoryNew('),src.indexOf('async function photoInventoryView('));
const fixture=`
const $=id=>document.getElementById(id),e=x=>String(x??''),val=id=>$(id).value;
const db={products:[{id:'fixture',name:'Produto de teste com descrição longa',strength:'500 mg',form:'Comprimidos revestidos',lab:'Laboratório de teste',active:'Substância de teste',expiry:'2027-08-31',lot:'LOTE123',shelf:5,closed:1,perBox:10,open:2,loose:3,depotStrips:0,classification:'Genérico'}]};
const api=async()=>({capturedAt:'2026-12-17T15:00:00Z'}),refresh=async()=>{},render=html=>{$('view').innerHTML=html},bind=(id,fn)=>{$(id).onclick=fn},receiptClassOptions=()=>[['Genérico','Genérico'],['Referência','Referência']],receiptCommercialOrBlank=()=>true;
`+helpers+'\n'+manual+`
window.openManual=manualInventoryProduct;
`;
const actualHtml=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace(/<link rel="stylesheet"[^>]*>/,'<style>'+css+'</style>').replace('src="/icon-512.png"','src="data:image/png;base64,'+fs.readFileSync('public/icon-512.png').toString('base64')+'"');
async function layout(page,where){
 const m=await page.evaluate(()=>{
  const main=document.querySelector('main'),view=document.querySelector('#view'),dock=document.querySelector('#quick'),r=main.getBoundingClientRect();
  const controls=[...view.querySelectorAll('input,button,select,summary')].filter(el=>el.getClientRects().length).map(el=>{const a=el.getBoundingClientRect();return {id:el.id||el.textContent,left:a.left,right:a.right,width:a.width,height:a.height}});
  return {width:innerWidth,viewport:document.documentElement.clientWidth,mainLeft:r.left,mainRight:r.right,client:main.clientWidth,scrollWidth:main.scrollWidth,x:main.scrollLeft,rootX:scrollX,bodyWidth:document.body.scrollWidth,dockLeft:dock.getBoundingClientRect().left,dockRight:dock.getBoundingClientRect().right,mainBottom:r.bottom,dockTop:dock.getBoundingClientRect().top,overflowX:getComputedStyle(main).overflowX,controls};
 });
 assert.equal(m.overflowX,'hidden',where+' horizontal gesture must not scroll main');
 assert.ok(m.scrollWidth<=m.client+1,where+' main content overflow '+JSON.stringify(m));
 assert.ok(m.bodyWidth<=m.viewport+1&&m.mainLeft>=-1&&m.mainRight<=m.viewport+1,where+' page overflow');
 assert.ok(Math.abs(m.x)<=1&&Math.abs(m.rootX)<=1,where+' lateral drift');
 assert.ok(m.dockLeft>=0&&m.dockRight<=m.viewport+1&&m.mainBottom<=m.dockTop+1,where+' scanner bounds');
 for(const c of m.controls)assert.ok(c.left>=m.mainLeft-1&&c.right<=m.mainRight+1&&c.width>0,where+' control overflow '+JSON.stringify(c));
 return m;
}
(async()=>{
 const engine=process.env.SCROLL_ENGINE||'chromium';
 const browser=await (engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']}));
 try{for(const width of [320,375,390,430,768]){
  const page=await browser.newPage({viewport:{width,height:844},isMobile:width<768,hasTouch:true,deviceScaleFactor:1});
  await page.setContent(actualHtml);await page.addScriptTag({content:fixture});
  await page.evaluate(()=>{for(const id of ['quick','toolbar','back','noticeBell','pharmacyName'])document.getElementById(id).hidden=false;document.getElementById('pharmacyName').textContent='Farmácia Barata do Trabalhador';document.getElementById('bell').textContent='🔔 Entradas (89) · ⚠ 1';return openManual('fixture');});
  for(const id of ['fixture',null]){
   await page.evaluate(id=>openManual(id,'Produto novo'),id);
   const details=page.locator('#view details');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();
   await layout(page,engine+' '+width+' '+id);
   await page.locator('[data-manual-step="mcQuantity"][data-delta="1"]').click();
   assert.equal(await page.locator('#mcQuantity').inputValue(),id?'6':'1');
   await page.locator('#mcMetaexpiry').scrollIntoViewIfNeeded();
   await page.locator('#mcMetaexpiry').fill('2027-09-30');
   await page.locator('#mcMetaname').fill('Produto editado');
   assert.equal(await page.locator('#mcMetaexpiry').inputValue(),'2027-09-30');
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
   await page.locator('#mcSave').scrollIntoViewIfNeeded();
   assert.ok(await page.locator('#mcSave').isVisible(),'save available');
   if(process.env.VISUAL_SCREENSHOTS&&width===390&&id)await page.screenshot({path:'/tmp/farma-r41-390-manual-'+engine+'.png'});
  }
  // Intentionally wide tables use a distinct scroll region, never move the entire application.
  await page.evaluate(()=>{document.getElementById('view').insertAdjacentHTML('beforeend','<div class="tablewrap" id="fixtureWide"><table style="min-width:1000px"><tr><td>Relatório</td><td>Última coluna</td></tr></table></div>');const w=document.getElementById('fixtureWide');w.scrollLeft=200;});
  assert.ok(await page.locator('#fixtureWide').evaluate(el=>el.scrollWidth>el.clientWidth&&el.scrollLeft>0),'wide report must be horizontally usable');
  await layout(page,engine+' '+width+' wide report');
  await page.close();console.log('MOBILE_SCROLL_BROWSER=true',engine,width,'manual existing/new, fields and date, vertical scroll, lateral lock, wide report, dock');
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
