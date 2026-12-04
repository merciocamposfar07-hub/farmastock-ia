const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
const check=s=>String((10-[...s].reverse().reduce((n,c,i)=>n+Number(c)*(i%2?1:3),0)%10)%10);
export const valid=s=>/^(?:\d{8}|\d{12,14})$/.test(s)&&check(s.slice(0,-1))===s.at(-1);
const unique=a=>[...new Set(a)];
export function normalizeReceiptLabel(item,text='',single=true){
 const x={...item},warnings=[];
 const literal=norm([x.quantityLabel||'',single?text:''].join('\n'));
 const pattern=/(?:\bUNID(?:ADES)?\s*[/.-]\s*CX\b|\b(?:EMBALAGENS|UNIDADES|UNID)\s+(?:COMERCIAIS\s+)?POR\s+CAIXA\b|\b(?:QTD\.?|QUANTIDADE)\s*\(\s*UN\s*\)|\bCONTEUDO\s+POR\s+CAIXA\b)\s*[:=.-]?\s*(\d{1,5})(?!\d)/g;
 const quantities=unique([...literal.matchAll(pattern),...literal.matchAll(/\b(?:QUANTIDADE|QTD\.?)\s*[:=]?\s*(\d{1,5})\s*UN\b/g),...literal.matchAll(/\bCAIXA\s+COM\s*[:=.-]?\s*(\d{1,5})\s*(?:CT|CARTUCHOS?|EMBALAGENS(?:\s+COMERCIAIS)?)\b/g)].map(m=>Number(m[1])).filter(n=>n>0));
 x.perBox=quantities.length===1?quantities[0]:null;
 if(x.perBox===null)warnings.push('Quantidade por caixa sem evidência inequívoca; confira o campo na etiqueta.');
 else if(item.perBox&&item.perBox!==x.perBox)warnings.push('Quantidade por caixa corrigida pela legenda impressa; confira '+x.perBox+'.');
 // Printed quantity is never physical number of boxes delivered.
 x.boxes=null;
 const description=norm([x.name,x.presentation,x.presentationLabel].join(' '));
 const pack=unique([...description.matchAll(/(?:\bC\s*\/\s*(\d{1,4})\s*(?:COMP(?:RIMIDOS?)?|CAPS(?:ULAS?)?|GEN\b|$)|\b(\d{1,4})\s*(?:COMP(?:RIMIDOS?)?|CAPS(?:ULAS?)?)\b)/g)].map(m=>Number(m[1]||m[2])).filter(n=>n>0));
 const bl=[...description.matchAll(/\bBL\s*(\d{1,3})\s*X\s*(\d{1,4})\b/g)].map(m=>Number(m[1])*Number(m[2]));const allPack=unique([...pack,...bl]);x.unitsPerPack=allPack.length===1?allPack[0]:null;
 const evidence=norm([x.classificationLabel||'',single?text:'',x.presentation].join(' '));
 x.classification=/\bGENERICOS?\b|\bMEDICAMENTO\s+GENERICO\b|\bC\s*\/\s*\d+\s*GEN\b/.test(evidence)?'Genérico':'';
 const codes=unique([String(x.ean||''),String(x.logisticGTIN||''),...((single?text:'').matchAll(/\(01\)\s*(\d{14})(?!\d)/g))].map(v=>Array.isArray(v)?v[1]:v).filter(valid));
 const logistics=codes.filter(c=>c.length===14&&!c.startsWith('0'));
 const commercial=unique(codes.filter(c=>c.length===13||c.length===12||c.length===8||c.length===14&&c.startsWith('0')).map(c=>c.length===14?c.slice(1):c));
 x.logisticGTIN=logistics.length===1?logistics[0]:'';
 x.ean=commercial.length===1?commercial[0]:'';
 // Retain the literal manufacturer barcode separately; no GTIN or shipment conversion.
 const distributor=norm(x.distributor).replace(/[^A-Z0-9]/g,'');
 const acripel=distributor==='ACRIPELPE'||distributor==='ACRIPEL';
 const shipment=String(x.distributionShipment||'').trim(),volume=String(x.distributionVolume||'').trim(),barcode=String(x.distributionBarcode||'').trim();
 // Separate the distributor's barcode from EAN and the manufacturer's nonunique GTIN.
 const logisticsSerial=acripel&&/^\d{8}$/.test(shipment)&&/^\d{4}$/.test(volume)&&Number(volume)>0&&/^\d{12}0$/.test(barcode)&&barcode.slice(0,12)===shipment+volume?barcode:'';
 const serial=String(x.boxSerial||'').trim().toUpperCase();
 x.boxSerial=logisticsSerial||(/^[A-Z0-9][A-Z0-9.-]{5,79}$/.test(serial)&&serial!==x.ean&&serial!==x.logisticGTIN&&!valid(serial)&&!(acripel&&/^\d{13}$/.test(serial))?serial:'');if(logisticsSerial&&x.ean===logisticsSerial)x.ean='';if(acripel&&barcode&&!logisticsSerial)warnings.push('Código Acripel sem confirmação da remessa e do volume; confira a etiqueta.');
 const body=x.logisticGTIN.slice(1,-1);
 x.commercialCandidate=x.logisticGTIN&&/^[1-8]/.test(x.logisticGTIN)?body+check(body):'';
 if(!x.ean&&x.logisticGTIN)warnings.push('GTIN logístico separado; EAN comercial exige confirmação no catálogo ou na embalagem.');
 return {...x,quantityWarnings:warnings};
}
