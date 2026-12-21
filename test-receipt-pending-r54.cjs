const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright-core');
const src=fs.readFileSync('public/central.js','utf8'),fiscal=fs.readFileSync('public/fiscal-receiving.js','utf8');
const extract=(a,b)=>{const from=src.indexOf(a),to=src.indexOf(b,from+1);assert(from>=0&&to>from,a);return src.slice(from,to)};
assert.match(src,/async function pendingReceiptEdit\(row,onComplete=/);
assert.match(src,/return looseReceiptRecovery\(row,onComplete\)/);
assert.match(src,/await onComplete\(\);notify\('Entrada regularizada sem duplicação.'/);
assert.match(src,/await onComplete\(\);void pollStock\(\);notify\('Leitura descartada./);
assert.match(fiscal,/async function looseReceiptRecovery\(row,onComplete=/);
assert.match(fiscal,/await onComplete\(\);notify\('Embalagens regularizadas sem duplicação.'/);
const helpers=src.split('\n').filter(l=>/^const (\$|e)=/.test(l)).join('\n');
const fixture=`
${helpers}
let viewVersion=0,syncDraw=null,stack=[],current=null,receiver=true,admin=true,actions=[],calls=[];
const make=(id,name,canceled=false,resolved=[])=>({id,created_at:'2026-12-21T14:00:00Z',canceled,resolved:JSON.stringify(resolved),payload:JSON.stringify({labelReadings:[{name,lab:'LAB TESTE',lot:id==='pack'?'':'L1',expiry:'2028-01-01',qty:2,perBox:50,pendingReason:id==='pack'?'lote, unidades internas':'Validade ou identificação a confirmar',unit:['pack','p0'].includes(id)?'pack':'box'}]})});
let records=[make('box','FUROSEMIDA 40 MG'),make('pack','Caixas de medicamento parcialmente visíveis'),...Array.from({length:6},(_,i)=>make('p'+i,'Produto pendente '+i)),make('done','NÃO MOSTRAR REGULARIZADO',false,[{key:'pending-label:done:0',batchId:'posted'}]),make('discarded','NÃO MOSTRAR DESCARTADO',false,[{key:'pending-label:discarded:0',batchId:'discard',discarded:true}]),make('cancel','NÃO MOSTRAR ESTORNADO',true),...Array.from({length:251},(_,i)=>make('old'+i,'NÃO MOSTRAR ARQUIVADO',true))];
const has=p=>p==='stock.read'||p==='stock.receive'&&receiver||['staff.manage','stock.adjust'].includes(p)&&admin;
const api=async(p,b)=>{calls.push(p);if(p==='label-archive-discard'){await resolve({batchId:b.batchId,index:b.index},async()=>{},'discard');return {ok:true}}if(p==='receipts/count'){const pending=pendingReceiptRows(records).filter(x=>x.pending).length;return {posted:83,physical:pending,entries:83+pending,boxes:310,inconsistencies:0}}if(p==='alerts'||p==='receipts/inconsistencies')return [];throw Error('Unexpected '+p)};
const pages=async(p,size)=>{calls.push(p+':'+size);return records;};
const render=html=>{viewVersion++;syncDraw=null;$('view').innerHTML=html;};
const run=fn=>()=>Promise.resolve(fn()).catch(e=>{window.err=e.message;throw e;});
const bind=(id,fn)=>{if($(id))$(id).onclick=run(fn)};
const navOpen=fn=>{if(current)stack.push(current);current=fn;return fn()};
const navBack=()=>{current=stack.pop();return current()};
const pollStock=async()=>{updateReceiptBell(await api('receipts/count'))};
const receiptHistoryMenu=()=>{throw Error('No navegar pelo histórico')},alertsV6=()=>{};
const resolve=async(row,done,kind)=>{actions.push([row.batchId,kind]);records=records.map(r=>r.id===row.batchId?{...r,resolved:JSON.stringify([{key:'pending-label:'+r.id+':'+row.index,batchId:'new'}])}:r);await done()};
const pendingReceiptEdit=(row,done)=>resolve(row,done,'edit'),postArchivedPack=(row,done)=>resolve(row,done,'save');const notify=()=>{};
${extract('function updateReceiptBell(','function receiptSerialEditView(')}
${extract('function pendingReceiptRows(','// Current metadata')}
${extract('function archivedReceiptIdentified(','async function labelReadingsView(')}
${extract('async function discardLegacyDuplicate(','async function pendingReceiptEdit(')}
window.test={start:()=>navOpen(receiptBellView),sync:()=>syncDraw(),back:navBack,setRole:()=>{receiver=false;admin=false},empty:()=>{records=[]},actions,calls};
`;
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2,hasTouch:true});
 await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+fs.readFileSync('public/theme.css','utf8')+'</style><main><header><button id="bell">Entradas</button></header><div id="view"></div></main>');
 await page.addScriptTag({content:fixture});
 await page.evaluate(()=>test.start());
 await page.getByRole('button',{name:'Pendências de recebimento (8)'}).click();
 await page.getByText('8 entradas pendentes',{exact:true}).waitFor();
 assert.equal(await page.locator('#receiptPendingRows section').count(),8);
 assert.equal(await page.getByText(/NÃO MOSTRAR/).count(),0);
 assert.equal(await page.getByText('Quantidade: 2 caixa(s) · 100 embalagens',{exact:true}).count(),6);
 assert.equal(await page.getByText('Quantidade: 2 embalagens',{exact:true}).count(),2);
 assert.equal(await page.getByRole('button',{name:'Salvar entrada no estoque'}).count(),1);
 assert.equal(await page.getByText('lote, unidades internas',{exact:false}).count(),0);
 assert.ok((await page.locator('#bell').innerText()).includes('8 pend.'));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 if(process.env.VISUAL_SCREENSHOTS)await page.screenshot({path:'/tmp/farma-r54-pendencias-mobile.png',fullPage:false});
 // Both edit and discard return directly to the pending-only list, which shrinks.
 await page.locator('section').filter({hasText:'FUROSEMIDA 40 MG'}).getByRole('button',{name:'Corrigir e regularizar entrada'}).click();
 await page.getByText('7 entradas pendentes',{exact:true}).waitFor();
 page.once('dialog',d=>d.accept());
 await page.locator('section').filter({hasText:'Caixas de medicamento parcialmente visíveis'}).getByRole('button',{name:'Descartar leitura extra'}).click();
 await page.getByText('6 entradas pendentes',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>test.actions),[['box','edit'],['pack','discard']]);
 assert.equal(await page.getByText(/FUROSEMIDA|Caixas de medicamento parcialmente visíveis/).count(),0);
 await page.locator('section').filter({hasText:'Produto pendente 0'}).getByRole('button',{name:'Salvar entrada no estoque'}).click();
 await page.getByText('5 entradas pendentes',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>test.actions),[['box','edit'],['pack','discard'],['p0','save']]);
 await page.evaluate(async()=>{test.setRole();await test.sync()});
 assert.equal(await page.getByRole('button',{name:'Corrigir e regularizar entrada'}).count(),0);
 await page.evaluate(async()=>{test.empty();await test.sync()});
 await page.getByText('Nenhuma entrada pendente.',{exact:true}).waitFor();
 assert.equal(await page.locator('#receiptPendingRows section').count(),0);
 await page.evaluate(()=>test.back());
 await page.getByRole('button',{name:'Pendências de recebimento (0)'}).waitFor();
 assert.equal(await page.locator('#bell').innerText(),'🔔 Entradas');
 assert.equal(await page.getByText('83 entradas concluídas',{exact:true}).count(),1);
 assert.ok(!(await page.evaluate(()=>test.calls)).includes('label-receipts:250'));
 assert.equal(await page.evaluate(()=>window.err),undefined);
 console.log('RECEIPT_PENDING_R54=true; mobile, 8 pending, canceled/resolved excluded, receipt/pack routing, stock permission, empty and counter tested.');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
