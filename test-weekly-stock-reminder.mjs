import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {weeklyStockDefault,weeklyStockClock,weeklyStockDue,validWeeklyStock,weeklyStockPreference,scheduledWeeklyStock} from './src/weekly-stock-reminder.mjs';
import {inboxRoutes} from './src/notification-inbox.mjs';
function make(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
 for(const f of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())sqlite.exec(readFileSync('migrations/'+f,'utf8'));
 const db={prepare(q){const bind=(...a)=>({run:async()=>({meta:{changes:Number(sqlite.prepare(q).run(...a).changes)}}),first:async()=>sqlite.prepare(q).get(...a)||null,all:async()=>({results:sqlite.prepare(q).all(...a)})});return {...bind(),bind}},async batch(stmts){sqlite.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());sqlite.exec('COMMIT');return r}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 return {sqlite,db};
}
const identity=make(),real=make(),isolated=make(),stamp='2026-12-12T20:00:00Z',next='2026-12-19T20:00:00Z';
const seed=(db,id,active=1,permissions=['stock.read'])=>db.sqlite.prepare('INSERT INTO staff(id,login,name,role,active,permissions,password_hash,salt,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run(id,id,id,'Balconista',active,JSON.stringify(permissions),'hash','salt',stamp);
for(const db of [identity,real,isolated]){seed(db,'a');seed(db,'b');seed(db,'c',0);seed(db,'d',1,[]);seed(db,'e');}
const sub=(db,id)=>db.sqlite.prepare('INSERT INTO push_subscriptions(endpoint,staff_id,created_at,p256dh,auth) VALUES(?,?,?,?,?)').run('https://web.push.apple.com/'+id,id,stamp,'key','auth');
for(const db of [real,isolated])for(const id of ['a','b','c','d'])sub(db,id);
const env={DB:identity.db,REAL_DB:real.db,TEST_DB:isolated.db,FARMA_SPLIT_MODE:'1',VAPID_PUBLIC_KEY:'fake',VAPID_PRIVATE_JWK:'fake',VAPID_SUBJECT:'fake'};
const h={allow:(s,p)=>{if(!s.permissions.includes(p))throw Error('Sem permissão')},stmt:(env,q,...a)=>env.DB.prepare(q).bind(...a),one:(env,q,...a)=>env.DB.prepare(q).bind(...a).first(),result:x=>x,body:r=>r.json(),fail:(s,m)=>{throw Error(m)},now:()=>stamp};
const pref=(id,p,permissions=['stock.read'])=>weeklyStockPreference(new Request('https://example.test/api/push/weekly-stock',p?{method:'POST',body:JSON.stringify(p)}:{}),{DB:real.db},{id,permissions},h);
assert.deepEqual(await pref('a'),weeklyStockDefault);
await pref('b',{enabled:false,weekday:6,minute:1020});assert.equal((await pref('b')).enabled,false);
await assert.rejects(()=>pref('b',{enabled:true,weekday:7,minute:1020}),/inválido/);
await assert.rejects(()=>pref('b',{enabled:true,weekday:6,minute:1021}),/inválido/);
await assert.rejects(()=>pref('d',null,[]),/permissão/);
assert.equal(validWeeklyStock({enabled:true,weekday:0,minute:1425}),true);
assert.deepEqual(weeklyStockClock(stamp),{date:'2026-12-12',weekday:6,minute:1020,week:'2026-12-07'});
assert.equal(weeklyStockDue(weeklyStockDefault,weeklyStockClock('2026-12-12T19:45:00Z')),false);
assert.equal(weeklyStockDue(weeklyStockDefault,weeklyStockClock(stamp)),true);
assert.equal(weeklyStockDue(weeklyStockDefault,weeklyStockClock('2026-12-13T03:00:00Z')),false);
const sent=[];const send=async(endpoint,env,sub,msg)=>{sent.push({endpoint,msg});return new Response(null,{status:201})};
const count=(db,table)=>db.sqlite.prepare('SELECT count(*) n FROM '+table).get().n;
await scheduledWeeklyStock(env,'2026-12-12T19:45:00Z',send);assert.equal(sent.length,0);assert.equal(count(real,'notification_inbox'),0);
await scheduledWeeklyStock(env,stamp,send);assert.deepEqual(sent.map(x=>x.endpoint),['https://web.push.apple.com/a']);assert.equal(sent[0].msg.category,'weeklyStock');
assert.equal(count(real,'notification_inbox'),2);assert.equal(count(isolated,'notification_inbox'),0);assert.equal(count(identity,'notification_inbox'),0);
assert.equal(count(real,'products'),0);assert.equal(count(real,'movements'),0);
const inbox=(id,p)=>inboxRoutes(new Request('https://example.test/api/notifications'+(p?'/read':''),p?{method:'POST',body:JSON.stringify(p)}:{}),{DB:real.db},{id,permissions:['stock.read']},h);
const row=(await inbox('a')).rows[0];assert.equal(row.category,'weeklyStock');assert.equal((await inbox('a',{id:row.id})).unread,0);
await scheduledWeeklyStock(env,'2026-12-12T20:15:00Z',send);assert.equal(sent.length,1);assert.equal((await inbox('a')).unread,0);assert.equal(count(real,'notification_inbox'),2);
// Change day after delivery, still only once per employee/device in the same week.
await pref('a',{enabled:true,weekday:0,minute:600});
await scheduledWeeklyStock(env,'2026-12-13T13:00:00Z',send);assert.equal(sent.length,1);assert.equal(count(real,'notification_inbox'),2);
await pref('a',{enabled:true,weekday:6,minute:1020});
await scheduledWeeklyStock(env,next,send);assert.equal(sent.length,2);assert.equal(count(real,'notification_inbox'),4);
// Retry transient error, preserve archive/read state, then dedupe successful send.
const next2='2026-12-26T20:00:00Z';let attempts=0;const flaky=async()=>new Response(null,{status:++attempts===1?503:201});
await scheduledWeeklyStock(env,next2,flaky);await scheduledWeeklyStock(env,'2026-12-26T20:15:00Z',flaky);await scheduledWeeklyStock(env,'2026-12-26T20:30:00Z',flaky);assert.equal(attempts,2);
await scheduledWeeklyStock({...env,REAL_DB:isolated.db},next,send);assert.equal(count(isolated,'notification_inbox'),0);
for(const x of [identity,real,isolated])x.sqlite.close();
console.log('WEEKLY_STOCK_REMINDER=true; Recife time, configurable preferences, weekly dedupe, optional push, no inventory mutation, isolation, transient retry, inbox persistence.');
