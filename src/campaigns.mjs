import {financeReferences} from './finance.mjs';
import * as Core from './core.mjs';
const eligible=c=>/^(perfumaria\s*\/\s*cosmeticos|higiene pessoal|suplemento alimentar|outro nao medicamento)$/.test(String(c||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim());
const stamp=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
export async function campaignRoutes(req,env,s,h){
 const {allow,body,result,fail,stmt,one,text,now}=h,path=new URL(req.url).pathname;
 if(!path.startsWith('/api/campaigns'))return null;
 allow(s,'stock.receive');allow(s,'stock.read');
 if(path==='/api/campaigns'&&req.method==='GET'){
 const rows=(await stmt(env,"SELECT c.*,p.data AS product FROM promotion_campaigns c JOIN products p ON p.id=c.product_id ORDER BY c.updated_at DESC LIMIT 200").all()).results;
 const time=now();const ids=JSON.stringify(rows.map(c=>c.id));const sales=(await stmt(env,`SELECT c.id, COALESCE(SUM(CASE WHEN m.unit='pack' THEN m.quantity WHEN m.unit='strip' THEN m.quantity*1.0/NULLIF(json_extract(m.before_data,'$.stripsPerPack'),0) ELSE 0 END),0) AS packs FROM promotion_campaigns c JOIN promotion_campaign_audit a ON a.campaign_id=c.id AND a.action='approve' LEFT JOIN movements m ON m.product_id=c.product_id AND m.type='sell' AND m.channel='commercial' AND m.created_at>=MAX(c.starts_at,a.created_at) AND m.created_at<MIN(c.ends_at,CASE WHEN c.status='ended' THEN c.updated_at ELSE ? END) WHERE c.id IN (SELECT value FROM json_each(?)) GROUP BY c.id`,time,ids).all()).results;
 const counts=new Map(sales.map(x=>[x.id,x.packs]));return result(rows.map(({product,...c})=>({...c,productName:JSON.parse(product).name,commercialPacksInPeriod:counts.get(c.id)??null,phase:c.status==='ended'?'Encerrada':c.status==='draft'?'Rascunho':time<c.starts_at?'Programada':time>=c.ends_at?'Expirada':'Ativa'})));
 }
 if(path==='/api/campaigns/save'&&req.method==='POST'){
 const b=await body(req),old=b.id?await one(env,'SELECT * FROM promotion_campaigns WHERE id=?',text(b.id,80)):null;
 if(b.id&&!old)fail(404,'Campanha não encontrada.');
 if(old&&(old.status!=='draft'||old.revision!==b.revision))fail(409,'Somente rascunhos na revisão atual podem ser editados.');
 const title=text(b.title,120),id=old?.id||crypto.randomUUID(),pid=text(b.productId,80);
 const row=await one(env,'SELECT data FROM products WHERE id=?',pid);
 if(!row||!title||!stamp(b.startsAt)||!stamp(b.endsAt)||b.endsAt<=b.startsAt||b.endsAt<=now())fail(400,'Produto, título ou período inválido.');
 const p=JSON.parse(row.data),ref=(await financeReferences(env,[p])).get(p);
 if(!eligible(p.classification)||p.popular!=='no'||Core.balance(p)<=0)fail(400,'Somente produtos não medicamentos, fora do Farmácia Popular, com estoque confirmado.');
 if(!p.expiry||Date.parse(p.expiry+'T23:59:59-03:00')<Date.parse(b.endsAt))fail(400,'Período excede a validade do lote.');
 const cost=ref?.cost_cents,original=ref?.sale_cents,price=b.priceCents;
 if(!Number.isSafeInteger(cost)||cost<=0||!Number.isSafeInteger(original)||!Number.isSafeInteger(price)||price>=original||price<Math.ceil(cost/0.9))fail(400,'Preço/custo não confirmados ou margem bruta inferior a 10%.');
 const next={id,product_id:pid,title,starts_at:b.startsAt,ends_at:b.endsAt,price_cents:price,original_cents:original,cost_cents:cost,status:'draft',revision:(old?.revision||0)+1,actor_id:s.id,updated_at:now()};
 const args=[next.product_id,next.title,next.starts_at,next.ends_at,next.price_cents,next.original_cents,next.cost_cents,next.status,next.revision,next.actor_id,next.updated_at];
 if(old){const changed=await stmt(env,"UPDATE promotion_campaigns SET product_id=?,title=?,starts_at=?,ends_at=?,price_cents=?,original_cents=?,cost_cents=?,status=?,revision=?,actor_id=?,updated_at=? WHERE id=? AND revision=? AND status='draft'",...args,id,old.revision).run();if(!changed.meta.changes)fail(409,'Campanha alterada em outra sessão.');}
 else await stmt(env,'INSERT INTO promotion_campaigns(id,product_id,title,starts_at,ends_at,price_cents,original_cents,cost_cents,status,revision,actor_id,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',id,...args).run();
 await stmt(env,'INSERT INTO promotion_campaign_audit VALUES(?,?,?,?,?,?)',crypto.randomUUID(),id,s.id,old?'edit':'create',JSON.stringify(next),now()).run();
 return result(next);
 }
 if(path==='/api/campaigns/status'&&req.method==='POST'){
 const b=await body(req),old=await one(env,'SELECT * FROM promotion_campaigns WHERE id=?',text(b.id,80));if(!old||old.revision!==b.revision)fail(409,'Campanha inexistente ou alterada.');
 if(b.action==='approve'){
 allow(s,'staff.manage');if(old.status!=='draft'||old.ends_at<=now())fail(400,'Campanha fora do prazo ou não está em rascunho.');
 const row=await one(env,'SELECT data FROM products WHERE id=?',old.product_id);const p=row&&JSON.parse(row.data);const ref=p&&(await financeReferences(env,[p])).get(p);
 if(!p||!eligible(p.classification)||p.popular!=='no'||Core.balance(p)<=0||!p.expiry||Date.parse(p.expiry+'T23:59:59-03:00')<Date.parse(old.ends_at)||ref?.cost_cents!==old.cost_cents||ref?.sale_cents!==old.original_cents)fail(409,'Estoque, validade ou preço alterado. Revise o rascunho.');
 const overlap=await one(env,"SELECT id FROM promotion_campaigns WHERE product_id=? AND status='approved' AND starts_at<? AND ends_at>? AND id<>?",old.product_id,old.ends_at,old.starts_at,old.id);if(overlap)fail(409,'Já existe campanha aprovada no período.');
 }else if(b.action==='end'){allow(s,'staff.manage');if(old.status==='ended')fail(400,'Campanha já encerrada.');}else fail(400,'Ação inválida.');
 const status=b.action==='approve'?'approved':'ended',updated=now();
 const changed=await stmt(env,"UPDATE promotion_campaigns SET status=?,revision=revision+1,actor_id=?,updated_at=? WHERE id=? AND revision=?",status,s.id,updated,old.id,old.revision).run();if(!changed.meta.changes)fail(409,'Campanha alterada em outra sessão.');
 await stmt(env,'INSERT INTO promotion_campaign_audit VALUES(?,?,?,?,?,?)',crypto.randomUUID(),old.id,s.id,b.action,JSON.stringify({...old,status,revision:old.revision+1}),updated).run();return result({ok:true});
 }
 return null;
}
