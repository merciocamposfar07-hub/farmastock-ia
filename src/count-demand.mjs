import {balance} from './core.mjs';
import {pendingDemandAvailable} from './sale-reconciliation.mjs';
const DAY=86400000;
export const demandKey=p=>p.code||JSON.stringify([p.name,p.lab,p.strength,p.form,p.perBox,p.stripsPerPack,p.pillsPerStrip]);
const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const excluded=s=>/\b(perd[ae]|perdas|avari\w*|vencid\w*|vencimento|devolu\w*|estorn\w*|cancel\w*|transfer\w*|remanej\w*|erro|duplic\w*|cadastr\w*|correcao|digitacao|saldo inicial|inventario inicial|correcao inicial|regularizacao|descarte|furto|roubo|quebra|extravio|doacao|sinistro)\b/.test(norm(s));
const units=p=>p.stripsPerPack*p.pillsPerStrip;
const valid=p=>Number.isFinite(balance(p))&&units(p)>0;
const month=t=>new Date(t-3*3600000).toISOString().slice(0,7);
const monthEnd=t=>{const d=new Date(t-3*3600000);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1,3);};
export function deriveCountDemand(rows,pending=[],now=Date.now()){
 const states=new Map(),out=new Map();
 for(const m of [...rows].sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.expected_revision-b.expected_revision||a.id.localeCompare(b.id))){
  const t=Date.parse(m.created_at);if(!Number.isFinite(t)||t>now)continue;
  const before=JSON.parse(m.before_data),after=JSON.parse(m.after_data),id=m.product_id,k=m.demand_key||demandKey(after),b=balance(before),a=balance(after);
  if(!valid(before)||!valid(after))continue;
  const state=states.get(id)||{anchor:null,positive:false,rupture:false,intervals:[],lastCount:null};
  states.set(id,state);
  if(m.type!=='adjust'){
   if(m.type==='create'){state.anchor=a>0?t:null;state.positive=a>0;state.rupture=false;}
   if(m.type==='receive'&&state.anchor===null&&b===0&&a>0){state.anchor=t;state.positive=true;state.rupture=false;}
   if(a===0)state.rupture=true;
   if(m.type==='metadata'&&units(before)!==units(after)){state.anchor=null;state.positive=false;}
   continue;
  }
  const delta=b-a,physical=['closed','open','loose','shelf','strips','depotStrips'].some(f=>before[f]!==after[f]);
  if(!physical&&(before.min!==after.min||before.target!==after.target))continue;
  // Only an intentional physical count can become estimated consumption.
  // Older joint manual edits were indistinguishable from inline corrections.
  const reason=norm(m.reason),legacyJoint=/inventario fisico por prateleira comercial e estoque/.test(reason)&&!reason.includes('conferencia periodica');
  const intentional=/\bconferencia\b|inventario fisico/.test(reason)&&!legacyJoint;
  if(!intentional||excluded(m.reason)||!after.expiry||['perBox','stripsPerPack','pillsPerStrip'].some(k=>before[k]!==after[k])||units(before)!==units(after)||after.expiry<new Date(t-3*3600000).toISOString().slice(0,10)){
   state.anchor=null;state.positive=false;state.rupture=false;continue;
  }
  const start=state.anchor;
  const overlap=start!==null&&pending.some(p=>p.key===k&&Date.parse(p.created_at)<=t&&(!p.reconciled_at||Date.parse(p.reconciled_at)>=start));
  if(start!==null&&t-start>=DAY&&delta>=0&&!overlap&&state.positive&&!state.rupture){
   state.intervals.push({start,end:t,units:delta,packs:delta/units(after),zeroEvidence:delta===0&&b>0&&a>0});
  }
  state.anchor=t;state.positive=a>0;state.rupture=false;state.lastCount=t;
 }
 for(const [id,s] of states)if(s.lastCount!==null)out.set(id,s);
 return out;
}
export function summarizeCounts(state,now=Date.now(),days=30){
 const start=now-days*DAY,months={},intervals=state?.intervals||[];let estimated=0,estimatedPacks=0,observed=0,zeroDays=0,lastUse=null;
 for(const i of intervals){const length=i.end-i.start;if(length<=0)continue;let cursor=i.start;while(cursor<i.end){const end=Math.min(i.end,monthEnd(cursor));const k=month(cursor);months[k]=(months[k]||0)+i.packs*(end-cursor)/length;cursor=end;}
  const overlap=Math.max(0,Math.min(i.end,now)-Math.max(i.start,start));if(overlap){estimated+=i.units*overlap/length;estimatedPacks+=i.packs*overlap/length;observed+=overlap/DAY;if(i.zeroEvidence)zeroDays+=overlap/DAY;}
  if(i.units>0)lastUse=new Date(i.end).toISOString();
 }
 const lastCount=state?.lastCount??null;
 return {estimated,estimatedPacks,days:Math.min(days,observed),zeroDays:Math.min(days,zeroDays),months,lastUse,lastCount:lastCount===null?null:new Date(lastCount).toISOString(),fresh:lastCount!==null&&now-lastCount<=14*DAY};
}
export async function readCountDemand(env,stmt,ids=null,now=Date.now()){
 const cutoff=new Date(now-400*DAY).toISOString(),filter=ids?' AND m.product_id IN (SELECT value FROM json_each(?))':'';
 const cancellations=await stmt(env,"SELECT name FROM sqlite_master WHERE type='table' AND name='operation_cancellations'").first();
 const active=cancellations?" AND NOT EXISTS(SELECT 1 FROM operation_cancellations c WHERE c.batch_id=m.batch_id)":"";
 const rows=(await stmt(env,"SELECT m.id,m.product_id,m.type,m.reason,m.before_data,m.after_data,m.created_at,m.expected_revision,p.data current_data FROM movements m JOIN products p ON p.id=m.product_id WHERE m.created_at>=?"+active+filter+" ORDER BY m.created_at,m.expected_revision,m.id",cutoff,...(ids?[JSON.stringify(ids)]:[])).all()).results;
 if(!rows.some(m=>m.type==='adjust'))return new Map();
 let pending=[];
 if(await pendingDemandAvailable(env,stmt)){
  const p=(await stmt(env,"SELECT m.created_at,s.reconciled_at,p.data FROM pending_sale_matches m JOIN pending_sales s ON s.id=m.id JOIN products p ON p.id=m.matched_product_id WHERE m.created_at>=? OR s.reconciled_at IS NULL OR s.reconciled_at>=?",cutoff,cutoff).all()).results;
  pending=p.map(x=>({...x,key:demandKey(JSON.parse(x.data))}));
 }
 return deriveCountDemand(rows.map(m=>({...m,demand_key:demandKey(JSON.parse(m.current_data))})),pending,now);
}
