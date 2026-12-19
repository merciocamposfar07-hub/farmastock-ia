/* One conservative presentation identity for sale, receipt, inventory and reconciliation. */
(function(root){
 const norm=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/,/g,'.').replace(/[^a-z0-9.%]+/g,' ').trim();
 const code=v=>String(v||'').trim().replace(/^0(?=\d{13}$)/,'');
 const doseRx=/\b(\d+(?:\.\d+)?)\s*(mcg|ug|mg|g|ui|ml|%)(?![a-z])/g;
 const doses=v=>[...new Set([...norm(v).matchAll(doseRx)].map(m=>String(Math.round(Number(m[1])*(m[2]==='g'?1000:['mcg','ug'].includes(m[2])?.001:1)*1e6)/1e6)+(['g','mg','mcg','ug'].includes(m[2])?'mg':m[2])))].sort().join('|');
 const countRx=/\b(\d+)\s*(?:comprimidos?|comp|capsulas?|caps|drageas?|saches?|unidades?|unid)\b|\b(?:com|c|x)\s+(\d+)(?=\s|$)/;
 const count=v=>{const m=norm(v).match(countRx);return m?Number(m[1]||m[2]):null};
 const lab=v=>norm(v).replace(/\b(?:laboratorios?|industria|farmaceutica|farmaceuticas|brasileiro|ltda|s a|sa)\b/g,'').replace(/\s+/g,' ').trim().replace(/^prati(?: donaduzzi)?(?: cia)?$/,'prati donaduzzi');
 const release=v=>/\b(?:xr|sr|er|retard|liberacao prolongada|liberacao modificada|liberacao controlada)\b/.test(norm(v));
 const form=v=>{const n=norm(v);return /\b(?:comprimidos?|comp)\b/.test(n)?'comp':/\b(?:capsulas?|caps)\b/.test(n)?'caps':/\b(?:gotas|solucao|suspensao|xarope|creme|pomada|gel|saches?)\b/.exec(n)?.[0]||'';};
 const name=v=>norm(v).replace(doseRx,' ').replace(/\b(?:cloridrato de|cloridrato|hcl|losartana potassica|losartana potassio)\b/g,m=>m.startsWith('losartana')?'losartana':'').replace(/\b\d+\s*(?:comprimidos?|comp|capsulas?|caps)\b|\b(?:com|c|x)\s+\d+(?=\s|$)/g,' ').replace(/\b(?:generico|gen|comprimidos?|comp|revestidos?|simples)\b/g,' ').replace(/\s+/g,' ').trim();
 const words=v=>new Set(norm(v).split(' ').filter(Boolean));
 const contains=(a,b)=>[...words(b)].every(w=>words(a).has(w));
 // Non-medicines preserve product variants, size, volume, color and model.
 const generalCategory=v=>/^(?:perfumaria|cosmeticos|higiene pessoal|suplemento alimentar|fralda|absorvente|produto para saude|outro nao medicamento|acessorio|produto infantil|puericultura|alimento|outro produto)(?:\b|$)/.test(norm(v));
 const generalProduct=p=>generalCategory(p.classification)&&!/\bmedicamento\b/.test(norm(p.classification).replace('nao medicamento',''));
 const generalSignature=(v,brand)=>{const bs=words(lab(brand));return [...new Set(norm(v).replace(/(\d+(?:\.\d+)?)\s+(ml|mg|mcg|g|kg|cm|mm|l)\b/g,'$1$2').split(' ').filter(t=>t&&!bs.has(t)&&!['embalagem','unidade','un','unid','marca','fabricante','produto'].includes(t)))].sort().join(' ');};
 const generalLabel=p=>[p.name,p.strength,p.form].filter(Boolean).join(' ');
 const generalMatch=(x,p)=>{if(!generalProduct(p)||x.unit==='strip'||!x.name||!lab(x.lab||x.brand)||lab(x.lab||x.brand)!==lab(p.lab))return false;
 const a=generalSignature([x.name,x.strength,x.presentation,x.variant].filter(Boolean).join(' '),p.lab),b=generalSignature(generalLabel(p),p.lab);return !!a&&a===b;};
 const pLabel=p=>[p.name,p.strength,p.form].join(' ');
 const packSize=p=>count(p.form)||count(p.name)||Number(p.stripsPerPack)*Number(p.pillsPerStrip);
 const key=p=>code(p.code)||JSON.stringify(generalProduct(p)?['general',generalSignature(generalLabel(p),p.lab),lab(p.lab),p.stripsPerPack,p.pillsPerStrip]:[name(p.name),lab(p.lab),doses(p.strength||p.name),form(pLabel(p)),release(pLabel(p)),packSize(p),p.stripsPerPack,p.pillsPerStrip]);
 const uniquePresentation=ps=>ps.length>0&&new Set(ps.map(key)).size===1&&new Set(ps.map(p=>[p.stripsPerPack,p.pillsPerStrip,packSize(p),release(pLabel(p)),doses(p.strength||p.name),lab(p.lab),generalProduct(p)?generalSignature(generalLabel(p),p.lab):''].join('|'))).size===1;
 function structured(x,ps,{date='',lotRequired=false,expiry='',allowExpired=false}={}){
  if(lotRequired&&!x.lot)return [];
  return ps.filter(p=>{
   if(!allowExpired&&date&&p.expiry<date||x.lot&&norm(p.lot)!==norm(x.lot)||expiry&&p.expiry!==expiry||x.unit==='strip'&&!p.fraction)return false;
   const xd=doses(x.strength||x.name),pd=doses(p.strength||p.name),xn=count(x.presentation||x.name),pn=packSize(p);
   if(xd&&pd&&xd!==pd||xn!==null&&xn!==pn)return false;
   if(x.ean&&code(p.code)===code(x.ean))return true;
   if(x.ean&&p.code)return false; // conflicting barcode is not a text match
   if(generalProduct(p))return generalMatch(x,p);
   if(!x.name||!xd||!pd||xd!==pd||!lab(x.lab)||lab(p.lab)!==lab(x.lab))return false;
   if(![p.name,p.active].some(v=>name(v)&&name(v)===name(x.name)))return false;
   if(release(pLabel(p))!==release([x.name,x.presentation].join(' ')))return false;
   const xf=form([x.presentation,x.name].join(' ')),pf=form(pLabel(p));if(xf&&pf&&xf!==pf)return false;
   return true;
  });
 }
 // Historical photo labels are plain text. Require medicine, dose and manufacturer;
 // missing pack size may only resolve when all compatible lots share one presentation.
 function historical(s,ps){
  const src=ps.find(p=>p.id===s.source_product_id);
  if(src){const matches=ps.filter(p=>key(p)===key(src)&&p.stripsPerPack===src.stripsPerPack&&p.pillsPerStrip===src.pillsPerStrip);return uniquePresentation(matches)?matches:[];}
  if(s.code){const matches=ps.filter(p=>code(p.code)===code(s.code));return uniquePresentation(matches)?matches:[];}
  const raw=s.name||'',d=doses(raw),n=count(raw),f=form(raw);
  if(!raw.trim())return [];
  const candidates=ps.filter(p=>{
   if(generalProduct(p)){const l=lab(p.lab);return s.unit!=='strip'&&!!l&&contains(lab(raw),l)&&!!generalSignature(raw,l)&&generalSignature(raw,l)===generalSignature(generalLabel(p),l);}
   if(!d)return false;
   if(d!==doses(p.strength||p.name)||!lab(p.lab)||n!==null&&n!==packSize(p)||f&&form(pLabel(p))&&f!==form(pLabel(p))||release(raw)!==release(pLabel(p)))return false;
   const l=lab(p.lab),r=lab(raw);if(!contains(r,l)&&!(l==='prati donaduzzi'&&contains(r,'prati')))return false;
   let rest=name(raw);for(const word of l.split(' '))rest=rest.replace(new RegExp('\\b'+word+'\\b','g'),' ');
   rest=rest.replace(/\b(?:laboratorios?|industria|farmaceutica|brasileiro|ltda|s a|sa)\b/g,' ').replace(/\s+/g,' ').trim();
   return [p.name,p.active].some(v=>name(v)&&name(v)===rest);
  });
  return uniquePresentation(candidates)?candidates:[];
 }
 // Explicit presentation facts guard metadata lookup across all products.
 // Unknown facts do not establish a match; known conflicting facts reject it.
 const formFact=v=>{const n=norm(v);return [
  ['comp',/\b(?:comprimidos?|comp|cpr)\b/],['caps',/\b(?:capsulas?|caps|cps)\b/],['spray',/\b(?:spray|aerossol|aerosol)\b/],['gotas',/\b(?:gotas|gotejador)\b/],
  ['suspensao',/\bsuspensao\b/],['xarope',/\bxarope\b/],['creme',/\bcreme\b/],['pomada',/\bpomada\b/],['gel',/\bgel\b/],['solucao',/\bsolucao\b/],['sache',/\bsaches?\b/],
  ['ampola',/\b(?:ampolas?|injetavel|injetaveis)\b/],['supositorio',/\bsupositorios?\b/],['adesivo',/\b(?:adesivos?|transdermico)\b/],['ovulo',/\bovulos?\b/]
 ].find(([,rx])=>rx.test(n))?.[0]||'';};
 const packFacts=v=>{const n=norm(v),out=new Map();for(const m of n.matchAll(/\b(\d+(?:\.\d+)?)\s*(ml|l|kg|g|doses?|jatos?|comprimidos?|comp|cpr|capsulas?|caps|cps|drageas?|saches?|ampolas?|frascos?|unidades?|unid)\b/g)){const u=m[2],type=['ml','l'].includes(u)?'volume':['kg','g'].includes(u)?'mass':/dose|jato/.test(u)?'doses':/comp|cpr/.test(u)?'comp':/caps|cps/.test(u)?'caps':/^ampola/.test(u)?'ampola':/^frasco/.test(u)?'frasco':/^sache/.test(u)?'sache':/^dragea/.test(u)?'dragea':'unid',amount=Number(m[1])*(['l','kg'].includes(u)?1000:1);if(!out.has(type))out.set(type,new Set());out.get(type).add(amount);}const c=count(v);const f=formFact(v);if(c!==null&&['comp','caps','sache','ampola'].includes(f)&&!out.has(f))out.set(f,new Set([c]));return out;};
 const routeFact=v=>{const n=norm(v);return /\b(?:oftalmic[ao]s?|ocular)\b/.test(n)?'ocular':/\b(?:nasal|intranasal)\b/.test(n)?'nasal':/\b(?:otolog[ic]+[ao]|auricular|otica)\b/.test(n)?'otica':/\b(?:injetavel|intravenosa|intramuscular|subcutanea)\b/.test(n)?'injetavel':/\b(?:vaginal)\b/.test(n)?'vaginal':/\b(?:topico|topica|dermatologico|dermatologica|cutaneo|cutanea)\b/.test(n)?'topica':/\b(?:inalatorio|inalatoria|inalacao|pulmonar)\b/.test(n)?'inalatoria':/\b(?:oral|bucal|sublingual)\b/.test(n)?'oral':''};
 function photoPresentationCompatible(r,p){
  const x=r.form||r.presentation||'',y=p.form||'',xf=formFact(x),yf=formFact(y),xr=routeFact(x),yr=routeFact(y);
  if(xf&&yf&&xf!==yf||xr&&yr&&xr!==yr)return false;
  const a=packFacts(x),b=packFacts(y);
  for(const [k,values] of a)if(b.has(k)&&![...values].some(v=>b.get(k).has(v)))return false;
  return true;
 }
 // Consolidation is an inventory view, never an authorization to substitute
 // medicines or to move units between their distinct laboratory/lot records.
 const commonGeneric=new Set(['hidroclorotiazida','furosemida','losartana','metformina','enalapril','glibenclamida','sinvastatina','atenolol','anlodipino','dapagliflozina','omeprazol','captopril','espironolactona','ibuprofeno','paracetamol','dipirona']);
 function family(p){
  if(generalProduct(p))return null;
  const label=pLabel(p),rawActive=String(p.active||'').trim(),active=rawActive?norm(rawActive):name(p.name),known=!!rawActive||commonGeneric.has(active)||/^generico\b/.test(norm(p.classification));
  if(!known||!active||/\b(?:a conferir|nao informado|desconhecido)\b/.test(active))return null;
  const strengthText=String(p.strength||'').trim(),strength=doses(strengthText||p.name),presentation=formFact(p.form||label),pack=count(p.form)||count(p.name)||(/\b(\d+)\s*(?:cpr|cps)\b/.exec(norm(label))?Number(/\b(\d+)\s*(?:cpr|cps)\b/.exec(norm(label))[1]):null);
  if(!strength||!presentation||/\b(?:associacao|combinacao)\b/.test(active)&&!rawActive)return null;
  // Oral solids: same exact active, dose, count, form and release. Preserve
  // exact wording for compound strengths, denominator and modified routes.
  if(['comp','caps'].includes(presentation)&&pack&&!strength.includes('|')&&!/[+;/]/.test(rawActive)&&!/\//.test(strengthText)){
   const k=JSON.stringify([active,strength,presentation,pack,release(label),routeFact(label)]);
   return {key:k,active,strength,presentation:pack+' '+(presentation==='comp'?'comprimidos':'cápsulas')+(release(label)?' (liberação modificada)':'')};
  }
  // Other pharmaceutical forms: require an explicit active, a printed dose,
  // and a printed package size. Exact normalized strength/form prevents
  // combining routes, volumes, concentrations or complex formulations.
  const printedForm=String(p.form||'').trim(),facts=packFacts(printedForm);
  if(!rawActive||!strengthText||!facts.size)return null;
  const exactStrength=strengthText.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/,/g,'.').replace(/\s+/g,'').trim();
  const exactForm=norm(printedForm).replace(/(\d+(?:\.\d+)?)\s+(ml|g|mg|mcg|l|kg)\b/g,'$1$2');
  const k=JSON.stringify([active,exactStrength,exactForm,release(label),routeFact(label)]);
  return {key:k,active,strength:strengthText,presentation:printedForm};
 }
 function familyStock(products,stockPackSnapshot,date){
  const groups=new Map();
  for(const p of products){const f=family(p);if(!f)continue;const g=groups.get(f.key)||{...f,stock:0,physical:0,shelf:0,depot:0,partial:false,labUnknown:false,min:0,labs:new Map(),ids:[]};const n=stockPackSnapshot(p),l=lab(p.lab);g.ids.push(p.id);if(!l)g.labUnknown=true;const v=g.labs.get(l)||{lab:p.lab||'Laboratório não informado',stock:0,partial:false,min:0};g.min=Math.max(g.min,p.min||1);v.min=Math.max(v.min,p.min||1);if(n.packs===null){g.partial=v.partial=true;}else{g.physical+=n.packs;g.shelf+=n.shelf??0;g.depot+=n.depot??0;if(!p.expiry){if(n.packs>0)g.partial=v.partial=true;}else if(p.expiry>=date){g.stock+=n.packs;v.stock+=n.packs;}}g.labs.set(l,v);groups.set(f.key,g);}
  return [...groups.values()].filter(g=>g.labs.size>1&&!g.labUnknown).map(g=>({...g,labs:[...g.labs.values()].map(l=>({...l,critical:!l.partial&&l.stock<=l.min})),critical:!g.partial&&g.stock<=g.min}));
 }
 root.FarmaIdentity={structured,historical,uniquePresentation,key,code,lab,name,generalCategory,generalProduct,photoPresentationCompatible,family,familyStock};
 if(typeof module!=='undefined')module.exports=root.FarmaIdentity;
})(globalThis);
