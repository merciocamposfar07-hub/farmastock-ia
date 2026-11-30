const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const catalog=require('./public/anvisa-catalog.js');
const cls=require('./public/product-classification.js');
const xlsx=require('./public/xlsx-read.js');
const clinical=require('./public/clinical-calculator.js');
const core=require('./public/core.js');
async function run(){
 const fetcher=async uri=>{try{const p=path.join(__dirname,'public',uri.replace(/^\.\//,''));const data=JSON.parse(await fs.readFile(p,'utf8'));return{ok:true,json:async()=>data}}catch{return{ok:false,status:404}}};
 const a=await catalog.search('Ambroxol pediátrico',{fetcher,limit:200});assert(a.total>0&&a.qualified);
 const b=await catalog.search('Ambroxol 3 mg/ml xarope',{fetcher,limit:200});assert(b.total>0);assert(b.rows.every(r=>r[0]==='C'&&/\b3(?:[,.]0+)?\s*MG\/ML XPE\b/i.test(r[7])));
 const c=await catalog.search('cefalexina 500 mg',{fetcher,limit:200});assert(c.total>0);assert(c.rows.every(r=>r[0]==='C'&&/\b500(?:[,.]0+)?\s*MG\b/i.test(r[7])));
 assert.equal(cls.suggest('FRALDA GERIÁTRICA G 20 UN'),'Fralda geriátrica');
 assert.equal(cls.suggest('FRALDA INFANTIL P 20 UN'),'Fralda infantil');
 assert.equal(cls.suggest('ABSORVENTE NOTURNO 8 UN'),'Absorvente');
 assert.equal(cls.suggest('FRALDA G'),'');
 assert.equal(cls.suggest('SHAMPOO CETOCONAZOL 20 MG/G'),'');
 assert.equal(xlsx.detectHeader([{rows:[['Relatório'],['Produto','Fabricante','Lote','Validade','Saldo']]}]).hi,1);
 const map=xlsx.mapping(['Produto','EAN','Lote','Validade','Saldo']),sample=c.rows.find(x=>x[8]?.length);
 assert(sample);const enriched=await xlsx.enrichRows([['Cefalexina',sample[8][0],'L1','2027-10-01','10']],map,async()=>({rows:[sample],total:1}));const prep=xlsx.prepare(enriched.rows,enriched.map,false,'shelf');assert.equal(prep.out.length,1);assert.equal(prep.out[0].lab,sample[3]);
 assert(!clinical.fixed({form:'xarope',dose:1,interval:6,days:7,pack:10,start:6}));
 assert.equal(core.calc(1,6,7,10,6).boxes,3);
 console.log('12 testes de regressão de catálogo, classificação, planilha e cálculo passaram.');
}
run().catch(e=>{console.error(e);process.exitCode=1});
