const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('public/clinical-calculator.js','utf8'),core=require('./public/core.js');
const elements=new Map(),el=id=>{if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',value:'',querySelectorAll(){return []},replaceChildren(){this.innerHTML=''},scrollIntoView(){},parentElement:{},childElementCount:0});return elements.get(id)};
const ctx={Core:core,viewVersion:0,$:el,val:id=>el(id).value,e:x=>String(x??''),field:()=>'',render(){},run:f=>f,clearTimeout(){},setTimeout(){},pages:async()=>[{id:'fixture',drug:'Exemplo sintético',active:'Substância de teste',form:'Comprimido oral',indication:'Indicação fictícia',regimen:'Esquema sintético',food:'Com alimento',dose:1,interval:6,days:7,pack:10,start:6}],};
vm.createContext(ctx);vm.runInContext(src,ctx);
const C=ctx.FarmaClinicalCalc;
const x={form:'Comprimido oral',dose:1,interval:6,days:7,pack:10,start:6};
assert.equal(C.summary(x,core).calculation.total,28);assert.equal(C.summary(x,core).packages[0].boxes,3);assert.equal(C.summary(x,core).calculation.hours.join(' '),'06:00 12:00 18:00 00:00');
for(const [form,route] of [['Creme uso tópico','Tópica cutânea'],['Solução injetável IM','Intramuscular'],['Solução intravenosa','Intravenosa'],['Solução subcutânea','Subcutânea']]){const z=C.summary({...x,form},core);assert.equal(z.route,route);assert.equal(z.calculation,null);}
assert.equal(C.summary({...x,form:'Comprimido',route:'Oral'},core).calculation.daily,4);
assert.equal(C.summary({...x,form:'Solução oral'},core).calculation,null);
assert.equal(C.summary({...x,form:'Comprimido'},core).calculation,null);
const ref=ctx.astroReferenceRows('Azitromicina 500')[0];assert.deepEqual(JSON.parse(JSON.stringify(C.summary(ref,core).packages)),[{pack:2,boxes:2},{pack:3,boxes:1},{pack:5,boxes:1}]);
const opts=[{dataset:{clinicalOption:'0'}}];el('clinicalIndications').querySelectorAll=s=>s==='[data-clinical-option]'?opts:[];
(async()=>{await ctx.clinicalCalculator();el('clinicalSearch').value='Exemplo sintético';el('clinicalSearch').oninput();assert.equal(typeof opts[0].onclick,'function');opts[0].onclick();const html=el('clinicalSelection').innerHTML;
for(const word of ['Substância de teste','Via de administração','Oral','A cada 6 horas (6/6 h)','4 comprimido','7 dias','06:00 · 12:00 · 18:00 · 00:00','Com alimento','28 comprimido','3 caixa(s) de 10'])assert(html.includes(word),word);
assert(!html.includes('clinicalConfirm'));assert(!html.includes('refConfirm'));console.log('Seleção clínica: painel completo imediato, via, horários, quantidades e embalagens; sem segundo clique. Dados sintéticos.');})().catch(e=>{console.error(e);process.exitCode=1});
