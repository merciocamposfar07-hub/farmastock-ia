import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {retrieveProfessionalPdf,bulaRoutes} from './src/bulario.mjs';
const env={ANVISA_CLIENT_ID:'fixture-v014',ANVISA_CLIENT_SECRET:'fixture-only',ANVISA_PUBLIC_PDF_ENABLED:'1'};
const sel={id:'12',name:'TESTE',registration:'1234567890001',holder:'Titular fictício',expedient:'ABC',page:2};
const pdf=new TextEncoder().encode('%PDF-1.4\nsynthetic fixture only\n%%EOF');
let calls=[],mode='ok';
const transport=async(url,opts)=>{calls.push(url);if(url.endsWith('/token'))return Response.json({access_token:'fake-token',expires_in:300});
 if(url.endsWith('/consulta/bulario')){assert.equal(opts.headers.Authorization,'Bearer fake-token');assert.equal(JSON.parse(opts.body).page,2);return Response.json({content:[{idProduto:12,nomeProduto:'TESTE',numeroRegistro:'123456789',razaoSocial:mode==='different'?'Outro titular':sel.holder,expediente:'ABC',idBulaProfissionalProtegido:mode==='badid'?'../../x':'fixture.professional.token',idBulaPacienteProtegido:'fixture.patient.token'}]});}
 if(url.includes('/consulta/bulario/')){assert.equal(opts.headers.Authorization,'Bearer fake-token');return Response.json({registroProduto:'123456789',nomeProduto:'TESTE',bulaAtual:{expediente:mode==='old'?'OLD':'ABC',idBulaProfissional:'protected',ultimaSitVal:mode!=='invalid'},historico:{content:[]}});}
 assert.equal(url,'https://consultas.anvisa.gov.br/api/consulta/medicamentos/arquivo/bula/parecer/fixture.professional.token/');assert.equal(opts.headers.Authorization,undefined);assert.equal(opts.redirect,'error');
 if(mode==='forbidden')return new Response('',{status:403});if(mode==='html')return new Response('<html>erro</html>',{headers:{'Content-Type':'text/html'}});if(mode==='broken')return new Response('%PDF-1.4\ninvalid no terminator',{headers:{'Content-Type':'application/pdf'}});if(mode==='huge')return new Response(new Uint8Array(4*1024*1024+1),{headers:{'Content-Type':'application/pdf'}});return new Response(pdf,{headers:{'Content-Type':'application/pdf'}});};
await assert.rejects(()=>retrieveProfessionalPdf({...env,ANVISA_PUBLIC_PDF_ENABLED:'0'},sel,transport),/não habilitada/);assert.equal(calls.length,0);
assert.deepEqual(await retrieveProfessionalPdf(env,sel,transport),pdf);
for(const [m,pattern] of [['different',/titular/],['badid',/identificador/i],['old',/vigente/],['invalid',/vigente/],['forbidden',/HTTP 403/],['html',/não retornou/],['broken',/incompleto/],['huge',/limite/]]){mode=m;calls=[];await assert.rejects(()=>retrieveProfessionalPdf(env,sel,transport),pattern);if(['different','badid','old','invalid'].includes(m))assert(!calls.some(u=>u.includes('arquivo/bula')));if(m==='forbidden')assert.equal(calls.filter(u=>u.includes('arquivo/bula')).length,1);}
await assert.rejects(()=>retrieveProfessionalPdf(env,{...sel,id:'../test'},transport),/incompleta/);
const h={allow:()=>{throw Error('Sem permissão')},result:Response.json};await assert.rejects(()=>bulaRoutes(new Request('https://example.invalid/api/bulario/live-pdf',{method:'POST'}),env,{},h),/Sem permissão/);
const main=readFileSync('public/index.html','utf8');assert.equal(main,readFileSync('public/central.html','utf8'));for(const f of ['anvisa-catalog.js','bulario.js','bula-sections.js','central.js'])assert(main.includes('src="'+f+'"'),f);for(const m of main.matchAll(/<script src="([^"]+)"/g))assert(existsSync('public/'+m[1]));
console.log('v0.14: PDF profissional (fixtures), seleção, vigência, validação PDF, limite, 403 sem contorno, credenciais não encaminhadas, permissão e paridade da tela inicial OK. Sem requisição real.');
