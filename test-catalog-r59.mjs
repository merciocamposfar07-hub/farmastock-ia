import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import worker from './src/worker.mjs';
const require=createRequire(import.meta.url),Class=require('./public/product-classification.js'),Catalog=require('./public/anvisa-catalog.js');
const fetcher=async path=>{try{return Response.json(JSON.parse(readFileSync('public/'+path.replace('./',''),'utf8')))}catch{return new Response(null,{status:404})}};
const search=(q,opt)=>Catalog.search(q,{...opt,fetcher});
const resolve=(p,refs)=>Class.resolveProduct(p,search,refs);
const a={name:'Aberalgina',strength:'500 mg/mL',lab:'Airela',active:'',classification:'Medicamento (categoria a confirmar)'};
const one=await resolve(a);
assert.equal(one.active.toLowerCase(),'dipirona');assert.equal(one.category,'Similar');assert.match(one.source,/Nome exato/);
assert.deepEqual(Class.completion(a,one),{active:one.active,classification:'Similar'});
assert.deepEqual(Class.completion({...a,active:'Dipirona monoidratada'},one),{classification:'Similar'});
assert.deepEqual(Class.completion({...a,active:'Paracetamol'},one),{});
assert.equal((await resolve({...a,code:'7894164000463'})).source,'EAN Anvisa/CMED');
assert.equal((await resolve({...a,name:'Paracetamol',code:'7894164000463'})).status,'conflict');
assert.equal((await resolve({...a,strength:'250 mg'})).status,'conflict');
assert.equal((await resolve({...a,lab:'Outro laboratõrio'})).status,'conflict');
const generic=await resolve({name:'ANLODIPINO 10 MG C/30 CPR',strength:'10 MG'});
assert.equal(generic.active,'BESILATO DE ANLODIPINO');assert.equal(generic.category,'Genérico');
assert.equal((await resolve({name:'Fralda geriátrica'})).status,'nonmedicine');
assert.equal((await Class.resolveProduct(a,async()=>({total:2,rows:[['C','ABERALGINA','DIPIRONA','AIRELA','1','Similar','Ativo','500 MG/ML',[]]]}))).status,'ambiguous');
const ambiguous=await Class.resolveProduct({name:'Example'},async()=>({total:2,rows:[['C','EXAMPLE','A','LAB','123456789','Similar','Ativo','5 MG COM',[]],['C','EXAMPLE','B','LAB','123456789','Similar','Ativo','5 MG COM',[]]]}));
assert.equal(ambiguous.active,'');assert.deepEqual(Class.completion({},ambiguous),{});
const refRow=['C','REFERENCE TEST','FARMACO','LAB','1234567890012','Novo','Ativo','10 MG COM REV CT BL X 30',[]],fake=async()=>({rows:[refRow],total:1});
assert.equal((await Class.resolveProduct({name:'REFERENCE TEST'},fake,async()=>({'123456789':['10 mg com rev']}))).category,'Medicamento de referência');
assert.equal((await Class.resolveProduct({name:'REFERENCE TEST'},fake,async()=>({'123456789':['10 mg com']}))).category,Class.categories[3]);
assert.equal((await Class.resolveProduct({name:'REFERENCE TEST'},fake)).category,Class.categories[3]);
if(existsSync('public/anvisa-catalog/references.json')){
 const ref=JSON.parse(readFileSync('public/anvisa-catalog/references.json','utf8'));
 assert(ref.byRegistration['188300080']?.some(x=>/10\s*mg\s+com/i.test(x)),'Norvasc 10 mg not parsed from official LMR');
 const nor=await resolve({name:'NORVASC',strength:'10 mg'},async()=>ref.byRegistration);
 assert.equal(nor.category,'Medicamento de referência');assert.equal(nor.active,'BESILATO DE ANLODIPINO');
 console.log('R59_REFERENCE_LMR_REAL_OK: Norvasc 10 mg, real registration and presentation from official LMR.');
}
console.log('R59_CATALOG_REAL_DATA_OK: Aberalgina/EAN, Anlodipino 10mg legacy name, similarities, ambiguous and reference presentation exactness, existing label preservation');
// Isolated D1-like SQLite integration: actual Worker validates and persists only
// missing catalogue fields with revision guards; all other state is identical.
const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON;');
for(const f of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())sqlite.exec(readFileSync('migrations/'+f,'utf8'));
const DB={prepare(q){return {bind(...a){return {run:async()=>({meta:{changes:Number(sqlite.prepare(q).run(...a).changes)}}),first:async()=>sqlite.prepare(q).get(...a)||null,all:async()=>({results:sqlite.prepare(q).all(...a)})}}}},async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}}};
const env={DB,BOOTSTRAP_SECRET:'s'.repeat(40)};let cookie='';
async function call(path,method='GET',data,other={}){const r=await worker.fetch(new Request('https://test.example/api/'+path,{method,headers:{Origin:'https://test.example','Content-Type':'application/json',Cookie:cookie,...other},...(method==='GET'?{}:{body:JSON.stringify(data||{})})}),env);return {status:r.status,data:await r.json(),cookie:r.headers.get('Set-Cookie')}}
async function ok(path,method='GET',data,other){const r=await call(path,method,data,other);assert.ok(r.status>=200&&r.status<300,path+': '+r.status+' '+JSON.stringify(r.data));return r.data}
const admin={login:'admin',name:'Administrador teste',role:'Administrador',password:'senha-de-teste-123'};
await ok('bootstrap','POST',admin,{'X-Bootstrap-Secret':env.BOOTSTRAP_SECRET});const login=await call('login','POST',admin);assert.equal(login.status,200);cookie=login.cookie.split(';')[0];
const fixture={...a,name:'Aberalgina',lot:'R59',expiry:'2028-07-24',reason:'Fixture',popular:'unknown',code:'',closed:1,open:2,loose:3,shelf:5,strips:0,perBox:10,pillsPerStrip:1,stripsPerPack:1,min:0,target:0};
const created=await ok('products','POST',fixture),prior=(await ok('products')).find(p=>p.id===created.id);
const {capturedAt}=await ok('inventory/photo-count');
const row={productId:prior.id,expectedRevision:prior.revision,metadata:Class.completion(a,one)};
const payload={location:'both',scope:'all',source:'manual',purpose:'catalog',batchId:'catalog-r59-fixture',capturedAt,confirmed:true,rows:[row]};
await ok('inventory/photo-count','POST',payload);
const verified=await ok('inventory/photo-count?batchId='+payload.batchId);
assert.equal(verified.products.length,1);
const after=verified.products[0];assert.deepEqual(after,{...prior,...row.metadata,revision:prior.revision+1});
assert.equal((await call('inventory/photo-count','POST',{...payload,batchId:'catalog-r59-conflict',rows:[{...row,expectedRevision:after.revision,metadata:{active:'ERRADO'}}]})).status,409);
assert.equal((await call('inventory/photo-count','POST',{...payload,batchId:'catalog-r59-quantity',rows:[{...row,expectedRevision:after.revision,quantity:99}]})).status,400);
await ok('inventory/photo-count','POST',payload);
assert.deepEqual((await ok('products')).find(p=>p.id===prior.id),after);
console.log('R59_CATALOG_PERSISTENCE_OK: isolated SQLite, metadata only, unchanged physical counts, stale revision and overwrite protection, idempotent replay.');
