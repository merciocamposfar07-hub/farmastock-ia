import assert from 'node:assert/strict';
import {createECDH,hkdfSync,createDecipheriv} from 'node:crypto';
import {encryptPushPayload,validateSubscriptionKeys,sendPush} from './src/push.mjs';
const client=createECDH('prime256v1');const pub=client.generateKeys(),auth=Buffer.from(crypto.getRandomValues(new Uint8Array(16))),keys={p256dh:pub.toString('base64url'),auth:auth.toString('base64url')};
const message={title:'FarmaStock IA',body:'Teste',tag:'push-test'};
const data=Buffer.from(await encryptPushPayload(keys,message)),salt=data.subarray(0,16),len=data[20],server=data.subarray(21,21+len),cipher=data.subarray(21+len);
assert.equal(data.readUInt32BE(16),4096);assert.equal(len,65);
const hk=(ikm,salt,info,n)=>Buffer.from(hkdfSync('sha256',ikm,salt,info,n));
const ikm=hk(client.computeSecret(server),auth,Buffer.concat([Buffer.from('WebPush: info\0'),pub,server]),32);
const cek=hk(ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16),nonce=hk(ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12);
const decipher=createDecipheriv('aes-128-gcm',cek,nonce);decipher.setAuthTag(cipher.subarray(-16));const clear=Buffer.concat([decipher.update(cipher.subarray(0,-16)),decipher.final()]);assert.equal(clear.at(-1),2);assert.deepEqual(JSON.parse(clear.subarray(0,-1)),message);
assert.notDeepEqual(Buffer.from(await encryptPushPayload(keys,message)),data);await assert.rejects(validateSubscriptionKeys({p256dh:keys.p256dh,auth:'bad'}));
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);const env={VAPID_PRIVATE_JWK:JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey)),VAPID_PUBLIC_KEY:Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url'),VAPID_SUBJECT:'mailto:synthetic@example.invalid'};
const original=globalThis.fetch;try{globalThis.fetch=async(url,opts)=>{assert.equal(opts.redirect,'manual');assert.equal(opts.headers['Content-Encoding'],'aes128gcm');assert.ok(opts.body.length>100);return new Response(null,{status:201})};assert.equal((await sendPush('https://web.push.apple.com/synthetic',env,keys,message)).status,201);globalThis.fetch=async()=>new Response(null,{status:307,headers:{Location:'https://example.invalid'}});await assert.rejects(sendPush('https://web.push.apple.com/synthetic',env,keys,message),e=>e.code==='PUSH_REDIRECT_BLOCKED');globalThis.fetch=async()=>{throw Error('TLS connection error')};await assert.rejects(sendPush('https://web.push.apple.com/synthetic',env,keys,message),e=>e.code==='PUSH_NETWORK_FAILED_TLS');}finally{globalThis.fetch=original}
console.log('PUSH_ENCRYPTION=true; RFC8291 independently decrypted, transport headers verified, synthetic network error classified; no physical delivery claimed.');
