const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright-core');
const read=p=>fs.readFileSync(p,'utf8'),html=read('public/central.html'),css=read('public/theme.css'),source=read('public/central.js');
const snippets=source.split('\n').filter(l=>/^(const fsIconPaths=|function fsIcon\(|function quickActionItems\(|function quickActionMarkup\(|async function dashboard\()/.test(l)).join('\n');
function contrast(a,b){const l=color=>color.match(/\d+/g).slice(0,3).map(n=>Number(n)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);const x=l(a),y=l(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
const profileForm=source.slice(source.indexOf('async function pharmacyProfileView(){'),source.indexOf('function action(id,title,desc)')).replace('async function pharmacyProfileView()', 'async function actualProfileView()');
const fieldSource=source.split('\n').find(l=>l.startsWith('const field='));
const fixture=`
 const $=id=>document.getElementById(id),e=String,db={};
 let actor={id:'fixture',name:'Administrador teste',role:'Administrador / Farmacêutico',permissions:[]};
 let modeState={mode:'real'},permissions=new Set(),calls=[],viewVersion=0,pharmacyProfile={name:'Farmácia Teste',address:'Rua Teste',phone:'',email:''},savedProfile=null;
 const setPharmacyName=name=>{document.getElementById('pharmacyName').hidden=!name;document.getElementById('pharmacyName').textContent=name},loadPharmacyProfile=async()=>{setPharmacyName(pharmacyProfile.name);return pharmacyProfile},action=(id,title)=>'<button class="listbutton" id="'+id+'">'+title+'</button>',pharmacyProfileView=()=>calls.push(['pharmacy']),has=p=>permissions.has(p),navRoot=()=>{},loadMode=async()=>{},notify=()=>{},api=async(path,data)=>{if(path==='pharmacy/profile'){savedProfile=data;return {...pharmacyProfile,...data}}return {sound:false}},render=html=>{viewVersion++;$('view').innerHTML=html},bind=(id,fn)=>{if($(id))$(id).onclick=fn},run=fn=>ev=>{ev?.preventDefault();return fn(ev)},val=id=>$(id).value,navOpen=fn=>fn(),navBack=()=>{},navButtons=()=>{},pollStock=()=>{};
 const invoiceV2=(...a)=>calls.push(['invoice',...a]),looseReceiptView=()=>calls.push(['photo']),manualInventoryNew=()=>calls.push(['manual']),editProduct=()=>calls.push(['manual-old']),inventory=(...a)=>calls.push(['inventory',...a]),photoInventoryView=(area)=>calls.push(['shelf',area]),ethicalShelfView=()=>calls.push(['ethical']),sale=(...a)=>calls.push(['sale',...a]),quickReportsView=()=>calls.push(['reports']),purchaseIntelligenceView=()=>calls.push(['purchase']),alertsV6=k=>calls.push(['alerts',k]),notificationCenter=()=>calls.push(['inbox']),toggleMode=()=>calls.push(['mode']),stockMenu=()=>calls.push(['stock']),pharmaMenu=()=>calls.push(['pharma']),adminMenu=()=>calls.push(['admin']),staff=()=>calls.push(['staff']),recoveryProfile=()=>calls.push(['recovery']),receiptBellView=()=>calls.push(['receipts']);
 `+snippets+'\n'+fieldSource+'\n'+profileForm+`
 window.renderFixture=async (perms,mode='real')=>{permissions=new Set(perms);actor.permissions=perms;modeState.mode=mode;await dashboard()};
 window.getCalls=()=>calls; window.openProfile=actualProfileView;window.getSavedProfile=()=>savedProfile;
 `;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const perms=['stock.read','stock.receive','stock.sell','stock.replenish','stock.adjust','reports.read','staff.manage','staff.enroll'];
 try{
  for(const width of [320,375,390,430,768]){
   const page=await browser.newPage({viewport:{width,height:width===768?1024:844},deviceScaleFactor:1,isMobile:width<768,hasTouch:true});
   const actualHtml=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace(/<link rel="stylesheet"[^>]*>/,'<style>'+css+'</style>').replace('src="/icon-512.png"','src="data:image/png;base64,'+fs.readFileSync('public/icon-512.png').toString('base64')+'"');
   await page.setContent(actualHtml);
   await page.addScriptTag({content:fixture});await page.evaluate(p=>window.renderFixture(p),perms);
   const metrics=await page.evaluate(()=>{
    const get=s=>document.querySelector(s),rect=s=>{const r=get(s).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right}};
    const main=get('main'),quick=get('#quick'),tiles=[...document.querySelectorAll('.home-shortcuts .quick-tile')];
    return {viewport:innerWidth,height:innerHeight,bodyWidth:document.body.scrollWidth,mainWidth:main.clientWidth,mainScrollWidth:main.scrollWidth,main:rect('main'),dock:rect('#quick'),header:rect('.brand'),search:rect('#homeStockSearch'),alerts:rect('#quickAlerts'),grid:rect('.home-shortcuts'),tileColors:tiles.map(t=>getComputedStyle(t).backgroundColor),tileBorders:tiles.map(t=>getComputedStyle(t).borderTopColor),tileText:tiles.map(t=>getComputedStyle(t).color),controls:[...document.querySelectorAll('#toolbar button:not([hidden]),#modeSwitch,#homeStockSearch button,#pharmacyProfileModule,#myRecovery,#quick')].map(t=>({id:t.id,color:getComputedStyle(t).backgroundColor,border:getComputedStyle(t).borderTopColor,text:getComputedStyle(t).color,height:t.getBoundingClientRect().height})),bodyColor:getComputedStyle(document.body).backgroundColor,moduleColors:[...document.querySelectorAll('.module')].map(t=>getComputedStyle(t).backgroundColor),tiles:tiles.map(t=>({id:t.id,h:t.getBoundingClientRect().height,w:t.clientWidth,scrollWidth:t.scrollWidth,labelWidth:t.querySelector('b').clientWidth,labelScrollWidth:t.querySelector('b').scrollWidth}))};
   });
   console.log('Visual metrics:',width+'px',JSON.stringify({header:metrics.header,search:metrics.search,grid:metrics.grid,main:metrics.main,dock:metrics.dock}));
   if(process.env.VISUAL_SCREENSHOTS&&[320,390].includes(width))await page.screenshot({path:'/tmp/farma-r42-'+width+'-home.png'});
   assert.equal(metrics.tiles.length,14);assert.equal(metrics.moduleColors.length,4);
   assert.ok(metrics.mainScrollWidth<=metrics.mainWidth+1,'main horizontal overflow '+width+JSON.stringify(metrics));
   assert.ok(metrics.bodyWidth<=width+1,'body horizontal overflow '+width);
   assert.ok(metrics.main.bottom<=metrics.dock.y+1&&metrics.dock.bottom<=metrics.height+1,'dock overlap at '+width);
   assert.ok(metrics.header.height<=135,'header not compact');
   assert.ok(metrics.search.bottom<=metrics.main.bottom*.65,'search not visible in upper viewport at '+width+' '+JSON.stringify(metrics.search));assert.ok(metrics.grid.y+metrics.tiles[0].h<=metrics.main.bottom,'first shortcut row not visible at '+width);
   assert.ok(Math.abs(metrics.alerts.width-metrics.grid.width)<2,'alerts should span grid');
   assert.ok(metrics.tileColors.every(c=>c===metrics.bodyColor)&&metrics.moduleColors.every(c=>c===metrics.bodyColor),'surfaces do not match');
   for(const c of metrics.controls){assert.equal(c.color,metrics.bodyColor,'old action background '+c.id);assert.equal(c.border,'rgb(61, 218, 180)','old action border '+c.id);assert.ok(contrast(c.text,c.color)>=4.5&&c.height>=44,'control contrast or touch '+c.id);}assert.ok(metrics.tileBorders.every(c=>c==='rgb(61, 218, 180)'&&contrast(c,metrics.bodyColor)>=3));assert.ok(metrics.tileText.every(c=>contrast(c,metrics.bodyColor)>=4.5));
   for(const t of metrics.tiles){assert.ok(t.h>=44&&t.w>=44,'touch target '+t.id);assert.ok(t.scrollWidth<=t.w+1&&t.labelScrollWidth<=t.labelWidth+1,'text overflow '+width+' '+t.id+' '+JSON.stringify(t));}
   // Every shortcut must be reachable and clickable in the actual scroll region.
   for(const sel of ['#quickReceive','#quickPhoto','#quickNF','#quickManual','#quickStock','#quickReplenish','#quickDepotShelf','#quickRetailShelf','#quickEthicalShelf','#quickSaleHome','#quickReports','#quickPurchase','#quickExpiry','#quickAlerts','#stockModule','#pharmaModule','#adminModule','#staffModule','#pharmacyProfileModule','#myRecovery','#quick']){
    const el=page.locator(sel);await el.scrollIntoViewIfNeeded();const bb=await el.boundingBox();
    assert.ok(await page.evaluate(({x,y,sel})=>document.querySelector(sel).contains(document.elementFromPoint(x,y)),{x:bb.x+bb.width/2,y:bb.y+bb.height/2,sel}),'obscured '+sel+' '+width);
    await el.click({timeout:2500});
   }
   assert.deepEqual((await page.evaluate(()=>getCalls())).slice(-21),[['invoice','gemini','label',true],['photo'],['invoice','gemini','nf'],['manual'],['inventory',false],['inventory',false,'','transfer'],['shelf','depot-loose'],['shelf','shelf'],['ethical'],['sale',false],['reports'],['purchase'],['alerts','expiry'],['alerts','notices'],['stock'],['pharma'],['admin'],['staff'],['pharmacy'],['recovery'],['sale',true]]);
   if(process.env.VISUAL_SCREENSHOTS&&[320,390].includes(width)){await page.evaluate(()=>document.querySelector('main').scrollTop=0);await page.screenshot({path:'/tmp/farma-r42-'+width+'-home.png'});await page.locator('#quickStock').scrollIntoViewIfNeeded();await page.screenshot({path:'/tmp/farma-r42-'+width+'-actions.png'});}
   await page.evaluate(()=>openProfile());const form=page.locator('#pharmacyProfileForm');assert.equal(await form.count(),1);
   assert.equal(await form.locator('[required]').count(),0);
   await page.locator('#pharmacyEditName').fill('');await page.locator('#pharmacyEditAddress').fill('');await page.locator('#pharmacyEditPhone').fill('');await page.locator('#pharmacyEditEmail').fill('incompleto');
   const save=page.locator('#pharmacySave');assert.equal(await save.evaluate(el=>getComputedStyle(el).backgroundColor),metrics.bodyColor);await save.click();assert.deepEqual(await page.evaluate(()=>getSavedProfile()),{name:'',address:'',phone:'',email:'incompleto'});assert.equal(await page.locator('#pharmacyName').isVisible(),false);
   if(process.env.VISUAL_SCREENSHOTS&&width===390)await page.screenshot({path:'/tmp/farma-r42-390-profile.png'});
   await page.evaluate(()=>renderFixture(['stock.read'],'test'));assert.equal(await page.locator('#quick').isVisible(),false);assert.equal(await page.locator('#staffModule').count(),0);assert.equal(await page.locator('#pharmacyProfileModule').count(),0);assert.equal(await page.locator('#quickSaleHome').count(),0);assert.equal(await page.locator('#quickDepotShelf,#quickRetailShelf').count(),0);assert.equal(await page.locator('#quickEthicalShelf').isVisible(),true);assert.equal(await page.locator('#quickAlerts').isVisible(),true);
   await page.close();console.log('Visual R42:',width+'px','header '+Math.round(metrics.header.height)+'px','atalhos '+metrics.tiles.length,'scanner sem sobreposição, cliques e permissões OK');
  }
  console.log('HOME_VISUAL_BROWSER=true; real dashboard markup and CSS, 320–768 px, contrast, text bounds, dock separation, touch targets, all routes and permissions; fixture without production database.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
