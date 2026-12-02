/* Deterministic invoice parsing. Unread or ambiguous fields remain empty. */
(function(root){'use strict';const norm=x=>String(x??'').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
const direct=(el,k)=>Array.from(el?.children||[]).find(x=>x.localName===k);
const value=(el,k)=>direct(el,k)?.textContent?.trim()||'';
const all=(el,k)=>Array.from(el?.getElementsByTagNameNS('*',k)||[]);
function fields(el,prefix='',out={}){if(!el)return out;const children=Array.from(el.children||[]);if(!children.length){if(prefix)out[prefix]=el.textContent.trim();return out}const counts={};for(const c of children){const k=c.localName;counts[k]=(counts[k]||0)+1;fields(c,prefix?prefix+'.'+k+(counts[k]>1?'['+counts[k]+']':''):k+(counts[k]>1?'['+counts[k]+']':''),out)}return out}
function xml(source){if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('XML inválido.');const d=new DOMParser().parseFromString(source,'application/xml');if(d.querySelector('parsererror'))throw Error('XML inválido.');const inf=all(d,'infNFe');if(inf.length!==1)throw Error('Selecione exatamente uma NF-e.');const n=inf[0],ide=direct(n,'ide'),emit=direct(n,'emit'),dest=direct(n,'dest'),transp=direct(n,'transp'),carrier=direct(transp,'transporta'),total=direct(n,'total');const meta={key:(n.getAttribute('Id')||'').replace(/^NFe/,''),number:value(ide,'nNF'),supplier:value(emit,'xNome'),carrier:value(carrier,'xNome'),issued:value(ide,'dhEmi')||value(ide,'dEmi'),fiscal:{version:1,recipient:value(dest,'xNome'),recipientCNPJ:value(dest,'CNPJ'),supplierCNPJ:value(emit,'CNPJ'),carrierCNPJ:value(carrier,'CNPJ'),header:{...fields(ide,'ide'),...fields(emit,'emit'),...fields(dest,'dest'),...fields(transp,'transp'),...fields(total,'total'),...fields(direct(n,'cobr'),'cobr'),...fields(direct(n,'pag'),'pag'),...fields(direct(n,'infAdic'),'infAdic')},lines:[]}};const rows=[];for(const det of all(n,'det')){const p=direct(det,'prod'),base={line:det.getAttribute('nItem')||'',name:value(p,'xProd'),code:value(p,'cEAN'),qty:value(p,'qCom'),unit:value(p,'uCom'),supplierCode:value(p,'cProd'),lot:'',expiry:'',sourceFields:{...fields(p,'prod'),...fields(direct(det,'imposto'),'imposto'),...fields(direct(det,'infAdProd'),'infAdProd')}};const r=all(p,'rastro');if(r.length){const sum=r.reduce((a,x)=>a+Number(value(x,'qLote')),0);if(!Number.isFinite(sum)||Math.abs(sum-Number(base.qty))>1e-6)throw Error('Quantidades por lote divergem da linha '+base.line+'.');for(const x of r)rows.push({...base,qty:value(x,'qLote'),lot:value(x,'nLote'),expiry:value(x,'dVal')})}else rows.push(base)}if(!rows.length)throw Error('Nenhum item encontrado.');return {meta,rows}}
function unique(text,regex){const xs=[...new Set(String(text??'').split(/\r?\n/).map(l=>l.match(regex)?.[1]?.trim()).filter(Boolean))];return xs.length===1?xs[0]:''}
function label(text){const raw=String(text??'');const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const one=xs=>{const m=new Map(xs.filter(Boolean).map(x=>[norm(String(x)),x]));return m.size===1?[...m.values()][0]:''};const pick=(re,valid)=>one(lines.flatMap((line,i)=>{const m=line.match(re);if(!m)return [];const x=(m[1]||lines[i+1]||'').trim();return valid(x)?[x]:[]}));const name=pick(/^(?:produto|descri[cç][aã]o(?: do produto)?|medicamento)\s*[:=-]?\s*(.*)$/i,x=>x.length>=3&&x.length<=150&&!/^(lote|validade|fabricante|quantidade)\b/i.test(x));const lab=pick(/^(?:fabricante|laborat[oó]rio)\s*[:=-]?\s*(.*)$/i,x=>x.length>=2&&x.length<=150);const company=x=>x.length>=2&&x.length<=150&&!/^(?:fornecedor|distribuidora?|laborat[oó]rio|fabricante|lote|validade|cliente|produto|transportadora)\s*[:=]/i.test(x);const supplier=pick(/^(?:fornecedor)\s*[:=-]\s*(.*)$/i,company),distributor=pick(/^(?:distribuidor(?:a)?|distribui[cç][aã]o)\s*[:=-]\s*(.*)$/i,company);const lots=[...raw.matchAll(/\b(?:LOTE|LOT|BATCH)\s*[:=-]?\s*([A-Z0-9][A-Z0-9./-]{0,39})/gi)].map(m=>m[1]).filter(x=>! /^(VAL|VALIDADE|VENC|FAB)$/i.test(x));const dates=[...raw.matchAll(/\b(?:VALIDADE|VAL\.?|VENC(?:IMENTO)?\.?|EXP\.?)\s*[:=-]?\s*(\d{2}[\/.-]\d{2}[\/.-]\d{4}|\d{4}-\d{2}-\d{2})/gi)].map(m=>m[1].includes('/')?m[1]:/^\d{4}-/.test(m[1])?m[1]:m[1].replace(/[.-]/g,'/'));const quantities=[...raw.matchAll(/\b(?:(?:quantidade|qtd(?:e)?\.?|conte[uú]do)\s*(?:por\s+caixa)?\s*[:=-]?\s*|(?:caixa\s+com|cont[eé]m)\s+)(\d{1,5})\s*(?:embalagens|unidades|un\b|caixas pequenas|cx\b)/gi)].map(m=>Number(m[1])).filter(n=>n>0);const manufacture=one([...raw.matchAll(/\b(?:FABRICA[CÇ][AÃ]O|FAB\.?|MFG\.?)\s*[:=-]?\s*(\d{2}[\/.-]\d{2}[\/.-]\d{4}|\d{4}-\d{2}-\d{2}|\d{4}-\d{2}|\d{1,2}[\/.-](?:\d{4}|\d{2}))/gi)].map(m=>m[1]));return {name,lab,...(supplier?{supplier}:{}),...(distributor?{distributor}:{}),lot:one(lots),expiry:one(dates),perBox:one(quantities)||null,...(manufacture?{manufacture}:{})}}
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
function legacyDanfeTable(text){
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
/* Preloaded structural layouts, not tied to supplier identity. Sources and limitations:
   docs/LEITOR-FISCAL-LAYOUTS.md. Never infer fiscal quantities from a product name. */
const DANFE_LAYOUTS=Object.freeze([
 {id:'nfe55-padrao',label:'NF-e 55 — colunas usuais'},
 {id:'pmc-rastreio',label:'PMC e rastreabilidade em colunas'},
 {id:'ncm-antes-descricao',label:'NCM antes da descrição'},
 {id:'desconto-unitario',label:'Desconto unitário antes do total'},
 {id:'rastreio-descricao',label:'Rastreabilidade na descrição ou em linhas adicionais'}
]);
function fiscalLayout(text){
 const lines=String(text||'').split(/\r?\n/),idx=lines.findIndex((l,i)=>/\bNCM\s*(?:\/\s*SH)?\b/i.test(l)&&/\bCFOP\b/i.test(lines.slice(Math.max(0,i-1),i+3).join(' ')));
 if(idx<0)return null;
 const hdr=norm(lines.slice(Math.max(0,idx-1),idx+1).join(' ')+' '+lines.slice(idx+1,idx+3).filter(l=>!/\d{4}/.test(l)).join(' '));
 const ncm=hdr.indexOf('NCM'),desc=hdr.indexOf('DESCRICAO');
 const before=ncm>=0&&desc>=0&&ncm<desc;
 const pmc=/\bPMC\b/.test(hdr),discount=/\b(?:VALOR|VR|V) DESC(?:ONTO)? UN(?:ITARIO|IT)?\b/.test(hdr);
 return {id:before?'ncm-antes-descricao':discount?'desconto-unitario':pmc?'pmc-rastreio':'nfe55-padrao',before,pmc,discount,idx};
}
function traceFields(row,raw){
 const texts=String(raw||'');const lot=[...texts.matchAll(/\b(?:N[UÚ]MERO DO LOTE|LOTE|LOT|L)\s*[:.=]\s*([A-Z0-9][A-Z0-9./-]{0,39})/gi)].map(m=>m[1]);
 const date=[...texts.matchAll(/\b(?:VALIDADE|VAL|VENCIMENTO|VENC|V)\s*[:.=]+\s*(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})(?!\d)/gi)].map(m=>m[1]);
 const fab=[...texts.matchAll(/\b(?:FABRICA[CÇ][AÃ]O|FABR|FAB)\s*[:.=]+\s*(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})/gi)].map(m=>m[1]);
 const qs=[...texts.matchAll(/\b(?:QTDE|QTD|Q)\s*[:.=]\s*(\d[\d.,]*)/gi)].map(m=>fiscalDecimal(m[1]));
 const unique=a=>[...new Set(a.filter(x=>x!==null))];
 const l=unique([row.lot,...lot].filter(Boolean)),d=unique([row.expiry,...date].filter(Boolean)),q=unique(qs);
 const validDate=s=>{const m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/),z=m?m[3]+'-'+m[2]+'-'+m[1]:s;const t=new Date(z+'T00:00:00Z');return !Number.isNaN(t.valueOf())&&t.toISOString().slice(0,10)===z};
 if(row.traceAmbiguous||l.length>1||d.length>1||lot.length>1||date.length>1||q.length>1||(q.length===1&&(!row.qty||Math.abs(q[0]-Number(row.qty))>1e-6))||(d.length&&!validDate(d[0]))){row.lot='';row.expiry='';row.traceAmbiguous=true;return false}
 row.lot=l[0]||'';row.expiry=d[0]||'';if(fab.length===1&&validDate(fab[0]))row.sourceFields['prod.dFab']=fab[0];if(lot.length||date.length||fab.length)row.sourceFields.rastreio=texts;return true;
}
function variantTable(text,profile){
 const lines=String(text||'').split(/\r?\n/),rows=[];let unread=0,buffer='',last=null,trace=[];
 const flush=()=>{if(last&&trace.length&&!traceFields(last,trace.join(' ')))unread++;trace=[]};
 const end=/^(?:DADOS ADICIONAIS|INFORMACOES COMPLEMENTARES|RESERVADO AO FISCO|CALCULO DO ISSQN)/;
 const header=/\b(?:NCM|CFOP|DESCRICAO DO PRODUTO|VALOR UNITARIO)\b/;
 // Anchor numeric fiscal columns. Supplier code is never assumed to be GTIN.
 const after=/^([A-Z0-9][A-Z0-9._/-]{0,29})\s+(.{3,260}?)\s+(\d{8})\s+(\d{2,3})\s+([123567]\d{3})\s+([A-Z]{1,6})\s+([\d.,]+(?:\s+[\d.,]+)+)(?:\s+[%\d., -]+)?$/i;
 const before=/^([A-Z0-9][A-Z0-9._/-]{0,29})\s+(\d{8})\s+(.{3,260}?)\s+(\d{2,3})\s+([123567]\d{3})\s+([A-Z]{1,6})\s+([\d.,]+(?:\s+[\d.,]+)+)(?:\s+[%\d., -]+)?$/i;
 for(const raw of lines.slice(profile.idx+1)){
  let line=raw.replace(/\|/g,' ').trim();if(!line)continue;const n=norm(line);
  if(end.test(n)){flush();break}
  if(header.test(n)&&!/^\d/.test(line))continue;
  let m=(profile.before?before:after).exec(line);
  if(!m&&buffer){const joined=buffer+' '+line;m=(profile.before?before:after).exec(joined);if(m)line=joined}
  if(m){
   flush();buffer='';let description=m[profile.before?3:2],ncm=m[profile.before?2:3],vals=m[7].trim().split(/\s+/).map(fiscalDecimal),i=profile.pmc?1:0;
   const q=vals[i],u=vals[i+1],discount=profile.discount?vals[i+2]:0,total=vals[i+(profile.discount?3:2)];
   const valid=[q,u,discount,total].every(Number.isFinite)&&q>0&&u>=0&&discount>=0&&discount<=u&&total>=0&&Math.abs(q*(u-discount)-total)<=Math.max(.02,q*.0001);
   const name=description.split(/\s+(?:[-–]\s*)?(?:N[UÚ]MERO DO LOTE|LOTE|LOT|L)\s*[:.=]/i)[0].trim();
   if(!name||!/\p{L}{2}/u.test(name)){unread++;last=null;continue}
   last={line:String(rows.length+1),name,code:'',supplierCode:m[1],qty:valid?String(q):'',unit:m[6].toUpperCase(),lot:'',expiry:'',ocrSuggestion:true,sourceFields:{linha:line,'prod.cProd':m[1],'prod.xProd':name,'prod.NCM':ncm,'prod.CFOP':m[5],'prod.uCom':m[6].toUpperCase(),layout:profile.id}};
   if(valid){Object.assign(last.sourceFields,{'prod.qCom':String(q),'prod.vUnCom':String(u),'prod.vProd':String(total)});if(profile.discount)last.sourceFields['desconto unitario lido']=String(discount);}
   else{last.draftOnly=true;unread++}if(profile.pmc&&Number.isFinite(vals[0]))last.sourceFields.PMC=String(vals[0]);
   trace=[description];rows.push(last);continue;
  }
  if(last&&/^(?:LOTE|LOT|L\s*[:.]|VAL(?:IDADE)?\s*[:.]|VENC(?:IMENTO)?[.: ]|FAB(?:RICA[CÇ][AÃ]O)?[.: ]|QTDE?[.: ]|Q\s*[:.])/i.test(line)){trace.push(line);continue}
  if(/^[A-Z0-9][A-Z0-9._/-]{0,29}\s+.{3,260}$/i.test(line)&&/^\d/.test(line)&&/\p{L}{2}/u.test(line)){flush();if(buffer)unread++;buffer=line;last=null;continue}
  if(buffer){unread++;buffer=''}
 }
 flush();if(buffer)unread++;return {rows,unread,table:true,layout:profile.id};
}
function danfeTable(text){
 const source=String(text||'');
 // A repeated product section is a new table, not a reason to discard subsequent pages.
 const sections=source.split(/(?=^[ \t]*(?:CONTINUA[CÇ][AÃ]O (?:DOS|DO) |DADOS (?:DOS|DO) )PRODUTOS?(?:[ \t]*[/ ]|[ \t]*$))/gmi);
 const segments=sections.length>1?sections.filter(s=>fiscalLayout(s)): [source];
 const all=[];let unread=0,table=false,layouts=[];
 for(const segment of segments.length?segments:[source]){
  const profile=fiscalLayout(segment);
  // Use the variant engine for header-declared column changes, otherwise retain
  // the regression-tested original parser and enrich inline traceability.
  let result=profile&&(profile.before||profile.discount)?variantTable(segment,profile):legacyDanfeTable(segment);
  if(profile&&!profile.before&&!profile.discount&&!profile.pmc){
   const richer=variantTable(segment,profile);
   // Prefer the stricter parser unless the alternative adds traceability to the same complete rows.
   if(richer.rows.length===result.rows.length&&richer.rows.length&&richer.rows.every((r,i)=>r.supplierCode===result.rows[i].supplierCode&&r.qty===result.rows[i].qty)&&richer.rows.filter(r=>r.lot&&r.expiry).length>result.rows.filter(r=>r.lot&&r.expiry).length)result=richer;
  }
  for(const row of result.rows){
   const old=row.name;
   if(/\s+(?:LOTE|LOT)\s*[:.=]/i.test(old)){row.name=old.split(/\s+(?:[-–]\s*)?(?:LOTE|LOT)\s*[:.=]/i)[0].trim();if(!traceFields(row,old))result.unread++;}
   row.line=String(all.length+1);all.push(row);
  }
  unread+=result.unread;table=table||result.table;if(result.table)layouts.push(result.layout||profile?.id||'nfe55-padrao');
 }
 return {rows:all,unread,table,layouts:[...new Set(layouts)]};
}
/* Candidate installments only from an explicitly labelled billing section.
   Do not treat a payment method or due date as proof of settlement. */
function billingDate(raw){const m=String(raw||'').match(/^(\d{2})\/(\d{2})\/(\d{4})$/),s=m?m[3]+'-'+m[2]+'-'+m[1]:String(raw||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===s?s:''}
function billingCents(raw,xml=false){const s=String(raw??'').trim();if(xml&&!/^\d{1,12}(?:\.\d{1,2})?$/.test(s)||!xml&&!/^(?:\d{1,12}|\d{1,3}(?:\.\d{3})+),\d{2}$/.test(s))return null;const n=Number(xml?s:s.replace(/\./g,'').replace(',','.'));const v=Math.round(n*100);return Number.isSafeInteger(v)&&v>0?v:null}
function billingOCR(text){
 const lines=String(text||'').split(/\r?\n/),i=lines.findIndex(l=>/^(?:FATURA|DUPLICATAS?|TITULOS)(?:\s|$)/.test(norm(l)));if(i<0)return {};
 const out={},seen=new Set();let count=0;for(const l of lines.slice(i+1,i+31)){
  if(/^(?:CALCULO DO IMPOSTO|TRANSPORTADOR|DADOS DO[S]? PRODUTOS?|DADOS ADICIONAIS|INFORMACOES COMPLEMENTARES)/.test(norm(l)))break;
  const re=/(?:^|\s)([A-Z0-9][A-Z0-9./-]{0,19})\s+(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})\s+((?:\d{1,12}|\d{1,3}(?:\.\d{3})+),\d{2})(?=\s|$)/gi;
  const matches=[...l.matchAll(re)];if(!matches.length)continue;
  const residue=l.replace(re,' ').replace(/[\s|]+/g,'');if(residue)continue;
  for(const m of matches){const due=billingDate(m[2]),amount=billingCents(m[3]);if(!due||!amount||seen.has(m[1]))return {};seen.add(m[1]);if(++count>60)return {};const p='cobr.dup'+(count===1?'':'['+count+']');Object.assign(out,{[p+'.nDup']:m[1],[p+'.dVenc']:due,[p+'.vDup']:(amount/100).toFixed(2)});}
 }
 return count?{...out,'cobr.origem':'ocr_candidato'}:{};
}
function billingSummary(header={}){
 const installments=[],seen=new Set();for(const k of Object.keys(header)){const m=k.match(/^(cobr\.dup(?:\[\d+\])?)\.dVenc$/);if(!m)continue;const p=m[1],id=String(header[p+'.nDup']||'').trim(),due=billingDate(header[k]),amount=billingCents(header[p+'.vDup'],true);if(!id||!due||!amount||seen.has(id))return {installments:[],totalCents:null,source:'ambiguous'};seen.add(id);installments.push({id,due,amountCents:amount});}
 const total=header['total.ICMSTot.vNF']?billingCents(header['total.ICMSTot.vNF'],true):billingCents(header['valor total']);
 return {installments,totalCents:total,source:header['cobr.origem']==='ocr_candidato'?'ocr_candidato':'xml_origem',installmentSum:installments.reduce((s,r)=>s+r.amountCents,0)};
}
function ocr(text,codes,products,expected={}){const existing=root.FarmaOCR.invoice(text,codes,products),r=existing.rows.map(x=>({...x,sourceFields:{}}));const lines=String(text??'').split(/\r?\n/);for(const l of lines){const m=l.match(/^\s*(\d{8}|\d{12,14})\s+(.{3,120}?)\s+(?:QTD(?:E)?\.?|QUANTIDADE)\s*[:=]\s*(\d{1,6})(?:[,.]0+)?\s*(UN|UND|UNID|UNIDADE|CX|CAIXA)\s*$/i);if(!m||!root.FarmaGS1.gtin(m[1]))continue;const found=r.find(x=>x.code===m[1]);if(found){if(!found.qty){found.qty=m[3];found.unit=m[4]}}else r.push({name:m[2],code:m[1],qty:m[3],unit:m[4],lot:'',expiry:'',ocrSuggestion:true,sourceFields:{linha:l}})}ocrFinancial(text,r);const table=danfeTable(text);if(table.table&&table.rows.length){r.splice(0,r.length,...table.rows);}const header=fiscalHeader(text);if(!existing.meta.supplier)existing.meta.supplier=header.supplier;if(!existing.meta.number)existing.meta.number=header.number;if(!existing.meta.carrier)existing.meta.carrier=header.carrier;if(!existing.meta.issued)existing.meta.issued=header.issued;let recipient=unique(text,/^\s*(?:Destinat[aá]rio|Raz[aã]o Social do Destinat[aá]rio)\s*[:\-]\s*(.{3,180})$/i),recipientCNPJ=unique(text,/^\s*CNPJ\s+(?:do\s+)?Destinat[aá]rio\s*[:\-]\s*([0-9./-]+)\s*$/i);recipient=recipient||header.recipient;recipientCNPJ=recipientCNPJ||header.recipientCNPJ;const normalized=norm(text),start=normalized.search(/DESTINATARIO\s*(?:REMETENTE)?/),part=start>=0?normalized.slice(start,start+1200).split(/CALCULO DO IMPOSTO|TRANSPORTADOR|DADOS DOS PRODUTOS|FATURA/)[0]:'';if(!recipient&&expected.legal_name&&part.includes(norm(expected.legal_name)))recipient=expected.legal_name;if(!recipientCNPJ&&expected.cnpj&&part.replace(/\D/g,'').includes(expected.cnpj))recipientCNPJ=expected.cnpj;if(recipient&&header.carrier&&norm(recipient)===norm(header.carrier))recipient='';if(recipientCNPJ&&header.carrierCNPJ&&recipientCNPJ===header.carrierCNPJ)recipientCNPJ='';if(recipient&&!/\p{L}{3,}/u.test(recipient))recipient='';const key=existing.meta.key;if(key&&root.FarmaOCR.keyValid(key)&&!existing.meta.number)existing.meta.number=String(Number(key.slice(25,34)));existing.meta.fiscal={version:1,recipient,recipientCNPJ,carrierCNPJ:header.carrierCNPJ,supplierCNPJ:unique(text,/^\s*CNPJ\s+(?:do\s+)?(?:Emitente|Fornecedor)\s*[:\-]\s*([0-9./-]+)\s*$/i)||header.supplierCNPJ||(key&&root.FarmaOCR.keyValid(key)?key.slice(6,20):''),header:{'valor total':unique(text,/(?:V\.?\s*TOTAL DA NOTA|VALOR TOTAL DA NOTA)\s*[:\-]?\s*([0-9.,]+)\s*$/i),...billingOCR(text)},lines:[]};return {meta:existing.meta,rows:r,diagnostics:{table:table.table,layouts:table.layouts,unread:table.unread,textChars:String(text??'').trim().length}}}
function sectioned(headerText,tableText,codes,products,expected={}){const h=ocr(headerText,codes,[],expected),t=danfeTable(tableText);return {meta:h.meta,rows:t.rows,diagnostics:{table:t.table,layouts:t.layouts,unread:t.unread,textChars:String(headerText).length+String(tableText).length,sectioned:true}}}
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
root.FarmaFiscal={norm,xml,ocr,label,ocrFinancial,danfeTable,fiscalDecimal,fiscalHeader,sectioned,draftProductRows,recoverKey,DANFE_LAYOUTS,fiscalLayout,billingOCR,billingSummary};if(typeof module!=='undefined')module.exports=root.FarmaFiscal;
})(globalThis);
