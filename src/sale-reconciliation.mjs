// An absolute physical count already includes prior sales. Never create another sale or debit here.
export function reconcileCountStatement(env,stmt,batchId,at){
 return stmt(env,`UPDATE pending_sales SET reconciled_at=?,reconciled_batch_id=?,reconciled_product_id=(SELECT m.matched_product_id FROM pending_sale_matches m WHERE m.id=pending_sales.id)
 WHERE reconciled_at IS NULL AND EXISTS(SELECT 1 FROM pending_sale_matches m WHERE m.id=pending_sales.id AND m.all_counted=1)`,at,batchId);
}
export async function pendingDemandAvailable(env,stmt){return !!await stmt(env,"SELECT name FROM sqlite_master WHERE type='view' AND name='pending_sale_matches'").first();}

import '../public/product-identity.js';
import {move,balance,conversionReady} from './core.mjs';
const I=globalThis.FarmaIdentity;
const blocked=p=>/\b(controlad[oa]s?|psicotropic[oa]s?|entorpecentes?|antimicrobian[oa]s?|antibiotic[oa]s?)\b/i.test([p.classification,p.name,p.form].join(' '));
// Accounting allocation only: not proof of the physical lot or transfer.
// Existing physical counts after the sale take precedence. No negative stock.
export function planSaleDebit(s,rows,date){
 const products=rows.map(r=>({...JSON.parse(r.data),_row:r})),matches=I.historical(s,products);
 if(!matches.length||matches.some(blocked)||s.unit==='strip'&&matches.some(p=>!p.fraction))return {matches,allocations:[]};
 const counted=p=>Date.parse(s.unit==='strip'?p.stripsCountedAt:p.shelfCountedAt)>Date.parse(s.created_at);
 if(matches.some(counted))return {matches,allocations:[],physical:true,allCounted:matches.every(counted)};
 const eligible=matches.filter(p=>p.expiry>=date&&conversionReady(p)).sort((a,b)=>a.expiry.localeCompare(b.expiry)||a.lot.localeCompare(b.lot)||a.id.localeCompare(b.id));
 const depotFresh=p=>Date.parse(p.depotBulkCountedAt)>Date.parse(s.created_at)||Date.parse(p.depotLooseCountedAt)>Date.parse(s.created_at);
 const available=p=>s.unit==='strip'?p.strips:p.shelf+(depotFresh(p)?0:p.loose+p.open+p.closed*p.perBox);
 if(eligible.reduce((n,p)=>n+available(p),0)<s.qty)return {matches,allocations:[]};
 let remain=s.qty;const allocations=[];
 // Prefer known selected lot, otherwise oldest expiry; do not invent a physical lot.
 if(s.source_product_id)eligible.sort((a,b)=>Number(b.id===s.source_product_id)-Number(a.id===s.source_product_id)||a.expiry.localeCompare(b.expiry));
 for(const p of eligible){const qty=Math.min(remain,available(p));if(!qty)continue;const {_row,...before}=p;
  let after=before;if(s.unit==='pack'&&qty>before.shelf)after=move(after,'replenish',qty-before.shelf,'pack','');
  after=move(after,'sell',qty,s.unit,'commercial');
  if(balance(before)-balance(after)!==qty*before.pillsPerStrip*(s.unit==='pack'?before.stripsPerPack:1))throw Error('Conversão incompatível');
  allocations.push({row:_row,after,qty});remain-=qty;if(!remain)break;
 }
 return {matches,allocations};
}
export async function reconcileAvailableSales(env,{stmt,now,today},limit=100){
 if(!await pendingDemandAvailable(env,stmt))return 0;
 const db=env.DB;let done=0;
 // Keyset scan: old unidentified records must not starve later identifiable sales.
 let cursor='',stamp='';
 for(let page=0;page<5;page++){
  const pending=(await stmt(env,"SELECT ps.* FROM pending_sales ps WHERE ps.reconciled_at IS NULL AND NOT EXISTS(SELECT 1 FROM operation_cancellations c WHERE c.batch_id=ps.batch_id) AND (ps.created_at>? OR (ps.created_at=? AND ps.id>?)) ORDER BY ps.created_at,ps.id LIMIT ?",stamp,stamp,cursor,limit).all()).results;
  if(!pending.length)break;
  let rows=(await stmt(env,'SELECT * FROM products').all()).results;
  for(const s of pending){
   stamp=s.created_at;cursor=s.id;
   const plan=planSaleDebit(s,rows,today()),m=plan.matches;
   if(!m.length)continue;
   const at=now(),id=m[0].id,canonicalCode=I.code(m[0].code);
   // Complete a physical reconciliation without any movement. Otherwise debit
   // only if the complete sold quantity can be allocated; each line is atomic.
   const q=[stmt(env,"INSERT INTO operational_reset_guard SELECT CASE WHEN EXISTS(SELECT 1 FROM pending_sales ps WHERE ps.id=? AND ps.reconciled_at IS NULL AND NOT EXISTS(SELECT 1 FROM operation_cancellations c WHERE c.batch_id=ps.batch_id)) THEN 1 ELSE 0 END",s.id)];
   if(plan.allCounted){
    for(const p of m)q.push(stmt(env,"INSERT INTO operational_reset_guard SELECT CASE WHEN EXISTS(SELECT 1 FROM products WHERE id=? AND revision=? AND data=?) THEN 1 ELSE 0 END",p.id,p._row.revision,p._row.data));
    q.push(stmt(env,"UPDATE pending_sales SET reconciled_at=?,reconciled_batch_id=?,reconciled_product_id=? WHERE id=?",at,'physical:'+s.id,id,s.id));
   }else if(plan.allocations.length){
    for(const p of m)q.push(stmt(env,"INSERT INTO operational_reset_guard SELECT CASE WHEN EXISTS(SELECT 1 FROM products WHERE id=? AND revision=? AND data=?) THEN 1 ELSE 0 END",p.id,p._row.revision,p._row.data));
    for(const x of plan.allocations)q.push(stmt(env,'INSERT INTO movements VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)','settle:'+s.id+':'+x.row.id,s.batch_id,x.row.id,s.actor_id,s.actor_name,'sale_settlement',s.unit,x.qty,'commercial','Baixa contábil automática por apresentação; lote alocado, não comprovado fisicamente',x.row.revision,x.row.data,JSON.stringify(x.after),at));
    q.push(stmt(env,"UPDATE pending_sales SET reconciled_at=?,reconciled_batch_id=?,reconciled_product_id=? WHERE id=?",at,'stock:'+s.id,plan.allocations[0].row.id,s.id));
   }else{
    // Record presentation identification for history and demand even without enough
    // balance. Keep the original text in the immutable sale batch.
    if(canonicalCode&&!s.code&&m.every(p=>I.code(p.code)===canonicalCode))q.push(stmt(env,"UPDATE pending_sales SET code=? WHERE id=? AND code=''",canonicalCode,s.id));
    else if(m.length===1&&!s.source_product_id)q.push(stmt(env,"UPDATE pending_sales SET source_product_id=? WHERE id=? AND source_product_id IS NULL",id,s.id));
    else continue;
   }
   q.push(stmt(env,'DELETE FROM operational_reset_guard'));
   try{await db.batch(q);if(plan.allCounted||plan.allocations.length){done++;const changed=new Map(plan.allocations.map(x=>[x.row.id,{...x.row,data:JSON.stringify(x.after),revision:x.row.revision+1}]));rows=rows.map(r=>changed.get(r.id)||r);}}
   catch{rows=(await stmt(env,'SELECT * FROM products').all()).results;} // conflict: retry next trigger, never replay debit
  }
  if(pending.length<limit)break;
 }
 return done;
}
