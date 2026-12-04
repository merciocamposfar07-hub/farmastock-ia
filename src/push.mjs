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
export async function sendPush(endpoint,env){
  const url=pushEndpoint(endpoint);
  const key=await validatePushKeys(env);
  const header=tokenPart({typ:'JWT',alg:'ES256'});
  const claims=tokenPart({aud:new URL(url).origin,exp:Math.floor(Date.now()/1000)+3600,sub:env.VAPID_SUBJECT});
  const input=header+'.'+claims;
  let signature;try{signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(input));}catch{throw Object.assign(Error('Falha na assinatura de envio Push.'),{status:503,code:'PUSH_SIGN_FAILED'});}
  try{return await fetch(url,{method:'POST',redirect:'error',headers:{TTL:'3600',Urgency:'normal',Authorization:`vapid t=${input}.${encode(signature)}, k=${env.VAPID_PUBLIC_KEY}`},body:new Uint8Array(0)});}catch{throw Object.assign(Error('O servidor não conseguiu conectar ao serviço Push do aparelho.'),{status:502,code:'PUSH_NETWORK_FAILED'});}

}

export async function delayedPushTest(env,identityEnv,staffId,endpoint,generation,{wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),send=sendPush}={}){
 await wait(15000);
 const db=env.DB;
 if(identityEnv.FARMA_SPLIT_MODE==='1'){
  if(!identityEnv.REAL_DB||db!==identityEnv.REAL_DB||db===identityEnv.TEST_DB||db===identityEnv.DB)return 'isolated';
  const state=await identityEnv.DB.prepare('SELECT mode,generation FROM app_mode WHERE id=1').first();
  if(!state||state.mode!=='real'||state.generation%2||String(state.generation)!==generation)return 'mode-changed';
 }
 const staff=await identityEnv.DB.prepare('SELECT active,permissions FROM staff WHERE id=?').bind(staffId).first();
 if(!staff?.active||!JSON.parse(staff.permissions).includes('stock.read'))return 'unauthorized';
 const sub=await db.prepare('SELECT staff_id FROM push_subscriptions WHERE endpoint=?').bind(endpoint).first();
 if(sub?.staff_id!==staffId)return 'unsubscribed';
 const response=await send(endpoint,env);
 const detail=await pushResponseDetail(response);return detail.accepted?'accepted-by-push-service':'refused-by-push-service:'+detail.status+':'+detail.reason;
}

export async function pushResponseDetail(response){
 if(response.ok)return {accepted:true,status:response.status,reason:'accepted'};
 let reason='';try{const j=await response.json();if(typeof j.reason==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(j.reason))reason=j.reason;}catch{}
 const status=response.status;
 return {accepted:false,status,reason:reason||'HTTP_'+status};
}
