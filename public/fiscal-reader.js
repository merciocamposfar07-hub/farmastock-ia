/* Deterministic invoice parsing. Unread or ambiguous fields remain empty. */
(function(root){'use strict';const norm=x=>String(x??'').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
const direct=(el,k)=>Array.from(el?.children||[]).find(x=>x.localName===k);
const value=(el,k)=>direct(el,k)?.textContent?.trim()||'';
const all=(el,k)=>Array.from(el?.getElementsByTagNameNS('*',k)||[]);
function fields(el,prefix='',out={}){if(!el)return out;const children=Array.from(el.children||[]);if(!children.length){if(prefix)out[prefix]=el.textContent.trim();return out}const counts={};for(const c of children){const k=c.localName;counts[k]=(counts[k]||0)+1;fields(c,prefix?prefix+'.'+k+(counts[k]>1?'['+counts[k]+']':''):k+(counts[k]>1?'['+counts[k]+']':''),out)}return out}
function xml(source){if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('XML inválido.');const d=new DOMParser().parseFromString(source,'application/xml');if(d.querySelector('parsererror'))throw Error('XML inválido.');const inf=all(d,'infNFe');if(inf.length!==1)throw Error('Selecione exatamente uma NF-e.');const n=inf[0],ide=direct(n,'ide'),emit=direct(n,'emit'),dest=direct(n,'dest'),transp=direct(n,'transp'),carrier=direct(transp,'transporta'),total=direct(n,'total');const meta={key:(n.getAttribute('Id')||'').replace(/^NFe/,''),number:value(ide,'nNF'),supplier:value(emit,'xNome'),carrier:value(carrier,'xNome'),issued:value(ide,'dhEmi')||value(ide,'dEmi'),fiscal:{version:1,recipient:value(dest,'xNome'),recipientCNPJ:value(dest,'CNPJ'),supplierCNPJ:value(emit,'CNPJ'),carrierCNPJ:value(carrier,'CNPJ'),header:{...fields(ide,'ide'),...fields(emit,'emit'),...fields(dest,'dest'),...fields(transp,'transp'),...fields(total,'total'),...fields(direct(n,'infAdic'),'infAdic')},lines:[]}};const rows=[];for(const det of all(n,'det')){const p=direct(det,'prod'),base={line:det.getAttribute('nItem')||'',name:value(p,'xProd'),code:value(p,'cEAN'),qty:value(p,'qCom'),unit:value(p,'uCom'),supplierCode:value(p,'cProd'),lot:'',expiry:'',sourceFields:{...fields(p,'prod'),...fields(direct(det,'imposto'),'imposto'),...fields(direct(det,'infAdProd'),'infAdProd')}};const r=all(p,'rastro');if(r.length){const sum=r.reduce((a,x)=>a+Number(value(x,'qLote')),0);if(!Number.isFinite(sum)||Math.abs(sum-Number(base.qty))>1e-6)throw Error('Quantidades por lote divergem da linha '+base.line+'.');for(const x of r)rows.push({...base,qty:value(x,'qLote'),lot:value(x,'nLote'),expiry:value(x,'dVal')})}else rows.push(base)}if(!rows.length)throw Error('Nenhum item encontrado.');return {meta,rows}}
function unique(text,regex){const xs=[...new Set(String(text??'').split(/\r?\n/).map(l=>l.match(regex)?.[1]?.trim()).filter(Boolean))];return xs.length===1?xs[0]:''}
function label(text){return {lab:unique(text,/^\s*(?:Fabricante|Laborat[oó]rio|Marca)\s*[:\-]\s*(.{2,150})$/i),lot:unique(text,/^\s*(?:Lote|LOT)\s*[:\-]?\s*([A-Z0-9][A-Z0-9./-]{0,39})\s*$/i),expiry:unique(text,/^\s*(?:Validade|VAL|VENC)\s*[:\-]?\s*(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\s*$/i)}}
function ocrFinancial(text,rows){const by=new Map();for(const l of String(text??'').split(/\r?\n/)){const m=l.match(/^\s*(\d{8}|\d{12,14})\s+(.{3,120}?)\s+(?:QTD(?:E)?\.?|QUANTIDADE)\s*[:=]\s*(\d{1,6})(?:[,.]0+)?\s*(UN|UND|UNID|UNIDADE|CX|CAIXA)\s+(?:V(?:ALOR)?\.?\s*UNIT(?:[AÁ]RIO)?\.?)\s*[:=]\s*(\d{1,8}[,.]\d{2})\s+(?:V(?:ALOR)?\.?\s*TOTAL|TOTAL)\s*[:=]\s*(\d{1,10}[,.]\d{2})(.*)$/i);if(!m||!root.FarmaGS1.gtin(m[1]))continue;const q=Number(m[3]),u=Number(m[5].replace(',','.')),total=Number(m[6].replace(',','.'));if(Math.abs(q*u-total)>.011)continue;const f={'prod.qCom':m[3],'prod.vUnCom':m[5].replace(',','.'),'prod.vProd':m[6].replace(',','.'),linha:l};let rest=m[7],bad=false;const labels={DESC:'vDesc',DESCONTO:'vDesc',FRETE:'vFrete',SEGURO:'vSeg',OUTROS:'vOutro'};for(const z of rest.matchAll(/\b(DESC|DESCONTO|FRETE|SEGURO|OUTROS)\s*[:=]\s*(\d{1,10}[,.]\d{2})/gi)){const k='prod.'+labels[z[1].toUpperCase()];if(k in f){bad=true;break}f[k]=z[2].replace(',','.')}if(bad)continue;const item={name:m[2],code:m[1],qty:m[3],unit:m[4],lot:'',expiry:'',ocrSuggestion:true,sourceFields:f};if(by.has(m[1]))by.set(m[1],null);else by.set(m[1],item)}
for(const item of by.values()){if(!item)continue;const hits=rows.filter(r=>r.code===item.code);if(hits.length===1&&(!hits[0].qty||Number(hits[0].qty)===Number(item.qty))){Object.assign(hits[0],{qty:item.qty,unit:item.unit,sourceFields:item.sourceFields})}else if(!hits.length)rows.push(item)}return rows}
/* Standard DANFE product table. Supplier code is not an EAN; ambiguous fields stay blank. */
function fiscalDecimal(raw){const s=String(raw||'');if(/^\d+(?:,\d{1,10})?$/.test(s))return Number(s.replace(',','.'));if(/^\d{1,3}(?:\.\d{3})+,\d{1,10}$/.test(s))return Number(s.replace(/\./g,'').replace(',','.'));if(/^\d+\.\d{1,10}$/.test(s)&&!/\.\d{3}$/.test(s))return Number(s);return null}
function fiscalHeader(text){
 const lines=String(text??'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 const cleanName=v=>{let s=String(v||'').replace(/\b(?:CNPJ|CPF)\b.*$/i,'').replace(/\s+\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\s*.*$/,'').trim().replace(/^[:\- ]+/,'').replace(/^\d{3,12}\s*[-–]\s*/,'');if(s.length<3||s.length>180||/[|{}<>]/.test(s)||!/\p{L}{3,}/u.test(s)||!/[\p{L}]{2}/u.test(s)||/^(?:DANFE|DOCUMENTO AUXILIAR|NOTA FISCAL|NATUREZA DA|CHAVE DE|ENDERE[ÇC]O|BAIRRO|MUNIC[IÍ]PIO|FONE|INSCRI[CÇ][AÃ]O|DATA |CNPJ|CPF|NOME\s*\/|RAZ[AÃ]O SOCIAL|IDENTIFICA[CÇ][AÃ]O|DESTINAT[AÁ]RIO|TRANSPORTADOR(?:\s|$)|RUA |AV\. |AVENIDA |CEP |N[ÚU]MERO|S[EÉ]RIE|FOLHA|FATURA|C[ÁA]LCULO|DADOS DOS)/i.test(s))return '';return s};
 const one=xs=>{const a=[...new Map(xs.filter(Boolean).map(x=>[norm(x),x])).values()];return a.length===1?a[0]:''};
 const named=(section,re)=>{const out=[];for(let i=0;i<section.length;i++){const m=section[i].match(re);if(!m)continue;const inline=cleanName(m[1]);if(inline)out.push(inline);else if(i+1<section.length){const next=cleanName(section[i+1]);if(next)out.push(next)}}return one(out)};
 const take=(start,end)=>{const i=lines.findIndex(l=>start.test(norm(l)));if(i<0)return [];const rest=lines.slice(i+1,i+20),j=rest.findIndex(l=>end.test(norm(l)));return j<0?rest:rest.slice(0,j)};
 const recipient=take(/^DESTINATARIO(?: REMETENTE)?(?: |$)/,/^(FATURA|TITULOS|DUPLICATAS?|CALCULO DO IMPOSTO|TRANSPORTADOR|DADOS DO[S]? PRODUTOS?|DADOS ADICIONAIS)/);
 const emit=take(/^IDENTIFICACAO DO EMITENTE(?: |$)/,/^(NATUREZA DA OPERACAO|DESTINATARIO|FATURA|CALCULO DO IMPOSTO)/);
 const carrier=take(/^TRANSPORTADOR(?: VOLUMES TRANSPORTADOS)?(?: |$)/,/^(DADOS DO[S]? PRODUTOS?|DADOS ADICIONAIS|CALCULO DO ISSQN)/);
 const label=/^(?:NOME\s*\/?\s*RAZ[AÃ]O\s+SOCIAL|RAZ[AÃ]O\s+SOCIAL|NOME\s+DO\s+(?:DESTINAT[AÁ]RIO|EMITENTE|TRANSPORTADOR))\s*(?:CNPJ\s*\/?\s*CPF)?\s*[:\-]?\s*(.*)$/i;
 const cnpjs=section=>one(section.flatMap(l=>[...l.matchAll(/(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/g)].map(x=>x[0].replace(/\D/g,''))));
 const numbers=[];for(let i=0;i<lines.length;i++){const l=lines[i];const m=l.match(/^(?:NF[\s-]?E|NOTA FISCAL(?: ELETR[ÔO]NICA)?|N[ÚU]MERO(?: DA NF[\s-]?E)?|N[º°o.])\s*(?:N[º°o.]?\s*)?[:.\-]?\s*([\d.]{1,14})(?:\s*(?:S[EÉ]RIE|FOLHA)\b.*)?$/i);if(m)numbers.push(m[1].replace(/\./g,''));if(/^(?:N[ÚU]MERO(?: DA NF[\s-]?E)?|N[º°o.])\s*[:.]?$/i.test(l)&&/^[\d.]{1,14}$/.test(lines[i+1]||''))numbers.push(lines[i+1].replace(/\./g,''))}
 let supplier=named(lines,/^(?:FORNECEDOR|EMITENTE|RAZ[AÃ]O SOCIAL DO EMITENTE)\s*[:\-]\s*(.*)$/i)||named(emit,label);
 if(!supplier&&emit.length){const first=cleanName(emit[0]);if(first&&/\b(?:LTDA|EIRELI|S\/A|S\.A\.|DISTRIBUIDORA|DISTRIBUICAO|COMERCIO|INDUSTRIA)\b/i.test(norm(first)))supplier=first}
 if(!supplier){const stop=lines.findIndex(l=>/NATUREZA DA OPERACAO|DESTINATARIO/.test(norm(l)));const top=lines.slice(0,stop>=0?Math.min(stop,12):8);supplier=one(top.map(l=>cleanName(l.split(/\bDANFE\b/i)[0])).filter(l=>/\b(?:DISTRIBUIDORA DE|DISTRIBUIDOR DE|INDUSTRIA DE|COMERCIO DE|LTDA)\b/i.test(norm(l))&&!/\b(?:ENDERECO|RECEBEMOS|PRODUTOS CONSTANTES)\b/i.test(norm(l))))}
 const issued=one(lines.flatMap((l,i)=>{const m=l.match(/DATA\s+(?:DA|DE)\s+EMISS[AÃ]O\s*[:\-]?\s*(\d{2}\/\d{2}\/\d{4})/i);if(m)return [m[1]];if(/DATA\s+(?:DA|DE)\s+EMISS[AÃ]O\s*$/i.test(l)&&/^\d{2}\/\d{2}\/\d{4}$/.test(lines[i+1]||''))return [lines[i+1]];return []}));
 const recipientName=named(recipient,label)||named(lines,/^(?:DESTINAT[AÁ]RIO|RAZ[AÃ]O SOCIAL DO DESTINAT[AÁ]RIO)\s*[:\-]\s*(.*)$/i);
 return {number:one(numbers),supplier,issued,recipient:recipientName,recipientCNPJ:cnpjs(recipient),supplierCNPJ:cnpjs(emit),carrier:named(carrier,label),carrierCNPJ:cnpjs(carrier)};
}
function danfeTable(text){
 const lines=String(text??'').split(/\r?\n/),start=lines.findIndex(l=>/DADOS (?:DOS|DO) PRODUTOS?|PRODUTOS\s*\/\s*SERVI[CÇ]OS/i.test(l));
 const firstHeader=lines.findIndex((l,i)=>/\bNCM(?:\/SH)?\b/i.test(l)&&/\bCFOP\b/i.test(lines.slice(Math.max(0,i-1),i+3).join(' ')));if(start<0&&firstHeader<0)return {rows:[],unread:0,table:false};
 const rows=[];let unread=0,header=false,last=null,buffer='',headerWindow='',pmc=false;
 const rowRE=/^\s*([A-Z0-9][A-Z0-9._\/-]{0,29})\s+(.{3,160}?)\s+(\d{8})\s+(\d{2,3})\s+([123567]\d{3})\s+([A-Z]{1,6})\s+(\d[\d.,]*)\s+(\d[\d.,]*)\s+(\d[\d.,]*)(?:\s+[\d.,% -]+)?\s*$/i;
 for(const raw of lines.slice(start>=0?start+1:Math.max(0,firstHeader-1))){let l=raw.replace(/\|/g,' ').trim();if(!l)continue;
  if(/^\s*(DADOS ADICIONAIS|INFORMA[CÇ][ÕO]ES COMPLEMENTARES|RESERVADO AO FISCO|C[ÁA]LCULO DO ISSQN)\b/i.test(l))break;
  if(!header){headerWindow=(headerWindow+' '+l).slice(-550);if(/\bNCM(?:\/SH)?\b/i.test(headerWindow)&&/\bCFOP\b/i.test(headerWindow)){header=true;pmc=/\bPMC\b/i.test(headerWindow);}continue;}if(/\bPMC\b/i.test(l)&&/\b(?:QTDE|QTD|UNITARIO|UNITÁRIO)\b/i.test(l)){pmc=true;continue;}
  if(/\b(?:NCM(?:\/SH)?|CFOP|DESCRI[CÇ][ÃA]O DO PRODUTO|VALOR UNIT[AÁ]RIO)\b/i.test(l)&&!/^\s*\d{2,}/.test(l))continue;
  // Layout with traceability column before NCM and PMC between unit and quantity.
  if(pmc){
   const special=/^([A-Z0-9][A-Z0-9._/-]{0,29})\s+(.{3,230}?)\s+(\d{8})\s+(\d{2,3})\s+([123567]\d{3})\s+([A-Z]{1,6})\s+(\d[\d.,]*)\s+(\d[\d.,]*)\s+(\d[\d.,]*)\s+(\d[\d.,]*)(?:\s+[\d.,% -]+)?$/i;
   let v=l.match(special);if(!v&&buffer){const combined=buffer+' '+l;v=combined.match(special);if(v)l=combined}
   if(v){
    const q=fiscalDecimal(v[8]),u=fiscalDecimal(v[9]),total=fiscalDecimal(v[10]),pm=fiscalDecimal(v[7]);const trace=v[2].match(/\s+(?:L(?:OTE)?\s*[:.]\s*)([A-Z0-9][A-Z0-9./-]{0,39})\s+(?:V(?:AL(?:IDADE)?)?\s*[:.]\s*)(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\s+(?:Q(?:TDE|TD)?\s*[:.]\s*)(\d[\d.,]*)\s*$/i);
    const name=(trace?v[2].slice(0,trace.index):v[2]).trim(),good=q!==null&&q>0&&u!==null&&total!==null&&Math.abs(q*u-total)<=Math.max(.02,q*.0001),traceOK=good&&trace&&fiscalDecimal(trace[3])===q;
    const row={line:String(rows.length+1),name,supplierCode:v[1],code:'',qty:good?String(q):'',unit:v[6].toUpperCase(),lot:traceOK?trace[1]:'',expiry:traceOK?trace[2]:'',ocrSuggestion:true,sourceFields:{linha:l,'prod.cProd':v[1],'prod.xProd':name,'prod.NCM':v[3],'prod.CFOP':v[5],'prod.uCom':v[6].toUpperCase()}};
    if(good)Object.assign(row.sourceFields,{'prod.qCom':String(q),'prod.vUnCom':String(u),'prod.vProd':String(total)});
    if(pm!==null)row.sourceFields.PMC=String(pm);if(traceOK)row.sourceFields.rastreio=trace[0].trim();if(!good||(trace&&!traceOK))unread++;
    rows.push(row);last=row;buffer='';continue;
   }
   // Never interpret PMC as quantity when the header says PMC.
   const incomplete=l.match(/^([A-Z0-9][A-Z0-9._/-]{0,29})\s+(.{3,230}?)\s+(\d{8})\s+(\d{2,3})\s+([123567]\d{3})\b/i);
   if(incomplete){rows.push({line:String(rows.length+1),name:incomplete[2],supplierCode:incomplete[1],code:'',qty:'',unit:'',lot:'',expiry:'',ocrSuggestion:true,sourceFields:{linha:l,'prod.cProd':incomplete[1],'prod.NCM':incomplete[3],'prod.CFOP':incomplete[5]}});unread++;buffer='';last=null;continue}
  }
  let m=pmc?null:l.match(rowRE);
  if(!pmc&&!m&&buffer){const joined=buffer+' '+l;const combined=joined.match(rowRE);if(combined){l=joined;m=combined;buffer='';}else if(/^\d{8}\s+\d{2,3}\s+[123567]\d{3}\s+/i.test(l)){buffer='';}}
  if(m)buffer='';
  if(m&&/[A-ZÀ-Ü]/i.test(m[2])){
   const q=fiscalDecimal(m[7]),u=fiscalDecimal(m[8]),total=fiscalDecimal(m[9]);
   if(q===null||q<=0||u===null||u<0||total===null||total<0||Math.abs(q*u-total)>Math.max(.02,q*.0001)){unread++;last=null;continue}
   const row={line:String(rows.length+1),name:m[2].trim(),supplierCode:m[1],code:'',qty:String(q),unit:m[6].toUpperCase(),lot:'',expiry:'',ocrSuggestion:true,sourceFields:{'prod.cProd':m[1],'prod.xProd':m[2].trim(),'prod.NCM':m[3],'prod.CFOP':m[5],'prod.uCom':m[6].toUpperCase(),'prod.qCom':String(q),'prod.vUnCom':String(u),'prod.vProd':String(total),linha:l}};
   rows.push(row);last=row;continue;
  }
  if(last&&/\b(?:LOTE|LOT|VALIDADE|VENC)\b/i.test(l)){
   const lots=[...l.matchAll(/\b(?:LOTE|LOT)\s*[:=]?\s*([A-Z0-9][A-Z0-9./-]{0,39})\b/gi)].map(x=>x[1]);
   const dates=[...l.matchAll(/\b(?:VALIDADE|VAL|VENC)\s*[:=]?\s*(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\b/gi)].map(x=>x[1]);
   if(last.lot||last.expiry||lots.length>1||dates.length>1){last.lot='';last.expiry='';last.traceAmbiguous=true;unread++}else if(!last.traceAmbiguous){last.lot=lots[0]||'';last.expiry=dates[0]||'';last.sourceFields.rastreio=l}
   continue;
  }
  // Accept incomplete product candidates only when a fiscal column anchor is present.
  const partial=l.match(/^([A-Z0-9][A-Z0-9._/-]{0,29})\s+(.{3,160}?)\s+(\d{8})\s+(\d{2,3})\s+([123567]\d{3})(?:\s+([A-Z]{1,6})\s+(\d[\d.,]*))?(?:\s+.*)?$/i);
  if(partial&&/[A-ZÀ-Ü]/i.test(partial[2])){const q=fiscalDecimal(partial[7]);rows.push({line:String(rows.length+1),name:partial[2],supplierCode:partial[1],code:'',qty:q!==null&&q>0?String(q):'',unit:partial[6]||'',lot:'',expiry:'',ocrSuggestion:true,sourceFields:{linha:l,'prod.cProd':partial[1],'prod.NCM':partial[3],'prod.CFOP':partial[5],observacao:'Linha parcial; conferir quantidade, unidade e valores na nota.'}});unread++;last=null;buffer='';continue}
  if(/^[A-Z0-9][A-Z0-9._/-]{0,29}\s+.{3,160}$/i.test(l)&&/^\d/.test(l)&&/[A-ZÀ-Ü]/i.test(l)&&!/\b(?:QUANTIDADE|VALOR|AL[ÍI]QUOTA)\b/i.test(l)){if(buffer)unread++;buffer=l;last=null;continue}
  if(buffer){unread++;buffer='';last=null}
 }
 if(buffer)unread++;return {rows,unread,table:header};
}
function ocr(text,codes,products,expected={}){const existing=root.FarmaOCR.invoice(text,codes,products),r=existing.rows.map(x=>({...x,sourceFields:{}}));const lines=String(text??'').split(/\r?\n/);for(const l of lines){const m=l.match(/^\s*(\d{8}|\d{12,14})\s+(.{3,120}?)\s+(?:QTD(?:E)?\.?|QUANTIDADE)\s*[:=]\s*(\d{1,6})(?:[,.]0+)?\s*(UN|UND|UNID|UNIDADE|CX|CAIXA)\s*$/i);if(!m||!root.FarmaGS1.gtin(m[1]))continue;const found=r.find(x=>x.code===m[1]);if(found){if(!found.qty){found.qty=m[3];found.unit=m[4]}}else r.push({name:m[2],code:m[1],qty:m[3],unit:m[4],lot:'',expiry:'',ocrSuggestion:true,sourceFields:{linha:l}})}ocrFinancial(text,r);const table=danfeTable(text);if(table.table&&table.rows.length){r.splice(0,r.length,...table.rows);}const header=fiscalHeader(text);if(!existing.meta.supplier)existing.meta.supplier=header.supplier;if(!existing.meta.number)existing.meta.number=header.number;if(!existing.meta.carrier)existing.meta.carrier=header.carrier;if(!existing.meta.issued)existing.meta.issued=header.issued;let recipient=unique(text,/^\s*(?:Destinat[aá]rio|Raz[aã]o Social do Destinat[aá]rio)\s*[:\-]\s*(.{3,180})$/i),recipientCNPJ=unique(text,/^\s*CNPJ\s+(?:do\s+)?Destinat[aá]rio\s*[:\-]\s*([0-9./-]+)\s*$/i);recipient=recipient||header.recipient;recipientCNPJ=recipientCNPJ||header.recipientCNPJ;const normalized=norm(text),start=normalized.search(/DESTINATARIO\s*(?:REMETENTE)?/),part=start>=0?normalized.slice(start,start+1200).split(/CALCULO DO IMPOSTO|TRANSPORTADOR|DADOS DOS PRODUTOS|FATURA/)[0]:'';if(!recipient&&expected.legal_name&&part.includes(norm(expected.legal_name)))recipient=expected.legal_name;if(!recipientCNPJ&&expected.cnpj&&part.replace(/\D/g,'').includes(expected.cnpj))recipientCNPJ=expected.cnpj;if(recipient&&header.carrier&&norm(recipient)===norm(header.carrier))recipient='';if(recipientCNPJ&&header.carrierCNPJ&&recipientCNPJ===header.carrierCNPJ)recipientCNPJ='';if(recipient&&!/\p{L}{3,}/u.test(recipient))recipient='';const key=existing.meta.key;if(key&&root.FarmaOCR.keyValid(key)&&!existing.meta.number)existing.meta.number=String(Number(key.slice(25,34)));existing.meta.fiscal={version:1,recipient,recipientCNPJ,carrierCNPJ:header.carrierCNPJ,supplierCNPJ:unique(text,/^\s*CNPJ\s+(?:do\s+)?(?:Emitente|Fornecedor)\s*[:\-]\s*([0-9./-]+)\s*$/i)||header.supplierCNPJ||(key&&root.FarmaOCR.keyValid(key)?key.slice(6,20):''),header:{'valor total':unique(text,/(?:V\.?\s*TOTAL DA NOTA|VALOR TOTAL DA NOTA)\s*[:\-]?\s*([0-9.,]+)\s*$/i)},lines:[]};return {meta:existing.meta,rows:r,diagnostics:{table:table.table,unread:table.unread,textChars:String(text??'').trim().length}}}
function sectioned(headerText,tableText,codes,products,expected={}){const h=ocr(headerText,codes,[],expected),t=danfeTable(tableText);return {meta:h.meta,rows:t.rows,diagnostics:{table:t.table,unread:t.unread,textChars:String(headerText).length+String(tableText).length,sectioned:true}}}
// Recover only visible candidate descriptions from a focused product crop.
// Do not infer a GTIN, amount, lot, or date from corrupted OCR. The source is retained.
function draftProductRows(text){
 const rows=[];
 for(const raw of String(text||'').split(/\r?\n/)){
  const line=raw.trim().replace(/^[|[\] ]+/,'').replace(/\|/g,' ').replace(/\s+/g,' ');
  const m=line.match(/^([A-Z0-9]{3,16})\s+(.{5,180})$/i);if(!m)continue;
  if(/^(?:DADOS|PADOS|CODIGO|DESCRICAO|NCM|CHAVE|VALOR|TOTAL|LOTE|NOTA|FATURA|CNPJ|DATA)$/i.test(norm(m[1])))continue;
  const body=m[2],size=body.match(/\b\d[\d.,ºoOsS]{0,5}\s*(?:M[LlIi1]|MG|MCG|KG|G|L|UN|CP|CAPS?)\b/i);
  if(!size||!/\p{L}{3}/u.test(body.slice(0,size.index)))continue;
  // An additional traceability/discount anchor is required, preventing loose
  // prose, addresses or monetary totals from becoming products.
  const tail=body.slice(size.index+size[0].length);
  if(!/(?:\b[LVQ]\s*[:.\-]?\s*\d|\bV\s*[:.\-]?\s*[0-9OIl]{5,}|%?\s*DN\s*[:.\-]?\s*[\dI]|%DN|LOTE|VALIDADE)/i.test(tail))continue;
  const name=body.slice(0,size.index+size[0].length).trim();
  if(!name||rows.length>=80)continue;
  rows.push({line:String(rows.length+1),name,code:'',supplierCode:/^\d{4,12}$/.test(m[1])?m[1]:'',qty:'',unit:'',lot:'',expiry:'',ocrSuggestion:true,draftOnly:true,sourceFields:{linha:raw,'codigo_lido':m[1],observacao:'Descrição parcial de OCR. Conferir identificação, quantidade, lote e validade. Nenhum valor presumido.'}});
 }
 return rows;
}
function recoverKey(meta,text,codes=[]){
 const candidates=[...new Set([meta.key,...root.FarmaOCR.invoiceKey(text,codes)].filter(k=>root.FarmaOCR.keyValid(k)))];
 if(candidates.length!==1)return {ok:false,conflict:candidates.length>1};
 const key=candidates[0],number=String(Number(key.slice(25,34))),cnpj=key.slice(6,20);
 if((meta.number&&Number(meta.number)!==Number(number))||(meta.fiscal.supplierCNPJ&&meta.fiscal.supplierCNPJ.replace(/\D/g,'')!==cnpj))return {ok:false,conflict:true};
 meta.key=key;meta.number=number;meta.fiscal.supplierCNPJ=cnpj;return {ok:true,conflict:false};
}
root.FarmaFiscal={norm,xml,ocr,label,ocrFinancial,danfeTable,fiscalDecimal,fiscalHeader,sectioned,draftProductRows,recoverKey};if(typeof module!=='undefined')module.exports=root.FarmaFiscal;
})(globalThis);
