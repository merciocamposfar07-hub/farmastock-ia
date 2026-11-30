import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from './src/worker.mjs';
const env=new Proxy({}, {get(){throw Error('A rota de instalação não deve acessar segredos, sessão nem banco.')}});
const raw=readFileSync('public/FarmaStock-IA.mobileconfig','utf8');
for(const path of ['/instalar-ios','/FarmaStock-IA.mobileconfig']){
 const u='https://farmastock-ia-homologacao.merciocamposfar.workers.dev'+path;
 const r=await worker.fetch(new Request(u),env);
 assert.equal(r.status,200);assert.equal(r.headers.get('Content-Type'),'application/x-apple-aspen-config');
 assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal(await r.text(),raw);
 const head=await worker.fetch(new Request(u,{method:'HEAD'}),env);assert.equal(head.status,200);assert.equal(await head.text(),'');
 const post=await worker.fetch(new Request(u,{method:'POST'}),env);assert.equal(post.status,405);
}
console.log('Web Clip: GET, HEAD, MIME, conteúdo exato e rejeição POST aprovados; nenhum acesso a D1.');
