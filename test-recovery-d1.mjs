import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {operationalBackup,inspectBackup,operationalCounts} from './src/operational-backups.mjs';
import {stockIntelligence} from './src/stock-intelligence.mjs';
const require=createRequire(import.meta.url);
const {Miniflare}=require('miniflare');
const mf=new Miniflare({modules:true,script:"export default {fetch(){return new Response('test')}}",compatibilityDate:'2025-01-01',d1Databases:{DB:'cb20af86-1ef7-4f75-8c2e-f67bdd773c11'}});
try{
 const db=await mf.getD1Database('DB');
 // Apply the original migrations, including their seed data and ordering.
 // Python's SQLite parser recognizes full trigger bodies rather than
 // incorrectly splitting CREATE TRIGGER at internal semicolons.
 const splitter=`import sqlite3,json,sys
from pathlib import Path
sql=Path(sys.argv[1]).read_text(encoding='utf-8')
statements=[]
buf=''
for char in sql:
    buf+=char
    if char==';' and sqlite3.complete_statement(buf):
        if buf.strip(): statements.append(buf)
        buf=''
if buf.strip() and not all(not l.strip() or l.lstrip().startswith('--') for l in buf.splitlines()):
    statements.append(buf)
print(json.dumps(statements))`;
 for(const f of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort()){
   console.log('D1 fixture migration:',f);
   const statements=JSON.parse(execFileSync('python3',['-c',splitter,'migrations/'+f],{encoding:'utf8',maxBuffer:20*1024*1024}));
   if(statements.length)await db.batch(statements.map(sql=>db.prepare(sql)));
 }
 console.log('D1 fixture migrations completed.');
 const product={id:'fixture-product',name:'Produto sintético',lab:'Teste',lot:'LOTE-A',expiry:'2030-12-31',code:'',classification:'Outro',popular:'no',closed:2,open:0,openBoxes:[],loose:0,shelf:3,strips:0,perBox:10,stripsPerPack:1,pillsPerStrip:1,min:0,target:0,fraction:false};
 const cols=(await db.prepare('PRAGMA table_info(products)').all()).results.map(x=>x.name);
 const values={id:product.id,data:JSON.stringify(product),revision:1,code:'',lot:product.lot,expiry:product.expiry,updated_at:'2026-12-02T12:00:00.000Z'};
 assert.ok(cols.every(c=>Object.hasOwn(values,c)),'Unexpected product schema');
 await db.prepare('INSERT INTO products ('+cols.join(',')+') VALUES('+cols.map(()=>'?').join(',')+')').bind(...cols.map(c=>values[c])).run();
 console.log('D1 fixture product inserted.');
 const actor='fixture-administrator';
 const timestamp='2026-12-02T12:01:00.000Z';
 await db.prepare('INSERT INTO staff(id,login,name,role,active,permissions,password_hash,salt,created_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(actor,'fixture-disabled','Fixture','Administrador',0,'[]','disabled-fixture','disabled-fixture',timestamp).run();
 await db.prepare('INSERT INTO batches(id,actor_id,payload,created_at) VALUES(?,?,?,?)').bind('fixture-batch',actor,'{}',timestamp).run();
 await db.prepare('INSERT INTO pending_sales(id,batch_id,actor_id,actor_name,code,name,qty,created_at,unit) VALUES(?,?,?,?,?,?,?,?,?)').bind('fixture-sale','fixture-batch',actor,'Fixture','','Venda de teste',2,timestamp,'strip').run();
 // Actual D1 queries, no external AI or real pharmacy data.
 const h={stmt:(env,q,...a)=>env.DB.prepare(q).bind(...a),one:(env,q,...a)=>env.DB.prepare(q).bind(...a).first(),today:()=> '2026-12-03',allow:(s,p)=>{assert.ok(s.permissions.includes(p))},body:r=>r.json(),result:x=>x,fail:(status,msg)=>{throw Object.assign(Error(msg),{status})}};
 const account={id:actor,permissions:['stock.read']};
 const consult=()=>stockIntelligence(new Request('https://test.example/api/stock-intelligence/consult',{method:'POST',body:JSON.stringify({requests:[{name:'Produto sintético'}]})}),{DB:db},account,h);
 const history=(a=account)=>stockIntelligence(new Request('https://test.example/api/stock-intelligence/history'),{DB:db},a,h);
 const first=await consult();assert.equal(first.rows[0].variants[0].classification,'Outro');assert.equal(first.historySaved,true);
 const oldPayload=(await db.prepare("SELECT payload FROM batches WHERE json_extract(payload,'$.kind')='smart-stock-consult-v1'").first()).payload;
 await db.prepare('UPDATE products SET data=? WHERE id=?').bind(JSON.stringify({...product,classification:'Genérico'}),product.id).run();
 const hist=await history();assert.equal(hist.rows[0].products[0].classification,'Genérico');assert.equal(hist.rows[0].products[0].originalClassification,'Outro');assert.equal(hist.rows[0].products[0].id,product.id);
 assert.equal((await history({id:'other-user',permissions:['stock.read']})).rows.length,0);
 assert.equal((await db.prepare("SELECT payload FROM batches WHERE json_extract(payload,'$.kind')='smart-stock-consult-v1'").first()).payload,oldPayload);
 assert.equal((await db.prepare('SELECT count(*) n FROM movements').first()).n,0);
 const second=await consult();assert.equal(second.rows[0].variants[0].classification,'Genérico');assert.equal(second.rows[0].variants[0].stock,first.rows[0].variants[0].stock);
 await db.prepare('UPDATE products SET data=? WHERE id=?').bind(JSON.stringify(product),product.id).run();
 console.log('SMART_HISTORY_D1=true; persistent reference, live class, original snapshot, user isolation, no movements, unchanged balances.');
 const {ownerWorkbookRoutes}=await import('./src/owner-workbooks.mjs');
 const workbookAccount={id:actor,permissions:['staff.manage']},wh={...h,allow:(a,p)=>{if(!a.permissions.includes(p))throw Object.assign(Error('Sem permissão'),{status:403});}};
 const workbookCall=(path,data,account=workbookAccount)=>ownerWorkbookRoutes(new Request('https://test.example/api/owner-workbooks'+path,data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),{DB:db},account,wh);
 const bytes=Buffer.from('Produto,Valor\nTeste,10\n'),sha256=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
 const file=await workbookCall('/save',{name:'CONTAS TESTE.csv',chunks:[bytes.toString('base64')],sha256});
 assert.equal((await workbookCall('')).length,1);
 assert.deepEqual(Buffer.from((await workbookCall('/file?id='+file.id)).chunks[0],'base64'),bytes);
 await assert.rejects(()=>workbookCall('',undefined,{id:'other',permissions:['stock.read']}),e=>e.status===403);
 const renamed=await workbookCall('/rename',{id:file.id,version:file.version,name:'TESTE EDITADO.csv',confirm:true});
 await assert.rejects(()=>workbookCall('/delete',{id:file.id,version:file.version,confirm:true}),e=>e.status===409);
 const archived=await operationalBackup(db,actor,null,{snapshotOnly:true});
 assert.equal((await inspectBackup(db,archived,'owner_workbooks')).rows[0].name,'TESTE EDITADO.csv');
 assert.equal((await inspectBackup(db,archived,'owner_workbook_chunks')).rows[0].data,undefined);
 await workbookCall('/delete',{id:file.id,version:renamed.version,confirm:true});
 assert.equal((await workbookCall('')).length,0);
 await operationalBackup(db,actor,archived);
 assert.equal((await workbookCall(''))[0].name,'TESTE EDITADO.csv');
 assert.deepEqual(Buffer.from((await workbookCall('/file?id='+file.id)).chunks[0],'base64'),bytes);
 const restored=(await workbookCall(''))[0];await workbookCall('/delete',{id:restored.id,version:restored.version,confirm:true});
 // Remove only synthetic test archives so existing fixture count checks remain intact.
 for(const table of (await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'backup_%'").all()).results.map(x=>x.name))await db.prepare('DELETE FROM '+table).run();
 await db.prepare('DELETE FROM operational_backups').run();
 console.log('OWNER_WORKBOOK_D1=true; persistent exact bytes, authorization, stale version rejection, rename, deletion, backup and recovery.');
 const before=await operationalCounts(db);
 assert.ok(before.total>=3);
 assert.equal(before.counts.find(x=>x.table==='pending_sales').count,1);
 const saved=await operationalBackup(db,actor,null,{snapshotOnly:true});
 console.log('D1 snapshot created.');
 const preview=await inspectBackup(db,saved);
 assert.equal(preview.rows.length,1);
 assert.equal(preview.rows[0].id,product.id);
 await db.prepare('UPDATE products SET revision=revision+1').run();
 await assert.rejects(()=>operationalBackup(db,actor,null,{existingId:saved}),e=>e.code==='BACKUP_STALE'&&e.changedTables.includes('products'));
 assert.equal((await db.prepare('SELECT count(*) AS n FROM products').first()).n,1);
 await db.prepare('UPDATE products SET revision=revision-1').run();
 console.log('D1 stale snapshot rejected; proceeding with matching snapshot.');
 await operationalBackup(db,actor,null,{existingId:saved});
 assert.equal((await db.prepare('SELECT count(*) AS n FROM products').first()).n,0);
 assert.equal((await db.prepare('SELECT count(*) AS n FROM operational_backups').first()).n,1);
 const cleared=await operationalCounts(db);
 assert.equal(cleared.total,0);
 assert.ok(cleared.counts.every(x=>x.count===0));
 assert.equal(cleared.archivedBackups,1);
 assert.equal((await inspectBackup(db,saved,'pending_sales')).rows.length,1);
 assert.equal((await history()).rows.length,0);
 assert.equal((await db.prepare('SELECT count(*) AS n FROM staff').first()).n,1);
 console.log('LIVE_HISTORY_ZERO=true; ARCHIVED_HISTORY_PRESERVED=true');
 console.log('D1 atomic reset passed.');
 const beforeRestore=await operationalBackup(db,actor,saved);
 assert.ok(beforeRestore!==saved);
 assert.equal((await db.prepare('SELECT count(*) AS n FROM products').first()).n,1);
 assert.deepEqual((await inspectBackup(db,saved)).rows,(await db.prepare('SELECT * FROM products').all()).results);
 assert.deepEqual((await operationalCounts(db)).counts,before.counts);
 assert.equal((await history()).rows.length,2);
 await operationalBackup(db,actor,beforeRestore);
 assert.equal((await db.prepare('SELECT count(*) AS n FROM products').first()).n,0);
 assert.equal((await operationalCounts(db)).total,0);
 console.log('D1 local (Miniflare), schema real: preview, stale protection, atomic reset and selected recovery passed.');
}finally{await mf.dispose();}
