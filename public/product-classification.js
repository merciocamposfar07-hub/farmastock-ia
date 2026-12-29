(function(root){
 const norm=x=>String(x??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const categories=['Medicamento de referência','Genérico','Similar','Medicamento (categoria a confirmar)','Perfumaria / cosméticos','Higiene pessoal','Suplemento alimentar','Fralda geriátrica','Fralda infantil','Absorvente','Produto para saúde','Outro não medicamento'];
 const aliases={'medicamento referencia':categories[0],'referencia':categories[0],'etico':categories[0],'medicamento etico':categories[0],'original':categories[0],'medicamento generico':categories[1],'medicamento similar':categories[2],'perfumaria':categories[4],'cosmeticos':categories[4],'fraldas geriatricas':categories[7],'fraldas infantis':categories[8],'absorventes':categories[9]};
 function explicit(x){const q=norm(x);return categories.find(c=>norm(c)===q)||aliases[q]||''}
 function suggest(name){const n=norm(name);if(!n)return '';
 if(/\bfraldas?\b/.test(n)){if(/\b(geriatrica[s]?|adulto[s]?|adultas?)\b/.test(n))return categories[7];if(/\b(infantil|infantis|bebe[s]?|recem nascido)\b/.test(n))return categories[8];return ''}
 if(/\babsorventes?\b/.test(n)&&! /\b(curativo|compressa|gaze|cirurgico|papel|algodao)\b/.test(n))return categories[9];
 if(/\b(suplemento alimentar|suplemento nutricional)\b/.test(n))return categories[6];
 if(/\b(shampoo|xampu|condicionador|perfume|colonia|esmalte|batom|creme dental|sabonete|desodorante)\b/.test(n)&&! /\b(medicamento|medicinal|cetoconazol|ciclopirox|antifungico|antibiotico|tratamento)\b/.test(n))return /\b(creme dental|sabonete|desodorante)\b/.test(n)?categories[5]:categories[4];
 return ''}
 function fromCatalog(r){if(!r||!['C','R'].includes(r[0]))return '';return /gen[eé]rico/i.test(r[5])?categories[1]:/similar/i.test(r[5])?categories[2]:/refer[eê]ncia/i.test(r[5])?categories[0]:categories[3]}
 // Use only exact catalogue product names (not partial matches or a substance
 // shared by another brand). A corroborated EAN takes precedence; conflicting
 // names and unknown/ambiguous results remain for review.
 const pending=categories[3],recognized=x=>categories.slice(0,3).includes(explicit(x)),missing=x=>!norm(x)||/^(a conferir|nao informado|nao identificad[oa]|pendente|desconhecid[oa])$/.test(norm(x));
 const pendingCategory=x=>missing(x)||explicit(x)===pending||/^(medicamento|comercial|farmacia popular|nao classificad[oa])$/.test(norm(x));
 const codeValid=x=>/^\d{8}$|^\d{12,14}$/.test(x)&&[...x].reverse().reduce((sum,n,i)=>sum+Number(n)*(i%2?3:1),0)%10===0;
 const dosage=x=>String(x||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/,/g,'.').replace(/(\d+)\.0+(?=\D|$)/g,'$1').replace(/\s+/g,'');
 const shortName=x=>String(x||'').split(/\s+[·|]\s+|\s+\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|ui|ml)\b/i)[0].trim();
 // Abbreviated generic DCB is eligible only for a single active substance
 // and an explicitly generic catalog row. Never map an association to one component.
 function genericName(r,q){if(fromCatalog(r)!==categories[1]||/[;+]/.test(r[2])||norm(r[1])!==norm(r[2]))return false;const n=norm(r[1]);return n.replace(/^(besilato|cloridrato|sulfato|maleato|mesilato|fumarato|hemifumarato|succinato|bromidrato|brometo|nitrato|acetato|fosfato|tartarato|dimesilato) de /,'').replace(/ (potassica|potassico|sodica|sodico|monoidratada|monoidratado)$/,'')===q;}
 const nameMatches=(r,q)=>norm(r[1])===q||genericName(r,q);
 const labMatches=(a,b)=>{const x=norm(a),y=norm(b);return !!x&&!!y&&(' '+y+' ').includes(' '+x+' ');};
 const presentation=x=>dosage(String(x||'').split(/\s+(?:CT|CX|BL|FR|ENV|AMP|BIS|FA|TUB|SER|EST)\b/i)[0]);
 function rowCategory(r,refs){const cls=fromCatalog(r);if(cls!==pending)return cls;
  if(r[0]==='C'&&refs&&r[4]&&Array.isArray(refs[r[4].slice(0,9)])&&refs[r[4].slice(0,9)].some(x=>presentation(x)===presentation(r[7])))return categories[0];
  return pending;
 }
 async function resolveProduct(p,search,readReferences=async()=>({})){
  if(typeof search!=='function')return {status:'unavailable'};
  const name=shortName(p.name),q=norm(name),code=String(p.code||'').trim();
  if((explicit(p.classification)&&categories.slice(4).includes(explicit(p.classification)))||suggest(p.name))return {status:'nonmedicine'};
  let rows=[],source='';
  try{
   if(codeValid(code)){
    const found=await search(code,{limit:500});
    if(found.total>found.rows.length)return {status:'ambiguous'};
    rows=found.rows.filter(r=>r[0]==='C'&&r[8]?.includes(code));
    if(rows.length&&q&&!rows.some(r=>nameMatches(r,q)))return {status:'conflict'};
    if(rows.length&&q)rows=rows.filter(r=>nameMatches(r,q));
    if(rows.length)source='EAN Anvisa/CMED';
   }
   if(!rows.length&&q.length>=3){
    const found=await search(name,{limit:25000});
    if(found.total>found.rows.length)return {status:'ambiguous'};
    rows=found.rows.filter(r=>r[0]==='C'&&norm(r[1])===q);
    if(rows.length)source='Nome exato Anvisa/CMED';
    else {rows=found.rows.filter(r=>r[0]==='C'&&genericName(r,q));if(rows.length)source='Nome genérico abreviado Anvisa/CMED';}
   }
   if(!rows.length&&q.length>=3){
    const found=await search(name,{limit:25000});
    if(found.total>found.rows.length)return {status:'ambiguous'};
    rows=found.rows.filter(r=>r[0]==='R'&&r[6]==='Ativo'&&norm(r[1])===q);
    if(rows.length)source='Nome exato Registro Anvisa';
   }
   if(!rows.length)return {status:'unmatched'};
   // Check the lab and concentration when supplied; don't discard conflicting
   // information just to force a unique match.
   if(!missing(p.lab)){const exact=rows.filter(r=>labMatches(p.lab,r[3]));if(!exact.length)return {status:'conflict'};rows=exact;}
   const strength=dosage(p.strength||'');
   if(strength&&/\d/.test(strength)&&rows.every(r=>r[0]==='C')){const exact=rows.filter(r=>dosage(r[7]).startsWith(strength)&&!/^\d/.test(dosage(r[7]).slice(strength.length)));if(!exact.length)return {status:'conflict'};rows=exact;}
   let refs={};if(rows.some(r=>fromCatalog(r)===pending))try{refs=await readReferences()}catch{}
   const actives=[...new Set(rows.map(r=>norm(r[2])))],classes=[...new Set(rows.map(r=>rowCategory(r,refs)))];
   const active=actives.length===1&&actives[0]?String(rows[0][2]).trim():'',category=classes.length===1?classes[0]:pending;
   return {status:active||recognized(category)?'matched':'ambiguous',active,category,source,lab:rows.length===1?rows[0][3]:'',form:rows.length===1&&rows[0][0]==='C'?rows[0][7]:''};
  }catch{return {status:'unavailable'};}
 }
 // Never replace a verified value in bulk; classify independently only when
 // the recorded substance agrees with the official name (or is absent).
 function completion(p,result){
  const changes={},active=String(p.active||p.activeIngredient||'');
  if(result.status!=='matched')return changes;
  const compatible=missing(active)||norm(active)===norm(result.active)||norm(active).replace(/ (monoidratada|monoidratado)$/,'')===norm(result.active);
  if(missing(active)&&result.active)changes.active=result.active;
  if(compatible&&result.active&&recognized(result.category)&&pendingCategory(p.classification))changes.classification=result.category;
  return changes;
 }
 async function identify(code,description,category,search,details={},readReferences){
  const given=explicit(category),result=await resolveProduct({...details,code,name:description,classification:category},search,readReferences);
  if(result.status==='matched'){
   const official=result.category;
   return {...result,category:recognized(official)?official:given||official,conflict:!!given&&given!==pending&&recognized(official)&&given!==official};
  }
  const categoryFound=given||suggest(description);return {category:categoryFound,source:given?'coluna declarada':categoryFound?'descrição — conferir':'pendente',conflict:result.status==='conflict'};
 }

 // Progressive enrichment: only fields shared by EVERY compatible official
 // presentation may fill a gap. Neither lot, dates, EAN nor stock quantities
 // are inferred from a catalogue search by name.
 const metadataKeys=['name','active','strength','form','lab','classification'];
 function catalogStrength(form){
  const v=String(form||'').trim(),prefix=v.split(/\s+(?:SOL|SUSP|COM|CAP|CREM|CRE|GEL|POM|PO|XPE|ELX|AER|SPR|EMUL|DRG|ÓV|OV|PAST|SUP|ADES|LIQ|CT|CX|FR|AMP|BL|BIS)\b/i)[0];
  return prefix!==v&&/^\d/.test(prefix)&&/(?:(?:MG|MCG|G|UI|U|ML)\b|%)/i.test(prefix)&&prefix.length<=100?prefix:'';
 }
 const simpleActive=x=>norm(x).replace(/ (monoidratada|monoidratado)$/,'');
 function activeCompatible(a,b){return missing(a)||missing(b)||norm(a)===norm(b)||simpleActive(a)===simpleActive(b);}
 function strengthCompatible(a,b,form=''){
  if(missing(a)||missing(b))return true;
  const x=dosage(a),y=dosage(b);if(x===y)return true;
  // A printed percentage on a liquid solution may corroborate an
  // equivalent mg/mL entry; never apply this to another dosage form.
  const percent=v=>v.match(/^(\d+(?:\.\d+)?)%$/),mgml=v=>v.match(/^(\d+(?:\.\d+)?)mg\/(?:1)?ml$/);
  if(/\b(sol|solucao|susp|suspensao)\b/.test(norm(form))){const p=percent(x)||percent(y),m=mgml(x)||mgml(y);if(p&&m&&Math.abs(Number(p[1])*10-Number(m[1]))<1e-9)return true;}
  return false;
 }
 function nameCompatible(a,b,active,strength,row){
  if(missing(a)||missing(b))return true;
  if(norm(a)===norm(b)||row&&genericName(row,norm(shortName(a))))return true;
  const aa=norm(shortName(a)).split(' '),bb=norm(shortName(b)).split(' ');
  // A two-token printed variant suffix needs BOTH literal active and
  // concentration corroboration; never accept a fuzzy brand alone.
  return !!(row&&aa.length===2&&bb.length===1&&aa[0]===bb[0]&&aa[1].length<=3&& !missing(active)&&!missing(strength)&&norm(active)===norm(row[2])&&catalogStrength(row[7])&&strengthCompatible(strength,catalogStrength(row[7]),row[7]));
 }
 function formKind(value){const n=norm(value);
  if(/\b(oft|oftalmica|oftalmico)\b/.test(n))return 'oftalmica';
  if(/\b(nas|nasal)\b/.test(n))return 'nasal';
  if(/\b(inj|injetavel)\b/.test(n))return 'injetavel';
  if(/\b(com|comprimido|comprimidos)\b/.test(n))return 'comprimidos';
  if(/\b(cap|capsula|capsulas)\b/.test(n))return 'capsulas';
  if(/\b(crem|cre|creme)\b/.test(n))return 'creme';
  if(/\b(pom|pomada)\b/.test(n))return 'pomada';
  if(/\b(gel)\b/.test(n))return 'gel';
  if(/\b(xpe|xarope)\b/.test(n))return 'xarope';
  if(/\b(susp|suspensao)\b/.test(n))return 'suspensao';
  if(/\b(sol|solucao)\b/.test(n))return 'solucao';return '';
 }
 function packSignature(value,catalog=false){const v=String(value||'').toLowerCase();let m;
  if(catalog){m=v.match(/\bx\s*(\d+(?:[.,]\d+)?)\s*(ml|g|doses?)?\s*$/i);if(m)return Number(m[1].replace(',','.'))+'|'+(m[2]||formKind(v));return '';}
  m=v.match(/\b(\d+(?:[.,]\d+)?)\s*(ml|g|comprimidos?|capsulas?|cápsulas?|doses?)\b/i);
  if(!m)return '';const unit=norm(m[2]),u=/^comprimido/.test(unit)?'comprimidos':/^capsula/.test(unit)?'capsulas':/^dose/.test(unit)?'doses':unit;return Number(m[1].replace(',','.'))+'|'+u;
 }
 function formCompatible(a,b){if(missing(a)||missing(b))return true;const x=formKind(a),y=formKind(b);if(x&&y&&x!==y&&!(x==='solucao'&&['oftalmica','nasal','injetavel'].includes(y)))return false;
  const m=packSignature(a),n=packSignature(b,true);if(m&&n&&m.split('|')[1]===n.split('|')[1]&&m!==n)return false;return true;
 }
 function metadataGaps(p){return metadataKeys.filter(k=>k==='classification'?pendingCategory(p[k]):missing(p[k]));}
 async function resolveMissing(p,search=root.FarmaAnvisa?.search,readReferences=root.FarmaAnvisa?.references){
  if(typeof search!=='function')return {status:'unavailable',values:{},gaps:metadataGaps(p)};
  const q=shortName(p.name),code=String(p.code||'').trim(),given=explicit(p.classification);
  if(given&&categories.slice(4).includes(given)||!codeValid(code)&&suggest(q))return {status:'nonmedicine',values:{},gaps:metadataGaps(p)};
  let rows=[],source='';
  const outcome=(status,values={})=>({status,values,source,gaps:metadataGaps({...p,...values})});
  try{
   if(codeValid(code)){
    const found=await search(code,{limit:500});if(found.total>found.rows.length)return outcome('ambiguous');
    rows=found.rows.filter(r=>r[0]==='C'&&r[6]!=='Inativo'&&r[8]?.includes(code));
    if(rows.length)source='EAN exato Anvisa/CMED';
   }
   if(!rows.length&&!missing(q)&&norm(q).length>=3){
    const found=await search(q,{limit:25000});if(found.total>found.rows.length)return outcome('ambiguous');
    rows=found.rows.filter(r=>r[0]==='C'&&r[6]!=='Inativo'&&nameMatches(r,norm(q)));
    if(rows.length)source='Nome exato Anvisa/CMED';
    else {rows=found.rows.filter(r=>r[0]==='R'&&r[6]==='Ativo'&&norm(r[1])===norm(q));if(rows.length)source='Registro Anvisa';}
    if(!rows.length&&norm(q).split(' ').length===2&&norm(q).split(' ')[1].length<=3&&!missing(p.active)&&!missing(p.strength)){
     const base=norm(q).split(' ')[0],x=await search(base,{limit:500});
     if(x.total<=x.rows.length)rows=x.rows.filter(r=>r[0]==='C'&&r[6]!=='Inativo'&&nameCompatible(q,r[1],p.active,p.strength,r));
     if(rows.length)source='Nome, substância e concentração corroborados Anvisa/CMED';
    }
   }
   if(!rows.length)return outcome('unmatched');
   if(!missing(q)){const hit=rows.filter(r=>nameCompatible(q,r[1],p.active,p.strength,r));if(!hit.length)return outcome('conflict');rows=hit;}
   if(!missing(p.active)){const hit=rows.filter(r=>activeCompatible(p.active,r[2]));if(!hit.length)return outcome('conflict');rows=hit;}
   if(!missing(p.lab)){
    const hit=rows.filter(r=>labMatches(p.lab,r[3])||labMatches(r[3],p.lab)||(!missing(p.active)&&!missing(p.strength)&&norm(p.lab).includes(norm(r[3]).split(' ').slice(0,2).join(' '))&&norm(r[3]).split(' ').length>=2));
    // Printed brand/distributor cannot be substituted for a contradictory
    // registered holder. Leave the gaps editable rather than forcing a match.
    if(!hit.length)return outcome('conflict');rows=hit;
   }
   if(!missing(p.strength)&&rows.every(r=>r[0]==='C')){
    const hit=rows.filter(r=>catalogStrength(r[7])&&strengthCompatible(p.strength,catalogStrength(r[7]),r[7]));
    if(!hit.length)return outcome('conflict');rows=hit;
   }
   if(!missing(p.form)&&rows.every(r=>r[0]==='C')){const hit=rows.filter(r=>formCompatible(p.form,r[7]));if(!hit.length)return outcome('conflict');rows=hit;}
   let refs={};if(typeof readReferences==='function'&&rows.some(r=>fromCatalog(r)===pending))try{refs=await readReferences()}catch{}
   const shared=(f,normalize=norm)=>{const vals=rows.map(f),k=new Set(vals.map(normalize));return k.size===1&&!missing(vals[0])?String(vals[0]).trim():'';};
   const candidates={name:shared(r=>r[1]),active:shared(r=>r[2]),lab:shared(r=>r[3]),strength:shared(r=>r[0]==='C'?catalogStrength(r[7]):'',dosage),form:shared(r=>r[0]==='C'?r[7]:'',dosage),classification:shared(r=>rowCategory(r,refs))};
   if(recognized(given)&&recognized(candidates.classification)&&given!==candidates.classification)return outcome('conflict');
   const values={};for(const k of metadataGaps(p)){const value=candidates[k];if(value&&(k!=='classification'||recognized(value)))values[k]=value;}
   return outcome(Object.keys(values).length?'matched':rows.length===1?'confirmed':'ambiguous',values);
  }catch{return outcome('unavailable');}
 }

 root.FarmaProductClass={resolveMissing,metadataGaps,strengthCompatible,activeCompatible,formCompatible,categories,explicit,suggest,fromCatalog,identify,resolveProduct,completion,missing,recognized,pendingCategory,codeValid};if(typeof module!=='undefined')module.exports=root.FarmaProductClass;
})(globalThis);
