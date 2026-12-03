const clean=(s,n=200)=>typeof s==='string'?s.trim().slice(0,n):'';
const norm=s=>clean(s,500).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const roles=['lab','supplier','distributor'];
const useful=x=>!!(clean(x?.name)||clean(x?.ean)||clean(x?.lot));
const identity=x=>[x.name,x.strength,x.presentation].map(norm).join('|');
export function applyCompanyReview(items,review){
 const results=items.map(x=>({...x})),warnings=[];
 if(!Array.isArray(review))return {items:results,warnings:['Segunda leitura de empresas indisponível; confira os campos.']};
 for(let i=0;i<results.length;i++){
  const item=results[i],hits=review.filter(x=>x&&x.index===i);
  if(hits.length!==1){if(roles.some(k=>!item[k]))warnings.push('Empresas não confirmadas para '+(item.name||'item')+'.');continue;}
  const v=hits[0],a=v.anchor||{};
  const sameEAN=norm(item.ean)&&norm(a.ean)===norm(item.ean);
  const sameName=norm(item.name)&&norm(a.name)===norm(item.name);
  const compatible=['strength','presentation','ean','lot'].every(k=>!norm(item[k])||!norm(a[k])||norm(item[k])===norm(a[k]));
  const ambiguous=items.some((x,j)=>j!==i&&identity(x)===identity(item)&&(!a.lot||!x.lot||norm(a.lot)===norm(x.lot)));
  if(!compatible||(!sameEAN&&!sameName)||ambiguous||v.associationConfirmed!==true){warnings.push('Associação de etiquetas não confirmada para '+(item.name||'item')+'.');continue;}
  for(const role of roles){
   const entry=v[role];if(!entry||typeof entry!=='object')continue;
   const company=clean(entry.company),evidence=clean(entry.evidence,500);
   if(!company||!evidence||!norm(evidence).includes(norm(company)))continue;
   const expected={lab:['manufacturer','manufacturer-mark'],supplier:['supplier-field'],distributor:['distributor-field','distribution-label']}[role];
   if(!expected.includes(entry.roleEvidence))continue;
   if(role==='distributor'&&entry.roleEvidence==='distribution-label'&&entry.sameProductOnLabel!==true)continue;
   if(item[role]&&norm(item[role])!==norm(company)){warnings.push('Leituras divergentes de '+({lab:'laboratório',supplier:'fornecedor',distributor:'distribuidora'}[role])+' para '+item.name+'; confira.');continue;}
   if(!item[role])item[role]=company;
  }
 }
 return {items:results,warnings:[...new Set(warnings)]};
}
export async function reviewMissingCompanies(env,image,photo,fetcher=fetch,models=['gemini-3.1-flash-lite','gemini-flash-lite-latest']){
 const items=Array.isArray(photo.items)?photo.items:[];
 if(!items.some(x=>useful(x)&&roles.some(k=>!clean(x[k]))))return photo;
 const anchors=items.map((x,index)=>({index,...Object.fromEntries(['name','strength','presentation','ean','lot','lab','supplier','distributor'].map(k=>[k,clean(x[k])]))}));
 const prompt='Segunda leitura VISUAL exclusivamente dos papéis das empresas numa foto de caixa de mercadoria. Examine TODAS as etiquetas, inclusive laterais, giradas, parcialmente sobrepostas, cabeçalhos com nomes e logotipos grandes. Não dependa apenas da palavra Distribuidora. Etiquetas logísticas de distribuição podem ter marca no cabeçalho, cliente, grupo/rota, volume, descrição e código do produto. Uma etiqueta com marca de distribuidora e a mesma descrição do medicamento (ou código correspondente) pode estar associada à etiqueta principal do mesmo volume. Não confunda código logístico com EAN comercial; não transforme destinatário ou transportadora em distribuidora. Uma marca sem evidência do papel não basta. Fornecedor é o nome literalmente após Fornecedor; laboratório é fabricante/responsável comprovado. Não invente empresa pelo nome do medicamento. Não use conhecimento externo para completar campos. Não altere nome, lote, EAN, data, quantidade ou número de caixas. Para cada item abaixo, devolva o mesmo index e copie exatamente o anchor de referência apenas se a identidade visual corresponder; associationConfirmed true apenas se visualmente inequívoca; false se não confirmada. Retorne JSON {review:[{index:number,anchor:{name:string,strength:string,presentation:string,ean:string,lot:string},associationConfirmed:boolean,lab:{company:string,evidence:string,roleEvidence:"manufacturer"|"manufacturer-mark"},supplier:{company:string,evidence:string,roleEvidence:"supplier-field"},distributor:{company:string,evidence:string,roleEvidence:"distributor-field"|"distribution-label",sameProductOnLabel:boolean}}]}. Em evidence cite apenas palavras legíveis da empresa e informação não pessoal que demonstra o papel e associação; omita nome/endereço de cliente. Para desconhecido use company e evidence vazios. Itens de referência: '+JSON.stringify(anchors);
 let data=null;
 for(const model of models){
  try{
   const res=await fetcher('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY},body:JSON.stringify({contents:[{parts:[{text:prompt},{inlineData:{mimeType:image.mimeType,data:image.data}}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:4096}}),signal:AbortSignal.timeout(25000)});
   if(!res.ok){if(![404,429,500,502,503,504].includes(res.status))break;continue;}
   const j=await res.json();data=JSON.parse(j.candidates[0].content.parts.filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('')).review;break;
  }catch{}
 }
 const result=applyCompanyReview(items,data);
 if(result.items.some(x=>useful(x)&&roles.some(k=>!clean(x[k]))))result.warnings.push('Uma ou mais empresas não puderam ser identificadas; confira na etiqueta ou nota fiscal.');
 return {...photo,items:result.items,companyReview:{attempted:true,warnings:[...new Set(result.warnings)]}};
}
