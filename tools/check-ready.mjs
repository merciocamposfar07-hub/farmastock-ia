import {meta,records,elenco} from '../src/popular-data.mjs';
import {existsSync,readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
const flags=[];const add=(name,ok,detail)=>flags.push({name,ok,detail});
let z=false;try{const m=JSON.parse(readFileSync('public/vendor/zxing-version.json'));z=m.version==='0.21.3'&&m.sha256===createHash('sha256').update(readFileSync('public/vendor/zxing.min.js')).digest('hex')&&existsSync('public/vendor/ZXING-LICENSE')}catch{}
add('Scanner externo empacotado',z,'node tools/vendor-zxing.mjs');
add('OCR local e português',['tesseract.min.js','tesseract-core-lstm.wasm','por.traineddata.gz','worker.min.js'].every(x=>existsSync('public/ocr/'+x)),'Arquivos necessários, não comprova qualidade de leitura');
add('Base Farmácia Popular incorporada',records.length===meta.total&&records.filter(r=>r.valid).length===meta.valid&&records.filter(r=>!r.valid).length===meta.invalid&&elenco.length===meta.elenco_count,'Códigos oficiais divergentes preservados para revisão');
add('Banco D1 configurado',!readFileSync('wrangler.toml','utf8').includes('SUBSTITUIR_PELO_ID_D1'),'Configurar ambiente de homologação isolado');
for(const f of flags)console.log((f.ok?'OK':'PENDENTE')+' — '+f.name+' — '+f.detail);
console.log('Verificar separadamente: bases oficiais ativas, validação clínica, OAuth, Push, backups remotos, segurança, dispositivos e IA adiada.');
if(flags.some(x=>!x.ok))process.exitCode=1;
