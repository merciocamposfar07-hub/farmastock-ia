import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {scheduledStockDelivery} from './src/extras.mjs';
const worker=readFileSync(new URL('./src/worker.mjs',import.meta.url),'utf8');
const config=readFileSync(new URL('./wrangler.toml',import.meta.url),'utf8');
const generator=readFileSync(new URL('./tools/prepare-homologation.mjs',import.meta.url),'utf8');
test('rotina de 15 min despacha apenas lembretes/cadastros/fila de avisos; calc seg/sex',async()=>{
 const a=worker.indexOf('async scheduled(event,env,ctx)'),b=worker.indexOf(',async fetch(req,env,ctx)',a);
 assert.ok(a>=0&&b>a);
 const calls=[];
 const names=['reconcileSafely','sheetsConfigured','publishGoogle','scheduledWeeklyStock','notifyPendingRegistration','scheduledStockDelivery','scheduledAlerts','promotionReview'];
 const stubs=names.map(name=>async()=>{calls.push(name);return 0;});
 const invoke=new Function(...names,'return ({'+worker.slice(a,b)+'}).scheduled;')(...stubs);
 let tasks=[];const ctx={waitUntil(p){tasks.push(p)}};
 const run=async(cron)=>{calls.length=0;tasks=[];await invoke({cron,scheduledTime:Date.UTC(2026,11,25,11,5)},{},ctx);await Promise.all(tasks);return [...calls];};
 assert.deepEqual(await run('*/15 * * * *'),['scheduledWeeklyStock','notifyPendingRegistration','scheduledStockDelivery']);
 assert.deepEqual(await run('5 11 * * mon,fri'),['scheduledAlerts']);
 assert.deepEqual(await run('0 11 * * mon,fri'),['promotionReview']);
 assert.deepEqual(await run('0 11 * * *'),[]);
 assert.deepEqual(await run('*/10 * * * *'),[]);
 assert.match(config,/5 11 \* \* mon,fri/);
 assert.doesNotMatch(config,/"0 11 \* \* \*"/);
});
test('configuração real gerada mantém agenda e isolamento D1',()=>{
 const dir=mkdtempSync(join(tmpdir(),'farma-r61-'));
 try {
  writeFileSync(join(dir,'wrangler.toml'),config);writeFileSync(join(dir,'prepare.mjs'),generator);
  const run=spawnSync(process.execPath,['prepare.mjs'],{cwd:dir,env:{...process.env,FARMA_HOMOLOG_D1_ID:'00000000-0000-0000-0000-000000000001',FARMA_REAL_D1_ID:'00000000-0000-0000-0000-000000000002',FARMA_TEST_D1_ID:'00000000-0000-0000-0000-000000000003'},encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);
  const c=readFileSync(join(dir,'wrangler.homologacao.toml'),'utf8');
  assert.match(c,/crons = \["0 11 \* \* mon,fri", "5 11 \* \* mon,fri", "\*\/15 \* \* \* \*"\]/);
  assert.match(c,/binding = "REAL_DB"/);assert.match(c,/binding = "TEST_DB"/);
 } finally {rmSync(dir,{recursive:true,force:true});}
});
test('reenvio não lê estoque nem histórico, exige permissões e não toca teste',async()=>{
 const reads=[];const db=(name,rows)=>({prepare(sql){reads.push([name,sql]);assert.doesNotMatch(sql,/\b(products|movements|pending_sales|pending_sale_matches)\b/i);return {bind(){return {all:async()=>({results:rows}),run:async()=>({meta:{changes:0}})}}}}});
 const real=db('real',[]),identity=db('identity',[{id:'a'}]),isolated=db('test',[]);
 const env={DB:identity,REAL_DB:real,TEST_DB:isolated,FARMA_SPLIT_MODE:'1',VAPID_PUBLIC_KEY:'key',VAPID_PRIVATE_JWK:'key',VAPID_SUBJECT:'mailto:test@example.invalid'};
 assert.equal(await scheduledStockDelivery(env),0);
 assert.deepEqual(reads.map(x=>x[0]),['identity','real']);
 reads.length=0;assert.equal(await scheduledStockDelivery({...env,REAL_DB:isolated}),0);assert.deepEqual(reads,[]);
 reads.length=0;assert.equal(await scheduledStockDelivery({...env,VAPID_PUBLIC_KEY:null}),0);assert.deepEqual(reads,[]);
});
