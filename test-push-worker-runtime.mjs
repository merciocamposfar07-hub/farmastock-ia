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
// The test runs the original policy and transport together in one local module.
const policy=readFileSync('src/purchase-push-policy.mjs','utf8');
const dependency="import {isPurchasePush,purchasePushTTL} from './purchase-push-policy.mjs';";
assert.ok(push.includes(dependency));
const script=policy+'\n'+push.replace(dependency,'')+`
export default {async fetch(req){
 const mode=new URL(req.url).pathname;
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const env={VAPID_PRIVATE_JWK:JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey)),VAPID_PUBLIC_KEY:encode(await crypto.subtle.exportKey('raw',pair.publicKey)),VAPID_SUBJECT:'mailto:synthetic@example.invalid'};
 const client=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const keys={p256dh:encode(await crypto.subtle.exportKey('raw',client.publicKey)),auth:encode(crypto.getRandomValues(new Uint8Array(16)))};
 try{const response=await sendPush('https://web.push.apple.com'+mode,env,keys,{title:'FarmaStock IA',body:'Teste sintético',tag:'push-test'});return Response.json({status:response.status});}catch(err){return Response.json({code:err.code||'UNKNOWN'});}
}};
`;
// Return deterministic HTTP responses from the local outbound service rather
// than relying on the MockAgent's redirect interception semantics.
// The Worker still executes the actual fetch(), Web Crypto and redirect guard.
const hits=[];
const mf=new Miniflare({modules:true,script,compatibilityDate:date,outboundService:async request=>{
 const u=new URL(request.url);hits.push({host:u.hostname,path:u.pathname,method:request.method,encoding:request.headers.get('content-encoding')});
 if(u.hostname!=='web.push.apple.com'||request.method!=='POST'||request.headers.get('content-encoding')!=='aes128gcm')return new Response('unexpected outbound request',{status:400});
 if((await request.arrayBuffer()).byteLength<100)return new Response('missing encrypted payload',{status:400});
 if(u.pathname==='/synthetic-accepted')return new Response(null,{status:201});
 if(u.pathname==='/synthetic-redirect')return new Response(null,{status:307,headers:{Location:'https://example.invalid/blocked'}});
 return new Response('unknown synthetic path',{status:404});
}});
try{
 const accepted=await mf.dispatchFetch('http://localhost/synthetic-accepted');assert.deepEqual(await accepted.json(),{status:201});
 const redirect=await mf.dispatchFetch('http://localhost/synthetic-redirect');assert.deepEqual(await redirect.json(),{code:'PUSH_REDIRECT_BLOCKED'});
 assert.deepEqual(hits.map(h=>h.path),['/synthetic-accepted','/synthetic-redirect']);
 assert.ok(hits.every(h=>h.host==='web.push.apple.com'&&h.method==='POST'&&h.encoding==='aes128gcm'));
 console.log('PUSH_WORKER_RUNTIME=true; local Worker runtime, encrypted fetch, controlled HTTP redirect blocked, no external delivery claimed.');
}finally{await mf.dispose();}
