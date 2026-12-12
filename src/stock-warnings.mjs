import {balance,conversionReady,shelfPolicy,latestShelfProfile,shelfConfirmed} from './core.mjs';
// Existing minimum and target are reused. Aggregate only identical presentations,
// exclude expired stock, and distinguish shelf replenishment from a true purchase need.
export function stockWarnings(products,date,forecast=[]){
 const groups=new Map(),out=[],pred=new Map(forecast.map(x=>[x.key,x]));
 for(const p of products){
  const key=p.code||JSON.stringify([p.name,p.lab,p.strength,p.form,p.perBox,p.stripsPerPack,p.pillsPerStrip]);
  const g=groups.get(key)||{key,p,min:0,target:0,shelf:0,valid:0,reserve:0,lots:[],unconfirmed:0,base:p.stripsPerPack*p.pillsPerStrip};
  g.min=Math.max(g.min,Number(p.min)||0);g.target=Math.max(g.target,Number(p.target)||0);g.profile=latestShelfProfile(g.profile,p);
  if(!p.expiry||!conversionReady(p)||p.manualUncounted?.length){g.pendingData=true;groups.set(key,g);continue;}
  if(p.expiry>=date){if(!shelfConfirmed(p))g.unconfirmed++;g.valid+=balance(p)/(p.stripsPerPack*p.pillsPerStrip);g.shelf+=p.shelf;const reserve=p.closed*p.perBox+p.open+p.loose;g.reserve+=reserve;if(reserve>0)g.lots.push({p,reserve});}
  groups.set(key,g);
 }
 for(const g of groups.values()){
  if(g.pendingData)continue;
  const min=g.min||1,target=Math.max(g.target||2,min+1);
  if(g.valid<=min)out.push({p:g.p,type:'purchase',detail:'Saldo válido total: '+Math.round(g.valid*100)/100+' embalagem(ns) equivalente(s). Conferir compra antes de faltar.',key:'total:'+g.valid+':'+min});
  if(g.unconfirmed)continue; // Do not infer an empty shelf from missing physical evidence.
  const policy=shelfPolicy(g,pred.get(g.key));let need=g.shelf<=policy.min?Math.max(0,policy.target-g.shelf):0;
  for(const {p,reserve} of g.lots.sort((a,b)=>a.p.expiry.localeCompare(b.p.expiry)||a.p.lot.localeCompare(b.p.lot))){
   if(!need)break;const qty=Math.min(need,reserve);out.push({p,type:'replenish',detail:'Prateleira: '+g.shelf+'. Repor '+qty+' embalagem(ns) deste lote. Meta sugerida: '+policy.target+'.',key:g.shelf+':'+reserve+':'+qty});need-=qty;
  }
 }
 return out;
}
