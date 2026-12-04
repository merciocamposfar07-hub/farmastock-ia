import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),{Miniflare}=require('miniflare');
const productionDate=readFileSync('wrangler.toml','utf8').match(/compatibility_date\s*=\s*"([^"]+)"/)[1];
// Local workerd in CI only supports dates through 2026-08-06. The
// transport uses stable APIs; do not modify the deployed compatibility date.
const date='2026-08-06';
console.log('PUSH_RUNTIME_COMPAT: local='+date+' deployed-config='+productionDate+'; simulated provider, not deployed-runtime equivalence.');
const push=readFileSync('src/push.mjs','utf8');
const script=push+`
export default {async fetch(req){
 const mode=new URL(req.url).pathname;
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const env={VAPID_PRIVATE_JWK:JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey)),VAPID_PUBLIC_KEY:encode(await crypto.subtle.exportKey('raw',pair.publicKey)),VAPID_SUBJECT:'mailto:synthetic@example.invalid'};
 const client=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const keys={p256dh:encode(await crypto.subtle.exportKey('raw',client.publicKey)),auth:encode(crypto.getRandomValues(new Uint8Array(16)))};
 try{const response=await sendPush('https://web.push.apple.com'+mode,env,keys,{title:'FarmaStock IA',body:'Teste sintético',tag:'push-test'});return Response.json({status:response.status});}catch(err){return Response.json({code:err.code||'UNKNOWN'});}
}};
`;
const {MockAgent}=createRequire(require.resolve('miniflare'))('undici');const mock=new MockAgent();mock.disableNetConnect();
const mf=new Miniflare({modules:true,script,compatibilityDate:date,fetchMock:mock});
try{
 const apple=mock.get('https://web.push.apple.com');
 apple.intercept({path:'/synthetic-accepted',method:'POST',headers:{'content-encoding':'aes128gcm'}}).reply(201,'');
 apple.intercept({path:'/synthetic-redirect',method:'POST',headers:{'content-encoding':'aes128gcm'}}).reply(307,'',{headers:{location:'https://example.invalid/blocked'}});
 const accepted=await mf.dispatchFetch('http://localhost/synthetic-accepted');assert.deepEqual(await accepted.json(),{status:201});
 const redirect=await mf.dispatchFetch('http://localhost/synthetic-redirect');assert.deepEqual(await redirect.json(),{code:'PUSH_REDIRECT_BLOCKED'});
 console.log('PUSH_WORKER_RUNTIME=true; local Worker runtime (2026-08-06), encrypted request reaches mocked provider, redirects blocked.');
}finally{await mf.dispose();}
