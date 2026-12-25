import {allowPush} from './staff-registration-notifications.mjs';
import {readCountDemand,summarizeCounts} from './count-demand.mjs';
import {pendingDemandAvailable} from './sale-reconciliation.mjs';
import {intelligentAlerts} from './intelligent-alerts.mjs';
import {deviceCheck,confirmDeviceCheck} from './push-device-checks.mjs';
import {weeklyStockPreference} from './weekly-stock-reminder.mjs';
import {readPlan} from './stock-intelligence.mjs';
import {buildStockPushAlerts,syncStockPushInbox,deliverStockPush} from './stock-push.mjs';
import {stockPackSnapshot} from './core.mjs';
import {promotionAlerts} from './promotion-alerts.mjs';
import {pushEndpoint,sendPush,validateSubscriptionKeys} from './push.mjs';
import {latestPromotionReview} from './promotion-review.mjs';
import {validGTIN,bundledLookup,catalogSummary} from './popular.mjs';
export {validGTIN};
export function effectiveThresholds(raw){const defaults=[180,120,90,60,30,15,7];if(!raw)return defaults;const values=JSON.parse(raw);return [90,60,30,15,7].every((v,i)=>values[i]===v)&&values.length===5?defaults:values;}
export async function extras(req,env,s,h){const {allow,body,result,fail,stmt,text,now}=h;const path=new URL(req.url).pathname;
 if(path==='/api/push/weekly-stock')return await weeklyStockPreference(req,env,s,h);
 if(path==='/api/popular/import'&&req.method==='POST'){allow(s,'stock.adjust');fail(409,'A base oficial está incorporada. Use uma nova versão integral da lista.');}
 if(path==='/api/popular/status'&&req.method==='GET'){allow(s,'stock.read');const active=await h.one(env,"SELECT id,version,source,expected FROM popular_releases WHERE status='active'");return result(catalogSummary(active));}
 if(path==='/api/popular/lookup'&&req.method==='GET'){allow(s,'stock.read');const code=new URL(req.url).searchParams.get('code');const active=await h.one(env,"SELECT id,version,source FROM popular_releases WHERE status='active'");const official=bundledLookup(code);if(!validGTIN(code))return result(!active&&official?official:{listed:false,reviewRequired:true});const row=await h.one(env,'SELECT code,source,version FROM popular_codes WHERE code=?',code);if(active)return result(row?{listed:true,...row}:{listed:false,version:active.version});return result(official||{listed:false,version:catalogSummary(null).bundled.version});}
 if(path==='/api/invoices'&&req.method==='GET'){allow(s,'stock.receive');return result((await stmt(env,'SELECT * FROM invoices ORDER BY received_at DESC LIMIT 200').all()).results);}
 if(path==='/api/forecast'&&req.method==='GET'){allow(s,JSON.parse(s.permissions).includes('stock.read')?'stock.read':'reports.read');return result(await stockForecast(env,h));}
 if(path==='/api/promotion-review'&&req.method==='GET'){allow(s,'stock.read');return result({review:await latestPromotionReview(env.DB)});}
 if(path==='/api/push/confirm-receipt')return await confirmDeviceCheck(req,env,s,h);
 if(path==='/api/push/status'&&req.method==='POST'){
  allowPush(s,allow);const b=await body(req);let endpoint;try{endpoint=pushEndpoint(b.endpoint)}catch{fail(400,'Inscrição Push incompatível.')}
  const owner=await h.one(env,'SELECT staff_id FROM push_subscriptions WHERE endpoint=?',endpoint);
  if(owner?.staff_id!==s.id)return result({registered:false,lastTest:null});
  const last=await h.one(env,"SELECT alert_key,attempted_at FROM push_deliveries WHERE endpoint=? AND alert_key LIKE 'test:%:result:%' ORDER BY attempted_at DESC LIMIT 1",endpoint);
  return result({registered:true,check:await deviceCheck(env.DB,endpoint,s.id),lastTest:last?{date:last.attempted_at,status:last.alert_key.split(':result:')[1]}:null});
 }
 if(path==='/api/push/subscribe'&&req.method==='POST'){allowPush(s,allow);if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_JWK||!env.VAPID_SUBJECT)fail(503,'Push ainda não configurado.');const b=await body(req);let endpoint;try{endpoint=pushEndpoint(b.endpoint)}catch{fail(400,'Endereço Push incompatível.')}let keys=null;if(b.keys){try{keys=await validateSubscriptionKeys(b.keys)}catch{fail(400,'Chaves da inscrição Push inválidas.')}}await stmt(env,'INSERT INTO push_subscriptions(endpoint,staff_id,created_at,p256dh,auth) VALUES(?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET staff_id=excluded.staff_id,created_at=excluded.created_at,p256dh=COALESCE(excluded.p256dh,push_subscriptions.p256dh),auth=COALESCE(excluded.auth,push_subscriptions.auth)',endpoint,s.id,now(),keys?.p256dh||null,keys?.auth||null).run();return result({ok:true});}
 if(path==='/api/push/unsubscribe'&&req.method==='POST'){const b=await body(req);await stmt(env,'DELETE FROM push_subscriptions WHERE endpoint=? AND staff_id=?',b.endpoint,s.id).run();return result({ok:true});}
 return null;}
// Real inventory only; refresh active stock episodes independently of the app or
// Push registration every quarter hour. A failed calculation never clears alerts.
// Dispatch existing unread/active episodes only; never aggregate products or movements.
export async function scheduledStockDelivery(env,stamp=Date.now(),send=sendPush){
 if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_JWK||!env.VAPID_SUBJECT)return 0;
 const split=env.FARMA_SPLIT_MODE==='1',db=split?env.REAL_DB:env.DB,identity=env.DB;
 if(!db||!identity||split&&(db===env.TEST_DB||db===env.DB))return 0;
 const permitted="SELECT id FROM staff WHERE active=1 AND EXISTS(SELECT 1 FROM json_each(staff.permissions) WHERE value='stock.read')";
 const authorized=new Set((await identity.prepare(permitted).bind().all()).results.map(x=>x.id));
 if(!authorized.size)return 0;
 const staff=split?(await db.prepare(permitted).bind().all()).results.filter(x=>authorized.has(x.id)).map(x=>x.id):[...authorized];
 if(!staff.length)return 0;
 return deliverStockPush(env,db,identity,new Set(staff),stamp,send);
}

export async function scheduledAlerts(env,stamp=Date.now(),send=sendPush){
 const split=env.FARMA_SPLIT_MODE==='1',db=split?env.REAL_DB:env.DB,identity=env.DB;
 if(!db||!identity||split&&(db===env.TEST_DB||db===env.DB))return;
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Recife',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(stamp)),iso=new Date(stamp).toISOString();
 const permitted="SELECT id FROM staff WHERE active=1 AND EXISTS(SELECT 1 FROM json_each(staff.permissions) WHERE value='stock.read')";
 const authorized=new Set((await identity.prepare(permitted).bind().all()).results.map(x=>x.id));
 if(!authorized.size)return;
 const staff=(await db.prepare("SELECT staff.id,COALESCE(alert_preferences.thresholds,'[180,120,90,60,30,15,7]') thresholds FROM staff LEFT JOIN alert_preferences ON alert_preferences.staff_id=staff.id WHERE staff.active=1 AND EXISTS(SELECT 1 FROM json_each(staff.permissions) WHERE value='stock.read')").bind().all()).results.filter(x=>authorized.has(x.id));
 if(!staff.length)return;
 const prepare=(env,q,...args)=>env.DB.prepare(q).bind(...args),h={stmt:prepare,one:(env,q,...args)=>prepare(env,q,...args).first(),today:()=>date},real={...env,DB:db};
 const snapshot=await readPlan(real,h),preserve=new Set();let smart=[],promos=[];
 try{smart=await intelligentAlerts(real,h,new Set(),snapshot);}catch{for(const c of ['highTurn','lowTurn','noTurn','forecast'])preserve.add(c);console.warn('Giro/previsão: cálculo indisponível; outros avisos preservados.');}
 try{promos=await promotionAlerts(real,snapshot.products,date,new Set());}catch{preserve.add('promotion');console.warn('Promoções: cálculo indisponível; outros avisos preservados.');}
 const review=split?await latestPromotionReview(db).catch(()=>null):null;
 for(const user of staff){
  const alerts=buildStockPushAlerts({...snapshot,smart,promos,review,thresholds:effectiveThresholds(user.thresholds)});
  await syncStockPushInbox(db,user.id,alerts.filter(a=>!preserve.has(a.category)),iso,{preserve});
 }
 await deliverStockPush(env,db,identity,new Set(staff.map(x=>x.id)),stamp,send,{skip:preserve});
}

export async function stockForecast(env,{stmt,one,today}){
 const now=Date.now(),cutoff=new Date(now-30*864e5).toISOString(),asOf=new Date(now).toISOString();
 const cancellationTable=await one(env,"SELECT name FROM sqlite_master WHERE type='table' AND name='operation_cancellations'");
 const cancellationFilter=cancellationTable?" AND NOT EXISTS(SELECT 1 FROM operation_cancellations c WHERE c.batch_id=m.batch_id)":"";
 // Sum packaging equivalents at the time of the sale, not with a later edited
 // conversion. Never treat a movement's stock adjustment as a sale.
 const rows=(await stmt(env,`SELECT p.data,COALESCE(SUM(CASE WHEN m.type='sell' AND m.created_at>=? AND m.created_at<=?${cancellationFilter} THEN CASE WHEN m.unit='pack' THEN m.quantity WHEN m.unit='strip' THEN m.quantity*1.0/NULLIF(json_extract(m.before_data,'$.stripsPerPack'),0) ELSE 0 END ELSE 0 END),0) soldPacks,MIN(m.created_at) first FROM products p LEFT JOIN movements m ON p.id=m.product_id GROUP BY p.id`,cutoff,asOf).all()).results;
 const pending=new Map();
 if(await pendingDemandAvailable(env,stmt)){const sales=(await stmt(env,"SELECT matched_product_id,COALESCE(SUM(CASE WHEN created_at>=? AND created_at<=? THEN CASE WHEN unit='pack' THEN qty WHEN unit='strip' THEN qty*1.0/NULLIF(strips_per_pack,0) ELSE 0 END ELSE 0 END),0) soldPacks,MIN(created_at) first FROM pending_sale_matches GROUP BY matched_product_id",cutoff,asOf).all()).results;for(const sale of sales)pending.set(sale.matched_product_id,sale);}
 const counts=await readCountDemand(env,stmt),groups=new Map();
 for(const r of rows){const p=JSON.parse(r.data),sale=pending.get(p.id),base=p.stripsPerPack*p.pillsPerStrip;
  let k=p.code||JSON.stringify([p.name,p.lab,p.strength,p.form,p.perBox,p.stripsPerPack,p.pillsPerStrip]),g=groups.get(k)||{key:k,name:p.name,lab:p.lab,strength:p.strength,base,stockPacks:0,soldPacks:0,first:null,estimatedPacks:0,countDays:0,zeroDays:30,countLots:0,validLots:0,countLast:null,countFresh:true,stockKnown:true};
  const physical=stockPackSnapshot(p);if(p.expiry>=today()&&physical.packs!==null)g.stockPacks+=physical.packs;else if(!p.expiry||p.expiry>=today())g.stockKnown=false;
  g.soldPacks+=Number(r.soldPacks||0)+Number(sale?.soldPacks||0);
  const q=summarizeCounts(counts.get(p.id),now);if(p.expiry>=today()&&physical.packs>0){g.validLots++;if(q.days>0)g.countLots++;g.zeroDays=Math.min(g.zeroDays,q.zeroDays);}
  // A short or stale inference must not amplify independently observed sales.
  if(q.days>=7&&q.fresh){g.estimatedPacks+=q.estimatedPacks;g.countDays=Math.max(g.countDays,q.days);}
  else if(q.fresh)g.countDays=Math.max(g.countDays,q.days);
  if(q.lastCount&&(!g.countLast||q.lastCount>g.countLast))g.countLast=q.lastCount;if(q.days>0&&!q.fresh)g.countFresh=false;
  for(const first of [r.first,sale?.first])if(first&&(!g.first||first<g.first))g.first=first;groups.set(k,g);
 }
 return [...groups.values()].map(g=>{
  const salesDays=g.soldPacks>0&&g.first?Math.min(30,Math.max(0,Math.floor((now-Date.parse(g.first))/864e5))):0;
  const estimate=g.countDays>=7&&g.countFresh?g.estimatedPacks:0,days=Math.max(salesDays,g.countFresh?g.countDays:0),demandReady=days>=7&&Number.isFinite(g.soldPacks+estimate);
  const registeredSold=g.base>0?g.soldPacks*g.base:null,estimatedSold=g.base>0?estimate*g.base:null,sold=g.base>0?registeredSold+estimatedSold:null,stock=g.stockKnown&&g.base>0?g.stockPacks*g.base:null;
  const source=estimate>0?(g.soldPacks>0?'hybrid':'counts'):g.soldPacks>0?'sales':days>0?'counts':'insufficient',daily=demandReady&&sold!==null?sold/days:null,dailyPacks=demandReady?(g.soldPacks+estimate)/days:null,remaining=demandReady&&dailyPacks>0&&g.stockKnown?Math.floor(g.stockPacks/dailyPacks):null;
  return {...g,stock,sold,registeredSold,estimatedSold,days,demandReady,demandSource:source,dailyPacks,zeroObserved:g.validLots>0&&g.countLots===g.validLots&&g.zeroDays>=29&&g.countFresh,daily,remaining};
 });
}
