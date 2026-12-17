import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync,readdirSync} from 'node:fs';import worker from './src/worker.mjs';
function make(){const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const f of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+f,'utf8'));const DB={prepare(q){const b=(...a)=>({run:async()=>({meta:{changes:Number(db.prepare(q).run(...a).changes)}}),first:async()=>db.prepare(q).get(...a)||null,all:async()=>({results:db.prepare(q).all(...a)})});return{...b(),bind:b}},async batch(stmts){db.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};return{db,DB}}
const identity=make(),real=make(),test=make(),env={DB:identity.DB,REAL_DB:real.DB,TEST_DB:test.DB,FARMA_SPLIT_MODE:'1',BOOTSTRAP_SECRET:'test-only-mode-secret-abcdefghijklmnopqrstuvwxyz'};let cookies={},mode='real',gen=0;
async function call(path,method='GET',data){const r=await worker.fetch(new Request('https://example.test/api/'+path,{method,headers:{Origin:'https://example.test','Content-Type':'application/json','X-Farma-Mode':mode,'X-Farma-Generation':String(gen),Cookie:Object.entries(cookies).map(([k,v])=>k+'='+v).join('; ')},...(method==='GET'?{}:{body:JSON.stringify(data)})}),env);for(const line of r.headers.getSetCookie()){const [k,v]=line.split(';')[0].split('=');if(v)cookies[k]=v;else delete cookies[k]}return{status:r.status,body:await r.json()}}


// Public pre-login name only, and no access to editable details.
let r=await call('pharmacy/identity');assert.equal(r.status,200);assert.deepEqual(r.body,{name:'Farmácia Barata do Trabalhador'});
assert.equal((await call('pharmacy/profile')).status,401);
assert.equal((await call('pharmacy/profile','POST',{name:'Não autorizado'})).status,401);
assert.equal((await call('pin/activate','POST',{pin:'0471',activation:env.BOOTSTRAP_SECRET,name:'Admin'})).status,200);
const adminCookies={...cookies};
assert.equal((await call('fiscal/settings','POST',{legal_name:'Razão fiscal intocada',cnpj:'12345678000190'})).status,200);
const stockBefore=real.db.prepare('SELECT COUNT(*) n FROM products').get().n;
r=await call('pharmacy/profile','POST',{name:'Farmácia Teste',address:'',phone:'',email:''});
assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.body.name,'Farmácia Teste');assert.equal(r.body.address,'');
r=await call('pharmacy/profile','POST',{address:'Rua Teste, 20'});assert.equal(r.status,200);assert.equal(r.body.name,'Farmácia Teste');assert.equal(r.body.address,'Rua Teste, 20');
r=await call('pharmacy/profile','POST',{phone:'(81) 0000-0000',email:'contato parcial'});assert.equal(r.status,200);
assert.equal((await call('pharmacy/profile','POST',{})).status,200);
assert.equal((await call('pharmacy/profile','POST',{name:'',address:'',phone:'',email:''})).status,200);
assert.equal((await call('pharmacy/profile')).body.name,'');
assert.equal((await call('pharmacy/profile','POST',{name:'Farmácia Final',address:'Endereço novo'})).status,200);
assert.deepEqual((await call('pharmacy/identity')).body,{name:'Farmácia Final'});
assert.equal((await call('pharmacy/profile')).body.address,'Endereço novo');
assert.equal(real.db.prepare('SELECT legal_name FROM fiscal_company').get().legal_name,'Razão fiscal intocada');
assert.equal(real.db.prepare('SELECT COUNT(*) n FROM products').get().n,stockBefore);
assert.equal(identity.db.prepare('SELECT name FROM pharmacy_profile').get().name,'Farmácia Barata do Trabalhador');
assert.equal(test.db.prepare('SELECT name FROM pharmacy_profile').get().name,'Farmácia Barata do Trabalhador');
r=await call('mode/switch','POST',{mode:'test',generation:gen});assert.equal(r.status,200);mode=r.body.mode;gen=r.body.generation;
assert.equal((await call('pharmacy/profile')).body.name,'Farmácia Final');
assert.equal((await call('pharmacy/profile','POST',{name:'Não pode alterar do teste'})).status,403);
r=await call('mode/switch','POST',{mode:'real',generation:gen});assert.equal(r.status,200);mode=r.body.mode;gen=r.body.generation;
assert.equal((await call('pharmacy/profile')).body.name,'Farmácia Final');
const user={login:'balcao',password:'test-only-password-321',name:'Balconista Teste',role:'Balconista',permissions:['stock.read']};
r=await call('staff','POST',user);assert.equal(r.status,201,JSON.stringify(r));
cookies={};r=await call('login','POST',user);assert.equal(r.status,200,JSON.stringify(r));
assert.equal((await call('pharmacy/profile')).body.name,'Farmácia Final');
assert.equal((await call('pharmacy/profile','POST',{name:'Proibido'})).status,403);
cookies=adminCookies;assert.equal((await call('pharmacy/profile')).body.name,'Farmácia Final');
console.log('PHARMACY_PROFILE=true; migration preserves identity; optional fields and empty names; persisted partial edits; public name only; staff read/admin write; real/test isolation; fiscal and stock unchanged.');
