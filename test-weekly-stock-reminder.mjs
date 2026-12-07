import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {stockReviewDefault,weeklyStockClock,stockReviewDue,validStockReview,nextStockReview,weeklyStockPreference,scheduledWeeklyStock} from './src/weekly-stock-reminder.mjs';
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
const pref=(id,p,permissions=['stock.read','stock.reminder.manage'])=>weeklyStockPreference(new Request('https://example.test/api/push/weekly-stock',p?{method:'POST',body:JSON.stringify(p)}:{}),{DB:real.db},{id,permissions},h);
assert.equal((await pref('a')).period,stockReviewDefault.period);
await assert.rejects(()=>pref('b',{period:'weekly',days:[3,6],minute:1020},['stock.read']),/permissão/);
await assert.rejects(()=>pref('b',{period:'invalid',days:[6],minute:1020}),/inválido/);
await assert.rejects(()=>pref('b',{period:'weekly',days:[6],minute:1021}),/inválido/);
await assert.rejects(()=>pref('d',null,[]),/permissão/);
assert.equal(validStockReview({period:'20',days:[6],minute:1425}),true);
assert.deepEqual(weeklyStockClock(stamp),{date:'2026-12-12',weekday:6,minute:1020,week:'2026-12-07'});
assert.equal(stockReviewDue(stockReviewDefault,weeklyStockClock('2026-12-12T19:45:00Z')),false);
assert.equal(stockReviewDue(stockReviewDefault,weeklyStockClock(stamp)),true);
assert.equal(stockReviewDue(stockReviewDefault,weeklyStockClock('2026-12-13T03:00:00Z')),false);
for(const days of [[],[0],[7],[1,1],[1.5]])await assert.rejects(()=>pref('a',{period:'weekly',days,minute:1020}),/inválido/);
for(const [period,days,dates] of [['weekly',[1],['2026-12-14']],['weekly',[2],['2026-12-15']],['weekly',[3],['2026-12-16']],['weekly',[4],['2026-12-17']],['weekly',[5],['2026-12-18']],['weekly',[6],['2026-12-19']],['weekly',[3,6],['2026-12-16','2026-12-19']],['15',[6],['2026-12-27','2027-01-11']],['20',[6],['2027-01-01','2027-01-21']]]){
 const p=await pref('a',{period,days,minute:1020});assert.equal(p.nextDate,dates[0]);const same=await pref('b',null,['stock.read']);assert.equal(same.period,period);assert.deepEqual(same.days,days);
 for(const d of dates)assert.equal(stockReviewDue(p,weeklyStockClock(d+'T20:00:00Z')),true);
 if(period==='weekly')assert.equal(stockReviewDue(p,weeklyStockClock('2026-12-13T20:00:00Z')),false);
 if(['15','20'].includes(period)){assert.equal(stockReviewDue(p,weeklyStockClock('2026-12-19T20:00:00Z')),false);assert.equal((await pref('a',{period,days,minute:1020})).startDate,p.startDate);}
}
await pref('a',{period:'off',days:[6],minute:1020});assert.equal((await pref('b')).nextDate,null);
const sent=[];const send=async(endpoint,env,sub,msg)=>{sent.push({endpoint,msg});return new Response(null,{status:201})};
const count=(db,table)=>db.sqlite.prepare('SELECT count(*) n FROM '+table).get().n;
await scheduledWeeklyStock(env,stamp,send);assert.equal(sent.length,0);assert.equal(count(real,'notification_inbox'),0);
await pref('a',{period:'weekly',days:[3,6],minute:1020});const wed='2026-12-16T20:00:00Z';
await scheduledWeeklyStock(env,'2026-12-16T19:45:00Z',send);assert.equal(sent.length,0);
await scheduledWeeklyStock(env,wed,send);assert.deepEqual(sent.map(x=>x.endpoint),['https://web.push.apple.com/a','https://web.push.apple.com/b']);assert.equal(sent[0].msg.category,'periodicStock');
assert.equal(count(real,'notification_inbox'),3);assert.equal(count(isolated,'notification_inbox'),0);assert.equal(count(identity,'notification_inbox'),0);
assert.equal(count(real,'products'),0);assert.equal(count(real,'movements'),0);
const inbox=(id,p)=>inboxRoutes(new Request('https://example.test/api/notifications'+(p?'/read':''),p?{method:'POST',body:JSON.stringify(p)}:{}),{DB:real.db},{id,permissions:['stock.read']},h);
const row=(await inbox('a')).rows[0];assert.equal(row.category,'periodicStock');assert.equal((await inbox('a',{id:row.id})).unread,0);
await scheduledWeeklyStock(env,'2026-12-16T20:15:00Z',send);assert.equal(sent.length,2);assert.equal((await inbox('a')).unread,0);
await scheduledWeeklyStock(env,next,send);assert.equal(sent.length,4);assert.equal(count(real,'notification_inbox'),6);
let attempts=0;const flaky=async()=>new Response(null,{status:++attempts<=2?503:201});
await scheduledWeeklyStock(env,'2026-12-23T20:00:00Z',flaky);await scheduledWeeklyStock(env,'2026-12-23T20:15:00Z',flaky);await scheduledWeeklyStock(env,'2026-12-23T20:30:00Z',flaky);assert.equal(attempts,4);
await scheduledWeeklyStock({...env,REAL_DB:isolated.db},next,send);assert.equal(count(isolated,'notification_inbox'),0);
for(const x of [identity,real,isolated])x.sqlite.close();
console.log('PERIODIC_STOCK_REMINDER=true; admin-only global policy, all intervals, calendar crossings, twice-weekly, off, dedupe, retry, permissions, isolation, inbox, no inventory mutation.');
const ui=readFileSync('public/completion.js','utf8'),central=readFileSync('public/central.js','utf8'),sw=readFileSync('public/sw.js','utf8'),worker=readFileSync('src/worker.mjs','utf8');
const startUI=ui.indexOf('async function weeklyStockPrefs('),endUI=ui.indexOf('async function alertPrefs(',startUI);
const elements={weeklyStockPrefs:{},stockReviewPeriod:{value:'weekly'},stockReviewHour:{},stockReviewDays:{},...Object.fromEntries([1,2,3,4,5,6].map(d=>['stockReviewDay'+d,{checked:[3,6].includes(d)}])),weeklyStockTime:{value:'17:00'},weeklyStockSave:{}},callbacks={},requests=[];
let editable=true;
const preferences=new Function('$','viewVersion','api','sel','bind','val','notify','has','e',ui.slice(startUI,endUI)+';return weeklyStockPrefs;')(id=>elements[id],1,async(path,b)=>{requests.push([path,b]);return b?{ok:true}:stockReviewDefault},(id,label,opts)=>opts.map(x=>x.join(':')).join(' '),(id,fn)=>callbacks[id]=fn,id=>elements[id].value,()=>{},()=>editable,String);
await preferences(1);assert.ok(elements.weeklyStockPrefs.innerHTML.includes('17:00'));assert.ok(elements.weeklyStockPrefs.innerHTML.includes('A cada 20 dias'));await callbacks.weeklyStockSave();assert.deepEqual(requests[1],['push/weekly-stock',{period:'weekly',days:[3,6],minute:1020}]);for(const name of ['Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'])assert.ok(elements.weeklyStockPrefs.innerHTML.includes(name));elements.stockReviewDay3.checked=false;elements.stockReviewDay6.checked=false;await assert.rejects(()=>callbacks.weeklyStockSave(),/pelo menos um dia/);elements.stockReviewDay6.checked=true;
elements.weeklyStockTime.value='17:07';await assert.rejects(()=>callbacks.weeklyStockSave(),/15 minutos/);
editable=false;await preferences(1);assert.ok(!elements.weeklyStockPrefs.innerHTML.includes('weeklyStockSave'));assert.ok(elements.weeklyStockPrefs.innerHTML.includes('definida pela administração'));
const handlers={},shown=[],opened=[];
new Function('self','clients',sw)({addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async(title,opts)=>shown.push({title,...opts})}},{openWindow:async path=>opened.push(path)});
let work;for(const category of ['weeklyStock','periodicStock']){handlers.push({data:{json:()=>({title:'FarmaStock IA — Conferência de estoque',body:'Confira o estoque.',tag:'smart-'+category,category})},waitUntil:p=>work=p});await work;assert.equal(shown.at(-1).tag,'smart-'+category);assert.equal(shown.at(-1).data.category,category);handlers.notificationclick({notification:{data:shown.at(-1).data,close(){}},waitUntil:p=>work=p});await work;assert.equal(opened.at(-1),'./central.html?monitor='+category);}
assert.ok(central.includes('noticeReviewSettings')&&central.includes('noticePushSettings')&&central.includes("target==='periodicStock'")&&central.includes("n.category==='periodicStock'"));assert.ok(worker.includes("event.cron==='*/15 * * * *'"));
console.log('PERIODIC_STOCK_UI=true; all frequencies, read-only staff, time validation, old and new notification routing.');
