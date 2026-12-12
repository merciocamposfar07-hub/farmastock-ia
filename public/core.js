(function(root){
'use strict';
const int=(x)=>{const n=Number(x);if(x===''||!Number.isSafeInteger(n)||n<0)throw Error('Informe uma quantidade inteira não negativa.');return n};
const conversionReady=p=>['perBox','stripsPerPack','pillsPerStrip'].every(k=>Number.isSafeInteger(p[k])&&p[k]>0);
const physicalStock=p=>['closed','open','loose','shelf','strips','depotStrips'].some(k=>Number(p[k])>0);
const balance=p=>conversionReady(p)?((p.closed*p.perBox+p.open+p.loose+p.shelf)*p.stripsPerPack+p.strips+(p.depotStrips||0))*p.pillsPerStrip:null;
function validate(p){for(const k of ['closed','open','loose','shelf','strips','min','target'])int(p[k]);int(p.depotStrips??0);for(const k of ['perBox','stripsPerPack','pillsPerStrip']){if(p.manualInventory&&p[k]===null)continue;if(int(p[k])<1)throw Error('Conversão inválida.');}if(p.target<p.min)throw Error('Conversões ou limites inválidos.');if(p.openBoxes!=null){if(!Array.isArray(p.openBoxes)||p.openBoxes.length>1000||p.openBoxes.some(n=>!Number.isSafeInteger(n)||n<1)||p.openBoxes.reduce((a,b)=>a+b,0)!==p.open)throw Error('Conversão de caixas abertas inválida.');}return p}
function move(original,type,n,unit,channel){if(!conversionReady(original))throw Error('Conversões a conferir; registre a contagem física ou complete o cadastro.');const p={...original};if(p.openBoxes!=null)p.openBoxes=[...p.openBoxes];else if(!p.open)p.openBoxes=[];n=int(n);if(!n)throw Error('Quantidade deve ser maior que zero.');const before=balance(p);let change=0;
if(type==='receive'){if(unit==='box'){p.closed+=n;change=n*p.perBox*p.stripsPerPack*p.pillsPerStrip}else if(unit==='open'){p.open+=n;if(p.openBoxes!=null)p.openBoxes.push(n);change=n*p.stripsPerPack*p.pillsPerStrip}else if(unit==='pack'){p.loose+=n;change=n*p.stripsPerPack*p.pillsPerStrip}else if(unit==='strip'){if(!p.fraction)throw Error('Apresentação não confirmada para fracionamento.');p.strips+=n;change=n*p.pillsPerStrip}else throw Error('Unidade inválida.');}
else if(type==='replenish'){if(n>p.open+p.loose+p.closed*p.perBox)throw Error('Depósito insuficiente.');const fromLoose=Math.min(n,p.loose);p.loose-=fromLoose;let rem=n-fromLoose;if(rem>p.open){const boxes=Math.ceil((rem-p.open)/p.perBox);p.closed-=boxes;p.open+=boxes*p.perBox;const residual=p.open-rem;p.openBoxes=residual?[residual]:[]}else if(p.openBoxes!=null){let left=rem;p.openBoxes=p.openBoxes.map(v=>{const take=Math.min(left,v);left-=take;return v-take}).filter(Boolean)}p.open-=rem;if(!p.open)p.openBoxes=[];p.shelf+=n;}
else if(type==='openpack'){if(!p.fraction)throw Error('Apresentação não confirmada para fracionamento.');if(n>p.shelf)throw Error('Prateleira insuficiente.');p.shelf-=n;p.strips+=n*p.stripsPerPack;}
else if(type==='sell'){if(p.popular==='yes'&&!['popular','commercial'].includes(channel))throw Error('Escolha a modalidade.');if(p.popular!=='yes'&&channel==='popular')throw Error('Habilitação não confirmada.');if(unit==='pack'){if(n>p.shelf)throw Error('Saldo insuficiente na prateleira.');p.shelf-=n;change=-n*p.stripsPerPack*p.pillsPerStrip}else if(unit==='strip'){if(!p.fraction)throw Error('Apresentação não confirmada para fracionamento.');if(n>p.strips)throw Error('Cartelas insuficientes. Registre a abertura de embalagem primeiro.');p.strips-=n;change=-n*p.pillsPerStrip}else throw Error('Unidade inválida.');}
else if(['loss','return'].includes(type)){const factors={box:p.perBox*p.stripsPerPack*p.pillsPerStrip,loose:p.stripsPerPack*p.pillsPerStrip,shelf:p.stripsPerPack*p.pillsPerStrip,strip:p.pillsPerStrip,open:p.stripsPerPack*p.pillsPerStrip};const keys={box:'closed',loose:'loose',shelf:'shelf',strip:'strips',open:'open'};const k=keys[unit];if(!k||p[k]<n)throw Error('Saldo insuficiente ou unidade inválida.');p[k]-=n;if(unit==='open'&&p.openBoxes!=null){let left=n;p.openBoxes=p.openBoxes.map(v=>{const take=Math.min(left,v);left-=take;return v-take}).filter(Boolean)}if(!p.open)p.openBoxes=[];change=-n*factors[unit];}
else throw Error('Operação desconhecida.');validate(p);if(balance(p)!==before+change)throw Error('Erro de consistência.');return p}
function calc(dose,interval,days,pack,start){dose=Number(dose);interval=Number(interval);days=int(days);pack=int(pack);start=int(start);if(!Number.isFinite(dose)||dose<=0||![4,6,8,12,24].includes(interval)||!days||!pack||start>23)throw Error('Parâmetros inválidos.');const daily=dose*24/interval,total=daily*days;return {daily,total,boxes:Math.ceil(total/pack),hours:Array.from({length:24/interval},(_,i)=>String((start+i*interval)%24).padStart(2,'0')+':00')}}

// Capacity comes from a confirmed observed count or a reviewed visual estimate.
// Demand only changes the suggestion, never the physical stock or the capacity.
function shelfPolicy(g,forecast){
 const configuredMin=Number(g.min)||1,configuredTarget=Math.max(Number(g.target)||2,configuredMin+1);
 if(!g.profile)return {min:configuredMin,target:configuredTarget,capacity:null,adaptive:false};
 const cap=Math.max(g.shelf||0,g.profile.capacity);
 const demand=forecast&&forecast.days>=7&&Number.isFinite(forecast.daily)&&g.base>0?Math.max(0,forecast.daily/g.base):null;
 const target=demand===null?cap:Math.min(cap,Math.max(1,Math.ceil(demand*3)));
 const min=demand===null?Math.min(target,Math.max(1,Math.ceil(target*.4))):Math.min(target,Math.max(1,Math.ceil(demand)));
 return {min,target,capacity:cap,adaptive:demand!==null,source:g.profile.source};
}
function latestShelfProfile(current,p){const candidate=p.shelfProfile;if(!candidate||!Number.isSafeInteger(candidate.capacity)||candidate.capacity<1||candidate.capacity>10000||!Number.isFinite(Date.parse(candidate.observedAt)))return current;return !current||candidate.observedAt>current.observedAt||candidate.observedAt===current.observedAt&&candidate.capacity>current.capacity?candidate:current;}
// A physical inventory confirmation is independent of the numeric balance and of capacity.
function shelfConfirmed(p){return Number.isFinite(Date.parse(p.shelfConfirmedAt||''))||!!latestShelfProfile(null,p);}
const api={int,balance,conversionReady,physicalStock,validate,move,calc,shelfPolicy,latestShelfProfile,shelfConfirmed};if(typeof module!=='undefined')module.exports=api;else root.Core=api;
})(globalThis);
