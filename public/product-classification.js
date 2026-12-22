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
 root.FarmaProductClass={categories,explicit,suggest,fromCatalog,identify,resolveProduct,completion,missing,recognized,pendingCategory,codeValid};if(typeof module!=='undefined')module.exports=root.FarmaProductClass;
})(globalThis);
