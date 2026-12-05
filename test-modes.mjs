import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync,readdirSync} from 'node:fs';import worker from './src/worker.mjs';
function make(){const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+f,'utf8'));const DB={prepare(q){const b=(...a)=>({run:async()=>({meta:{changes:Number(db.prepare(q).run(...a).changes)}}),first:async()=>db.prepare(q).get(...a)||null,all:async()=>({results:db.prepare(q).all(...a)})});return{...b(),bind:b}},async batch(stmts){db.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};return{db,DB}}
const identity=make(),real=make(),test=make(),env={DB:identity.DB,REAL_DB:real.DB,TEST_DB:test.DB,FARMA_SPLIT_MODE:'1',BOOTSTRAP_SECRET:'test-only-mode-secret-abcdefghijklmnopqrstuvwxyz'};let cookies={},mode='real',gen=0;
async function call(path,method='GET',data){const r=await worker.fetch(new Request('https://example.test/api/'+path,{method,headers:{Origin:'https://example.test','Content-Type':'application/json','X-Farma-Mode':mode,'X-Farma-Generation':String(gen),Cookie:Object.entries(cookies).map(([k,v])=>k+'='+v).join('; ')},...(method==='GET'?{}:{body:JSON.stringify(data)})}),env);for(const line of r.headers.getSetCookie()){const [k,v]=line.split(';')[0].split('=');if(v)cookies[k]=v;else delete cookies[k]}return{status:r.status,body:await r.json()}}
assert.equal((await call('pin/activate','POST',{pin:'0471',activation:env.BOOTSTRAP_SECRET,name:'Admin'})).status,200);
const p={name:'Shampoo Teste',lab:'Marca',lot:'A',expiry:'2030-12-31',code:'',classification:'Outro',popular:'no',closed:0,open:0,openBoxes:[],loose:0,shelf:10,strips:0,perBox:1,stripsPerPack:1,pillsPerStrip:1,min:0,target:0,fraction:false};const payload={batchId:'opening-test-0001',sourceHash:'a'.repeat(64),confirm:true,records:[p]};
let r=await call('mode/switch','POST',{mode:'test',generation:gen});assert.equal(r.status,200,JSON.stringify(r.body));assert.equal((await call('inventory/opening','POST',payload)).status,409);mode=r.body.mode;gen=r.body.generation;const sale={batchId:'sale-pending-test-0001',items:[],deferred:[{name:'Aerodini TESTE',code:'',qty:8,unit:'pack',channel:'commercial',verified:true},{name:'Tosilax TESTE',code:'',qty:5,unit:'strip',channel:'commercial',verified:true}]};let saleResult=await call('movements','POST',sale);assert.ok([200,201].includes(saleResult.status),JSON.stringify(saleResult));let history=await call('sales/history-pending');assert.equal(history.status,200);assert.equal(history.body.length,2);assert.equal(history.body.reduce((n,x)=>n+x.qty,0),13);assert.equal(history.body.find(x=>x.unit==='strip').qty,5);assert.equal(real.db.prepare('SELECT count(*) n FROM pending_sales').get().n,0);assert.ok([200,201].includes((await call('movements','POST',sale)).status));assert.equal((await call('sales/history-pending')).body.length,2);assert.equal((await call('sales/cancel','POST',{batchId:sale.batchId,reason:'Teste de cancelamento',confirmed:true})).status,200);assert.equal((await call('sales/cancellations')).body.length,1);assert.equal((await call('sales/cancel','POST',{batchId:sale.batchId,reason:'Teste de repetição',confirmed:true})).status,200);assert.equal((await call('sales/cancellations')).body.length,1);console.log('Venda sem estoque: 13 itens persistidos, histórico consultável, repetição sem duplicidade e isolamento OK.');assert.equal((await call('inventory/opening','POST',payload)).status,201);assert.equal(test.db.prepare('SELECT count(*) n FROM products').get().n,1);assert.equal(real.db.prepare('SELECT count(*) n FROM products').get().n,0);
const labels=[{...p,id:'label-test-product-001',name:'Dipirona 1 g TESTE',code:'7898148291267',lot:'TESTE-A',perBox:10},{...p,id:'label-test-product-002',name:'Losartana 50 mg TESTE',code:'7896862918583',lot:'TESTE-B',perBox:100}];const receipt={batchId:'label-receipt-test-001',labelReceipt:true,newProducts:labels,items:labels.map((x,i)=>({type:'receive',productId:x.id,qty:i?1:10,unit:'box',reason:'Conferência conjunta Gemini'}))};const rr=await call('movements','POST',receipt);assert.ok([200,201].includes(rr.status),JSON.stringify(rr));const received=labels.map(x=>JSON.parse(test.db.prepare('SELECT data FROM products WHERE id=?').get(x.id).data));assert.equal(received[0].closed,10);assert.equal(received[0].closed*received[0].perBox,100);assert.equal(received[1].closed,1);assert.equal(received[1].perBox,100);assert.ok([200,201].includes((await call('movements','POST',receipt)).status));assert.equal(JSON.parse(test.db.prepare('SELECT data FROM products WHERE id=?').get(labels[0].id).data).closed,10);assert.equal(real.db.prepare('SELECT count(*) n FROM products').get().n,0);console.log('Recebimento conjunto: dois lotes, 11 caixas, 200 embalagens, sem duplicidade e isolado do estoque real.');
assert.equal((await call('staff/pin/create','POST',{name:'T',role:'Atendente',pin:'0902',permissions:[]})).status,403);r=await call('mode/switch','POST',{mode:'real',generation:gen});assert.equal(r.status,200,JSON.stringify(r.body));mode=r.body.mode;gen=r.body.generation;assert.equal((await call('products')).body.length,0);assert.equal(test.db.prepare('SELECT count(*) n FROM movements').get().n,0);assert.equal(test.db.prepare('SELECT count(*) n FROM products').get().n,0);assert.equal((await call('inventory/opening','POST',payload)).status,201);assert.equal(real.db.prepare('SELECT count(*) n FROM products').get().n,1);assert.equal(identity.db.prepare('SELECT count(*) n FROM products').get().n,0);assert.equal((await call('me')).status,200);console.log('Modo: isolamento físico, rejeição de tela antiga, descarte de teste, preservação da identidade e gravação real OK.');

assert.throws(()=>test.db.prepare("INSERT INTO products VALUES('late-write','{}',0,'','A','2030-01-01')").run(),/test_environment_closed/);

const {operationalBackup}=await import('./src/operational-backups.mjs');
const before=real.db.prepare('SELECT * FROM products ORDER BY id').all(),movesBefore=real.db.prepare('SELECT * FROM movements ORDER BY id').all(),staffBefore=real.db.prepare('SELECT * FROM staff ORDER BY id').all();
const actorId=staffBefore[0].id;
real.db.exec("CREATE TRIGGER simulate_backup_failure BEFORE INSERT ON backup_products BEGIN SELECT RAISE(ABORT,'backup_failed'); END");
await assert.rejects(()=>operationalBackup(real.DB,actorId),/backup_failed/);
assert.deepEqual(real.db.prepare('SELECT * FROM products ORDER BY id').all(),before);
assert.equal(real.db.prepare('SELECT count(*) n FROM operational_backups').get().n,0);
real.db.exec('DROP TRIGGER simulate_backup_failure');
const backup=await operationalBackup(real.DB,actorId);
assert.equal(real.db.prepare('SELECT count(*) n FROM products').get().n,0);
assert.deepEqual(real.db.prepare('SELECT * FROM staff ORDER BY id').all(),staffBefore);
await operationalBackup(real.DB,actorId,backup);
assert.deepEqual(real.db.prepare('SELECT * FROM products ORDER BY id').all(),before);
assert.deepEqual(real.db.prepare('SELECT * FROM movements ORDER BY id').all(),movesBefore);
assert.deepEqual(real.db.prepare('SELECT * FROM staff ORDER BY id').all(),staffBefore);
assert.equal(real.db.prepare('SELECT count(*) n FROM operational_backups').get().n,2);
assert.equal(test.db.prepare('SELECT count(*) n FROM products').get().n,0);
console.log('Backup transacional: falha bloqueia exclusão, restauração exata e isolamento OK.');

r=await call('mode/create-backup','POST',{pin:'0471',confirmation:'criar backup',generation:gen});assert.equal(r.status,200,JSON.stringify(r.body));gen=r.body.generation;const recoveryId=r.body.backupId;assert.deepEqual(real.db.prepare('SELECT * FROM products ORDER BY id').all(),before);assert.ok((await call('mode/backups')).body.some(b=>b.id===recoveryId));const count=real.db.prepare('SELECT count(*) n FROM operational_backups').get().n;
const preview=await call('mode/inspect-backup?id='+recoveryId+'&table=products');assert.equal(preview.status,200,JSON.stringify(preview.body));assert.deepEqual(preview.body.rows,JSON.parse(JSON.stringify(before)));assert.equal(preview.body.counts.find(x=>x.table==='products').count,before.length);assert.equal((await call('mode/inspect-backup?id='+recoveryId+'&table=staff')).status,400);console.log('Conteúdo do backup consultável, registros exatos e tabela de identidade bloqueada.');
assert.equal((await call('mode/reset-real','POST',{pin:'9999',confirmation:'zerar estoque real',generation:gen,backupId:recoveryId})).status,403);
real.db.prepare('UPDATE products SET revision=revision+1').run();r=await call('mode/reset-real','POST',{pin:'0471',confirmation:'  Zerar  estoque real  ',generation:gen,backupId:recoveryId});assert.equal(r.status,409);assert.equal(r.body.code,'BACKUP_STALE');assert.ok(r.body.changedTables.includes('products'));assert.equal(r.body.generation,(await call('mode/status')).body.generation);gen=r.body.generation;assert.equal(real.db.prepare('SELECT count(*) n FROM products').get().n,before.length);real.db.prepare('UPDATE products SET revision=revision-1').run();
r=await call('mode/reset-real','POST',{pin:'0471',confirmation:'ZERAR ESTOQUE REAL',generation:gen,backupId:recoveryId});assert.equal(r.status,200,JSON.stringify(r.body));gen=r.body.generation;assert.equal((await call('products')).body.length,0);assert.equal(real.db.prepare('SELECT count(*) n FROM operational_backups').get().n,count);r=await call('mode/restore-real','POST',{pin:'0471',confirmation:'restaurar estoque real',generation:gen,backupId:recoveryId});assert.equal(r.status,200,JSON.stringify(r.body));gen=r.body.generation;assert.deepEqual(real.db.prepare('SELECT * FROM products ORDER BY id').all(),before);assert.deepEqual(real.db.prepare('SELECT * FROM movements ORDER BY id').all(),movesBefore);console.log('Backup prévio visível, alteração bloqueia limpeza, sem duplicação e restauração exata.');

const alternatives=(await call('mode/backups')).body;assert.ok(alternatives.length>=2);const emptyBackup=alternatives.find(b=>b.products===0);assert.ok(emptyBackup);r=await call('mode/restore-real','POST',{pin:'0471',confirmation:'RESTAURAR ESTOQUE REAL',generation:gen,backupId:emptyBackup.id});assert.equal(r.status,200,JSON.stringify(r.body));gen=r.body.generation;assert.equal((await call('products')).body.length,0);r=await call('mode/restore-real','POST',{pin:'0471',confirmation:'RESTAURAR ESTOQUE REAL',generation:gen,backupId:recoveryId});assert.equal(r.status,200,JSON.stringify(r.body));gen=r.body.generation;assert.deepEqual(real.db.prepare('SELECT * FROM products ORDER BY id').all(),before);console.log('Seleção de backups distintos: restauração pelo identificador escolhido, não pelo mais recente.');


 // Practical receiving in isolated REAL-mode fixture, never a remote operational database.
 const practicalLot={...p,id:'practical-label-0001',name:'Metformina teste 500 mg',strength:'500 mg',code:'7898148291267',lot:'PRATICO-A',perBox:50,classification:'Genérico',manufacture:'10/2026',salesUse:'both',min:1,target:2};
 const practicalReceipt={batchId:'practical-receipt-0001',labelReceipt:true,newProducts:[practicalLot],items:[{type:'receive',productId:practicalLot.id,qty:10,unit:'box',receiptChannel:'both',receiptDetails:{classification:'Genérico',manufacture:'10/2026',lab:'Laboratório teste',supplier:'Fornecedor A',distributor:'Distribuidora A'},reason:'Conferência de uma etiqueta e dez caixas'}]};
 let practical=await call('movements','POST',practicalReceipt);assert.equal(practical.status,200,JSON.stringify(practical.body));
 let registered=(await call('products')).body.find(x=>x.id===practicalLot.id);
 assert.equal(registered.closed,10);assert.equal(registered.closed*registered.perBox,500);assert.equal(registered.salesUse,'both');assert.equal(registered.classification,'Genérico');assert.equal(registered.manufacture,'10/2026');
 assert.equal((await call('movements','POST',practicalReceipt)).status,200);
 practical=await call('movements','POST',{batchId:'practical-receipt-0002',labelReceipt:true,newProducts:[],items:[{type:'receive',productId:practicalLot.id,qty:1,unit:'box',receiptChannel:'commercial',receiptDetails:{classification:'Genérico',manufacture:'10/2026',lab:'Laboratório teste',supplier:'Fornecedor B',distributor:'Distribuidora B'},reason:'Recebimento do mesmo lote'}]});
 assert.equal(practical.status,200,JSON.stringify(practical.body));
 registered=(await call('products')).body.find(x=>x.id===practicalLot.id);assert.equal(registered.closed,11);assert.equal(registered.salesUse,'commercial');assert.equal(registered.manufacture,'10/2026');
 assert.equal(test.db.prepare('SELECT count(*) n FROM products').get().n,0);
 const practicalForecast=await call('forecast');assert.equal(practicalForecast.status,200);assert.ok(practicalForecast.body.some(x=>x.key===practicalLot.code));
 const companiesHistory=await call('label-receipts');assert.equal(companiesHistory.status,200,JSON.stringify(companiesHistory.body));const firstCompany=companiesHistory.body.find(x=>x.batch_id==='practical-receipt-0001'),secondCompany=companiesHistory.body.find(x=>x.batch_id==='practical-receipt-0002');assert.equal(JSON.parse(firstCompany.receipt_details).supplier,'Fornecedor A');assert.equal(JSON.parse(firstCompany.receipt_details).distributor,'Distribuidora A');assert.equal(JSON.parse(secondCompany.receipt_details).supplier,'Fornecedor B');assert.equal(JSON.parse(secondCompany.receipt_details).distributor,'Distribuidora B');assert.equal(JSON.parse(firstCompany.receipt_details).lab,'Laboratório teste');console.log('RECEIPT_COMPANIES_HISTORY=true; distinct roles preserved per receipt.');
 console.log('PRACTICAL_REAL_MODE_FIXTURE=true; single-label quantity, persistent classification and modality, manufacturing, replay protection, isolated stock and forecast passed.');


 // Physical shelf counts in the isolated REAL-mode fixture; no live data.
 const startCount=async()=>{await new Promise(r=>setTimeout(r,5));const r=await call('inventory/photo-count');assert.equal(r.status,200,JSON.stringify(r.body));return r.body.capturedAt;};
 let capturedAt=await startCount();
 let current=(await call('products')).body.find(x=>x.id===practicalLot.id);
 const shelfCount={batchId:'photo-count-shelf-0001',confirmed:true,capturedAt,location:'shelf',rows:[{productId:current.id,expectedRevision:current.revision,quantity:5,capacity:5}]};
 let counted=await call('inventory/photo-count','POST',shelfCount);assert.equal(counted.status,201,JSON.stringify(counted.body));
 assert.equal((await call('inventory/photo-count','POST',shelfCount)).status,200);
 current=(await call('products')).body.find(x=>x.id===practicalLot.id);assert.equal(current.shelf,5);assert.equal(current.closed,11);assert.equal(current.shelfProfile.capacity,5);
 capturedAt=await startCount();const stale={...shelfCount,batchId:'photo-count-stale-0001',capturedAt,rows:[{productId:current.id,expectedRevision:current.revision,quantity:5,capacity:5}]};
 let saleAfter=await call('movements','POST',{batchId:'photo-count-sale-0001',items:[{type:'sell',productId:current.id,qty:3,unit:'pack',channel:'commercial'}]});assert.equal(saleAfter.status,200,JSON.stringify(saleAfter.body));
 assert.equal((await call('inventory/photo-count','POST',stale)).status,409);
 current=(await call('products')).body.find(x=>x.id===practicalLot.id);assert.equal(current.shelf,2);assert.equal(current.shelfProfile.capacity,5);
 const {stockWarnings}=await import('./src/stock-warnings.mjs');
 const warnings=stockWarnings([current],new Date().toISOString().slice(0,10));assert.ok(warnings.some(x=>x.type==='replenish'&&x.detail.includes('Repor 3')));
 let replenish=await call('movements','POST',{batchId:'photo-count-replenish-0001',items:[{type:'replenish',productId:current.id,qty:3,unit:'pack',channel:'commercial'}]});assert.equal(replenish.status,200,JSON.stringify(replenish.body));
 current=(await call('products')).body.find(x=>x.id===practicalLot.id);assert.equal(current.shelf,5);assert.equal(current.closed*current.perBox+current.open+current.loose,547);
 capturedAt=await startCount();
 const depot={batchId:'photo-count-depot-0001',confirmed:true,capturedAt,location:'depot',rows:[{productId:current.id,expectedRevision:current.revision,closed:10,open:47,loose:0}]};
 counted=await call('inventory/photo-count','POST',depot);assert.equal(counted.status,201,JSON.stringify(counted.body));
 current=(await call('products')).body.find(x=>x.id===practicalLot.id);assert.equal(current.shelf,5);assert.equal(current.open,47);
 capturedAt=await startCount();
 const fresh={batchId:'photo-count-new-0001',confirmed:true,capturedAt,location:'shelf',rows:[{newProduct:{name:'Produto foto teste',lab:'Lab teste',lot:'FOTO-01',expiry:'2030-12-31',classification:'Genérico',salesUse:'commercial',code:'',strength:'10 mg',form:'Comprimido',perBox:10,stripsPerPack:1,pillsPerStrip:1},quantity:7,capacity:null}]};
 counted=await call('inventory/photo-count','POST',fresh);assert.equal(counted.status,201,JSON.stringify(counted.body));
 const newCounted=(await call('products')).body.find(x=>x.name==='Produto foto teste');assert.equal(newCounted.shelf,7);assert.equal(newCounted.shelfProfile.capacity,7);assert.equal(newCounted.shelfProfile.source,'observed-count');
 assert.equal((await call('inventory/photo-count','POST',{...fresh,batchId:'photo-count-new-duplicate'})).status,409);
 assert.equal(test.db.prepare('SELECT count(*) n FROM products').get().n,0);
 console.log('PHOTO_INVENTORY_INTEGRATION=true; physical counts, stale revision rejection, idempotency, replenishment transfer, new lot and isolation.');

{
 const before=real.db.prepare('SELECT count(*) n FROM movements').get().n;
 const smart=await call('stock-intelligence/consult','POST',{requests:[{name:'Metformina',strength:'500 mg'},{name:'Metformina',strength:'850 mg'},{name:'Produto inexistente XYZ'}]});assert.equal(smart.status,200,JSON.stringify(smart.body));assert.equal(smart.body.rows[0].status,'registered');assert.equal(smart.body.rows[0].variants[0].shelf,5);assert.equal(smart.body.rows[0].variants[0].supplier,'Fornecedor B');assert.equal(smart.body.rows[0].variants[0].distributor,'Distribuidora B');assert.equal(smart.body.rows[1].status,'not-inventoried');assert.equal(smart.body.rows[2].status,'not-inventoried');
 const buying=await call('stock-intelligence/purchases');assert.equal(buying.status,200,JSON.stringify(buying.body));assert.ok(buying.body.rows.some(g=>g.code===practicalLot.code));assert.equal(real.db.prepare('SELECT count(*) n FROM movements').get().n,before);assert.equal(test.db.prepare('SELECT count(*) n FROM products').get().n,0);console.log('STOCK_INTELLIGENCE_INTEGRATION=true; fresh reads, dose discrimination, vendor history and no stock mutation.');
}

{
 let current=(await call('products')).body.find(x=>x.id===practicalLot.id);
 const before={closed:current.closed,open:current.open,shelf:current.shelf};
 await new Promise(r=>setTimeout(r,5));let capturedAt=(await call('inventory/photo-count')).body.capturedAt;
 let counted=await call('inventory/photo-count','POST',{batchId:'video-count-avulsos-0001',confirmed:true,source:'video',scope:'loose',location:'depot',capturedAt,rows:[{productId:current.id,expectedRevision:current.revision,loose:9}]});
 assert.equal(counted.status,201,JSON.stringify(counted.body));current=(await call('products')).body.find(x=>x.id===practicalLot.id);
 assert.equal(current.loose,9);assert.equal(current.closed,before.closed);assert.equal(current.open,before.open);assert.equal(current.shelf,before.shelf);
 await new Promise(r=>setTimeout(r,5));capturedAt=(await call('inventory/photo-count')).body.capturedAt;
 counted=await call('inventory/photo-count','POST',{batchId:'video-count-fardos-0001',confirmed:true,source:'video',scope:'bulk',location:'depot',capturedAt,rows:[{productId:current.id,expectedRevision:current.revision,closed:2,open:3}]});
 assert.equal(counted.status,201,JSON.stringify(counted.body));current=(await call('products')).body.find(x=>x.id===practicalLot.id);
 assert.equal(current.loose,9);assert.equal(current.closed,2);assert.equal(current.open,3);assert.equal(current.shelf,before.shelf);
 console.log('VIDEO_INVENTORY_SCOPE=true; loose shelf and bulk stock isolated; retail shelf preserved.');
}

{
 const archive='pending-receipt-recover-test-01',saved=await call('label-readings','POST',{batchId:archive,rows:[{name:'Metformina',lab:'Lab teste',lot:'PENDING-REC',expiry:'2030-12-31',qty:'1',perBox:'60',pendingReason:'EAN comercial'}]});
 assert.equal(saved.status,201,JSON.stringify(saved.body));let records=(await call('label-readings')).body;assert.equal(JSON.parse(records.find(x=>x.id===archive).payload).labelReadings[0].qty,'1');
 const newId='pending-receipt-product-001',data={...practicalLot,id:newId,lot:'PENDING-REC',expiry:'2030-12-31',perBox:60,manufacture:'',classification:'Genérico',salesUse:'commercial',popular:'unknown'};
 const payload={batchId:'pending-receipt-recovery-01',labelReceipt:true,pendingRecovery:{batchId:archive,index:0},volumeKeys:['pending-label:'+archive+':0'],newProducts:[data],items:[{type:'receive',productId:newId,qty:1,unit:'box',receiptChannel:'commercial'}]};
 let done=await call('movements','POST',payload);assert.equal(done.status,200,JSON.stringify(done.body));assert.equal((await call('products')).body.find(x=>x.id===newId).closed,1);
 assert.equal((await call('movements','POST',payload)).status,200);assert.equal((await call('movements','POST',{...payload,batchId:'pending-receipt-recovery-02'})).status,409);
 records=(await call('label-readings')).body;assert.equal(JSON.parse(records.find(x=>x.id===archive).resolved)[0].batchId,payload.batchId);console.log('PENDING_RECEIPT_RECOVERY=true; legacy archive, physical quantity, atomic conversion and no duplicate.');
}

{
 const baseline=(await call('receipts/count')).body;
 const id='receipt-no-ean-001',archive={name:'Produto a conferir',qty:'2',perBox:'',pendingReason:'validade'};
 const product={...practicalLot,id,code:'',name:'Losartana teste sem EAN',lab:'Brainfarma',lot:'B26J0423-TEST',expiry:'2028-09-30',perBox:60,popular:'unknown',salesUse:'commercial',manufacture:''};
 const payload={batchId:'receipt-count-mixed-test-01',labelReceipt:true,newProducts:[product],items:[{type:'receive',productId:id,qty:1,unit:'box',receiptChannel:'commercial'}],labelReadings:[archive]};
 let res=await call('movements','POST',payload);assert.equal(res.status,200,JSON.stringify(res.body));let now=(await call('receipts/count')).body;
 assert.equal(now.entries,baseline.entries+2);assert.equal(now.boxes,baseline.boxes+3);assert.equal(now.physical,baseline.physical+1);
 const registered=(await call('products')).body.find(p=>p.id===id);assert.equal(registered.closed,1);assert.equal(registered.code,'');assert.equal(registered.popular,'unknown');
 assert.equal((await call('movements','POST',payload)).status,200);assert.equal((await call('receipts/count')).body.entries,now.entries);
 const archived=(await call('label-readings')).body.find(x=>x.id===payload.batchId);assert.equal(JSON.parse(archived.payload).labelReadings[0].qty,'2');
 const convert={batchId:'receipt-count-convert-01',labelReceipt:true,pendingRecovery:{batchId:payload.batchId,index:0},volumeKeys:['pending-label:'+payload.batchId+':0'],items:[{type:'receive',productId:id,qty:2,unit:'box',receiptChannel:'commercial'}]};
 assert.equal((await call('movements','POST',convert)).status,200);const after=(await call('receipts/count')).body;assert.equal(after.entries,now.entries);assert.equal(after.boxes,now.boxes);assert.equal(after.physical,now.physical-1);
 console.log('RECEIPT_COUNT_NO_EAN=true; no barcode required, atomic physical receipt, replay and conversion do not duplicate count.');
}

{
 const baseline=(await call('receipts/count')).body,product=(await call('products')).body.find(p=>p.id==='receipt-no-ean-001');
 const key='label-photo:'+'a'.repeat(64),key2='label-photo:'+'b'.repeat(64);
 const payload={batchId:'label-dedupe-receipt-001',labelReceipt:true,volumeKeys:[key],items:[{type:'receive',productId:product.id,qty:1,unit:'box',receiptChannel:'commercial'}]};
 let res=await call('movements','POST',payload);assert.equal(res.status,200,JSON.stringify(res.body));
 assert.equal((await call('movements','POST',payload)).status,200);
 assert.equal((await call('movements','POST',{...payload,batchId:'label-dedupe-receipt-002'})).status,409);
 let check=await call('label-duplicate-check','POST',{keys:[key],lot:product.lot});assert.equal(check.status,200);assert.equal(check.body.exact.length,1);assert.ok(check.body.possible.some(x=>x.batch_id===payload.batchId));
 assert.equal((await call('movements','POST',{...payload,batchId:'label-dedupe-receipt-003',volumeKeys:[key2]})).status,200);
 const archive='label-dedupe-archive-001';assert.equal((await call('label-readings','POST',{batchId:archive,rows:[{name:product.name,lab:product.lab,lot:product.lot,expiry:product.expiry,perBox:60,qty:1}]})).status,201);
 let discard=await call('label-duplicate-discard','POST',{batchId:archive,index:0,originalBatchId:payload.batchId,confirmed:true});assert.equal(discard.status,200,JSON.stringify(discard.body));
 assert.equal((await call('receipts/count')).body.entries,baseline.entries+2);
 let records=(await call('label-readings')).body;assert.equal(JSON.parse(records.find(x=>x.id===archive).resolved)[0].discarded,1);
 assert.equal((await call('label-duplicate-discard','POST',{batchId:archive,index:0,originalBatchId:payload.batchId,confirmed:true})).status,409);
 console.log('LABEL_DEDUPE_PERSISTENT=true; exact identifier blocks repeat, distinct boxes accepted, legacy duplicate removed without changing stock.');
}

{
 const id='receipt-no-ean-001',product=(await call('products')).body.find(p=>p.id===id),archive='bell-inconsistent-archive-01';
 const before=(await call('products')).body.find(p=>p.id===id).closed;
 assert.equal((await call('label-readings','POST',{batchId:archive,rows:[{name:product.name,lab:product.lab,lot:product.lot,expiry:product.expiry,qty:1,perBox:product.perBox}]})).status,201);
 let pairs=(await call('receipts/inconsistencies')).body;
 const pair=pairs.find(x=>x.archive?.batch_id===archive&&x.posted?.batch_id==='label-dedupe-receipt-001');
 assert.ok(pair,JSON.stringify(pairs));assert.equal(pair.kind,'archive-posted');assert.equal(pair.archive.qty,1);assert.equal(pair.posted.perBox,60);
 assert.ok((await call('receipts/count')).body.inconsistencies>=1);
 assert.equal((await call('label-duplicate-discard','POST',{batchId:archive,index:0,originalBatchId:pair.posted.batch_id,confirmed:true})).status,200);
 assert.equal((await call('products')).body.find(p=>p.id===id).closed,before);
 pairs=(await call('receipts/inconsistencies')).body;assert.ok(!pairs.some(x=>x.archive?.batch_id===archive));
 const distinct=pairs.find(x=>x.kind==='posted-posted'&&[x.first.batch_id,x.second.batch_id].includes('label-dedupe-receipt-001')&&[x.first.batch_id,x.second.batch_id].includes('label-dedupe-receipt-003'));
 assert.ok(distinct);const reviewed=await call('receipts/inconsistencies/review','POST',{pair:distinct.pair,decision:'distinct',confirmed:true});assert.equal(reviewed.status,200,JSON.stringify(reviewed.body));
 assert.ok(!(await call('receipts/inconsistencies')).body.some(x=>x.pair===distinct.pair));
 assert.equal((await call('products')).body.find(p=>p.id===id).closed,before);
 console.log('RECEIPT_INCONSISTENCY_INTEGRATION=true; flag archive and original, discard only archive, distinct boxes reviewed without stock changes.');
}

{
 const product=(await call('products')).body.find(p=>p.id==='receipt-no-ean-001'),id='unique-legacy-test-lot-01',batch='unique-legacy-posted-01',archive='unique-legacy-archive-01';
 const next={...product,id,lot:'LEGACY-UNIQUE-ONLY-PAIR',name:'Metformina HCL 500MG COMP C/30GEN',lab:'TEUTO',expiry:'2028-08-31',perBox:50};
 assert.equal((await call('movements','POST',{batchId:batch,labelReceipt:true,newProducts:[next],items:[{type:'receive',productId:id,qty:1,unit:'box',receiptChannel:'commercial'}]})).status,200);
 assert.equal((await call('label-readings','POST',{batchId:archive,rows:[{name:'METFORMINA HCL COMPRIMIDO SIMPLES 500MG C/30',lab:'TEUTO',lot:next.lot,expiry:next.expiry,qty:'1',perBox:'50'}]})).status,201);
 const pairs=(await call('receipts/inconsistencies')).body;assert.ok(pairs.some(x=>x.archive?.batch_id===archive&&x.posted?.batch_id===batch),JSON.stringify(pairs));console.log('RECEIPT_LEGACY_MIXED_TYPES=true; archived string quantities match numeric posted receipt.');
}

{
 const saleId='reconcile-before-inventory-01',knownId='reconcile-product-01',code='7898148291267';
 // Use an existing exact lot for known short sales; new product code chosen independently below.
 const p={...((await call('products')).body.find(x=>x.id==='receipt-no-ean-001')),id:knownId,name:'Conciliação teste 500 mg',lot:'CONCILIACAO-TESTE',code:'7896862918583',strength:'500 mg',lab:'Laboratório teste',form:'Comprimido',expiry:'2038-01-01',perBox:10,stripsPerPack:2,pillsPerStrip:10,fraction:true};
 const sale={batchId:saleId,items:[],deferred:[{code:p.code,name:p.name,qty:5,unit:'pack',channel:'commercial',verified:true},{code:p.code,name:p.name,qty:2,unit:'strip',channel:'commercial',verified:true}]};
 assert.equal((await call('movements','POST',sale)).status,200);
 assert.equal((await call('movements','POST',{batchId:'reconcile-receipt-01',labelReceipt:true,newProducts:[p],items:[{type:'receive',productId:knownId,qty:3,unit:'box',receiptChannel:'commercial'}]})).status,200);
 let current=(await call('products')).body.find(x=>x.id===knownId);
 assert.equal(current.closed*current.perBox+current.open+current.loose+current.shelf,25);const forecastBefore=(await call('forecast')).body.find(x=>x.key===p.code);assert.equal(forecastBefore.sold,120);
 const pendingBefore=(await call('sales/pending')).body.filter(x=>x.batch_id===saleId);assert.equal(pendingBefore.length,1);assert.equal(pendingBefore[0].unit,'strip');assert.ok(pendingBefore.every(x=>x.matched_product_id===knownId));
 await new Promise(r=>setTimeout(r,5));let capturedAt=(await call('inventory/photo-count')).body.capturedAt;
 let result=await call('inventory/photo-count','POST',{batchId:'reconcile-depot-01',location:'depot',capturedAt,confirmed:true,source:'manual',rows:[{productId:knownId,expectedRevision:current.revision,closed:3,open:0,loose:0}]});
 assert.equal(result.status,201,JSON.stringify(result.body));assert.equal(result.body.reconciled,0);
 current=(await call('products')).body.find(x=>x.id===knownId);
 await new Promise(r=>setTimeout(r,5));capturedAt=(await call('inventory/photo-count')).body.capturedAt;
 const payload={batchId:'reconcile-shelf-01',location:'shelf',capturedAt,confirmed:true,source:'manual',rows:[{productId:knownId,expectedRevision:current.revision,quantity:20,capacity:null,strips:8}]};
 result=await call('inventory/photo-count','POST',payload);assert.equal(result.status,201,JSON.stringify(result.body));assert.equal(result.body.reconciled,1);
 current=(await call('products')).body.find(x=>x.id===knownId);assert.equal(current.shelf,20);assert.equal(current.strips,8);assert.equal(current.closed,3);
 assert.equal((await call('sales/pending')).body.filter(x=>x.batch_id===saleId).length,0);
 assert.ok((await call('sales/history-pending')).body.filter(x=>x.batch_id===saleId).every(x=>x.reconciled_at&&(x.unit==='pack'?x.reconciled_batch_id.startsWith('stock:'):x.reconciled_batch_id===payload.batchId)));
 assert.equal((await call('inventory/photo-count','POST',payload)).body.replayed,true);
 assert.equal((await call('forecast')).body.find(x=>x.key===p.code).sold,120);
 const history=(await call('turnover/months')).body.find(x=>x.id===knownId);assert.equal(Object.values(history.months).reduce((a,b)=>a+b,0),6);
 assert.equal((await call('sales/cancel','POST',{batchId:saleId,reason:'Teste',confirmed:true})).status,200);
 assert.equal((await call('forecast')).body.find(x=>x.key===p.code).sold,0);
 assert.equal((await call('products')).body.find(x=>x.id===knownId).shelf,20);assert.equal((await call('products')).body.find(x=>x.id===knownId).closed,3);
 console.log('SALE_RECONCILIATION_INTEGRATION=true; pack debit after receipt, strips reconciled by physical count, idempotency, history, forecast and turnover.');
}

{
 const sample=(await call('products')).body.find(x=>x.id==='receipt-no-ean-001');
 const p={...sample,id:'universal-los-a',name:'Losartana 50 mg COMP C/30',active:'Losartana',strength:'50 mg',lab:'Teuto Brasileiro',form:'COMP',code:'7891234567895',lot:'UNIVERSAL-A',expiry:'2030-01-01',perBox:10,stripsPerPack:3,pillsPerStrip:10,fraction:false};
 const p2={...p,id:'universal-los-b',lot:'UNIVERSAL-B',expiry:'2031-01-01'};
 const intake={batchId:'universal-los-receipt',labelReceipt:true,newProducts:[p,p2],items:[{type:'receive',productId:p.id,qty:1,unit:'box',receiptChannel:'commercial'},{type:'receive',productId:p2.id,qty:1,unit:'box',receiptChannel:'commercial'}]};
 assert.equal((await call('movements','POST',intake)).status,200);
 const sale={batchId:'universal-los-sale',items:[],deferred:[{name:'losartana potássica 50mg teuto 30 comprimidos revestidos',code:'',qty:12,unit:'pack',channel:'commercial',verified:true}]};
 assert.equal((await call('movements','POST',sale)).status,200);
 const available=p=>p.shelf+p.loose+p.open+p.closed*p.perBox;
 let products=(await call('products')).body;assert.equal(available(products.find(x=>x.id===p.id)),0);assert.equal(available(products.find(x=>x.id===p2.id)),8);
 assert.equal((await call('sales/pending')).body.filter(x=>x.batch_id===sale.batchId).length,0);
 const posted=real.db.prepare("SELECT type,quantity FROM movements WHERE batch_id=?").all(sale.batchId);assert.equal(posted.length,2);assert.equal(posted.reduce((a,b)=>a+b.quantity,0),12);assert.ok(posted.every(x=>x.type==='sale_settlement'));
 const replay=await call('movements','POST',sale);assert.equal(replay.status,200);assert.equal(replay.body.replayed,true);
 products=(await call('products')).body;assert.equal(available(products.find(x=>x.id===p2.id)),8);
 const ds={batchId:'universal-dapa-sale',items:[],deferred:[{name:'dapagliflozina 10 mg eurofarma 30 comprimidos revestidos',code:'',qty:1,unit:'pack',channel:'commercial',verified:true}]};
 assert.equal((await call('movements','POST',ds)).status,200);assert.equal((await call('sales/pending')).body.filter(x=>x.batch_id===ds.batchId).length,1);
 const d={...p,id:'universal-dapa',name:'Dapagliflozina',active:'Dapagliflozina',strength:'10 mg',lab:'Eurofarma',code:'',lot:'UNIVERSAL-DAPA'};
 const rec={batchId:'universal-dapa-receipt',labelReceipt:true,newProducts:[d],items:[{type:'receive',productId:d.id,qty:1,unit:'box',receiptChannel:'commercial'}]};
 assert.equal((await call('movements','POST',rec)).status,200);assert.equal((await call('sales/pending')).body.filter(x=>x.batch_id===ds.batchId).length,0);
 assert.equal(available((await call('products')).body.find(x=>x.id===d.id)),9);
 assert.equal((await call('sales/history-pending')).body.filter(x=>x.batch_id===ds.batchId).length,1);
 console.log('UNIVERSAL_DEBIT_WORKER=true; historical text, FEFO across lots, sale replay, absent product later received, no duplicate sale.');
}

{
 const sample=(await call('products')).body.find(x=>x.id==='receipt-no-ean-001');
 const med={...sample,id:'mixed-nitro-01',name:'Nitrofurantoína 100 mg',active:'Nitrofurantoína',lab:'Teuto',strength:'100 mg',form:'28 cápsulas',classification:'Genérico',code:'',lot:'MIX-NITRO',expiry:'2035-01-01',perBox:10,stripsPerPack:1,pillsPerStrip:28,fraction:false};
 assert.equal((await call('movements','POST',{batchId:'mixed-med-receipt-01',labelReceipt:true,newProducts:[med],items:[{type:'receive',productId:med.id,qty:1,unit:'box',receiptChannel:'commercial'}]})).status,200);
 const sale={batchId:'mixed-all-products-sale-01',items:[{type:'sell',productId:med.id,qty:1,unit:'pack',channel:'commercial'}],deferred:[{name:'Prendedor de chupeta Buba unidade',code:'',qty:1,unit:'pack',channel:'commercial',verified:true},{name:'',code:'',qty:1,unit:'pack',channel:'commercial',verified:true,unidentified:true}]};
 let r=await call('movements','POST',sale);assert.equal(r.status,200,JSON.stringify(r.body));
 const history=()=>call('sales/history-pending');let rows=(await history()).body.filter(x=>x.batch_id===sale.batchId);assert.equal(rows.length,3);assert.equal(rows.reduce((a,b)=>a+b.qty,0),3);assert.ok(rows.find(x=>!x.name&&!x.code));
 const accessory={...med,id:'mixed-buba-01',name:'Prendedor de chupeta',active:'',lab:'Buba',strength:'',form:'Unidade',classification:'Outro não medicamento',lot:'MIX-BUBA',stripsPerPack:1,pillsPerStrip:1};
 r=await call('movements','POST',{batchId:'mixed-buba-receipt-01',labelReceipt:true,newProducts:[accessory],items:[{type:'receive',productId:accessory.id,qty:1,unit:'box',receiptChannel:'commercial'}]});assert.equal(r.status,200,JSON.stringify(r.body));
 const balance=p=>p.shelf+p.loose+p.open+p.closed*p.perBox;assert.equal(balance((await call('products')).body.find(x=>x.id===accessory.id)),9);
 rows=(await history()).body.filter(x=>x.batch_id===sale.batchId);assert.equal(rows.length,3);assert.ok(rows.find(x=>x.name.includes('Prendedor')).reconciled_at);assert.ok(!rows.find(x=>!x.name&&!x.code).reconciled_at);
 const replay=await call('movements','POST',sale);assert.equal(replay.status,200);assert.equal(replay.body.replayed,true);assert.equal(balance((await call('products')).body.find(x=>x.id===accessory.id)),9);
 assert.equal((await call('movements','POST',{batchId:'mixed-no-quantity',items:[],deferred:[{name:'',code:'',qty:0,unit:'pack',channel:'commercial',verified:true,unidentified:true}]})).status,400);
 console.log('ALL_PRODUCTS_WORKER=true; mixed sale, later receipt, unidentified counted item, no false debit, idempotency.');
}

{
 const sample=(await call('products')).body.find(x=>x.id==='receipt-no-ean-001');
 const a={...sample,id:'loose-met-01',name:'Metformina',strength:'500 mg',lab:'Prati',form:'30 comprimidos',code:'',lot:'LOOSE-A',expiry:'2035-01-01',perBox:1,stripsPerPack:1,pillsPerStrip:30,fraction:false};
 const b={...a,id:'loose-los-01',name:'Losartana',strength:'50 mg',lab:'Teuto',lot:'LOOSE-B'};
 const sale={batchId:'loose-before-sale-01',items:[],deferred:[{name:'Metformina 500 mg Prati 30 comprimidos',code:'',qty:1,unit:'pack',channel:'commercial',verified:true}]};
 assert.equal((await call('movements','POST',sale)).status,200);
 const receipt={batchId:'loose-mixed-receipt-01',labelReceipt:true,looseReceipt:true,newProducts:[a,b],items:[{type:'receive',productId:a.id,qty:4,unit:'pack',receiptChannel:'commercial'},{type:'receive',productId:b.id,qty:2,unit:'pack',receiptChannel:'commercial'}],labelReadings:[{name:'Produto com lote ilegível',qty:3,perBox:1,unit:'pack',pendingReason:'lote'}],volumeKeys:['label-loose-photo:'+'a'.repeat(64)]};
 let res=await call('movements','POST',receipt);assert.equal(res.status,200,JSON.stringify(res.body));
 const products=(await call('products')).body;assert.equal(products.find(x=>x.id===a.id).loose,3);assert.equal(products.find(x=>x.id===a.id).closed,0);assert.equal(products.find(x=>x.id===b.id).loose,2);
 const row=(await call('label-readings')).body.find(x=>x.id===receipt.batchId);assert.equal(JSON.parse(row.payload).labelReadings[0].unit,'pack');
 assert.equal((await call('movements','POST',receipt)).body.replayed,true);
 assert.equal((await call('movements','POST',{...receipt,batchId:'loose-duplicate-photo-01'})).status,409);
 const recovery={batchId:'loose-recovery-01',labelReceipt:true,looseReceipt:true,pendingRecovery:{batchId:receipt.batchId,index:0},volumeKeys:['pending-label:'+receipt.batchId+':0'],items:[{type:'receive',productId:b.id,qty:3,unit:'pack',receiptChannel:'commercial'}]};
 assert.equal((await call('movements','POST',{...recovery,items:[{...recovery.items[0],unit:'box'}]})).status,400);
 assert.equal((await call('movements','POST',recovery)).status,200);
 assert.equal((await call('products')).body.find(x=>x.id===b.id).loose,5);
 console.log('LOOSE_RECEIPT_WORKER=true; mixed receipt, reconciliation, incomplete unit preservation, replay, duplicate photo and recovery.');
}
