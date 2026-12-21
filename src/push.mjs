import {isPurchasePush,purchasePushTTL} from './purchase-push-policy.mjs';
// Delivery carries no inventory or employee information.
const services=new Set(['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com']);
const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const tokenPart=value=>encode(new TextEncoder().encode(JSON.stringify(value)));
export function pushEndpoint(value){
  const url=new URL(value);
  if(url.protocol!=='https:'||url.port||url.username||url.password||url.hash||!services.has(url.hostname)||url.pathname==='/')throw Error('Serviço Push incompatível.');
  return url.href;
}
export async function validatePushKeys(env){
  try {
    const jwk=JSON.parse(env.VAPID_PRIVATE_JWK),decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
    const x=decode(jwk.x),y=decode(jwk.y),raw=new Uint8Array(65);raw[0]=4;raw.set(x,1);raw.set(y,33);
    if(x.length!==32||y.length!==32||encode(raw)!==env.VAPID_PUBLIC_KEY)throw Error('key mismatch');
    if(!/^(mailto:|https:\/\/)/.test(env.VAPID_SUBJECT||''))throw Error('subject');
    return await crypto.subtle.importKey('jwk',jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  }catch{throw Object.assign(Error('Configuração das chaves Push inválida ou incompatível. Nenhuma inscrição foi removida.'),{status:503,code:'PUSH_KEYS_INVALID'});}
}

const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const concat=(...parts)=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let i=0;for(const p of parts){out.set(p,i);i+=p.length;}return out;};
const utf=s=>new TextEncoder().encode(s);
const hkdf=async(ikm,salt,info,n)=>new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']),n*8));
export async function validateSubscriptionKeys(keys){
 if(!keys||typeof keys.p256dh!=='string'||typeof keys.auth!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(keys.p256dh)||!/^[A-Za-z0-9_-]{22}$/.test(keys.auth))throw Error('Chaves de inscrição Push inválidas.');
 const publicKey=decode(keys.p256dh),auth=decode(keys.auth);
 if(publicKey.length!==65||publicKey[0]!==4||auth.length!==16)throw Error('Chaves de inscrição Push inválidas.');
 await crypto.subtle.importKey('raw',publicKey,{name:'ECDH',namedCurve:'P-256'},false,[]);
 return {p256dh:keys.p256dh,auth:keys.auth};
}
// RFC 8291 / RFC 8188: fresh ephemeral ECDH key and salt per message.
export async function encryptPushPayload(keys,message){
 await validateSubscriptionKeys(keys);
 const ua=decode(keys.p256dh),auth=decode(keys.auth),salt=crypto.getRandomValues(new Uint8Array(16));
 const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const as=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey));
 const peer=await crypto.subtle.importKey('raw',ua,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const shared=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:peer},pair.privateKey,256));
 const ikm=await hkdf(shared,auth,concat(utf('WebPush: info'),new Uint8Array([0]),ua,as),32);
 const cek=await hkdf(ikm,salt,concat(utf('Content-Encoding: aes128gcm'),new Uint8Array([0])),16);
 const nonce=await hkdf(ikm,salt,concat(utf('Content-Encoding: nonce'),new Uint8Array([0])),12);
 const data=utf(JSON.stringify(message));if(data.length>3000)throw Error('Mensagem Push excede o limite.');
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,tagLength:128},await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']),concat(data,new Uint8Array([2]))));
 const record=new Uint8Array(4);new DataView(record.buffer).setUint32(0,4096);
 return concat(salt,record,new Uint8Array([as.length]),as,cipher);
}
const networkReason=err=>{const s=String(err?.message||'').toLowerCase();return /timeout|timed out|abort/.test(s)?'TIMEOUT':/dns|resolve/.test(s)?'DNS':/tls|ssl|certificate/.test(s)?'TLS':/connection|socket|reset|network/.test(s)?'CONNECTION':'FETCH';};

export async function sendPush(endpoint,env,subscription=null,message=null){
  const url=pushEndpoint(endpoint);
  const key=await validatePushKeys(env);
  const header=tokenPart({typ:'JWT',alg:'ES256'});
  const claims=tokenPart({aud:new URL(url).origin,exp:Math.floor(Date.now()/1000)+3600,sub:env.VAPID_SUBJECT});
  const input=header+'.'+claims;
  let signature;try{signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(input));}catch{throw Object.assign(Error('Falha na assinatura de envio Push.'),{status:503,code:'PUSH_SIGN_FAILED'});}
  const ttl=isPurchasePush(message?.category)?purchasePushTTL():3600;if(!ttl)return new Response(null,{status:429});
  const headers={TTL:String(ttl),Urgency:['critical','urgentPurchase','expired','forecast'].includes(message?.category)?'high':'normal',Authorization:`vapid t=${input}.${encode(signature)}, k=${env.VAPID_PUBLIC_KEY}`};let payload;
  if(subscription?.p256dh&&subscription?.auth){try{payload=await encryptPushPayload(subscription,message||{title:'FarmaStock IA',body:'Confira os alertas de estoque, reposição, validade e sugestões da Admin IA.',tag:'estoque'});headers['Content-Encoding']='aes128gcm';headers['Content-Type']='application/octet-stream';}catch{throw Object.assign(Error('Falha ao criptografar a mensagem Push. Ative novamente os avisos.'),{status:503,code:'PUSH_ENCRYPTION_FAILED'});}}
  // Legacy subscriptions can still send a standards-based empty message until renewed.
  // Workers with older compatibility dates reject redirect:"error" before network I/O.
  // Manual mode does not follow redirects, preserving the endpoint allowlist and VAPID credentials.
  let response;try{response=await fetch(url,{method:'POST',redirect:'manual',headers,...(payload?{body:payload}:{}),signal:AbortSignal.timeout(10000)});}catch(err){const reason=networkReason(err);console.warn('PUSH_TRANSPORT_EXCEPTION',reason,err?.name==='TypeError'?'TypeError':'Other');throw Object.assign(Error('O servidor não conseguiu conectar ao serviço Push do aparelho ('+reason+').'),{status:502,code:'PUSH_NETWORK_FAILED_'+reason});}
  if(response.status>=300&&response.status<400){throw Object.assign(Error('O serviço Push retornou um redirecionamento não permitido.'),{status:502,code:'PUSH_REDIRECT_BLOCKED'});}
  return response;

}

export async function delayedPushTest(env,identityEnv,staffId,endpoint,generation,{wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),send=sendPush}={}){
 await wait(15000);
 const db=env.DB;
 if(identityEnv.FARMA_SPLIT_MODE==='1'){
  if(!identityEnv.REAL_DB||db!==identityEnv.REAL_DB||db===identityEnv.TEST_DB||db===identityEnv.DB)return 'isolated';
  const state=await identityEnv.DB.prepare('SELECT mode,generation FROM app_mode WHERE id=1').first();
  if(!state||state.mode!=='real'||state.generation%2||String(state.generation)!==generation)return 'mode-changed';
 }
 const staff=await identityEnv.DB.prepare('SELECT active,role,permissions FROM staff WHERE id=?').bind(staffId).first();
 if(!staff?.active)return 'unauthorized';const p=JSON.parse(staff.permissions);if(!p.includes('stock.read')&&!p.includes('staff.enroll')&&!(p.includes('staff.manage')&&String(staff.role||'').split(/\s*\/\s*/).some(r=>r==='Administrador'||r==='Proprietário')))return 'unauthorized';
 const sub=await db.prepare('SELECT staff_id,p256dh,auth FROM push_subscriptions WHERE endpoint=?').bind(endpoint).first();
 if(sub?.staff_id!==staffId)return 'unsubscribed';
 const response=await send(endpoint,env,sub,{title:'FarmaStock IA',body:'Teste de notificação com aplicativo fechado.',tag:'push-test'});
 const detail=await pushResponseDetail(response);return detail.accepted?'accepted-by-push-service':'refused-by-push-service:'+detail.status+':'+detail.reason;
}

export async function pushResponseDetail(response){
 if(response.ok)return {accepted:true,status:response.status,reason:'accepted'};
 let reason='';try{const j=await response.json();if(typeof j.reason==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(j.reason))reason=j.reason;}catch{}
 const status=response.status;
 return {accepted:false,status,reason:reason||'HTTP_'+status};
}
