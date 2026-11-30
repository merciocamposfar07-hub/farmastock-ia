/* Literal evidence only. No association between an indication and a regimen is inferred. */
(function(root){
 const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
 function blocks(text){return String(text??'').split(/\n{2,}|(?<=[.!?;])\s+(?=[A-ZÁÉÍÓÚÃÕÂÊÔÇ])/u).map(s=>s.trim()).filter(s=>s.length>=5&&s.length<=1600)}
 function parseFixed(text){const q=norm(text);
 // A fixed regimen is proposed only when all explicit parameters are unique.
 if(/\b(nao|evitar|exceto|somente|ou|ate|variar|variavel|alternativa|conforme|grave|graves|crianca|pediatrico|kg|peso|renal|hepatica|ajust|aument|reduz)\b/.test(q)||/\d\s*(?:-|–|a)\s*\d/.test(q))return null;
 const dose=[...q.matchAll(/\b(\d+(?:[,.]\d+)?)\s*(?:comprimido(?:s)?|capsula(?:s)?)\b/g)];
 const interval=[...q.matchAll(/\b(?:a cada\s+(\d+)\s*horas?|de\s+(\d+)\s+em\s+\2\s+horas?|(\d+)\s*\/\s*\3\s*h(?:oras?)?\b)/g)];
 const days=[...q.matchAll(/\b(?:por|durante)\s+(\d+)\s+dias?\b/g)];
 if(dose.length!==1||interval.length!==1||days.length!==1)return null;
 const d=Number(dose[0][1].replace(',','.')),h=Number(interval[0][1]||interval[0][2]||interval[0][3]),n=Number(days[0][1]);
 if(!Number.isFinite(d)||d<=0||d>20||![4,6,8,12,24].includes(h)||!Number.isSafeInteger(n)||n<1||n>365)return null;return {dose:d,interval:h,days:n};
 }
 function packFromPresentation(p){const q=norm(p);if(!/\b(com|cap|comprimido|capsula)\b/.test(q)||/\bcx\b/.test(q)||/\b(?:sol|xpe|sus|inj)\b/.test(q))return null;
 const m=[...q.matchAll(/\bx\s*(\d{1,4})\b/g)];if(m.length!==1)return null;const n=Number(m[0][1]);return n>0?n:null}
 function candidates(sections){const ind=sections.find(x=>x.number===1)?.text||'',pos=sections.find(x=>x.number===8)?.text||'';return {indications:blocks(ind),regimens:blocks(pos).map(evidence=>({evidence,fixed:parseFixed(evidence)})),food:blocks(pos).filter(t=>/\b(alimento|alimentos|refeicao|refeicoes|jejum|alimentacao)\b/.test(norm(t)))}}
 function contains(source,excerpt){const a=norm(source),b=norm(excerpt);return b.length>=5&&a.includes(b)}
 root.FarmaLeafletClinical={norm,blocks,parseFixed,packFromPresentation,candidates,contains};if(typeof module!=='undefined')module.exports=root.FarmaLeafletClinical;
})(globalThis);
