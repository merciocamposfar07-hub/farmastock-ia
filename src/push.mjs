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
