// Builds the scope of a permitted, incremental leaflet import. No external requests.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().trim().replace(/\s+/g,' ');
export function buildPlan(rows){
 const groups=new Map();
 for(const r of rows){
  if(!Array.isArray(r)||r[0]!=='C'||r[6]!=='Ativo')continue;
  const reg=String(r[4]??'').replace(/\D/g,'');
  if(!/^\d{13}$/.test(reg)||!r[1]||!r[3]||!r[7])continue;
  const key=reg.slice(0,9)+'|'+norm(r[3]);
  if(!groups.has(key))groups.set(key,{registration:reg.slice(0,9),holder:r[3],names:new Set(),presentations:new Map()});
  const g=groups.get(key);g.names.add(r[1]);g.presentations.set(reg+'|'+norm(r[7]),{registration:reg,description:r[7],active:r[2]});
 }
 return [...groups.values()].map(g=>({registration:g.registration,holder:g.holder,names:[...g.names].sort(),presentations:[...g.presentations.values()].sort((a,b)=>a.registration.localeCompare(b.registration)||a.description.localeCompare(b.description))})).sort((a,b)=>a.registration.localeCompare(b.registration)||a.holder.localeCompare(b.holder));
}
export function planFromCatalog(dir){
 const m=JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8'));
 if(!Array.isArray(m.name_shards)||m.name_shards.some(k=>!/^[a-z0-9]{3}$/.test(k)))throw Error('Manifesto de catálogo inválido.');
 const plan=buildPlan(m.name_shards.flatMap(k=>JSON.parse(readFileSync(join(dir,'name',k+'.json'),'utf8'))));
 return {source:m.sources,scope:'Apresentações CMED com situação ativa por correlação cadastral; não equivale à lista completa de bulas vigentes. Conferir cada documento na Anvisa.',products:plan.length,presentations:plan.reduce((n,p)=>n+p.presentations.length,0),plan};
}
if(process.argv[1]?.endsWith('leaflet-bulk-plan.mjs')){
 const out=process.argv[2]||'leaflet-import-plan.json',p=planFromCatalog('public/anvisa-catalog');
 const json=JSON.stringify(p);writeFileSync(out,json);
 console.log('Fila preliminar: '+p.products+' registros/titulares; '+p.presentations+' apresentações. SHA256='+createHash('sha256').update(json).digest('hex')+'. Não são PDFs importados.');
}
