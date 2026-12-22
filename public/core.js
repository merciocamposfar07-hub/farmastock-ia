(function(root){
'use strict';
const int=(x)=>{const n=Number(x);if(x===''||!Number.isSafeInteger(n)||n<0)throw Error('Informe uma quantidade inteira não negativa.');return n};
const conversionReady=p=>['perBox','stripsPerPack','pillsPerStrip'].every(k=>Number.isSafeInteger(p[k])&&p[k]>0);
const physicalStock=p=>['closed','open','loose','shelf','strips','depotStrips'].some(k=>Number(p[k])>0);
const balance=p=>conversionReady(p)?((p.closed*p.perBox+p.open+p.loose+p.shelf)*p.stripsPerPack+p.strips+(p.depotStrips||0))*p.pillsPerStrip:null;
function validate(p){for(const k of ['closed','open','loose','shelf','strips','min','target'])int(p[k]);int(p.depotStrips??0);for(const k of ['perBox','stripsPerPack','pillsPerStrip']){if(p.manualInventory&&p[k]===null)continue;if(int(p[k])<1)throw Error('Conversão inválida.');}if(p.target<p.min)throw Error('Conversões ou limites inválidos.');if(p.openBoxes!=null){if(!Array.isArray(p.openBoxes)||p.openBoxes.length>1000||p.openBoxes.some(n=>!Number.isSafeInteger(n)||n<1)||p.openBoxes.reduce((a,b)=>a+b,0)!==p.open)throw Error('Conversão de caixas abertas inválida.');}return p}
function move(original,type,n,unit,channel){if(!conversionReady(original)){if(original.manualInventory&&type==='receive'&&['box','open','pack','shelf'].includes(unit)){n=int(n);if(!n)throw Error('Quantidade deve ser maior que zero.');const p={...original,openBoxes:original.openBoxes?.slice()??null},k={box:'closed',open:'open',pack:'loose',shelf:'shelf'}[unit];p[k]+=n;if(unit==='open'&&p.openBoxes)p.openBoxes.push(n);return validate(p);}throw Error('Conversões a conferir; registre a contagem física ou complete o cadastro.');}const p={...original};if(p.openBoxes!=null)p.openBoxes=[...p.openBoxes];else if(!p.open)p.openBoxes=[];n=int(n);if(!n)throw Error('Quantidade deve ser maior que zero.');const before=balance(p);let change=0;
if(type==='receive'){if(unit==='box'){p.closed+=n;change=n*p.perBox*p.stripsPerPack*p.pillsPerStrip}else if(unit==='open'){p.open+=n;if(p.openBoxes!=null)p.openBoxes.push(n);change=n*p.stripsPerPack*p.pillsPerStrip}else if(unit==='pack'||unit==='shelf'){p[unit==='shelf'?'shelf':'loose']+=n;change=n*p.stripsPerPack*p.pillsPerStrip}else if(unit==='strip'||unit==='depotStrip'){if(!p.fraction)throw Error('Apresentação não confirmada para fracionamento.');const k=unit==='strip'?'strips':'depotStrips';p[k]=(p[k]||0)+n;change=n*p.pillsPerStrip}else throw Error('Unidade inválida.');}
else if(type==='replenish'&&unit==='strip'){if(!p.fraction||n>(p.depotStrips||0))throw Error('Cartelas insuficientes no depósito.');p.depotStrips-=n;p.strips+=n;}
else if(type==='transferBack'){if(unit==='pack'){if(n>p.shelf)throw Error('Prateleira comercial insuficiente.');p.shelf-=n;p.loose+=n;}else if(unit==='strip'){if(!p.fraction||n>p.strips)throw Error('Cartelas insuficientes na prateleira comercial.');p.strips-=n;p.depotStrips=(p.depotStrips||0)+n;}else throw Error('Unidade inválida.');}
else if(type==='replenish'){if(unit!=='pack')throw Error('Unidade inválida.');if(n>p.open+p.loose+p.closed*p.perBox)throw Error('Depósito insuficiente.');const fromLoose=Math.min(n,p.loose);p.loose-=fromLoose;let rem=n-fromLoose;if(rem>p.open){const boxes=Math.ceil((rem-p.open)/p.perBox);p.closed-=boxes;p.open+=boxes*p.perBox;const residual=p.open-rem;p.openBoxes=residual?[residual]:[]}else if(p.openBoxes!=null){let left=rem;p.openBoxes=p.openBoxes.map(v=>{const take=Math.min(left,v);left-=take;return v-take}).filter(Boolean)}p.open-=rem;if(!p.open)p.openBoxes=[];p.shelf+=n;}
else if(type==='openpack'){if(!p.fraction)throw Error('Apresentação não confirmada para fracionamento.');if(n>p.shelf)throw Error('Prateleira insuficiente.');p.shelf-=n;p.strips+=n*p.stripsPerPack;}
else if(type==='sell'){if(p.popular==='yes'&&!['popular','commercial'].includes(channel))throw Error('Escolha a modalidade.');if(p.popular!=='yes'&&channel==='popular')throw Error('Habilitação não confirmada.');if(unit==='pack'){if(n>p.shelf)throw Error('Saldo insuficiente na prateleira.');p.shelf-=n;change=-n*p.stripsPerPack*p.pillsPerStrip}else if(unit==='strip'){if(!p.fraction)throw Error('Apresentação não confirmada para fracionamento.');if(n>p.strips)throw Error('Cartelas insuficientes. Registre a abertura de embalagem primeiro.');p.strips-=n;change=-n*p.pillsPerStrip}else throw Error('Unidade inválida.');}
else if(['loss','return'].includes(type)){const factors={box:p.perBox*p.stripsPerPack*p.pillsPerStrip,loose:p.stripsPerPack*p.pillsPerStrip,shelf:p.stripsPerPack*p.pillsPerStrip,strip:p.pillsPerStrip,depotStrip:p.pillsPerStrip,open:p.stripsPerPack*p.pillsPerStrip};const keys={box:'closed',loose:'loose',shelf:'shelf',strip:'strips',depotStrip:'depotStrips',open:'open'};const k=keys[unit];if(!k||(p[k]??0)<n)throw Error('Saldo insuficiente ou unidade inválida.');p[k]-=n;if(unit==='open'&&p.openBoxes!=null){let left=n;p.openBoxes=p.openBoxes.map(v=>{const take=Math.min(left,v);left-=take;return v-take}).filter(Boolean)}if(!p.open)p.openBoxes=[];change=-n*factors[unit];}
else throw Error('Operação desconhecida.');if(p.strips!==original.strips){if(type==='openpack'&&original.shelfOpenPacks!=null)p.shelfOpenPacks=original.shelfOpenPacks+n;else delete p.shelfOpenPacks;}validate(p);if(balance(p)!==before+change)throw Error('Erro de consistência.');return p}
function calc(dose,interval,days,pack,start){dose=Number(dose);interval=Number(interval);days=int(days);pack=int(pack);start=int(start);if(!Number.isFinite(dose)||dose<=0||![4,6,8,12,24].includes(interval)||!days||!pack||start>23)throw Error('Parâmetros inválidos.');const daily=dose*24/interval,total=daily*days;return {daily,total,boxes:Math.ceil(total/pack),hours:Array.from({length:24/interval},(_,i)=>String((start+i*interval)%24).padStart(2,'0')+':00')}}

// Capacity comes from a confirmed observed count or a reviewed visual estimate.
// Demand only changes the suggestion, never the physical stock or the capacity.
function shelfPolicy(g,forecast){
 const configuredMin=Number(g.min)||1,configuredTarget=Math.max(Number(g.target)||2,configuredMin+1);
 if(!g.profile)return {min:configuredMin,target:configuredTarget,capacity:null,adaptive:false};
 const cap=Math.max(g.shelf||0,g.profile.capacity);
 const demand=forecast&&forecast.days>=7&&forecast.demandReady!==false?(Number.isFinite(forecast.dailyPacks)?Math.max(0,forecast.dailyPacks):Number.isFinite(forecast.daily)&&g.base>0?Math.max(0,forecast.daily/g.base):null):null;
 const target=demand===null?cap:Math.min(cap,Math.max(1,Math.ceil(demand*3)));
 const min=demand===null?Math.min(target,Math.max(1,Math.ceil(target*.4))):Math.min(target,Math.max(1,Math.ceil(demand)));
 return {min,target,capacity:cap,adaptive:demand!==null,source:g.profile.source};
}
function latestShelfProfile(current,p){const candidate=p.shelfProfile;if(!candidate||!Number.isSafeInteger(candidate.capacity)||candidate.capacity<1||candidate.capacity>10000||!Number.isFinite(Date.parse(candidate.observedAt)))return current;return !current||candidate.observedAt>current.observedAt||candidate.observedAt===current.observedAt&&candidate.capacity>current.capacity?candidate:current;}
// A physical inventory confirmation is independent of the numeric balance and of capacity.
function shelfConfirmed(p){return Number.isFinite(Date.parse(p.shelfConfirmedAt||''))||!!latestShelfProfile(null,p);}
// Presentation is a display/control hint; it never changes inventory or conversion factors.
// A tablet/capsule name alone does not prove a blister package (it can be a bottle).
function stockUnitProfile(p={}){
 const label=[p.form,p.presentation,p.name].filter(Boolean).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const rules=[
  [/\b(?:sprays?|spray nasal|spray oral)\b/,' de spray'],
  [/\b(?:aerossol|aerosol|aerossois|inalador|inaladores)\b/,' de aerossol'],
  [/\bgotas?\b/,' de gotas'],
  [/\b(?:xaropes?)\b/,' de xarope'],
  [/\b(?:suspensao|solucao|solucoes|emulsao)\b/,' de solução/suspensão'],
  [/\b(?:pomadas?)\b/,' de pomada'],
  [/\b(?:cremes?)\b/,' de creme'],
  [/\b(?:gel|geis)\b/,' de gel'],
  [/\b(?:ampolas?|injetavel|injetaveis|frasco.?ampola)\b/,' de injetável'],
  [/\b(?:frascos?|garrafas?|potes?)\b/,' em frasco'],
  [/\b(?:saches?|envelopes?)\b/,' em sachê'],
  [/\b(?:bisnagas?|tubos?)\b/,' em tubo'],
  [/\b(?:supositorios?|ovulos?|adesivos?|pens?|canetas?)\b/,''],
  [/\b(?:fraldas?|absorventes?|sabonetes?|shampoos?|condicionadores?|seringas?|escovas?|dentifricios?)\b/,'']
 ];
 const matched=rules.find(([pattern])=>pattern.test(label)),explicit=/\b(?:cartelas?|blisters?|blisteres?)\b/.test(label),solid=/\b(?:comprimidos?|comp|capsulas?|caps|drageas?)\b/.test(label);
 const positive=Number(p.strips)>0||Number(p.depotStrips)>0;
 const cartelas=!matched&&(p.fraction===true||explicit||solid&&positive);
 return {suffix:matched?.[1]||'',cartelas,incompatible:!!matched,conflict:positive&&!cartelas};
}

// Package-level intelligence must not depend on optional unit conversion when
// there are no strips to convert. Unknown physical counts remain unknown.
function stockPackSnapshot(p){
 const unit=stockUnitProfile(p),missing=k=>p[k]==null||p.manualUncounted?.includes(k);
 const depotMissing=['closed','open','loose'].some(missing)||Number(p.closed)>0&&!(Number(p.perBox)>0);
 const shelfMissing=missing('shelf');
 const depot=depotMissing?null:Number(p.closed)*Number(p.perBox||0)+Number(p.open)+Number(p.loose);
 const shelf=shelfMissing?null:Number(p.shelf);
 const stripCount=Number(p.strips||0)+Number(p.depotStrips||0);
 const stripsMissing=unit.cartelas&&(missing('strips')||p.manualUncounted?.includes('depotStrips'))||unit.conflict;
 const packs=depot===null||shelf===null||stripsMissing||stripCount>0&&!(Number(p.stripsPerPack)>0)?null:depot+shelf+(stripCount?stripCount/Number(p.stripsPerPack):0);
 return {depot,shelf,packs};
}
// Physical addresses are annotations of existing stock, never stock balances.
const locationKinds={closed:'Caixas fechadas',open:'Embalagens nas caixas abertas',loose:'Embalagens fora das caixas no depósito',depotStrips:'Cartelas no depósito',shelf:'Embalagens na prateleira comercial',strips:'Cartelas na prateleira comercial'};
function normalizeLocations(rows){
 if(!Array.isArray(rows)||rows.length>48)throw Error('Informe até 48 localizações por lote.');
 const out=[],seen=new Map();
 for(const r of rows){
  if(!r||!Object.hasOwn(locationKinds,r.kind)||typeof r.place!=='string'||!Number.isSafeInteger(r.qty)||r.qty<1||r.qty>1000000)throw Error('Localização inválida: informe local e quantidade inteira positiva.');
  const place=r.place.trim().replace(/\s+/g,' ');if(!place||place.length>120||place.includes('|'))throw Error('Informe um local de até 120 caracteres, sem o símbolo |.');
  const key=r.kind+'|'+place.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(seen.has(key)){const item=seen.get(key);item.qty+=r.qty;if(item.qty>1000000)throw Error('Quantidade por local excede o limite.');}
  else{const item={kind:r.kind,place,qty:r.qty};seen.set(key,item);out.push(item);}
 }
 return out;
}
function validateLocations(p,rows){
 const normalized=normalizeLocations(rows),sums={};
 for(const r of normalized)sums[r.kind]=(sums[r.kind]||0)+r.qty;
 for(const [k,n] of Object.entries(sums)){
  if(p.manualUncounted?.includes(k)||p[k]==null)throw Error(locationKinds[k]+': confirme primeiro o saldo físico.');
  if(n>p[k])throw Error(locationKinds[k]+': localizações excedem o saldo de '+p[k]+'.');
 }
 return normalized;
}
function locationCurrent(p){return !!p.physicalLocations&&Number.isSafeInteger(p.revision)&&p.physicalLocations.revision===p.revision;}
function locationReceipt(p,after,revision,unit,qty,place){
 if(typeof place!=='string'||!place.trim())return after.physicalLocations;
 const kind={box:'closed',open:'open',pack:'loose',shelf:'shelf',strip:'strips',depotStrip:'depotStrips'}[unit];
 if(!kind)throw Error('Unidade sem localização física.');
 const added=normalizeLocations([{kind,qty,place}])[0],prior=p.physicalLocations,wasCurrent=!prior||prior.revision===revision;
 // Current receipt adds only the quantity actually received. If previous distribution
 // is obsolete, preserve last known places without certifying the whole lot.
 const rows=normalizeLocations([...(prior?.rows||[]),added]);
 if(wasCurrent){
  try{return {revision:revision+1,rows:validateLocations(after,rows)};}catch{}
 }
 return {revision:null,rows};
}
const api={locationKinds,normalizeLocations,validateLocations,locationCurrent,locationReceipt,stockPackSnapshot,int,balance,conversionReady,physicalStock,validate,move,calc,shelfPolicy,latestShelfProfile,shelfConfirmed,stockUnitProfile};if(typeof module!=='undefined')module.exports=api;else root.Core=api;
})(globalThis);
