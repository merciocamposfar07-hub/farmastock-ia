// Delivery carries no inventory or employee information.
const services=new Set(['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com']);
const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const tokenPart=value=>encode(new TextEncoder().encode(JSON.stringify(value)));
export function pushEndpoint(value){
  const url=new URL(value);
  if(url.protocol!=='https:'||url.port||url.username||url.password||url.hash||!services.has(url.hostname)||url.pathname==='/')throw Error('Serviço Push incompatível.');
  return url.href;
}
export async function sendPush(endpoint,env){
  const url=pushEndpoint(endpoint);
  const key=await crypto.subtle.importKey('jwk',JSON.parse(env.VAPID_PRIVATE_JWK),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const header=tokenPart({typ:'JWT',alg:'ES256'});
  const claims=tokenPart({aud:new URL(url).origin,exp:Math.floor(Date.now()/1000)+3600,sub:env.VAPID_SUBJECT});
  const input=header+'.'+claims;
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(input));
  return fetch(url,{method:'POST',redirect:'error',headers:{TTL:'3600',Authorization:`vapid t=${input}.${encode(signature)}, k=${env.VAPID_PUBLIC_KEY}`}});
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
 return response.ok?'accepted-by-push-service':'refused-by-push-service:'+response.status;
}
