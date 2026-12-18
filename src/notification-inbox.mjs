import {intelligentMessages,categories} from './intelligent-alerts.mjs';
import {stockNoticeId} from './stock-push.mjs';
const generic={title:'FarmaStock IA',body:'Confira os alertas de estoque, reposição, validade e sugestões da Admin IA.',tag:'estoque'};
const safe=v=>String(v??'').slice(0,300);
export const inboxAvailable=async db=>!!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='notification_inbox'").bind().first();
export function inboxJobs(rows,date){
 const smart=intelligentMessages(rows),others=rows.filter(a=>!categories.includes(a.type));
 const labels={purchase:'Compras',replenish:'Reposição de prateleira',expiry:'Validade',expired:'Vencidos',promotion:'Sugestões de promoção',incomplete:'Cadastro a conferir'};const groups=new Map();for(const a of others){const t=labels[a.type]||'Estoque',list=groups.get(t)||[];list.push(a);groups.set(t,list);}const overview=[...groups].map(([t,list])=>t+': '+list.length+' · '+list.slice(0,1).map(a=>safe(a.name)).join(', ')).join(' | ');const jobs=[...(others.length?[{key:'',message:{...generic,body:overview.slice(0,500)},rows:others}]:[]),...smart.map(j=>({...j,rows:rows.filter(a=>a.type===j.key)}))];
 return jobs.map(j=>({...j,id:j.key?date+':'+j.key:date}));
}
function detail(rows){return JSON.stringify({total:rows.length,items:rows.slice(0,50).map(a=>({name:safe(a.name),strength:safe(a.strength),lab:safe(a.lab),lot:safe(a.lot),detail:String(a.detail??'').slice(0,900)}))});}
export async function archiveInbox(db,staffId,date,jobs,{sent=false,stamp=new Date().toISOString()}={}){
 if(!jobs.length)return;
 const statements=jobs.map(j=>{const m=j.message||generic,id=j.key?date+':'+j.key:date,d=detail(j.rows||[]);return db.prepare("INSERT INTO notification_inbox(staff_id,id,category,title,body,detail,created_at,read_at) VALUES(?,?,?,?,?,?,?,NULL) ON CONFLICT(staff_id,id) DO "+(sent?"UPDATE SET title=excluded.title,body=excluded.body,detail=CASE WHEN excluded.detail='{\"total\":0,\"items\":[]}' THEN notification_inbox.detail ELSE excluded.detail END,read_at=CASE WHEN notification_inbox.body<>excluded.body THEN NULL ELSE notification_inbox.read_at END":"NOTHING")).bind(staffId,id,j.key||'stock',safe(m.title),String(m.body).slice(0,1200),d,stamp);});
 await db.batch(statements);
}
export async function inboxRoutes(req,env,s,h){
 const url=new URL(req.url),path=url.pathname,method=req.method,{allow,body,result,fail,stmt,one,now}=h;
 if(!['/api/notifications','/api/notifications/count','/api/notifications/read'].includes(path))return null;
 let stock=false,registration=false;try{allow(s,'stock.read');stock=true}catch{}try{allow(s,'staff.enroll');registration=true}catch{}if(!stock&&!registration)allow(s,'stock.read');
 const scope=stock&&registration?'':stock?" AND category<>'staffRegistration'":" AND category='staffRegistration'";
 const activeUnread=" AND (id NOT LIKE 'stock:%' OR CASE WHEN json_valid(detail) THEN json_extract(detail,'$.active')=1 ELSE 0 END)";
 const count=async()=>Number((await one(env,'SELECT count(*) n FROM notification_inbox WHERE staff_id=? AND read_at IS NULL'+activeUnread+scope,s.id)).n);
 if(path==='/api/notifications/count'&&method==='GET')return result({unread:await count()});
 if(path==='/api/notifications'&&method==='GET'){
  const id=url.searchParams.get('id');
  if(id!==null){if(!stock||!stockNoticeId(id))fail(400,'Notificação inválida.');const r=await one(env,'SELECT id,category,title,body,detail,created_at,read_at FROM notification_inbox WHERE staff_id=? AND id=?'+scope,s.id,id);if(!r)fail(404,'Notificação não localizada.');return result({row:{...r,detail:JSON.parse(r.detail)},unread:await count()});}
  const filter=url.searchParams.get('filter')||'all',offset=Number(url.searchParams.get('offset')||0);
  if(!['all','unread','read'].includes(filter)||!Number.isSafeInteger(offset)||offset<0)fail(400,'Consulta inválida.');
  const where=filter==='unread'?' AND read_at IS NULL'+activeUnread:filter==='read'?' AND read_at IS NOT NULL':'';
  const rows=(await stmt(env,'SELECT id,category,title,body,detail,created_at,read_at FROM notification_inbox WHERE staff_id=?'+scope+where+' ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?',s.id,offset).all()).results;
  return result({rows:rows.slice(0,50).map(r=>({...r,detail:JSON.parse(r.detail)})),more:rows.length>50,unread:await count()});
 }
 if(path==='/api/notifications/read'&&method==='POST'){
  const b=await body(req);
  if(b.all===true)await stmt(env,'UPDATE notification_inbox SET read_at=? WHERE staff_id=? AND read_at IS NULL'+scope,now(),s.id).run();
  else{if(typeof b.id!=='string'||!stockNoticeId(b.id)&&!(/^(?:\d{4}-\d{2}-\d{2}(?::(?:nextPurchase|forecast|highTurn|lowTurn|noTurn|weeklyStock|periodicStock))?|staffRegistration:[a-f0-9-]{36})$/.test(b.id)))fail(400,'Notificação inválida.');await stmt(env,'UPDATE notification_inbox SET read_at=? WHERE staff_id=? AND id=? AND read_at IS NULL'+scope,now(),s.id,b.id).run();}
  return result({unread:await count()});
 }
 fail(405,'Método inválido.');
}
