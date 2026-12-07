import {sendPush} from './push.mjs';
export const registrationCategory='staffRegistration';
export const registrationMessage=Object.freeze({title:'FarmaStock IA — Novo cadastro',body:'Um funcionário está aguardando a conclusão do cadastro. Abra Funcionários e permissões para definir as funções autorizadas.',tag:'smart-staffRegistration',category:registrationCategory});
export function canReceiveRegistration(s){
 if(!s||s.active===0)return false;
 const p=Array.isArray(s.permissions)?s.permissions:JSON.parse(s.permissions||'[]');
 return p.includes('staff.enroll')||(p.includes('staff.manage')&&String(s.role||'').split(/\s*\/\s*/).some(r=>r==='Administrador'||r==='Proprietário'));
}
export function allowPush(s,allow){try{allow(s,'stock.read')}catch{allow(s,'staff.enroll')}}
const recipientSQL="active=1 AND (EXISTS(SELECT 1 FROM json_each(permissions) WHERE value='staff.enroll') OR EXISTS(SELECT 1 FROM json_each(permissions) WHERE value='staff.manage'))";
// Identity event, real notification inbox only. No employee identity or PIN in the Push payload.
export async function notifyPendingRegistration(env,{staffId=null,stamp=Date.now(),send=sendPush}={}){
 const identity=env.DB,split=env.FARMA_SPLIT_MODE==='1',db=split?env.REAL_DB:identity;
 if(!identity||!db||split&&(db===identity||db===env.TEST_DB))return;
 if(split){const state=await identity.prepare('SELECT mode,generation FROM app_mode WHERE id=1').first();if(state?.mode!=='real'||state.generation%2)return;}
 const instant=new Date(stamp).getTime();if(!Number.isFinite(instant))return;const iso=new Date(instant).toISOString(),since=new Date(instant-86400000).toISOString();
 const events=(await identity.prepare("SELECT p.staff_id,p.created_at FROM staff_registration_pending p JOIN staff s ON s.id=p.staff_id WHERE s.active=1 AND s.permissions='[]' AND "+(staffId?"p.staff_id=?":"p.created_at>=?")+" ORDER BY p.created_at DESC LIMIT 20").bind(staffId||since).all()).results;
 if(!events.length)return;
 const recipients=(await identity.prepare('SELECT id,role,active,permissions FROM staff WHERE '+recipientSQL).bind().all()).results.filter(canReceiveRegistration);
 if(!recipients.length)return;
 let budget=20;
 for(const event of events){
  const id='staffRegistration:'+event.staff_id;
  // Keep one durable inbox message per recipient and registration, even without a subscription.
  await db.batch(recipients.map(s=>db.prepare("INSERT OR IGNORE INTO notification_inbox(staff_id,id,category,title,body,detail,created_at,read_at) VALUES(?,?,?,?,?,?,?,NULL)").bind(s.id,id,registrationCategory,registrationMessage.title,registrationMessage.body,'{"total":0,"items":[]}',event.created_at)));
  if(!budget||!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_JWK||!env.VAPID_SUBJECT)continue;
  const subs=(await db.prepare("SELECT endpoint,staff_id,p256dh,auth FROM push_subscriptions WHERE staff_id IN (SELECT value FROM json_each(?)) AND p256dh IS NOT NULL AND auth IS NOT NULL AND NOT EXISTS(SELECT 1 FROM push_deliveries d WHERE d.endpoint=push_subscriptions.endpoint AND d.alert_key=?) ORDER BY endpoint LIMIT ?").bind(JSON.stringify(recipients.map(s=>s.id)),id,budget).all()).results;
  for(const sub of subs){
   if(!budget)break;
   const pending=await identity.prepare("SELECT p.staff_id FROM staff_registration_pending p JOIN staff s ON s.id=p.staff_id WHERE p.staff_id=? AND s.active=1 AND s.permissions='[]'").bind(event.staff_id).first();
   if(!pending)break;
   const current=await identity.prepare('SELECT active,role,permissions FROM staff WHERE id=?').bind(sub.staff_id).first();
   const enrolled=await db.prepare('SELECT staff_id,p256dh,auth FROM push_subscriptions WHERE endpoint=?').bind(sub.endpoint).first();
   if(!canReceiveRegistration(current)||enrolled?.staff_id!==sub.staff_id)continue;
   if(split){const state=await identity.prepare('SELECT mode,generation FROM app_mode WHERE id=1').first();if(state?.mode!=='real'||state.generation%2)return;}
   const claim=await db.prepare('INSERT OR IGNORE INTO push_deliveries(endpoint,alert_key,attempted_at) VALUES(?,?,?)').bind(sub.endpoint,id,iso).run();
   if(!claim.meta.changes)continue;
   budget--;
   try{
    const response=await send(sub.endpoint,env,enrolled,registrationMessage);
    if([404,410].includes(response.status))await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND staff_id=?').bind(sub.endpoint,sub.staff_id).run();
    else if(!response.ok)await db.prepare('DELETE FROM push_deliveries WHERE endpoint=? AND alert_key=?').bind(sub.endpoint,id).run();
   }catch{await db.prepare('DELETE FROM push_deliveries WHERE endpoint=? AND alert_key=?').bind(sub.endpoint,id).run().catch(()=>{});}
  }
 }
}
