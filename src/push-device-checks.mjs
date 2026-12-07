import {allowPush,canReceiveRegistration} from './staff-registration-notifications.mjs';
import {pushEndpoint} from './push.mjs';
export async function startDeviceCheck(db,endpoint,staffId,testId,stamp){
 const r=await db.prepare("INSERT INTO push_device_checks(endpoint,staff_id,test_id,requested_at,status) SELECT endpoint,staff_id,?,?,'pending' FROM push_subscriptions WHERE endpoint=? AND staff_id=? ON CONFLICT(endpoint) DO UPDATE SET staff_id=excluded.staff_id,test_id=excluded.test_id,requested_at=excluded.requested_at,status='pending',finished_at=NULL,confirmed_at=NULL").bind(testId,stamp,endpoint,staffId).run();
 return !!r.meta.changes;
}
export async function finishDeviceCheck(db,endpoint,staffId,testId,status,stamp){
 await db.prepare('UPDATE push_device_checks SET status=?,finished_at=? WHERE endpoint=? AND staff_id=? AND test_id=?').bind(status,stamp,endpoint,staffId,testId).run();
}
export async function deviceCheck(db,endpoint,staffId){
 const p=await db.prepare('SELECT c.test_id,c.requested_at,c.status,c.finished_at,c.confirmed_at FROM push_device_checks c JOIN push_subscriptions s ON s.endpoint=c.endpoint AND s.staff_id=c.staff_id WHERE c.endpoint=? AND c.staff_id=?').bind(endpoint,staffId).first();
 return p?{id:p.test_id,requestedAt:p.requested_at,status:p.status,date:p.finished_at,confirmedAt:p.confirmed_at}:null;
}
export async function confirmDeviceCheck(req,env,s,h){
 const {allow,body,fail,result,now}=h;allowPush(s,allow);
 if(req.method!=='POST')fail(405,'Método inválido.');
 const b=await body(req);let endpoint;try{endpoint=pushEndpoint(b.endpoint)}catch{fail(400,'Inscrição Push incompatível.')}
 if(b.received!==true||typeof b.testId!=='string'||!/^[-a-f0-9]{36}$/.test(b.testId))fail(400,'Confirme o recebimento do teste.');
 const r=await env.DB.prepare("UPDATE push_device_checks SET confirmed_at=COALESCE(confirmed_at,?) WHERE endpoint=? AND staff_id=? AND test_id=? AND status='accepted-by-push-service' AND EXISTS(SELECT 1 FROM push_subscriptions p WHERE p.endpoint=push_device_checks.endpoint AND p.staff_id=push_device_checks.staff_id)").bind(now(),endpoint,s.id,b.testId).run();
 if(!r.meta.changes)fail(409,'Não há teste aceito correspondente neste aparelho. Atualize a situação.');
 return result({ok:true,check:await deviceCheck(env.DB,endpoint,s.id)});
}
export async function deviceCheckOverview(req,env,identity,s,h){
 h.allow(s,'staff.manage');if(req.method!=='GET')h.fail(405,'Método inválido.');
 const staff=(await identity.DB.prepare("SELECT id,name,role,active,permissions FROM staff WHERE active=1 ORDER BY name").bind().all()).results;
 const devices=(await env.DB.prepare("SELECT p.staff_id,p.created_at,c.status,c.finished_at,c.confirmed_at FROM push_subscriptions p LEFT JOIN push_device_checks c ON c.endpoint=p.endpoint AND c.staff_id=p.staff_id ORDER BY p.created_at,p.endpoint").bind().all()).results;
 return h.result({rows:staff.filter(s=>JSON.parse(s.permissions).includes('stock.read')||canReceiveRegistration(s)).map(s=>({name:s.name,devices:devices.filter(p=>p.staff_id===s.id).map(p=>({registeredAt:p.created_at,status:p.status||'not-tested',testedAt:p.finished_at,confirmedAt:p.confirmed_at}))}))});
}
