import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker from './src/worker.mjs';
const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON;');
for(const f of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())sqlite.exec(readFileSync('migrations/'+f,'utf8'));
const DB={prepare(q){return {bind(...a){return {run:async()=>({meta:{changes:Number(sqlite.prepare(q).run(...a).changes)}}),first:async()=>sqlite.prepare(q).get(...a)||null,all:async()=>({results:sqlite.prepare(q).all(...a)})}}}},async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}}};
const env={DB,BOOTSTRAP_SECRET:'s'.repeat(40)};let cookie='';
async function call(path,method='GET',data,other={}){const r=await worker.fetch(new Request('https://test.example/api/'+path,{method,headers:{Origin:'https://test.example','Content-Type':'application/json',Cookie:cookie,...other},...(method==='GET'?{}:{body:JSON.stringify(data||{})})}),env);return {status:r.status,data:await r.json(),cookie:r.headers.get('Set-Cookie')}}
async function ok(path,method='GET',data,other){const r=await call(path,method,data,other);assert.ok(r.status>=200&&r.status<300,path+': '+r.status+' '+JSON.stringify(r.data));return r.data}
const admin={login:'admin',name:'Administrador teste',role:'Administrador',password:'senha-de-teste-123'};
await ok('bootstrap','POST',admin,{'X-Bootstrap-Secret':env.BOOTSTRAP_SECRET});const login=await call('login','POST',admin);assert.equal(login.status,200);cookie=login.cookie.split(';')[0];
const p=await ok('products','POST',{name:'Metformina teste',active:'Metformina',lab:'prati. donaduzzi',code:'7898148291267',lot:'2614G3',expiry:'2028-09-30',popular:'unknown',classification:'Genérico',strength:'500 mg',form:'Comprimido',fraction:false,closed:0,open:0,loose:0,shelf:0,strips:0,perBox:100,stripsPerPack:1,pillsPerStrip:1,min:0,target:0,reason:'Fixture'});
const a='516926I4G300132',b='51692614G300364',key=s=>'label-maker:prati-donaduzzi:'+s;
const receive=async(id,serial='')=>ok('movements','POST',{batchId:id,labelReceipt:true,volumeKeys:serial?[key(serial)]:[],items:[{productId:p.id,type:'receive',qty:1,unit:'box',receiptChannel:'commercial',receiptDetails:{classification:'Genérico',lab:p.lab,...(serial?{boxSerial:serial,boxSerialKey:key(serial)}:{})},reason:'Fixture'}]});
const balance=async()=> (await ok('products')).find(x=>x.id===p.id).closed;
await receive('fixture-box-001');await receive('fixture-box-002',b);assert.equal(await balance(),2);
let pairs=await ok('receipts/inconsistencies');assert.equal(pairs.length,1);const first=[pairs[0].first,pairs[0].second].find(r=>r.batch_id==='fixture-box-001');assert.equal(first.boxSerial,'');assert.equal(first.editableSerial,true);assert.equal(first.canDirectCancel,true);
const original=sqlite.prepare('SELECT payload FROM batches WHERE id=?').get('fixture-box-001').payload;const beforeSync=(await ok('sync/status')).version;
const edit={ref:first.ref,previous:'',boxSerial:a,reason:'Conferência física',confirmed:true};
assert.equal((await call('receipts/serial/edit','POST',{...edit,boxSerial:b})).status,409);
await ok('receipts/serial/edit','POST',edit);assert.notEqual((await ok('sync/status')).version,beforeSync);assert.equal(await balance(),2);assert.equal((await ok('receipts/inconsistencies')).length,0);assert.equal(sqlite.prepare('SELECT payload FROM batches WHERE id=?').get('fixture-box-001').payload,original);
assert.equal((await ok('label-duplicate-check','POST',{keys:[key(a)],lot:'2614G3'})).exact.length,1);
const aliasA='51692614G300132',aliasB='516926I4G300364';
for(const code of [aliasA,aliasB]){const hit=await ok('label-duplicate-check','POST',{keys:[key(code)],lot:'2614G3'});assert.equal(hit.exact.length,1);assert.equal(hit.exact[0].volume_key,key(code));assert.equal(hit.possible.length,1);const rejected=await call('movements','POST',{batchId:'alias-'+code,labelReceipt:true,volumeKeys:[key(code)],items:[{productId:p.id,type:'receive',qty:1,unit:'box',receiptChannel:'commercial',receiptDetails:{classification:'Genérico',lab:p.lab,boxSerial:code,boxSerialKey:key(code)},reason:'Teste de repetição por OCR'}]});assert.equal(rejected.status,409);assert.equal(await balance(),2);}
assert.equal((await call('receipts/serial/edit','POST',{...edit,previous:a,boxSerial:aliasB})).status,409);assert.equal(await balance(),2);
console.log('BOX_SERIAL_OCR_ALIAS=true; distinct suffixes accepted, historical aliases matched, duplicate POST rejected without stock change, conflicting edit blocked.');
assert.equal((await ok('label-duplicate-check','POST',{keys:[key('516926I4G300555')],lot:'2614G3'})).possible.length,0);
assert.equal((await call('receipts/serial/edit','POST',{...edit,boxSerial:'516926I4G300777'})).status,409);
const history=await ok('label-receipts');assert.equal(JSON.parse(history.find(r=>r.id===first.ref).serial_edit).boxSerial,a);
await receive('fixture-box-003');pairs=await ok('receipts/inconsistencies');const pair=pairs.find(z=>[z.first.batch_id,z.second.batch_id].includes('fixture-box-003'));const duplicate=[pair.first,pair.second].find(r=>r.batch_id==='fixture-box-003');
assert.equal(await balance(),3);assert.equal((await call('receipts/inconsistencies/cancel','POST',{pair:pair.pair,ref:duplicate.ref,reason:'Duplicada',confirmed:false})).status,400);
await ok('receipts/inconsistencies/cancel','POST',{pair:pair.pair,ref:duplicate.ref,reason:'Duplicada',confirmed:true});assert.equal(await balance(),2);assert.equal((await ok('receipts/inconsistencies')).length,0);
assert.ok(sqlite.prepare('SELECT * FROM operation_cancellations WHERE batch_id=?').get('fixture-box-003'));assert.equal(sqlite.prepare("SELECT count(*) n FROM movements WHERE type='cancel_purchase'").get().n,1);
const staff=await ok('staff','POST',{login:'balcao',name:'Balconista teste',role:'Balconista',password:'senha-teste-456',permissions:['stock.read','stock.receive']});const u=await call('login','POST',{login:'balcao',password:'senha-teste-456'});assert.equal(u.status,200);cookie=u.cookie.split(';')[0];assert.equal((await call('receipts/serial/edit','POST',{...edit,previous:a})).status,403);
console.log('RECEIPT_RECONCILIATION=true; legacy barcode edit, immutable original, exact and distinct checks, stale edit and permission guards, selected cancellation and balance.');
sqlite.close();
