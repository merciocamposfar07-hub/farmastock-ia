// Probe one professional PDF only. Never bulk-crawl or persist until authorization,
 // access, quotas and the target data architecture have been confirmed.
import {readFileSync} from 'node:fs';
import {searchBulas,retrieveProfessionalPdf,configured} from '../src/bulario.mjs';
const env={ANVISA_CLIENT_ID:process.env.ANVISA_CLIENT_ID,ANVISA_CLIENT_SECRET:process.env.ANVISA_CLIENT_SECRET,ANVISA_PUBLIC_PDF_ENABLED:'1'};
if(!configured(env)){console.log('BULAS_PILOTO=sem_credenciais');process.exit(0)}
const plan=JSON.parse(readFileSync(process.argv[2],'utf8')).plan;
const p=plan.find(x=>x.names.some(n=>/^cefalexina$/i.test(n)));
if(!p)throw Error('Registro de referência ausente do catálogo.');
try{
 const name=p.names.find(n=>/^cefalexina$/i.test(n)),d=await searchBulas(env,name,fetch,{registration:p.registration,page:1});
 const norm=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
 const matches=d.rows.filter(x=>x.registrationMatch&&norm(x.holder)===norm(p.holder)&&x.professional&&x.expedient);
 if(matches.length!==1){console.log('BULAS_PILOTO=correspondencia_nao_confirmada');process.exit(0)}
 const x=matches[0],bytes=await retrieveProfessionalPdf(env,{id:x.id,name,registration:p.registration,holder:x.holder,expedient:x.expedient,page:1});
 console.log('BULAS_PILOTO=pdf_validado');console.log('BULAS_PILOTO_BYTES='+bytes.length);
}catch(e){console.log('BULAS_PILOTO=falha');console.log('BULAS_PILOTO_HTTP='+String(e.status||'indisponivel'))}
