import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';import worker from './src/worker.mjs';
const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON;'+readFileSync('migrations/0001_core.sql','utf8')+readFileSync('migrations/0002_guide.sql','utf8')+readFileSync('migrations/0003_operations.sql','utf8')+readFileSync('migrations/0004_completion.sql','utf8')+readFileSync('migrations/0005_sheet_sync.sql','utf8')+readFileSync('migrations/0006_leaflets.sql','utf8')+readFileSync('migrations/0007_leaflet_sections.sql','utf8')+readFileSync('migrations/0107_push_encryption.sql','utf8')+readFileSync('migrations/0112_push_receipt_confirmation.sql','utf8')+readFileSync('migrations/0109_notification_inbox.sql','utf8')+readFileSync('migrations/0120_stock_push_episodes.sql','utf8'));
const DB={prepare(q){return {bind(...a){return {run:async()=>{let r=sqlite.prepare(q).run(...a);return {meta:{changes:Number(r.changes)}}},first:async()=>sqlite.prepare(q).get(...a)||null,all:async()=>({results:sqlite.prepare(q).all(...a)})}}}},async batch(stmts){sqlite.exec('BEGIN');try{let ret=[];for(const s of stmts)ret.push(await s.run());sqlite.exec('COMMIT');return ret}catch(e){sqlite.exec('ROLLBACK');throw e}}};const env={DB,BOOTSTRAP_SECRET:'s'.repeat(40)};let cookie='';async function call(path,method='GET',data,other={}){let headers={Origin:'https://test.example','Content-Type':'application/json',Cookie:cookie,...other};let r=await worker.fetch(new Request('https://test.example/api/'+path,{method,headers,...(method==='GET'?{}:{body:JSON.stringify(data||{})})}),env);return {status:r.status,data:await r.json(),cookie:r.headers.get('Set-Cookie')}}
let admin={login:'admin',name:'Administrador Teste',role:'Administrador',password:'senha-de-teste-123'};assert.equal((await call('bootstrap','POST',admin,{'X-Bootstrap-Secret':env.BOOTSTRAP_SECRET})).status,201);let login=await call('login','POST',admin);assert.equal(login.status,200);cookie=login.cookie.split(';')[0];let adminCookie=cookie;const base={name:'Produto fictício',active:'Teste',lab:'Laboratório teste',code:'1234567890123',lot:'ABC',expiry:'2030-01-01',popular:'no',classification:'Genérico',strength:'1 g',form:'Comprimido',fraction:true,closed:1,open:0,loose:0,shelf:5,strips:5,perBox:50,stripsPerPack:1,pillsPerStrip:10,min:2,target:5,reason:'Inventário teste'};let p=await call('products','POST',base);assert.equal(p.status,201);let pid=p.data.id;
const item={productId:pid,type:'sell',qty:2,unit:'pack',channel:'commercial'};let b={batchId:'teste-lote-0001',items:[item,{...item,qty:99}]};assert.notEqual((await call('movements','POST',b)).status,200);assert.equal((await call('products')).data[0].shelf,5);
b={batchId:'teste-lote-0002',items:[item,{...item,unit:'strip',qty:1}]};assert.equal((await call('movements','POST',b)).status,200);let state=(await call('products')).data[0];assert.equal(state.shelf,3);assert.equal(state.strips,4);assert.equal(state.revision,3);assert.equal((await call('movements','POST',b)).data.replayed,true);assert.equal((await call('products')).data[0].shelf,3);
let user={name:'Funcionário Teste',role:'Balconista',login:'balcao',password:'senha-de-teste-456',permissions:['stock.read']};let created=await call('staff','POST',user);assert.equal(created.status,201);let u=await call('login','POST',user);assert.equal(u.status,200);cookie=u.cookie.split(';')[0];assert.equal((await call('products')).status,200);assert.equal((await call('movements','POST',{batchId:'teste-lote-0003',items:[item]})).status,403);cookie=adminCookie;assert.equal((await call('staff/edit','POST',{id:created.data.id,active:false})).status,200);cookie=u.cookie.split(';')[0];assert.equal((await call('products')).status,401);cookie=adminCookie;assert.equal((await call('audit')).data.length,3);assert.throws(()=>sqlite.exec('DELETE FROM movements'));console.log('API local: autenticação, lote atômico, idempotência, permissões, revogação e auditoria OK.');

assert.equal((await call('push/test','POST',{})).status,503);
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
env.VAPID_PRIVATE_JWK=JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey));
env.VAPID_PUBLIC_KEY=Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url');
env.VAPID_SUBJECT='mailto:test@example.invalid';
assert.equal((await call('push/key')).data.key,env.VAPID_PUBLIC_KEY);
assert.equal((await call('push/test','POST',{endpoint:'https://example.invalid/test'})).status,400);
const transport=globalThis.fetch;
try {
  globalThis.fetch=async (url,options)=>{
    const jwt=options.headers.Authorization.match(/^vapid t=([^,]+), k=/)[1].split('.');
    assert.equal(JSON.parse(Buffer.from(jwt[1],'base64url')).aud,new URL(url).origin);
    assert.ok(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pair.publicKey,Buffer.from(jwt[2],'base64url'),new TextEncoder().encode(jwt.slice(0,2).join('.'))));
    return new Response(null,{status:201});
  };
  const endpoint='https://web.push.apple.com/synthetic-test';
  assert.equal((await call('push/test','POST',{endpoint})).status,403);
  assert.equal((await call('push/subscribe','POST',{endpoint})).status,200);
  assert.equal((await call('push/status','POST',{endpoint})).data.registered,true);
  const testResult=await call('push/test','POST',{endpoint});assert.equal(testResult.status,200);assert.equal((await call('push/status','POST',{endpoint})).data.check.confirmedAt,null);assert.equal((await call('push/confirm-receipt','POST',{endpoint,testId:testResult.data.testId,received:true})).status,200);assert.ok((await call('push/status','POST',{endpoint})).data.check.confirmedAt);
  globalThis.fetch=async()=>Response.json({reason:'VapidPkHashMismatch'},{status:403});
  const rejected=await call('push/test','POST',{endpoint});assert.equal(rejected.status,502);assert.match(rejected.data.error,/VapidPkHashMismatch/);
  const saved=env.VAPID_PUBLIC_KEY;env.VAPID_PUBLIC_KEY='invalid';assert.equal((await call('push/key')).status,503);env.VAPID_PUBLIC_KEY=saved;
  console.log('PUSH_DIAGNOSTICS=true; key validation, ownership, provider errors and registered status.');
} finally {
  globalThis.fetch=transport;
  const endpoint='https://web.push.apple.com/synthetic-test';
  assert.equal((await call('push/unsubscribe','POST',{endpoint})).status,200);
  assert.equal((await call('push/status','POST',{endpoint})).data.registered,false);
}
// v0.4: stale adjustments cannot overwrite a sale; successful adjustments preserve audit.
let rev=(await call('products')).data[0].revision;
const correction={type:'adjust',productId:pid,reason:'Conferência fictícia',expectedRevision:rev-1,adjust:{shelf:2}};
assert.equal((await call('movements','POST',{batchId:'ajuste-obsoleto-01',items:[correction]})).status,409);
assert.equal((await call('products')).data[0].shelf,3);
assert.equal((await call('movements','POST',{batchId:'ajuste-atual-01',items:[{...correction,expectedRevision:rev}]})).status,200);
assert.equal((await call('products')).data[0].shelf,2);
assert.equal((await call('movements','POST',{batchId:'ajuste-lote-01',items:[{...correction,expectedRevision:rev+1,adjust:{lot:'outro'}}]})).status,400);
assert.equal((await call('reports/stock')).status,200);
assert.equal((await call('reports/movements')).data.length,4);
assert.equal((await call('products?after='+pid)).data.length,0);
let g={drug:'Produto fictício',indication:'Indicação fictícia',regimen:'Demonstração sem uso clínico',food:'Demonstração',source:'Referência fictícia de teste',fixed:true,dose:1,interval:6,days:7,pack:10,start:6};
assert.equal((await call('guide','POST',g)).status,201);
assert.equal((await call('guide')).data.length,1);
assert.equal((await call('guide','POST',{...g,interval:5})).status,400);
let limited={name:'Gestor restrito',role:'Teste',login:'gestor-teste',password:'senha-de-teste-789',permissions:['staff.manage']};
assert.equal((await call('staff','POST',limited)).status,201);
let l=await call('login','POST',limited);cookie=l.cookie.split(';')[0];
assert.equal((await call('staff','POST',{...user,login:'escalada',permissions:['stock.adjust']})).status,403);
assert.equal((await call('guide')).status,403);
assert.equal((await call('reports/stock')).status,403);
cookie=adminCookie;
console.log('v0.4: ajustes concorrentes, relatórios, guia, paginação e limites de delegação OK.');
// v0.5: reconciliation of one fiscal note and duplicate protection.
let nf={key:'1'.repeat(44),number:'123',supplier:'Fornecedor fictício',carrier:'Transportadora teste',issued:'2026-11-29'};
let nfBatch={batchId:'nota-teste-00001',invoice:nf,items:[{type:'receive',productId:pid,qty:2,unit:'box',reason:'NF fictícia'}]};
let before=(await call('products')).data[0].closed;
assert.equal((await call('movements','POST',nfBatch)).status,200);
assert.equal((await call('movements','POST',nfBatch)).data.replayed,true);
assert.equal((await call('movements','POST',{...nfBatch,batchId:'nota-teste-00002'})).status,409);
assert.equal((await call('products')).data[0].closed,before+2);
assert.equal((await call('invoices')).data.length,1);
let official=await call('popular/status');assert.equal(official.data.bundled.valid,2046);assert.equal(official.data.exceptions.length,16);assert.equal(official.data.elenco.length,41);assert.equal(official.data.active,null);let actual=await call('popular/lookup?code=7894916502900');assert.equal(actual.data.listed,true);assert.equal(actual.data.product,'ACETATO DE MEDROXIPROGESTERONA 150MG');assert.equal((await call('popular/lookup?code=5000456095373')).data.reviewRequired,true);assert.equal((await call('popular/lookup?code=5000456095373')).data.listed,false);assert.equal((await call('popular/lookup?code=7898224890629')).data.category,'fraldas');assert.equal((await call('popular/lookup?code=7896378298742')).data.category,'absorventes');let officialP=await call('products','POST',{...base,code:'7894916502900',lot:'OFICIAL-TESTE',popular:'no'});assert.equal(officialP.status,201);assert.equal(officialP.data.popular,'yes');let officialItem={productId:officialP.data.id,type:'sell',qty:1,unit:'pack'};assert.equal((await call('movements','POST',{batchId:'official-test-001',items:[officialItem]})).status,400);assert.equal((await call('movements','POST',{batchId:'official-test-002',items:[{...officialItem,channel:'commercial'}]})).status,200);assert.equal((await call('movements','POST',{batchId:'official-test-003',items:[{...officialItem,channel:'popular'}]})).status,200);assert.equal((await call('products')).data.find(p=>p.id===officialP.data.id).shelf,3);console.log('v0.9: catálogo incorporado, 3 categorias, exceções, modalidade e saldo único OK.');
let valid='7891234567895'; const {validGTIN,scheduledAlerts}=await import('./src/extras.mjs');assert.ok(validGTIN(valid));
let catalog={source:'https://www.gov.br/saude/teste-ficticio',version:'Teste não oficial',codes:[valid]};assert.equal((await call('popular/import','POST',catalog)).status,409);let synthetic=await call('popular/releases','POST',{source:catalog.source,version:catalog.version,expected:1});assert.equal(synthetic.status,201);assert.equal((await call('popular/releases/chunk','POST',{id:synthetic.data.id,codes:['123']})).status,400);assert.equal((await call('popular/releases/chunk','POST',{id:synthetic.data.id,codes:[valid]})).status,200);assert.equal((await call('popular/releases/activate','POST',{id:synthetic.data.id,confirmComplete:true})).status,200);assert.equal((await call('popular/lookup?code='+valid)).data.listed,true);assert.equal((await call('popular/lookup?code=123')).data.listed,false);
let added=await call('products','POST',{...base,code:valid,lot:'NF-T',popular:'unknown',open:25,openBoxes:[10,15]});assert.equal(added.status,201);assert.equal(added.data.popular,'yes');assert.deepEqual(added.data.openBoxes,[10,15]);
assert.equal((await call('products','POST',{...base,code:valid,lot:'NF-X',open:25,openBoxes:[10]})).status,400);
let forecasts=(await call('forecast')).data;assert.ok(forecasts.some(x=>x.sold>0&&x.remaining===null));
let ep='https://web.push.apple.com/synthetic-automatic';assert.equal((await call('push/subscribe','POST',{endpoint:ep})).status,200);let sent=0;try{globalThis.fetch=async()=>{sent++;return new Response(null,{status:201})};await scheduledAlerts(env);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM notification_inbox WHERE category='replenish'").get().n,0,'No replenishment notification without a confirmed shelf count');assert(sqlite.prepare("SELECT COUNT(*) n FROM notification_inbox WHERE category IN ('critical','urgentPurchase') AND (body LIKE '%caixa fechada%' OR body LIKE '%caixas fechadas%')").get().n>0,'Confirmed low closed cartons independently create purchase notices');
const dated=(await call('products')).data.find(x=>x.id===added.data.id);
const expiry=new Date(Date.now()+86400000).toISOString().slice(0,10);
const exp=await call('movements','POST',{batchId:'push-expiry-fixture-001',items:[{type:'metadata',productId:dated.id,expectedRevision:dated.revision,adjust:{expiry},reason:'Teste de alerta de validade'}]});
assert.equal(exp.status,200,JSON.stringify(exp.data));
await scheduledAlerts(env);await scheduledAlerts(env);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM push_deliveries d JOIN notification_inbox n ON d.alert_key LIKE n.id||':%' WHERE d.endpoint=? AND n.category='expiry'").get(ep).n,1,'Expiry notifications remain active and deduplicated independently of carton alerts')}finally{globalThis.fetch=transport}assert.equal((await call('push/unsubscribe','POST',{endpoint:ep})).status,200);
console.log('v0.5: NF-e atômica, duplicidade, EAN, caixas abertas, previsão e Push agendado simulado OK.');
// v0.6: fixtures only; never official catalogue or clinical advice.
let order=await call('orders','POST',{supplier:'Fornecedor fictício',carrier:'Transportadora fictícia',reference:'Pedido teste',expected:'2030-01-01',lines:[{description:'Produto fictício',code:'',expected:20}]});assert.equal(order.status,201);
let line=(await call('orders')).data[0].lines[0];let op={type:'receive',productId:pid,qty:8,unit:'pack',orderLineId:line.id,reason:'Entrega parcial fictícia'};
assert.equal((await call('movements','POST',{batchId:'order-partial-001',items:[op]})).status,200);assert.equal((await call('orders')).data[0].lines[0].received,8);
let balanceBefore=(await call('products')).data.find(p=>p.id===pid).loose;assert.equal((await call('movements','POST',{batchId:'order-partial-002',items:[{...op,qty:13}]})).status,409);assert.equal((await call('products')).data.find(p=>p.id===pid).loose,balanceBefore);
assert.equal((await call('movements','POST',{batchId:'order-partial-003',items:[{...op,qty:12}]})).status,200);assert.equal((await call('orders')).data[0].lines[0].received,20);
let p6=(await call('products')).data.find(p=>p.id===pid);assert.equal((await call('movements','POST',{batchId:'meta-test-v06-01',items:[{type:'metadata',productId:pid,expectedRevision:p6.revision,adjust:{expiry:'2031-01-01'},reason:'Conferência fictícia'}]})).status,200);let p6b=(await call('products')).data.find(p=>p.id===pid);assert.equal(p6b.expiry,'2031-01-01');assert.equal(p6b.loose,p6.loose);
assert.equal((await call('movements','POST',{batchId:'meta-test-v06-02',items:[{type:'metadata',productId:pid,expectedRevision:p6.revision,adjust:{expiry:'2031-02-01'},reason:'Revisão obsoleta'}]})).status,409);
assert.equal((await call('movements','POST',{batchId:'loss-test-v06-01',items:[{type:'loss',productId:pid,unit:'loose',qty:2,reason:'Avaria fictícia'}]})).status,200);assert.equal((await call('movements','POST',{batchId:'return-test-v06-01',items:[{type:'return',productId:pid,unit:'loose',qty:1,reason:'Devolução fictícia'}]})).status,200);assert.equal((await call('products')).data.find(p=>p.id===pid).loose,p6.loose-3);
const v6note={key:'2'.repeat(44),number:'002',supplier:'Teste',carrier:'',issued:'2026-11-29'};const v6xml='<infNFe Id="NFe'+v6note.key+'"></infNFe>';let archiveBatch={batchId:'archive-v06-001',invoice:v6note,invoiceSource:{format:'xml',content:v6xml},items:[{type:'receive',productId:pid,qty:1,unit:'pack'}]};assert.equal((await call('movements','POST',archiveBatch)).status,200);assert.equal((await call('movements','POST',archiveBatch)).data.replayed,true);assert.equal((await call('invoices/source?key='+v6note.key)).data.content,v6xml);assert.equal((await call('movements','POST',{...archiveBatch,invoiceSource:{format:'xml',content:v6xml+'x'}})).status,409);
let release=await call('popular/releases','POST',{source:'https://www.gov.br/saude/teste-ficticio',version:'Fictício v6',expected:2});assert.equal(release.status,201);assert.equal((await call('popular/releases/chunk','POST',{id:release.data.id,codes:[valid]})).status,200);assert.equal((await call('popular/releases/activate','POST',{id:release.data.id,confirmComplete:true})).status,409);let second='0000000000000';assert.ok(validGTIN(second));assert.equal((await call('popular/releases/chunk','POST',{id:release.data.id,codes:[second]})).status,200);assert.equal((await call('popular/releases/activate','POST',{id:release.data.id,confirmComplete:true})).status,200);assert.equal((await call('popular/import','POST',catalog)).status,409);assert.equal((await call('popular/lookup?code='+second)).data.listed,true);
let nextRelease=await call('popular/releases','POST',{source:'https://www.gov.br/saude/teste-ficticio',version:'Fictício v6.2',expected:1});assert.equal((await call('popular/releases/chunk','POST',{id:nextRelease.data.id,codes:[second]})).status,200);assert.equal((await call('popular/releases/activate','POST',{id:nextRelease.data.id,confirmComplete:true})).status,200);assert.equal((await call('popular/lookup?code='+valid)).data.listed,false);assert.equal((await call('popular/lookup?code=7894916502900')).data.listed,false);assert.equal((await call('products')).data.find(p=>p.id===officialP.data.id).popular,'unknown');assert.equal((await call('products')).data.find(p=>p.id===added.data.id).popular,'unknown');
assert.equal((await call('interchange','POST',{reference:valid,equivalent:second,kind:'similar',source:'https://consultas.anvisa.gov.br/#/medicamentos/',date:'2026-01-01'})).status,200);assert.equal((await call('interchange?code='+valid)).data.length,1);
assert.equal((await call('alert/preferences','POST',{thresholds:[90,30],sound:false})).status,200);assert.deepEqual((await call('alert/preferences')).data,{thresholds:[90,30],sound:false});let alertResponse=await call('alerts');assert.equal(alertResponse.status,200,JSON.stringify(alertResponse.data));let alerts=alertResponse.data;assert.ok(alerts.length);assert.ok(!alerts.some(x=>x.type==='replenish'));assert.equal((await call('stock-intelligence/purchases')).status,200);assert.equal((await call('turnover/months')).status,200);assert.equal((await call('alerts/read','POST',{id:alerts[0].id})).status,200);assert.ok((await call('alerts')).data.find(x=>x.id===alerts[0].id).read);
let g6={drug:'Fictício — não é orientação clínica',indication:'Teste',regimen:'Teste',food:'Teste',source:'Teste local'};assert.equal((await call('guide/import','POST',{reviewed:true,records:[g6]})).status,201);let g6id=(await call('guide')).data.find(g=>g.drug===g6.drug).id;assert.equal((await call('guide/withdraw','POST',{id:g6id,reason:'Teste'})).status,200);assert.ok(!(await call('guide')).data.some(g=>g.id===g6id));
// admin resets staff credential, revokes session and writes audit, no password in history
assert.equal((await call('staff/edit','POST',{id:created.data.id,active:true})).status,200);assert.equal((await call('staff/password','POST',{id:created.data.id,password:'nova-senha-teste-789'})).status,200);assert.ok((await call('staff/audit')).data.some(r=>r.action==='password_reset'));assert.equal((await call('login','POST',{...user,password:'nova-senha-teste-789'})).status,200);
console.log('v0.6: pedidos parciais e limites, metadados auditados, perdas/devoluções, arquivo NF, versões EAN, equivalência, alertas, guia e recuperação de senha OK.');
// Optional test snapshot, contains exclusively fixtures.
if(process.env.FS_TEST_SNAPSHOT){const {backup}=await import('node:sqlite');await backup(sqlite,process.env.FS_TEST_SNAPSHOT);}
assert.equal((await call('logout','POST',{})).status,200);
assert.equal((await call('me')).status,401);
console.log('Push com transporte simulado, assinatura VAPID e logout OK.');
