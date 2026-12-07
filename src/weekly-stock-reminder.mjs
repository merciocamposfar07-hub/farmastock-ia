import {archiveInbox} from './notification-inbox.mjs';
import {sendPush} from './push.mjs';

export const weeklyStockDefault=Object.freeze({enabled:true,weekday:6,minute:1020});
export const weeklyStockMessage=Object.freeze({title:'FarmaStock IA — Conferência de estoque',body:'Confira as caixas fechadas, caixas abertas, embalagens avulsas e prateleiras. Atualize os saldos quando necessário. A conferência é opcional.',tag:'smart-weeklyStock',category:'weeklyStock'});
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Recife',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function weeklyStockClock(stamp){
 const p=Object.fromEntries(dateFormat.formatToParts(new Date(stamp)).map(x=>[x.type,x.value]));
 const date=p.year+'-'+p.month+'-'+p.day,d=new Date(date+'T00:00:00Z'),weekday=d.getUTCDay();
 d.setUTCDate(d.getUTCDate()-((weekday+6)%7));
 return {date,weekday,minute:Number(p.hour)*60+Number(p.minute),week:d.toISOString().slice(0,10)};
}
export function validWeeklyStock(p){return p&&typeof p.enabled==='boolean'&&Number.isInteger(p.weekday)&&p.weekday>=0&&p.weekday<=6&&Number.isInteger(p.minute)&&p.minute>=0&&p.minute<=1425&&p.minute%15===0;}
export function weeklyStockDue(p,clock){return p.enabled&&clock.weekday===p.weekday&&clock.minute>=p.minute;}
export async function weeklyStockPreference(req,env,s,h){
 const {allow,body,result,fail,stmt,one}=h;
 allow(s,'stock.read');
 if(req.method==='GET'){
  const p=await one(env,'SELECT enabled,weekday,minute FROM weekly_stock_preferences WHERE staff_id=?',s.id);
  return result(p?{enabled:!!p.enabled,weekday:p.weekday,minute:p.minute}:{...weeklyStockDefault});
 }
 if(req.method==='POST'){
  const p=await body(req);if(!validWeeklyStock(p))fail(400,'Dia ou horário de lembrete inválido. Use intervalos de 15 minutos.');
  await stmt(env,'INSERT INTO weekly_stock_preferences(staff_id,enabled,weekday,minute) VALUES(?,?,?,?) ON CONFLICT(staff_id) DO UPDATE SET enabled=excluded.enabled,weekday=excluded.weekday,minute=excluded.minute',s.id,p.enabled?1:0,p.weekday,p.minute).run();
  return result({ok:true,...p});
 }
 fail(405,'Método inválido.');
}
// Scheduled independently from daily alerts. Never reads or modifies product or movement tables.
export async function scheduledWeeklyStock(env,stamp=Date.now(),send=sendPush){
 const split=env.FARMA_SPLIT_MODE==='1',db=split?env.REAL_DB:env.DB,identity=env.DB;
 if(!db||!identity||split&&(db===env.TEST_DB||db===identity))return;
 const clock=weeklyStockClock(stamp),iso=new Date(stamp).toISOString(),key=clock.week+':weeklyStock';
 const staff=(await identity.prepare("SELECT id FROM staff WHERE active=1 AND EXISTS(SELECT 1 FROM json_each(staff.permissions) WHERE value='stock.read')").bind().all()).results;
 const prefs=new Map((await db.prepare('SELECT staff_id,enabled,weekday,minute FROM weekly_stock_preferences').bind().all()).results.map(p=>[p.staff_id,{enabled:!!p.enabled,weekday:p.weekday,minute:p.minute}]));
 const due=staff.filter(s=>weeklyStockDue(prefs.get(s.id)||weeklyStockDefault,clock)).map(s=>s.id);
 if(!due.length)return;
 // Archive once per employee/week even when Push is disabled or the device is offline.
 for(const id of due)await archiveInbox(db,id,clock.week,[{key:'weeklyStock',message:weeklyStockMessage,rows:[]}],{stamp:iso});
 if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_JWK||!env.VAPID_SUBJECT)return;
 const subs=(await db.prepare("SELECT endpoint,staff_id,p256dh,auth FROM push_subscriptions WHERE staff_id IN (SELECT value FROM json_each(?)) AND p256dh IS NOT NULL AND auth IS NOT NULL AND NOT EXISTS(SELECT 1 FROM push_deliveries d WHERE d.endpoint=push_subscriptions.endpoint AND d.alert_key=?) ORDER BY endpoint LIMIT 35").bind(JSON.stringify(due),key).all()).results;
 for(const s of subs){
  const claim=await db.prepare('INSERT OR IGNORE INTO push_deliveries VALUES(?,?,?)').bind(s.endpoint,key,iso).run();
  if(!claim.meta.changes)continue;
  try{
   // Recheck current ownership, permission and opt-out before the external send.
   const owner=await identity.prepare('SELECT active,permissions FROM staff WHERE id=?').bind(s.staff_id).first();
   const current=await db.prepare('SELECT staff_id,p256dh,auth FROM push_subscriptions WHERE endpoint=?').bind(s.endpoint).first();
   const pref=await db.prepare('SELECT enabled,weekday,minute FROM weekly_stock_preferences WHERE staff_id=?').bind(s.staff_id).first();
   if(!owner?.active||!JSON.parse(owner.permissions).includes('stock.read')||current?.staff_id!==s.staff_id||!weeklyStockDue(pref?{...pref,enabled:!!pref.enabled}:weeklyStockDefault,clock)){await db.prepare('DELETE FROM push_deliveries WHERE endpoint=? AND alert_key=?').bind(s.endpoint,key).run();continue;}
   const response=await send(s.endpoint,env,current,weeklyStockMessage);
   if([404,410].includes(response.status))await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND staff_id=?').bind(s.endpoint,s.staff_id).run();
   else if(!response.ok)await db.prepare('DELETE FROM push_deliveries WHERE endpoint=? AND alert_key=?').bind(s.endpoint,key).run();
  }catch{await db.prepare('DELETE FROM push_deliveries WHERE endpoint=? AND alert_key=?').bind(s.endpoint,key).run().catch(()=>{});}
 }
}
