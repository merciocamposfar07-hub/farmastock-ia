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
 function fromCatalog(r){if(!r||r[0]!=='C')return '';return /gen[eé]rico/i.test(r[5])?categories[1]:/similar/i.test(r[5])?categories[2]:/refer[eê]ncia/i.test(r[5])?categories[0]:categories[3]}
 async function identify(code,description,category,search){const given=explicit(category);if(typeof search==='function'&&/^\d{8}$|^\d{12,14}$/.test(String(code||''))){try{const found=await search(code,{limit:40}),rows=found.rows.filter(x=>x[0]==='C'),distinct=[...new Map(rows.map(x=>[JSON.stringify([x[1],x[2],x[3],x[5],x[7]]),x])).values()];if(distinct.length===1&&found.total<=40){const r=distinct[0],official=fromCatalog(r);return{category:official,lab:r[3],active:r[2],form:r[7],source:'EAN Anvisa/CMED',conflict:!!given&&given!==official}}}catch{}}
 const categoryFound=given||suggest(description);return {category:categoryFound,source:given?'coluna declarada':categoryFound?'descrição — conferir':'pendente',conflict:false}}
 root.FarmaProductClass={categories,explicit,suggest,fromCatalog,identify};if(typeof module!=='undefined')module.exports=root.FarmaProductClass;
})(globalThis);
