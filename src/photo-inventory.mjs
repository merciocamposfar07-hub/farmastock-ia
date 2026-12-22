import {move,balance,stockUnitProfile,validateLocations} from './core.mjs';
import '../public/product-identity.js';
const identity=globalThis.FarmaIdentity;
import {reconcileCountStatement} from './sale-reconciliation.mjs';
// Absolute physical counts, not supplier receipts. Existing movement triggers
// enforce revision checks and preserve audit history; one batch is atomic.
export async function photoInventory(req,env,s,h){
 const {allow,body,result,fail,stmt,one,text,now,product,classification,validGTIN,uid}=h;
 allow(s,'stock.read');allow(s,'stock.adjust');
 if(req.method==='GET'){
  const batchId=req.url?new URL(req.url).searchParams.get('batchId'):null;
  if(!batchId)return result({capturedAt:now()});
  if(!uid(batchId))fail(400,'Identificador de conferência inválido.');
  const batch=await one(env,'SELECT * FROM batches WHERE id=?',batchId);
  if(!batch||batch.actor_id!==s.id||JSON.parse(batch.payload).kind!=='photo-count')fail(404,'Conferência não localizada neste ambiente.');
  const rows=(await stmt(env,"SELECT p.data,p.revision FROM movements m JOIN products p ON p.id=m.product_id WHERE m.batch_id=? AND m.id NOT LIKE ? ORDER BY m.id",batchId,batchId+'-transfer-%').all()).results;
  return result({ok:true,products:rows.map(r=>({...JSON.parse(r.data),revision:r.revision}))});
 }
 if(req.method!=='POST')fail(405,'Método inválido.');
 const b=await body(req);
 if(!uid(b.batchId)||b.confirmed!==true||!['shelf','depot','both'].includes(b.location)||!Array.isArray(b.rows)||!b.rows.length||b.rows.length>20||typeof b.capturedAt!=='string')fail(400,'Conferência inválida; até 20 lotes por vez.');
 const source=b.source??'photo',scope=b.scope??'all';if(!['photo','video','manual'].includes(source)||!['all','loose','bulk'].includes(scope)||b.location==='shelf'&&scope!=='all'||b.location==='both'&&(source!=='manual'||scope!=='all'))fail(400,'Origem ou área inválida.');
 const joint=b.location==='both';
 const purpose=b.purpose;
 if(purpose!==undefined&&(!joint||!['correction','count','catalog'].includes(purpose)))fail(400,'Finalidade da conferência inválida.');

 const payload=JSON.stringify({kind:'photo-count',location:b.location,capturedAt:b.capturedAt,rows:b.rows,...(b.source?{source}:{}),...(b.scope?{scope}:{}),...(purpose?{purpose}:{})});
 const onlyLocations=joint&&b.rows.every(x=>x?.productId&&x.locations!==undefined&&!x.metadata&&!['quantity','strips','closed','open','loose','depotStrips','shelfOpenPacks','openBoxes'].some(k=>x[k]!=null));
 const responseHeaders=purpose==='catalog'?{'X-Farma-Catalog-Only':'1'}:onlyLocations?{'X-Farma-Location-Only':'1'}:{};
 const prior=await one(env,'SELECT * FROM batches WHERE id=?',b.batchId);
 if(prior){if(prior.actor_id!==s.id||prior.payload!==payload)fail(409,'Identificador já utilizado.');return result({ok:true,replayed:true},200,responseHeaders);}
 const t=Date.parse(b.capturedAt),date=now();
 if(!Number.isFinite(t)||t>Date.now()||Date.now()-t>30*60000)fail(409,'Contagem antiga; confira novamente antes de registrar.');
 const q=[stmt(env,'INSERT INTO batches VALUES(?,?,?,?)',b.batchId,s.id,payload,date)],ids=new Set(),keys=new Set();
 const count=(x,max=100000)=>{if(!Number.isSafeInteger(x)||x<0||x>max)fail(400,'Quantidade física inválida.');return x;};
 for(let i=0;i<b.rows.length;i++){
  const x=b.rows[i];if(!x||typeof x!=='object')fail(400,'Linha inválida.');
  if(joint&&!x.newProduct&&!x.metadata&&x.locations===undefined&&!['quantity','strips','closed','open','loose','depotStrips','shelfOpenPacks','openBoxes'].some(k=>x[k]!=null))fail(400,'Informe pelo menos uma quantidade ou alteração cadastral.');
  if(purpose==='catalog'&&(!x.productId||Object.keys(x).some(k=>!['productId','expectedRevision','metadata'].includes(k))||!x.metadata||typeof x.metadata!=='object'||Array.isArray(x.metadata)||!Object.keys(x.metadata).length||Object.keys(x.metadata).some(k=>!['active','classification'].includes(k))))fail(400,'A identificação automática aceita apenas princípio ativo e classificação.');
  let p,row;
  if(x.productId){
   if(!uid(x.productId)||ids.has(x.productId))fail(400,'Consolide o mesmo lote em uma única linha.');
   row=await one(env,'SELECT * FROM products WHERE id=?',x.productId);
   if(!row||row.revision!==x.expectedRevision||Date.parse(row.updated_at)>t)fail(409,'Saldo movimentado durante a contagem; reconte este grupo.');
   p=JSON.parse(row.data);
   if(purpose==='catalog'){
    const updated={...p},empty=v=>!String(v||'').trim()||/^(a conferir|não informado|não identificad[oa]|pendente|desconhecid[oa])$/i.test(String(v).trim());
    if(Object.hasOwn(x.metadata,'active')){if(!empty(p.active)||!text(x.metadata.active))fail(409,'Princípio ativo já informado ou inválido.');updated.active=text(x.metadata.active);}
    if(Object.hasOwn(x.metadata,'classification')){if(!(empty(p.classification)||/^(medicamento|comercial|farmácia popular|não classificad[oa]|medicamento \(categoria a confirmar\))$/i.test(String(p.classification||'').trim()))||!['Medicamento de referência','Genérico','Similar'].includes(x.metadata.classification))fail(409,'Classificação já informada ou inválida.');updated.classification=x.metadata.classification;}
    q.push(stmt(env,'INSERT INTO movements VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',b.batchId+'-'+i,b.batchId,p.id,s.id,s.name,'adjust','base',0,'','Complementação cadastral Anvisa/CMED — sem alteração física',row.revision,row.data,JSON.stringify(updated),date));
    continue;
   }
  }else{
   allow(s,'stock.receive');
   const n=x.newProduct;if(!n||!text(n.name)||n.code&&!validGTIN(n.code))fail(400,'Informe o nome do medicamento e confira os dados preenchidos.');
   const id=crypto.randomUUID(),optional=joint||!text(n.expiry)||['perBox','stripsPerPack','pillsPerStrip'].some(k=>n[k]==null||n[k]==='')||!n.salesUse;
   p=product({...n,physicalLocations:undefined,...(optional?{manualInventory:true,manualUncounted:['shelf','strips','closed','open','loose','depotStrips'],depotStrips:0}:{}),classification:joint?text(n.classification):text(n.classification)||'Medicamento (categoria a confirmar)',shelfCountedAt:undefined,stripsCountedAt:undefined,depotBulkCountedAt:undefined,depotLooseCountedAt:undefined,shelfConfirmedAt:undefined,shelfProfile:undefined,popular:'unknown',closed:0,open:0,openBoxes:[],loose:0,shelf:0,strips:0,min:0,target:0},id);
   try{p.popular=await classification(env,p.code,p.popular);}catch{p.popular='unknown';}
   const z=JSON.stringify(p);
   // The conditional insertion plus movement_revision trigger prevents a concurrent duplicate.
   q.push(stmt(env,"INSERT INTO products(id,data,revision,code,lot,updated_at) SELECT ?,?,0,?,?,? WHERE NOT EXISTS(SELECT 1 FROM products WHERE upper(lot)=upper(?) AND json_extract(data,'$.expiry')=? AND ((?<>'' AND code=?) OR (upper(json_extract(data,'$.name'))=upper(?) AND upper(json_extract(data,'$.lab'))=upper(?) AND upper(coalesce(json_extract(data,'$.strength'),''))=upper(?) AND upper(coalesce(json_extract(data,'$.form'),''))=upper(?))))",p.id,z,p.code,p.lot,date,p.lot,p.expiry,p.code,p.code,p.name,p.lab,p.strength,p.form));
   row={id:p.id,data:z,revision:0};
  }
  ids.add(p.id);
  const key=(p.code||[p.name,p.lab,p.strength,p.form].join('|')).toUpperCase()+'|'+p.lot.toUpperCase()+'|'+p.expiry;
  if(keys.has(key))fail(409,'Lote repetido; some as quantidades antes de confirmar.');keys.add(key);
  // A deferred sale may not change the product revision. Reject a relevant
  // sale recorded after the start of the count, inside the same transaction.
  const locationOnly=x.productId&&x.locations!==undefined&&!x.metadata&&!['quantity','strips','closed','open','loose','depotStrips','shelfOpenPacks','openBoxes'].some(k=>x[k]!=null);
  if(!locationOnly)q.push(stmt(env,"INSERT INTO operational_reset_guard SELECT CASE WHEN EXISTS(SELECT 1 FROM pending_sales ps WHERE ps.created_at>=? AND ((?<>'' AND ps.code=?) OR upper(ps.name)=upper(?)) AND NOT EXISTS(SELECT 1 FROM operation_cancellations c WHERE c.batch_id=ps.batch_id)) THEN 0 ELSE 1 END",b.capturedAt,p.code,p.code,p.name));
  if(locationOnly){
   if(!joint||source!=='manual')fail(400,'Edite a localização na conferência manual.');
   let rows;try{rows=validateLocations(p,x.locations);}catch(err){fail(400,err.message);}
   const next={...p};if(rows.length)next.physicalLocations={revision:row.revision+1,rows};else delete next.physicalLocations;
   q.push(stmt(env,'INSERT INTO movements VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',b.batchId+'-'+i,b.batchId,p.id,s.id,s.name,'adjust','physical',0,'','Localização física atualizada — sem movimentação de estoque',row.revision,row.data,JSON.stringify(next),date));
   continue;
  }
  let after={...p};
  if(joint&&x.metadata!==undefined){
   if(!x.productId||!x.metadata||typeof x.metadata!=='object'||Array.isArray(x.metadata)||Object.keys(x.metadata).some(k=>!['name','active','strength','lab','form','code','lot','expiry','manufacture','classification','salesUse','perBox','stripsPerPack','pillsPerStrip','fraction'].includes(k)))fail(400,'Dados cadastrais inválidos.');
   if(x.metadata.code&&!validGTIN(x.metadata.code))fail(400,'EAN inválido; deixe em branco se desconhecido.');
   after=product({...after,...x.metadata,manualInventory:true},p.id);
   if(after.code!==p.code){try{after.popular=await classification(env,after.code,'unknown');}catch{after.popular='unknown';}}
  }else if(x.metadata!==undefined){if(!x.productId||!x.metadata||typeof x.metadata!=='object'||Object.keys(x.metadata).some(k=>!['active','expiry','classification','salesUse'].includes(k)) )fail(400,'Confirme os dados editados.');after=product({...after,...(!text(x.metadata.expiry)?{manualInventory:true}:{}),...(Object.hasOwn(x.metadata,'active')?{active:text(x.metadata.active)}:{}),expiry:text(x.metadata.expiry),classification:text(x.metadata.classification)||'Medicamento (categoria a confirmar)',salesUse:x.metadata.salesUse},p.id);}
  if(x.transferSource!==undefined&&b.location!=='shelf')fail(400,'Transferência para exposição requer localização comercial.');
  if(x.transferFromDepot!==undefined&&(x.transferFromDepot!==true||b.location!=='shelf'||!x.productId))fail(400,'Transferência requer um produto já cadastrado na prateleira comercial.');
  if(b.location==='shelf'||joint){
   const target=joint&&x.quantity==null?p.shelf:count(x.quantity);
   if(x.transferFromDepot===true){const delta=target-p.shelf;if(delta<0)fail(400,'Para redução de saldo use conferência física ou registre a saída; transferência não é venda.');if(delta>p.closed*p.perBox+p.open+p.loose)fail(400,'O depósito não possui saldo suficiente para essa transferência. Confira o saldo ou registre apenas os produtos ainda não inventariados.');if(delta){const beforeBalance=balance(after);after=move(after,'replenish',delta,'pack','');if(balance(after)!==beforeBalance)fail(409,'Transferência não preservou o estoque geral.');}}
   if(x.transferSource!==undefined){
    if(x.transferFromDepot||p.lot||!x.transferSource||!uid(x.transferSource.id)||ids.has(x.transferSource.id))fail(400,'Selecione um registro de origem distinto para a transferência sem lote identificado.');
    const srcRow=await one(env,'SELECT * FROM products WHERE id=?',x.transferSource.id);
    if(!srcRow||srcRow.revision!==x.transferSource.revision||Date.parse(srcRow.updated_at)>t)fail(409,'Saldo do depósito alterado; reconte antes de transferir.');
    const src=JSON.parse(srcRow.data),delta=target-p.shelf;
    if(identity.name(src.name)!==identity.name(p.name)||identity.key(src)!==identity.key(p)||src.expiry!==after.expiry||src.stripsPerPack!==p.stripsPerPack||src.pillsPerStrip!==p.pillsPerStrip||delta<0||delta>src.closed*src.perBox+src.open+src.loose)fail(400,'Confira a apresentação, validade e quantidade disponível no depósito. Não é necessário informar o lote físico.');
    ids.add(src.id);
    if(delta){
     const shifted=move(src,'replenish',delta,'pack','');shifted.shelf=src.shelf;
     const reduced=product(shifted,src.id),qty=delta*src.stripsPerPack*src.pillsPerStrip;
     if(balance(src)-balance(reduced)!==qty)fail(409,'Transferência inconsistente.');
     q.push(stmt(env,'INSERT INTO movements VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',b.batchId+'-transfer-'+i,b.batchId,src.id,s.id,s.name,'adjust','base',qty,'','Transferência interna para exposição — registro sem lote físico identificado; destino '+p.id,srcRow.revision,srcRow.data,JSON.stringify(reduced),date));
    }
   }
   if(!joint||x.quantity!=null){
   after.shelf=target;
   after.shelfConfirmedAt=date; // Explicitly confirmed, including zero; depot counts never set this field.
   after.shelfCountedAt=b.capturedAt;
   if(after.shelf>0||x.capacity!=null){
    const cap=x.capacity==null?after.shelf:count(x.capacity,10000);
    if(cap<after.shelf||cap<1)fail(400,'Capacidade não pode ser menor que o saldo confirmado.');
    // Keep a prior confirmed layout when only recounting a lower balance.
    if(x.capacity!=null||!p.shelfProfile||after.shelf>p.shelfProfile.capacity)after.shelfProfile={capacity:cap,source:x.capacity!=null?'visible-space':'observed-count',observedAt:date};
   }
   }
   if(x.strips!=null){after.strips=count(x.strips);if(after.strips!==p.strips)delete after.shelfOpenPacks;if(after.strips&&!p.fraction&&!joint&&!after.manualInventory)fail(400,'Confirme apresentação fracionável para contar cartelas.');after.stripsCountedAt=b.capturedAt;}
  }
  if(b.location==='depot'||joint){
   if(scope!=='loose'){if(!joint||x.closed!=null){after.closed=count(x.closed);after.closedCountedAt=b.capturedAt;}if(!joint||x.open!=null){after.open=count(x.open);if(after.open!==p.open)after.openBoxes=after.open?null:[];}if(!joint||x.closed!=null&&x.open!=null)after.depotBulkCountedAt=b.capturedAt;}
   if(scope!=='bulk'&&(!joint||x.loose!=null)){after.loose=count(x.loose);after.depotLooseCountedAt=b.capturedAt;}
  }
  if(joint&&x.openBoxes!=null){if(!Array.isArray(x.openBoxes)||x.openBoxes.some(n=>!Number.isSafeInteger(n)||n<=0)||x.openBoxes.reduce((a,b)=>a+b,0)!==after.open)fail(400,'Confira a distribuição das caixas abertas.');after.openBoxes=x.openBoxes;}if(joint&&x.shelfOpenPacks!=null)after.shelfOpenPacks=count(x.shelfOpenPacks);
  if(joint&&x.depotStrips!=null)after.depotStrips=count(x.depotStrips);
  if(after.manualUncounted){const confirmed=new Set();if(b.location==='shelf'||joint){if(x.quantity!=null)confirmed.add('shelf');if(x.strips!=null)confirmed.add('strips');}if(b.location==='depot'||joint){for(const k of ['closed','open','loose','depotStrips'])if(x[k]!=null)confirmed.add(k);}if(source==='manual'&&!stockUnitProfile(after).cartelas&&!stockUnitProfile(after).conflict){
   if((after.strips||0)===0)confirmed.add('strips');
   if((after.depotStrips||0)===0)confirmed.add('depotStrips');
  }
  after.manualUncounted=after.manualUncounted.filter(k=>!confirmed.has(k));}
  if(x.locations!==undefined){
   if(!joint||source!=='manual')fail(400,'Edite a localização na conferência manual.');
   try{const rows=validateLocations(after,x.locations);after.physicalLocations=rows.length?{revision:row.revision+1,rows}:undefined;}catch(err){fail(400,err.message);}
  }
  after=product(after,p.id);
  const a=JSON.stringify(after);
  const beforeBase=balance(p),afterBase=balance(after);
  const comparable=beforeBase!==null&&afterBase!==null&&['perBox','stripsPerPack','pillsPerStrip'].every(k=>p[k]===after[k]);
  const auditQuantity=comparable?Math.abs(afterBase-beforeBase):0;
  q.push(stmt(env,'INSERT INTO movements VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',b.batchId+'-'+i,b.batchId,p.id,s.id,s.name,x.productId?'adjust':'create',comparable?'base':'physical',auditQuantity,'','Inventário físico por '+(joint?'prateleira comercial e estoque':b.location==='shelf'?'prateleira':'depósito')+' — '+(source==='video'?'vídeo':source==='manual'?'manual':'fotografia')+' — contagem confirmada'+(x.transferFromDepot||x.transferSource?' — transferência interna do depósito para exposição':'')+(joint?(purpose==='count'?' — conferência periódica':' — correção de cadastro e saldo'):'')+(x.metadata?' — dados cadastrais conferidos':'')+(x.locations!==undefined?' — localização física atualizada':'')+(!comparable?' — conversão a conferir; quantidades físicas no registro':''),row.revision,row.data,a,date));
 }
 const reconcileIndex=(b.location==='shelf'||joint&&b.rows.some(x=>x.quantity!=null||x.strips!=null))?q.length:-1;if(reconcileIndex>=0)q.push(reconcileCountStatement(env,stmt,b.batchId,date));
 q.push(stmt(env,'DELETE FROM operational_reset_guard'));
 let results;try{results=await env.DB.batch(q)}catch(err){const previous=await one(env,'SELECT * FROM batches WHERE id=?',b.batchId);if(previous?.actor_id===s.id&&previous.payload===payload)return result({ok:true,replayed:true},200,responseHeaders);fail(409,'O estoque ou uma venda mudou durante a contagem, ou o lote já existe. Nenhum item deste grupo foi alterado; atualize e reconte.');}
 if((b.location==='depot'||joint)&&scope!=='loose'&&b.rows.some(x=>x.closed!=null))h.onClosedCount?.();
 return result({ok:true,count:b.rows.length,reconciled:reconcileIndex<0?0:Number(results?.[reconcileIndex]?.meta?.changes||0)},201,responseHeaders);
}
