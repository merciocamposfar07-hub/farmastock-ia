// PIN-only access on an enrolled browser. The setup key is server-only, except during enrollment.
const LIFE=12*3600000, DEVICE_LIFE=365*86400000;
const valid=p=>typeof p==='string'&&/^\d{4}$/.test(p);
const cookie=(req,name)=>(req.headers.get('Cookie')||'').match(new RegExp('(?:^|;\\s*)'+name+'=([a-f0-9]{64})(?:;|$)'))?.[1];
const setCookie=(name,value,seconds)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+seconds;
const configured=env=>typeof env.BOOTSTRAP_SECRET==='string'&&env.BOOTSTRAP_SECRET.length>=32;
async function tag(env,p){const enc=new TextEncoder();const key=await crypto.subtle.importKey('raw',enc.encode(env.BOOTSTRAP_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('farmastock-pin-v1:'+p)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
export async function pinRoutes(req,env,s,h){
 const path=new URL(req.url).pathname, method=req.method;
 if(!path.startsWith('/api/pin/')&&!path.startsWith('/api/staff/pin/'))return null;
 const {allow,body,result,fail,stmt,one,text,now,hash,random,eq,pwHash,authView,checkStaff,checkDelegation,perms}=h;
 const raw=cookie(req,'fs_device'),deviceHash=raw?await hash(raw):null;
 const device=async()=>deviceHash&&await one(env,'SELECT token_hash,staff_id FROM pin_devices WHERE token_hash=? AND expires_at>?',deviceHash,Date.now());
 const find=async p=>valid(p)?await one(env,'SELECT staff.* FROM staff_pins JOIN staff ON staff.id=staff_pins.staff_id WHERE pin_tag=? AND active=1',await tag(env,p)):null;
 const validate=p=>{if(!valid(p))fail(400,'Digite exatamente quatro números.');};
 async function throttle(key){const t=Date.now();const row=await stmt(env,'INSERT INTO login_attempts VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING attempts',key,t,t-900000,t-900000).first();if(row.attempts>5)fail(429,'Limite de tentativas. Tente novamente em 15 minutos.');}
 async function session(user,deviceToken){const token=random(),t=Date.now();await stmt(env,'INSERT INTO sessions VALUES(?,?,?)',await hash(token),user.id,t+LIFE).run();const r=result({...authView(user),sessionExpiresAt:t+LIFE});r.headers.append('Set-Cookie',setCookie('fs_session',token,43200));if(deviceToken)r.headers.append('Set-Cookie',setCookie('fs_device',deviceToken,DEVICE_LIFE/1000));return r;}
 if(path==='/api/pin/status'&&method==='GET')return result({configured:configured(env),authorized:!!await device(),initialized:!!await one(env,'SELECT id FROM staff LIMIT 1')});
 if(!configured(env))fail(503,'Ativação inicial ainda não configurada pelo administrador.');
 if(path==='/api/pin/activate'&&method==='POST'){
  const b=await body(req);const key=await hash('pin-enroll|'+(req.headers.get('CF-Connecting-IP')||'local'));await throttle(key);
  if(!eq(b.activation,env.BOOTSTRAP_SECRET))fail(403,'Ativação não autorizada.');
  validate(b.pin);
  let user=await find(b.pin);
  if(!await one(env,'SELECT id FROM staff LIMIT 1')){
   const name=text(b.name,100);if(!name)fail(400,'Informe o nome do administrador.');const id=crypto.randomUUID(),salt=random();const initial=checkStaff({name,login:'fs-'+id,roles:['Administrador',...(Array.isArray(b.roles)?b.roles:[])],permissions:perms});
   await env.DB.batch([stmt(env,'INSERT INTO staff SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM staff)',id,'fs-'+id,name,initial.role,1,JSON.stringify(perms),await pwHash(random(),salt),salt,now()),stmt(env,'INSERT INTO staff_pins VALUES(?,?)',id,await tag(env,b.pin))]);
   user=await one(env,'SELECT * FROM staff WHERE id=?',id);
  }
  if(!user)fail(403,'Ativação não autorizada.');
  const token=random();await env.DB.batch([stmt(env,'DELETE FROM login_attempts WHERE key=?',key),stmt(env,'INSERT INTO pin_devices(token_hash,expires_at) VALUES(?,?)',await hash(token),Date.now()+DEVICE_LIFE)]);
  return session(user,token);
 }
 if(path==='/api/pin/login'&&method==='POST'){
  const enrolled=await device();if(!enrolled)fail(403,'Autorize este aparelho uma única vez.');
  const key=await hash('pin-device|'+deviceHash);await throttle(key);const b=await body(req);const user=await find(b.pin);if(!user||(enrolled.staff_id&&enrolled.staff_id!==user.id))fail(401,'PIN inválido.');
  await stmt(env,'DELETE FROM login_attempts WHERE key=?',key).run();return session(user);
 }
 if(path==='/api/staff/pin/invite'&&method==='POST'){
  allow(s,'staff.manage');const b=await body(req);const target=await one(env,'SELECT * FROM staff WHERE id=? AND active=1',text(b.staffId,80));if(!target)fail(404,'Funcionário ativo não encontrado.');checkDelegation(s,JSON.parse(target.permissions));if(!await one(env,'SELECT staff_id FROM staff_pins WHERE staff_id=?',target.id))fail(400,'Cadastre o PIN primeiro.');const token=random(),expiresAt=Date.now()+300000;await stmt(env,'INSERT INTO device_invites VALUES(?,?,?,?,NULL)',await hash(token),target.id,s.id,expiresAt).run();return result({token:'FS-DEVICE:'+token,expiresAt});
 }
 if(path==='/api/pin/redeem'&&method==='POST'){
  const b=await body(req);const key=await hash('pin-qr|'+(req.headers.get('CF-Connecting-IP')||'local'));await throttle(key);
  if(typeof b.token!=='string'||!/^FS-DEVICE:[a-f0-9]{64}$/.test(b.token))fail(400,'QR Code inválido.');const inviteHash=await hash(b.token.slice(10)),invite=await one(env,'SELECT * FROM device_invites WHERE token_hash=? AND consumed_by IS NULL AND expires_at>?',inviteHash,Date.now());if(!invite)fail(403,'QR Code utilizado ou expirado.');const user=await find(b.pin);if(!user||user.id!==invite.staff_id)fail(401,'PIN inválido para esta autorização.');
  const token=random(),deviceId=await hash(token),t=Date.now();const changes=await env.DB.batch([stmt(env,'UPDATE device_invites SET consumed_by=? WHERE token_hash=? AND consumed_by IS NULL AND expires_at>?',deviceId,inviteHash,t),stmt(env,'INSERT INTO pin_devices(token_hash,expires_at,staff_id) SELECT ?,?,staff_id FROM device_invites WHERE token_hash=? AND consumed_by=?',deviceId,t+DEVICE_LIFE,inviteHash,deviceId)]);
  if(!changes[0].meta.changes||!changes[1].meta.changes)fail(403,'QR Code utilizado ou expirado.');await stmt(env,'DELETE FROM login_attempts WHERE key=?',key).run();return session(user,token);
 }
 if(path==='/api/staff/pin/create'&&method==='POST'){
  allow(s,'staff.manage');const b=await body(req);validate(b.pin);const id=crypto.randomUUID(),v=checkStaff({...b,login:'fs-'+id}),salt=random(),pinTag=await tag(env,b.pin);checkDelegation(s,v.permissions);if(await one(env,'SELECT staff_id FROM staff_pins WHERE pin_tag=?',pinTag))fail(409,'PIN indisponível. Escolha outro.');
  await env.DB.batch([stmt(env,'INSERT INTO staff VALUES(?,?,?,?,?,?,?,?,?)',id,v.login,v.name,v.role,1,JSON.stringify(v.permissions),await pwHash(random(),salt),salt,now()),stmt(env,'INSERT INTO staff_pins VALUES(?,?)',id,pinTag),stmt(env,'INSERT INTO staff_audit VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),s.id,id,'create',null,JSON.stringify(v),now())]);return result({id},201);
 }
 if(path==='/api/staff/pin/roles'&&method==='POST'){
  allow(s,'staff.manage');const b=await body(req);if(!Array.isArray(b.roles)||!b.roles.includes('Administrador'))fail(400,'Mantenha a função de administrador no próprio perfil.');const v=checkStaff({...authView(s),roles:b.roles});
  await env.DB.batch([stmt(env,'UPDATE staff SET role=? WHERE id=?',v.role,s.id),stmt(env,'INSERT INTO staff_audit VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),s.id,s.id,'roles',JSON.stringify(authView(s)),JSON.stringify({...authView(s),role:v.role,roles:b.roles}),now())]);return result({...authView(s),role:v.role,roles:[...new Set(b.roles)]});
 }
 if(path==='/api/staff/pin/change'&&method==='POST'){
  allow(s,'staff.manage');const b=await body(req);validate(b.pin);let target=s;
  if(b.id&&b.id!==s.id){allow(s,'staff.manage');target=await one(env,"SELECT * FROM staff WHERE id=? AND password_hash<>'deleted-account'",b.id);if(!target)fail(404,'Funcionário não encontrado.');checkDelegation(s,JSON.parse(target.permissions));}
  else {const key=await hash('pin-change|'+s.id);await throttle(key);const prev=await one(env,'SELECT pin_tag FROM staff_pins WHERE staff_id=?',s.id);if(!valid(b.current)||!eq(await tag(env,b.current),prev?.pin_tag))fail(403,'PIN atual incorreto.');}
  const pinTag=await tag(env,b.pin),owner=await one(env,'SELECT staff_id FROM staff_pins WHERE pin_tag=?',pinTag);if(owner&&owner.staff_id!==target.id)fail(409,'PIN indisponível. Escolha outro.');
  await env.DB.batch([stmt(env,'INSERT INTO staff_pins VALUES(?,?) ON CONFLICT(staff_id) DO UPDATE SET pin_tag=excluded.pin_tag',target.id,pinTag),stmt(env,'DELETE FROM sessions WHERE staff_id=?',target.id),stmt(env,'INSERT INTO staff_audit VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),s.id,target.id,'pin_reset',null,null,now())]);return result({ok:true});
 }
 return null;
}

export async function verifyResetPin(env,s,pin){if(!configured(env)||!valid(pin))return false;const t=Date.now(),key='operational-reset:'+s.id;const row=await env.DB.prepare('INSERT INTO login_attempts VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING attempts').bind(key,t,t-900000,t-900000).first();if(row.attempts>5)return false;const owner=await env.DB.prepare('SELECT staff_id FROM staff_pins WHERE pin_tag=?').bind(await tag(env,pin)).first();if(owner?.staff_id!==s.id)return false;await env.DB.prepare('DELETE FROM login_attempts WHERE key=?').bind(key).run();return true;}
