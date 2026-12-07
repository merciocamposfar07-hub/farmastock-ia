import {archiveInbox} from './notification-inbox.mjs';
import {sendPush} from './push.mjs';

export const weeklyStockMessage=Object.freeze({title:'FarmaStock IA — Conferência de estoque',body:'Confira as caixas fechadas, caixas abertas, embalagens avulsas e prateleiras. Atualize os saldos quando necessário. A conferência é opcional.',tag:'smart-periodicStock',category:'periodicStock'});
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Recife',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function weeklyStockClock(stamp){
 const p=Object.fromEntries(dateFormat.formatToParts(new Date(stamp)).map(x=>[x.type,x.value]));
 const date=p.year+'-'+p.month+'-'+p.day,d=new Date(date+'T00:00:00Z'),weekday=d.getUTCDay();
 d.setUTCDate(d.getUTCDate()-((weekday+6)%7));
 return {date,weekday,minute:Number(p.hour)*60+Number(p.minute),week:d.toISOString().slice(0,10)};
}
export const stockReviewDefault=Object.freeze({period:'weekly',days:[6],minute:1020,startDate:null,updatedAt:null});
const periods=['weekly','15','20','off'];
const validDays=days=>Array.isArray(days)&&days.length>=1&&days.length<=6&&new Set(days).size===days.length&&days.every(d=>Number.isInteger(d)&&d>=1&&d<=6);
const daysMask=days=>days.reduce((n,d)=>n|(1<<(d-1)),0);
const maskDays=mask=>[1,2,3,4,5,6].filter(d=>mask&(1<<(d-1)));
export function validStockReview(p){return p&&periods.includes(p.period)&&validDays(p.days)&&Number.isInteger(p.minute)&&p.minute>=0&&p.minute<=1425&&p.minute%15===0;}
const dateAdd=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
export function stockReviewDue(p,clock){
 if(p.period==='off'||clock.minute<p.minute||(p.startDate&&clock.date<p.startDate))return false;
 if(p.period==='weekly')return p.days.includes(clock.weekday);
 const days=(Date.parse(clock.date+'T00:00:00Z')-Date.parse(p.startDate+'T00:00:00Z'))/86400000;
 return ['15','20'].includes(p.period)&&Number.isInteger(days)&&days>=0&&days%Number(p.period)===0;
}
export function nextStockReview(p,clock){
 if(p.period==='off')return null;
 for(let i=0;i<=40;i++){const date=dateAdd(clock.date,i),weekday=new Date(date+'T00:00:00Z').getUTCDay();if((i>0||clock.minute<p.minute)&&stockReviewDue(p,{date,weekday,minute:p.minute}))return date;}
 return null;
}
export async function loadStockReview(db){
 const p=await db.prepare('SELECT period,days_mask,minute,start_date,updated_at FROM stock_review_schedule WHERE id=1').bind().first();
 return p?{period:p.period,days:maskDays(p.days_mask),minute:p.minute,startDate:p.start_date,updatedAt:p.updated_at}:{...stockReviewDefault};
}
export async function weeklyStockPreference(req,env,s,h){
 const {allow,body,result,fail,stmt,now}=h;
 allow(s,'stock.read');
 if(req.method==='GET'){const p=await loadStockReview(env.DB);return result({...p,nextDate:nextStockReview(p,weeklyStockClock(now()))});}
 if(req.method==='POST'){
  allow(s,'stock.reminder.manage');const p=await body(req);if(!validStockReview(p))fail(400,'Periodicidade ou horário inválido. Use intervalos de 15 minutos.');
  const previous=await loadStockReview(env.DB),stamp=now(),clock=weeklyStockClock(stamp);
  if(previous.period===p.period&&daysMask(previous.days)===daysMask(p.days)&&previous.minute===p.minute)return result({ok:true,...previous,nextDate:nextStockReview(previous,clock)});
  // A changed interval starts counting from the local date of configuration. A time-only change preserves the existing cycle.
  const startDate=previous.period===p.period&&previous.startDate?previous.startDate:['15','20'].includes(p.period)?dateAdd(clock.date,Number(p.period)):dateAdd(clock.date,clock.minute>=p.minute?1:0);
  await stmt(env,'INSERT INTO stock_review_schedule(id,period,days_mask,minute,start_date,updated_at,updated_by) VALUES(1,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET period=excluded.period,days_mask=excluded.days_mask,minute=excluded.minute,start_date=excluded.start_date,updated_at=excluded.updated_at,updated_by=excluded.updated_by',p.period,daysMask(p.days),p.minute,startDate,stamp,s.id).run();
  const current={period:p.period,days:maskDays(daysMask(p.days)),minute:p.minute,startDate,updatedAt:stamp};return result({ok:true,...current,nextDate:nextStockReview(current,clock)});
 }
 fail(405,'Método inválido.');
}
// Scheduled independently from daily alerts. Never reads or modifies product or movement tables.
export async function scheduledWeeklyStock(env,stamp=Date.now(),send=sendPush){
 const split=env.FARMA_SPLIT_MODE==='1',db=split?env.REAL_DB:env.DB,identity=env.DB;
 if(!db||!identity||split&&(db===env.TEST_DB||db===identity))return;
 const clock=weeklyStockClock(stamp),iso=new Date(stamp).toISOString(),key=clock.date+':periodicStock',policy=await loadStockReview(db);
 if(!stockReviewDue(policy,clock))return;
 const staff=(await identity.prepare("SELECT id FROM staff WHERE active=1 AND EXISTS(SELECT 1 FROM json_each(staff.permissions) WHERE value='stock.read')").bind().all()).results;
 const due=staff.map(s=>s.id);
 if(!due.length)return;
 // Persist once per scheduled local date; keep legacy weekly notifications separate.
 for(const id of due)await archiveInbox(db,id,clock.date,[{key:'periodicStock',message:weeklyStockMessage,rows:[]}],{stamp:iso});
 if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_JWK||!env.VAPID_SUBJECT)return;
 const subs=(await db.prepare("SELECT endpoint,staff_id,p256dh,auth FROM push_subscriptions WHERE staff_id IN (SELECT value FROM json_each(?)) AND p256dh IS NOT NULL AND auth IS NOT NULL AND NOT EXISTS(SELECT 1 FROM push_deliveries d WHERE d.endpoint=push_subscriptions.endpoint AND d.alert_key=?) ORDER BY endpoint LIMIT 35").bind(JSON.stringify(due),key).all()).results;
 for(const s of subs){
  const claim=await db.prepare('INSERT OR IGNORE INTO push_deliveries VALUES(?,?,?)').bind(s.endpoint,key,iso).run();
  if(!claim.meta.changes)continue;
  try{
   // Recheck current ownership, permission and current schedule before the external send.
   const owner=await identity.prepare('SELECT active,permissions FROM staff WHERE id=?').bind(s.staff_id).first();
   const current=await db.prepare('SELECT staff_id,p256dh,auth FROM push_subscriptions WHERE endpoint=?').bind(s.endpoint).first();
   const currentPolicy=await loadStockReview(db);
   if(!owner?.active||!JSON.parse(owner.permissions).includes('stock.read')||current?.staff_id!==s.staff_id||!stockReviewDue(currentPolicy,clock)||currentPolicy.updatedAt!==policy.updatedAt){await db.prepare('DELETE FROM push_deliveries WHERE endpoint=? AND alert_key=?').bind(s.endpoint,key).run();continue;}
   const response=await send(s.endpoint,env,current,weeklyStockMessage);
   if([404,410].includes(response.status))await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND staff_id=?').bind(s.endpoint,s.staff_id).run();
   else if(!response.ok)await db.prepare('DELETE FROM push_deliveries WHERE endpoint=? AND alert_key=?').bind(s.endpoint,key).run();
  }catch{await db.prepare('DELETE FROM push_deliveries WHERE endpoint=? AND alert_key=?').bind(s.endpoint,key).run().catch(()=>{});}
 }
}
