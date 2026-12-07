import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {notifyPendingRegistration,registrationMessage,canReceiveRegistration} from './src/staff-registration-notifications.mjs';
import {inboxRoutes} from './src/notification-inbox.mjs';
function make(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
 for(const f of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort())sqlite.exec(readFileSync('migrations/'+f,'utf8'));
 const db={prepare(q){const bind=(...a)=>({run:async()=>({meta:{changes:Number(sqlite.prepare(q).run(...a).changes)}}),first:async()=>sqlite.prepare(q).get(...a)||null,all:async()=>({results:sqlite.prepare(q).all(...a)})});return {...bind(),bind}},async batch(stmts){sqlite.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());sqlite.exec('COMMIT');return r}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 return {sqlite,db};
}

const identity=make(),real=make(),test=make(),stamp='2026-12-07T22:00:00Z',id='00000000-0000-4000-8000-000000000001',id2='00000000-0000-4000-8000-000000000002';
const people=[['admin','Administrador',['staff.manage','stock.read'],1],['manager','Balconista',['staff.enroll'],1],['silent','Administrador',['staff.manage'],1],['employee','Balconista',['stock.read'],1],['inactive','Administrador',['staff.manage'],0],['fake','Balconista',['staff.manage'],1],[id,'Balconista',[],1],[id2,'Balconista',[],1]];
for(const [who,role,permissions,active] of people)for(const db of [identity,real,test])db.sqlite.prepare('INSERT INTO staff VALUES(?,?,?,?,?,?,?,?,?)').run(who,who,who,role,active,JSON.stringify(permissions),'hash','salt',stamp);
identity.sqlite.prepare('UPDATE app_mode SET mode=?,generation=0 WHERE id=1').run('real');
identity.sqlite.prepare('INSERT INTO staff_registration_pending VALUES(?,?)').run(id,stamp);
for(const who of ['admin','manager','employee','inactive','fake'])real.sqlite.prepare('INSERT INTO push_subscriptions(endpoint,staff_id,created_at,p256dh,auth) VALUES(?,?,?,?,?)').run('https://web.push.apple.com/'+who,who,stamp,'key','auth');
const env={DB:identity.db,REAL_DB:real.db,TEST_DB:test.db,FARMA_SPLIT_MODE:'1',VAPID_PUBLIC_KEY:'fake',VAPID_PRIVATE_JWK:'fake',VAPID_SUBJECT:'fake'};
const sent=[];const send=async(endpoint,e,sub,message)=>{sent.push(endpoint);assert.deepEqual(message,registrationMessage);return new Response(null,{status:201})};
const count=(x,table)=>x.sqlite.prepare('SELECT count(*) n FROM '+table).get().n;
await notifyPendingRegistration(env,{staffId:id,stamp,send});assert.deepEqual(sent,['https://web.push.apple.com/admin','https://web.push.apple.com/manager']);assert.equal(count(real,'notification_inbox'),3);
await notifyPendingRegistration(env,{stamp,send});assert.equal(sent.length,2);assert.equal(count(real,'notification_inbox'),3);assert.equal(count(test,'notification_inbox'),0);assert.equal(count(identity,'notification_inbox'),0);
const h={allow:(s,p)=>{if(!s.permissions.includes(p)&&!(p==='staff.enroll'&&canReceiveRegistration(s)))throw Error('Sem permissão')},stmt:(env,q,...a)=>env.DB.prepare(q).bind(...a),one:(env,q,...a)=>env.DB.prepare(q).bind(...a).first(),result:x=>x,body:r=>r.json(),fail:(s,m)=>{throw Error(m)},now:()=>stamp};
const inbox=(who,permissions,path='',data)=>inboxRoutes(new Request('https://example.test/api/notifications'+path,data?{method:'POST',body:JSON.stringify(data)}:{}),{DB:real.db},{id:who,permissions},h);
real.sqlite.prepare("INSERT INTO notification_inbox VALUES(?,?,?,?,?,?,?,NULL)").run('manager','2026-12-07','stock','Estoque','Privado','{}',stamp);
assert.equal((await inbox('manager',['staff.enroll'])).rows.length,1);assert.equal((await inbox('manager',['staff.enroll'],'/read',{id:'staffRegistration:'+id})).unread,0);assert.equal((await inbox('manager',['stock.read'])).rows.length,1);
assert.equal((await inbox('employee',['stock.read'])).rows.length,0);await assert.rejects(()=>inbox(id,[]),/permissão/);
identity.sqlite.prepare('INSERT INTO staff_registration_pending VALUES(?,?)').run(id2,stamp);
identity.sqlite.prepare('UPDATE app_mode SET mode=? WHERE id=1').run('test');await notifyPendingRegistration(env,{staffId:id2,stamp,send});assert.equal(count(real,'notification_inbox'),4);assert.equal(sent.length,2);
identity.sqlite.prepare('UPDATE app_mode SET mode=? WHERE id=1').run('real');
let attempts=0;const flaky=async()=>new Response(null,{status:++attempts<=2?503:201});await notifyPendingRegistration(env,{staffId:id2,stamp,send:flaky});await notifyPendingRegistration(env,{staffId:id2,stamp,send:flaky});await notifyPendingRegistration(env,{staffId:id2,stamp,send:flaky});assert.equal(attempts,4);
identity.sqlite.prepare("UPDATE staff SET permissions='[\"stock.read\"]' WHERE id=?").run(id2);await notifyPendingRegistration(env,{staffId:id2,stamp,send});assert.equal(sent.length,2);
assert.equal(count(real,'products'),0);assert.equal(count(real,'movements'),0);for(const x of [identity,real,test])x.sqlite.close();
const handlers={},shown=[],opened=[],sw=readFileSync('public/sw.js','utf8'),ui=readFileSync('public/central.js','utf8'),worker=readFileSync('src/worker.mjs','utf8');
new Function('self','clients',sw)({addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async(title,opts)=>shown.push({title,...opts})}},{openWindow:async path=>opened.push(path)});
let work;handlers.push({data:{json:()=>registrationMessage},waitUntil:p=>work=p});await work;assert.equal(shown[0].data.category,'staffRegistration');handlers.notificationclick({notification:{data:shown[0].data,close(){}},waitUntil:p=>work=p});await work;assert.deepEqual(opened,['./central.html?monitor=staffRegistration']);
assert.ok(ui.includes("target==='staffRegistration'&&has('staff.enroll')")&&ui.includes("n.category==='staffRegistration'")&&worker.includes('onRegistration:id=>'));
console.log('STAFF_REGISTRATION_PUSH=true; recipient isolation, durable inbox, retry/dedupe, no stock mutation, mode isolation, read scope and push deep link.');
