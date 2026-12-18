import {readPlan} from './stock-intelligence.mjs';
import {readTurnoverHistory,analyzeTurnover} from './turnover.mjs';
import {balance} from './core.mjs';
export const categoryLabels={nextPurchase:'Próximas compras',forecast:'Previsão de falta',highTurn:'Alto giro',lowTurn:'Baixo giro',noTurn:'Produtos sem giro'};
export const categories=Object.keys(categoryLabels);
const key=p=>p.code||JSON.stringify([p.name,p.lab,p.strength,p.form,p.perBox,p.stripsPerPack,p.pillsPerStrip]);
const round=n=>Math.round(n*100)/100;
const label=p=>[p.name,p.strength,p.lab,p.form].filter(Boolean).join(' · ');
export function buildIntelligentAlerts(products,plan,rotation,date,reads=new Set()){
 const productsById=new Map(products.map(p=>[p.id,p])),plans=new Map(plan.map(p=>[p.key,p])),representatives=new Map();
 for(const p of products){const k=key(p),old=representatives.get(k);if(!old||p.id<old.id)representatives.set(k,p);}
 const out=[],seen=new Set();
 function add(type,p,g,{detail,short,period,provisional=false}){
  if(!p||!g)return;const unique=type+'|'+g.key;if(seen.has(unique))return;seen.add(unique);
  const id=p.id+':'+type+':'+period;
  out.push({id,productId:p.id,name:p.name,strength:p.strength||'',lab:p.lab,form:p.form||'',lot:'Todos os lotes',type,detail,short,stock:g.stock,mean:g.mean,remaining:g.remaining,buyDate:g.buyDate,suggested:g.suggested,provisional,read:reads.has(id)});
 }
 const purchaseDetail=g=>'Saldo válido: '+g.stock+' emb. equiv. | Consumo/dia: '+(g.mean??'histórico insuficiente')+' | Fonte: '+(g.demandSource==='counts'?'conferências físicas (estimado)':g.demandSource==='hybrid'?'vendas e conferências':'vendas / histórico disponível')+' | Esgotamento: '+(g.remaining===null?'indeterminado':g.remaining+' dias')+' | Comprar: '+g.suggested+' embalagens | Data recomendada: '+(g.buyDate||'a definir')+' | Entrega: '+g.lead+' dias'+(g.leadEstimated?' (estimativa)':'')+' | Pedidos em aberto: '+g.outstanding+(g.provisional?' | Estimativa provisória.':'')+'.';
 for(const g of plan){const p=representatives.get(g.key);
  if(g.status==='proxima'&&g.suggested>0)add('nextPurchase',p,g,{detail:purchaseDetail(g),short:'comprar '+g.suggested+' emb. em '+(g.buyDate||'data a definir')+(g.provisional?' (estimativa)':''),period:g.buyDate||date,provisional:g.provisional});
  if(g.demandReady!==false&&g.remaining!==null&&g.mean>0&&(g.remaining<=7||g.status==='urgente'))add('forecast',p,g,{detail:purchaseDetail(g),short:'falta em '+g.remaining+'d; comprar '+g.suggested+' emb.'+(g.provisional?' (estimativa)':''),period:date,provisional:g.provisional});
 }
 const ranked=plan.filter(g=>g.days>=7&&g.mean>0).sort((a,b)=>b.mean-a.mean),upper=ranked[Math.ceil(ranked.length*.2)-1]?.mean,lower=ranked[Math.floor(ranked.length*.8)]?.mean;
 for(const r of rotation){const p=productsById.get(r.lots[0]?.id),g=p&&plans.get(key(p));if(!g||g.pendingData)continue;
  let type={'Alto giro':'highTurn','Baixo giro':'lowTurn','Sem vendas registradas':'noTurn','Sem giro observado':'noTurn'}[r.status],provisional=r.demandSource==='counts'||r.demandSource==='hybrid',mean=r.mean===null?null:round(r.mean/30),period=date.slice(0,7),basis=provisional?'Consumo estimado por conferências; '+Math.round(r.countDays||0)+' dias observados.':'Três meses completos; média mensal '+(r.mean??0).toFixed(2)+' emb.';
  if(!type&&r.status==='Histórico insuficiente'){
   if((g.zeroObserved||!g.demandSource&&g.days>=30)&&g.mean===0&&g.stock>0){type='noTurn';provisional=true;basis=g.zeroObserved?'Sem consumo observado nas conferências em 30 dias.':'Sem saída registrada em 30 dias.';mean=0;}
   else if(ranked.length>=5&&upper>lower&&g.days>=7&&g.mean>0){type=g.mean>=upper?'highTurn':g.mean<=lower?'lowTurn':null;provisional=true;mean=g.mean;basis=g.days+' dias observados; classificação provisória.';}
  }
  if(!type||type!=='highTurn'&&g.stock<=0)continue;
  const action=type==='highTurn'?'Acompanhar abastecimento.':type==='lowTurn'?'Evitar compra excessiva e avaliar giro.':'Conferir registros e avaliar giro antes de comprar.';
  add(type,p,g,{detail:basis+' Saldo válido: '+g.stock+' emb. equiv. | Média diária: '+(mean??'indeterminada')+' | '+action+(g.suggested>0?' Compra sugerida: '+g.suggested+' embalagens em '+(g.buyDate||'data a definir')+'.':'')+' Consumo estimado por saldos ou vendas registradas; não comprova demanda real.',short:(type==='noTurn'?'sem saída registrada':mean+' emb./dia')+'; saldo '+g.stock+' emb.'+(provisional?' (provisório)':''),period,provisional});
 }
 return out;
}
export async function intelligentAlerts(env,h,reads=new Set(),snapshot=null){
 const {products,plan,date}=snapshot||await readPlan(env,h);
 if(!products.length)return [];
 let history=[];for(let i=0;i<products.length;i+=250)history.push(...await readTurnoverHistory(env,h.stmt,products.slice(i,i+250).map(p=>p.id)));
 const rotation=analyzeTurnover(products.map(p=>({...p,packs:balance(p)/(p.stripsPerPack*p.pillsPerStrip)})),history,Date.now());
 return buildIntelligentAlerts(products,plan,rotation,date,reads);
}
export function intelligentMessages(rows){
 return categories.flatMap(type=>{const items=rows.filter(a=>a.type===type);if(!items.length)return [];
  const first=items.slice(0,2).map(a=>label(a).slice(0,100)+': '+a.short).join(' | '),more=items.length>2?' | +'+(items.length-2)+' produto(s) no aplicativo':'';
  return [{key:type,message:{title:'FarmaStock IA · '+categoryLabels[type],body:first+more,tag:'smart-'+type,category:type}}];
 });
}
