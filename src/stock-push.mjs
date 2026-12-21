import '../public/product-identity.js';
import {stockPackSnapshot,physicalStock} from './core.mjs';
import {stockWarnings} from './stock-warnings.mjs';
import {sendPush} from './push.mjs';
import {isPurchasePush,purchasePushTTL} from './purchase-push-policy.mjs';

export const stockPushCategories={
 critical:{title:'Estoque crítico',minutes:120,priority:0},
 urgentPurchase:{title:'Recompra urgente',minutes:120,priority:1},
 expired:{title:'Produto vencido',minutes:120,priority:2},
 replenish:{title:'Reposição de prateleira',minutes:240,priority:3},
 forecast:{title:'Previsão de falta',minutes:120,priority:4},
 nextPurchase:{title:'Próximas compras',minutes:1440,priority:5},
 expiry:{title:'Próximo do vencimento',minutes:1440,priority:6},
 highTurn:{title:'Alto giro',minutes:1440,priority:7},
 lowTurn:{title:'Baixo giro',minutes:1440,priority:8},
 noTurn:{title:'Sem giro observado',minutes:1440,priority:9},
 promotion:{title:'Sugestão de promoção',minutes:1440,priority:10},
 incomplete:{title:'Dados de estoque incompletos',minutes:1440,priority:11}
};
export const stockNoticeId=id=>typeof id==='string'&&/^stock:[a-f0-9]{64}:[a-f0-9-]{36}$/.test(id);
const safe=(x,n=300)=>String(x??'').trim().slice(0,n);
const fmt=n=>Number.isFinite(n)?String(Math.round(n*100)/100).replace('.',','):'não informado';
const cartons=n=>n+' '+(n===1?'caixa fechada':'caixas fechadas');
const groupKey=p=>p.code||JSON.stringify([p.name,p.lab,p.strength,p.form,p.perBox,p.stripsPerPack,p.pillsPerStrip]);
const label=p=>[p.name,p.strength,p.form,p.lab].filter(Boolean).map(x=>safe(x,120)).join(' · ').slice(0,260);
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),n=>n.toString(16).padStart(2,'0')).join('');

// The same purchase plan, physical counts and turnover engine used by the
// application supply the Push facts. Unknown quantities never mean zero.
export function buildStockPushAlerts({products,plan,forecast=[],smart=[],promos=[],review=null,date,thresholds=[180,120,90,60,30,15,7]}){
 const byId=new Map(products.map(p=>[p.id,p])),representatives=new Map(),result=new Map(),needsPurchase=new Set();
 for(const p of products){const k=groupKey(p),old=representatives.get(k);if(!old||p.id<old.id)representatives.set(k,p);}
 const families=globalThis.FarmaIdentity.familyStock(products,stockPackSnapshot,date),familyById=new Map(families.flatMap(g=>g.ids.map(id=>[id,g])));
 // Closed wholesale cartons are a separate replenishment signal. Combine
 // lots in the same purchase variant; never count unconfirmed blanks as zero.
 const boxGroups=new Map(),planByKey=new Map(plan.map(g=>[g.key,g]));
 for(const p of products){
  const k=groupKey(p),b=boxGroups.get(k)||{closed:0,known:true,tracked:false,sizes:new Set()};
  const known=Number.isSafeInteger(p.closed)&&p.closed>=0&&!p.manualUncounted?.includes('closed');
  if(!p.expiry||p.expiry>=date){if(!known)b.known=false;else b.closed+=p.closed;}
  if(known&&(p.closed>0||p.closedCountedAt||p.depotBulkCountedAt||p.perBox>1||p.manualInventory&&Array.isArray(p.manualUncounted)))b.tracked=true;
  if(Number.isSafeInteger(p.perBox)&&p.perBox>0)b.sizes.add(p.perBox);
  boxGroups.set(k,b);
 }
 // Purchase amounts are whole supplier cartons. The demand engine's
 // suggested value remains in saleable packs; never relabel it as cartons.
 const boxSummary=box=>box?.tracked&&box.known?'Depósito: '+cartons(box.closed)+'.':'Caixas fechadas no depósito: quantidade não confirmada.';
 const purchaseAction=(g,box,boxLow=false)=>{
  const minimum=boxLow?2-box.closed:0,size=box?.sizes.size===1?[...box.sizes][0]:null;
  const suggested=Number.isFinite(g?.suggested)&&g.suggested>0?g.suggested:0;
  const demand=size?Math.ceil(suggested/size):0,n=Math.max(minimum,demand);
  const pending=Number(g?.outstanding)>0;
  if(n>0){
   const action=(pending?'Reposição sugerida: ':'Comprar ')+cartons(n)+'.';
   const check=pending?' Conferir o pedido em aberto antes de comprar.':'';
   const uncertain=!size&&suggested>0?' Confirmar o tamanho da caixa para calcular eventual quantidade adicional.':'';
   return action+check+uncertain;
  }
  if(pending)return 'Conferir o pedido de caixas em aberto antes de comprar.';
  if(suggested>0&&!size)return 'Recomprar em caixas fechadas. Confirmar o tamanho da caixa para calcular quantas comprar.';
  return 'Avaliar recompra em caixas fechadas.';
 };
 const familyCartons=ids=>{
  const labs=new Map();let total=0,known=true;
  for(const id of ids){const p=byId.get(id);if(!p||p.expiry&&p.expiry<date)continue;
   const lab=globalThis.FarmaIdentity.lab(p.lab),l=labs.get(lab)||{name:p.lab||'Laboratório não informado',closed:0,known:true};
   if(!Number.isSafeInteger(p.closed)||p.closed<0||p.manualUncounted?.includes('closed')){known=l.known=false;}else{total+=p.closed;l.closed+=p.closed;}labs.set(lab,l);
  }
  return {summary:'Caixas fechadas de todos os laboratórios: '+(known?String(total):'saldo parcial')+'.',detail:[...labs.values()].map(l=>l.name+': '+(l.known?cartons(l.closed):'quantidade não confirmada')).join(' | ')+'.'};
 };
 const add=(category,p,key,body,detail,episode='active',title=null)=>{
  if(!p||!stockPushCategories[category])return;
  const k=JSON.stringify([category,key]),head=title||stockPushCategories[category].title;
  const f=familyById.get(p.id);
  if(f&&isPurchasePush(category)){const context=familyCartons(f.ids);body+=' '+context.summary;detail+=' '+context.summary+' '+context.detail;}
  else if(f&&['highTurn','lowTurn','noTurn','replenish'].includes(category)){
   const context='Saldo válido de todos os laboratórios: '+(f.partial?'parcial, ':'')+fmt(f.stock)+' emb.'+(f.critical?' Estoque consolidado crítico.':'');
   body+=' '+context;detail+=' '+context+' '+f.labs.map(l=>l.lab+': '+(l.partial?'parcial, ':'')+fmt(l.stock)+' emb.'+(l.critical?' (crítico)':'')).join(' | ')+'.';
  }
  result.set(k,{condition:k,episode,category,title:'FarmaStock IA · '+head,body:safe(label(p)+' — '+body,490),detail:safe(detail,900),product:{id:p.id||'',name:safe(p.name),strength:safe(p.strength),form:safe(p.form),lab:safe(p.lab),lot:safe(p.lot)},minutes:stockPushCategories[category].minutes,priority:stockPushCategories[category].priority});
 };
 for(const g of plan){
  const p=representatives.get(g.key);if(!p)continue;
  const group={...p,lot:'Todos os lotes'},box=boxGroups.get(g.key);
  const boxLow=box?.tracked&&box.known&&box.closed<=1;
  const stockKnown=!g.pendingData&&Number.isFinite(g.stock);
  if(!stockKnown&&!boxLow)continue;
  const critical=stockKnown&&g.stock<=(g.min||1),buy=stockKnown&&Number.isFinite(g.suggested)&&g.suggested>0;
  if(boxLow){
   needsPurchase.add(g.key);
   const body=boxSummary(box)+' '+purchaseAction(g,box,true);
   add(critical?'critical':'urgentPurchase',group,g.key,body,body+' Regra de recompra: até uma caixa fechada no depósito. Meta mínima sugerida: duas caixas fechadas.'+(g.provisional?' Estimativa de compra provisória.':''),'closed-'+box.closed,critical?'Estoque crítico · recompra urgente':null);
  }else if(critical||g.status==='urgente'&&buy){
   needsPurchase.add(g.key);
   const body=boxSummary(box)+' '+purchaseAction(g,box);
   add(critical?'critical':'urgentPurchase',group,g.key,body,body+' Recompra em caixas fechadas de fornecimento.'+(g.provisional?' Estimativa de compra provisória.':''),g.stock===0?'zero':'baixo',critical&&buy?'Estoque crítico · recompra urgente':null);
  }else if(g.status==='proxima'&&buy){
   needsPurchase.add(g.key);const body=boxSummary(box)+' '+purchaseAction(g,box)+' Data recomendada: '+(g.buyDate||'a definir')+'.';
   add('nextPurchase',group,g.key,body,body+(g.provisional?' Estimativa provisória.':''));
  }
 }
 for(const w of stockWarnings(products,date,forecast)){
  if(w.type==='replenish')add('replenish',w.p,w.p.id,w.detail,w.detail);
 }
 for(const p of products){
  if(!physicalStock(p))continue;
  const d=p.expiry?Math.round((Date.parse(p.expiry)-Date.parse(date))/864e5):NaN;
  const threshold=thresholds.filter(n=>d<=n).sort((a,b)=>a-b)[0];
  if(Number.isFinite(d)&&(d<0||threshold!==undefined)){
   const expiry=p.expiry.split('-').reverse().join('/'),body=(d<0?'Vencido há '+(-d)+' dia(s). Retirar de venda.':'Vence em '+d+' dia(s).')+' Lote: '+(p.lot||'não informado')+' · Validade: '+expiry+'.';
   add(d<0?'expired':'expiry',p,p.id,body,body+' Saldo físico: '+fmt(stockPackSnapshot(p).packs)+' embalagem(ns).',d<0?p.expiry:p.expiry+':'+threshold);
  }
  const missing=[];if(!p.expiry)missing.push('validade');if(stockPackSnapshot(p).packs===null)missing.push('quantidade física');
  if(missing.length)add('incomplete',p,p.id,'Falta informar '+missing.join(' e ')+'.','Falta informar '+missing.join(' e ')+'.',missing.join(','));
 }
 for(const a of smart){
  const p=byId.get(a.productId);if(!p)continue;const k=groupKey(p);
  // A single critical/urgent purchase notice already conveys the purchase action.
  if(a.type==='nextPurchase'||a.type==='forecast'&&needsPurchase.has(k))continue;
  if(!['forecast','highTurn','lowTurn','noTurn'].includes(a.type))continue;
  if(a.type==='forecast'){
   const g=planByKey.get(k)||a,box=boxGroups.get(k);
   const body=(Number.isFinite(g.remaining)?'Previsão de falta em '+g.remaining+' dia(s). ':'Previsão de falta. ')+boxSummary(box)+' '+purchaseAction(g,box);
   add(a.type,{...p,lot:'Todos os lotes'},k,body,body+(a.provisional?' Estimativa pelas contagens/vendas.':''));
  }else add(a.type,{...p,lot:'Todos os lotes'},k,a.short+(a.provisional?' · Estimativa pelas contagens/vendas.':''),a.detail);
 }
 // Match the estimated rotation actually displayed by the purchase screen,
 // after the same minimum history and non-missing-data checks.
 for(const g of plan){
  if(g.pendingData||!g.demandReady||g.days<7||!Number.isFinite(g.mean))continue;
  const category=g.rotation==='Alto giro estimado'?'highTurn':g.rotation==='Baixo giro estimado'?'lowTurn':null,p=representatives.get(g.key);
  if(!category||!p||category==='lowTurn'&&g.stock<=0||['highTurn','lowTurn','noTurn'].some(c=>result.has(JSON.stringify([c,g.key]))))continue;
  const body='Giro estimado: '+fmt(g.mean)+' emb./dia · Saldo: '+fmt(g.stock)+' emb. '+(category==='highTurn'?'Acompanhar abastecimento.':'Evitar compras excessivas.');
  add(category,{...p,lot:'Todos os lotes'},g.key,body,body+' Base: '+g.days+' dias de registros; estimativa, não comprovação de vendas.');
 }
 const promotionGroups=new Map();
 for(const a of promos){const p=byId.get(a.productId);if(!p||/^Validade em /i.test(a.detail)&&result.has(JSON.stringify(['expiry',p.id])))continue;const list=promotionGroups.get(p.id)||[];list.push(a.detail);promotionGroups.set(p.id,list);}
 for(const [id,details] of promotionGroups){const p=byId.get(id);add('promotion',p,id,details[0],details.join(' | '));}
 // Preserve the distinct quinzenal administrative review; not a fabricated product.
 if(review?.date===date&&review.analysis)add('promotion',{id:'',name:'Admin IA'},'admin-review:'+date,'Revisão de oportunidades de promoção.',review.analysis);
 return [...result.values()].sort((a,b)=>a.priority-b.priority||a.condition.localeCompare(b.condition));
}
const parse=r=>{try{return JSON.parse(r.detail)}catch{return {}}};
const detailFor=(a,key)=>({managedStock:true,active:true,conditionKey:key,episode:a.episode,minutes:a.minutes,priority:a.priority,total:1,items:[{...a.product,detail:a.detail}]});
const activeWhere="id LIKE 'stock:%' AND CASE WHEN json_valid(detail) THEN json_extract(detail,'$.active')=1 ELSE 0 END";
async function batches(db,statements){for(let i=0;i<statements.length;i+=35)await db.batch(statements.slice(i,i+35));}

// Each condition has one active inbox episode, kept across days. Reading it
// survives recalculation. Resolution closes it; recurrence/new severity creates
// a new episode. The partial unique index protects simultaneous cron executions.
export async function syncStockPushInbox(db,staffId,alerts,stamp,{preserve=new Set()}={}){
 const old=(await db.prepare('SELECT id,category,title,body,detail,read_at FROM notification_inbox WHERE staff_id=? AND '+activeWhere).bind(staffId).all()).results;
 const keys=new Map(old.map(r=>[parse(r).conditionKey,r])),seen=new Set(),changes=[];
 for(const a of alerts){
  const key=await hash(a.condition),previous=keys.get(key),d=detailFor(a,key);seen.add(key);
  if(previous&&parse(previous).episode===a.episode){
   const json=JSON.stringify(d);
   if(previous.body!==a.body||previous.title!==a.title||previous.detail!==json)changes.push(db.prepare('UPDATE notification_inbox SET title=?,body=?,detail=? WHERE staff_id=? AND id=? AND '+activeWhere).bind(a.title,a.body,json,staffId,previous.id));
  }else{
   if(previous)changes.push(db.prepare("UPDATE notification_inbox SET detail=json_set(detail,'$.active',json('false'),'$.resolvedAt',?) WHERE staff_id=? AND id=? AND "+activeWhere).bind(stamp,staffId,previous.id));
   changes.push(db.prepare('INSERT OR IGNORE INTO notification_inbox(staff_id,id,category,title,body,detail,created_at,read_at) VALUES(?,?,?,?,?,?,?,NULL)').bind(staffId,'stock:'+key+':'+crypto.randomUUID(),a.category,a.title,a.body,JSON.stringify(d),stamp));
  }
 }
 for(const r of old)if(!seen.has(parse(r).conditionKey)&&!preserve.has(r.category))changes.push(db.prepare("UPDATE notification_inbox SET detail=json_set(detail,'$.active',json('false'),'$.resolvedAt',?) WHERE staff_id=? AND id=? AND "+activeWhere).bind(stamp,staffId,r.id));
 await batches(db,changes);
}
export async function deliverStockPush(env,db,identity,authorized,stamp,send=sendPush,{skip=new Set()}={}){
 if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_JWK||!env.VAPID_SUBJECT||!authorized.size)return 0;
 const iso=new Date(stamp).toISOString();
 // Old successful attempts are retained for seven days, longer than any
 // reminder interval. New, unsent notices have priority over reminders.
 const sql=`SELECT s.endpoint,s.staff_id,s.p256dh,s.auth,n.id,n.category,n.title,n.body,n.detail,n.created_at,
 (SELECT MAX(d.attempted_at) FROM push_deliveries d WHERE d.endpoint=s.endpoint AND d.alert_key>=n.id||':' AND d.alert_key<n.id||';') AS last_at
 FROM push_subscriptions s JOIN notification_inbox n ON n.staff_id=s.staff_id
 WHERE s.staff_id IN (SELECT value FROM json_each(?)) AND n.read_at IS NULL AND n.id LIKE 'stock:%'
 AND CASE WHEN json_valid(n.detail) THEN json_extract(n.detail,'$.active')=1 ELSE 0 END
 ORDER BY (last_at IS NOT NULL),json_extract(n.detail,'$.priority'),COALESCE(last_at,n.created_at),n.id,s.endpoint`;
 const pending=(await db.prepare(sql).bind(JSON.stringify([...authorized])).all()).results;
 let sends=0,processed=0;const dead=new Set();
 // Bound external requests; the next fifteen-minute cycle drains remaining
 // new alerts. No daily deduplication suppresses a due unread reminder.
 for(const row of pending){
  if(processed>=8)break;if(dead.has(row.endpoint)||skip.has(row.category)||!stockNoticeId(row.id)||isPurchasePush(row.category)&&purchasePushTTL(stamp)===0)continue;
  const policy=stockPushCategories[row.category];if(!policy)continue;
  const last=row.last_at?Date.parse(row.last_at):null;if(last!==null&&stamp-last<policy.minutes*60000)continue;
  processed++;
  const key=row.id+':'+Math.floor(stamp/(policy.minutes*60000));
  const claim=await db.prepare("INSERT OR IGNORE INTO push_deliveries(endpoint,alert_key,attempted_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM notification_inbox n JOIN push_subscriptions s ON s.staff_id=n.staff_id WHERE n.staff_id=? AND n.id=? AND n.read_at IS NULL AND s.endpoint=? AND CASE WHEN json_valid(n.detail) THEN json_extract(n.detail,'$.active')=1 ELSE 0 END) AND NOT EXISTS(SELECT 1 FROM push_deliveries d WHERE d.endpoint=? AND d.alert_key>=? AND d.alert_key<? AND d.attempted_at>?)").bind(row.endpoint,key,iso,row.staff_id,row.id,row.endpoint,row.endpoint,row.id+':',row.id+';',new Date(stamp-policy.minutes*60000).toISOString()).run();
  if(!claim.meta.changes)continue;
  const release=()=>db.prepare('DELETE FROM push_deliveries WHERE endpoint=? AND alert_key=?').bind(row.endpoint,key).run();
  try{
   const owner=await identity.prepare('SELECT active,permissions FROM staff WHERE id=?').bind(row.staff_id).first();
   const current=await db.prepare('SELECT s.staff_id,s.p256dh,s.auth,n.category,n.title,n.body FROM push_subscriptions s JOIN notification_inbox n ON n.staff_id=s.staff_id WHERE s.endpoint=? AND s.staff_id=? AND n.id=? AND n.read_at IS NULL AND CASE WHEN json_valid(n.detail) THEN json_extract(n.detail,\'$.active\')=1 ELSE 0 END').bind(row.endpoint,row.staff_id,row.id).first();
   if(!owner?.active||!JSON.parse(owner.permissions).includes('stock.read')||!current){await release();continue;}
   const response=await send(row.endpoint,env,current,{title:current.title,body:current.body,tag:row.id,category:current.category,noticeId:row.id,reminder:!!row.last_at});
   if([404,410].includes(response.status)){dead.add(row.endpoint);await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND staff_id=?').bind(row.endpoint,row.staff_id).run();}
   else if(!response.ok)await release();else sends++;
  }catch{await release().catch(()=>{});}
 }
 await db.prepare('DELETE FROM push_deliveries WHERE attempted_at<?').bind(new Date(stamp-7*864e5).toISOString()).run();
 return sends;
}
