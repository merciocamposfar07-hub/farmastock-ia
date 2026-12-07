// PIN-only access on a bound browser. Self-registration binds the device without an invitation.
const LIFE=12*3600000, DEVICE_LIFE=365*86400000;
const valid=p=>typeof p==='string'&&/^\d{4}$/.test(p);
const cookie=(req,name)=>(req.headers.get('Cookie')||'').match(new RegExp('(?:^|;\\s*)'+name+'=([a-f0-9]{64})(?:;|$)'))?.[1];
const setCookie=(name,value,seconds)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+seconds;
const configured=env=>typeof env.BOOTSTRAP_SECRET==='string'&&env.BOOTSTRAP_SECRET.length>=32;
async function tag(env,p){const enc=new TextEncoder();const key=await crypto.subtle.importKey('raw',enc.encode(env.BOOTSTRAP_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('farmastock-pin-v1:'+p)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
const nameKey=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
const validBirth=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='1900-01-01'&&v<new Date().toISOString().slice(0,10)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
async function identityTag(env,v){const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(env.BOOTSTRAP_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('farmastock-identity-v1:'+v)))].map(x=>x.toString(16).padStart(2,'0')).join('');}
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
 const ip=req.headers.get('CF-Connecting-IP')||'local';
 const validPair=b=>{validate(b.pin);if(b.pin!==b.confirmPin)fail(400,'Os PINs não coincidem.');};
 const identity=async b=>{const name=text(b.name,100),normalized=nameKey(name);if(normalized.split(' ').length<2||!validBirth(b.birthDate))fail(400,'Informe nome completo e data de nascimento válida.');return {name,nk:await identityTag(env,'name:'+normalized),birth:await identityTag(env,'birth:'+normalized+'|'+b.birthDate)};};
 const issueDevice=async user=>{const token=random();await stmt(env,'INSERT INTO pin_devices(token_hash,expires_at,staff_id) VALUES(?,?,?)',await hash(token),Date.now()+DEVICE_LIFE,user.id).run();return session(user,token);};
 if(path==='/api/pin/status'&&method==='GET')return result({configured:configured(env),authorized:!!await device(),initialized:!!await one(env,'SELECT id FROM staff LIMIT 1')});
 if(!configured(env))fail(503,'Ativação inicial ainda não configurada pelo administrador.');
 if(path==='/api/pin/register'&&method==='POST'){
  await throttle(await hash('self-register|'+ip));const b=await body(req);validPair(b);const {name,nk,birth}=await identity(b);
  if(!await one(env,"SELECT id FROM staff WHERE active=1 AND EXISTS(SELECT 1 FROM json_each(permissions) WHERE value='staff.manage')"))fail(409,'A instalação administrativa inicial ainda não foi concluída.');
  // Existing accounts (including disabled/deleted accounts) must never be claimed or duplicated by public registration.
  const rows=(await stmt(env,"SELECT name FROM staff").all()).results;
  if(rows.some(x=>nameKey(x.name)===nameKey(name))||await one(env,'SELECT staff_id FROM staff_self_access WHERE name_key=? AND birth_date=?',nk,birth))fail(409,'Já existe um cadastro correspondente. Use o acesso existente ou consulte a administração.');
  const pinTag=await tag(env,b.pin);if(await one(env,'SELECT staff_id FROM staff_pins WHERE pin_tag=?',pinTag))fail(409,'PIN indisponível. Escolha outro.');
  const id=crypto.randomUUID(),salt=random(),stamp=now(),token=random();
  // A public self-registration creates an active account, never access to private stock or administrative operations.
  try{await env.DB.batch([stmt(env,'INSERT INTO staff VALUES(?,?,?,?,?,?,?,?,?)',id,'fs-'+id,name,'Balconista',1,'[]',await pwHash(random(),salt),salt,stamp),stmt(env,'INSERT INTO staff_pins VALUES(?,?)',id,pinTag),stmt(env,'INSERT INTO staff_self_access VALUES(?,?,?,?)',id,nk,birth,stamp),stmt(env,'INSERT INTO staff_registration_pending VALUES(?,?)',id,stamp),stmt(env,'INSERT INTO pin_devices(token_hash,expires_at,staff_id) VALUES(?,?,?)',await hash(token),Date.now()+DEVICE_LIFE,id),stmt(env,'INSERT INTO staff_audit VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),id,id,'self_register',null,null,stamp)]);}catch{fail(409,'Não foi possível concluir o cadastro. Confira os dados ou escolha outro PIN.');}
  const response=await session(await one(env,'SELECT * FROM staff WHERE id=?',id),token);h.onRegistration?.(id);return response;
 }
 if(path==='/api/pin/login-new-device'&&method==='POST'){
  await throttle(await hash('new-device|'+ip));const b=await body(req);validate(b.pin);const {nk,birth}=await identity(b);
  const profile=await one(env,'SELECT staff_id FROM staff_self_access WHERE name_key=? AND birth_date=?',nk,birth);
  const key=await hash('new-device-identity|'+nk);await throttle(key);const user=await find(b.pin);
  if(!user||user.id!==profile?.staff_id||JSON.parse(user.permissions).some(p=>p==='staff.manage'||p==='stock.reminder.manage'||p==='staff.enroll')||String(user.role).split(' / ').some(r=>r==='Administrador'||r==='Proprietário'))fail(401,'Dados inválidos ou acesso protegido. Use um aparelho já vinculado ou procure a administração.');
  await stmt(env,'DELETE FROM login_attempts WHERE key=?',key).run();return issueDevice(user);
 }
 if(path==='/api/pin/recover'&&method==='POST'){
  await throttle(await hash('self-recover|'+ip));const b=await body(req);validPair(b);const {nk,birth}=await identity(b);
  const enrolled=await device();if(!enrolled?.staff_id)fail(403,'Recupere o PIN no aparelho vinculado ao seu cadastro. Se perdeu o aparelho, procure a administração.');
  const key=await hash('self-recover-device|'+deviceHash);await throttle(key);
  const user=await one(env,'SELECT staff.* FROM staff JOIN staff_self_access p ON p.staff_id=staff.id WHERE staff.id=? AND staff.active=1 AND p.name_key=? AND p.birth_date=?',enrolled.staff_id,nk,birth);
  if(!user)fail(403,'Não foi possível confirmar os dados neste aparelho.');
  const pinTag=await tag(env,b.pin),owner=await one(env,'SELECT staff_id FROM staff_pins WHERE pin_tag=?',pinTag);if(owner&&owner.staff_id!==user.id)fail(409,'PIN indisponível. Escolha outro.');
  const token=random();await env.DB.batch([stmt(env,'UPDATE staff_pins SET pin_tag=? WHERE staff_id=?',pinTag,user.id),stmt(env,'DELETE FROM sessions WHERE staff_id=?',user.id),stmt(env,'DELETE FROM pin_devices WHERE staff_id=?',user.id),stmt(env,'DELETE FROM device_invites WHERE staff_id=?',user.id),stmt(env,'INSERT INTO pin_devices(token_hash,expires_at,staff_id) VALUES(?,?,?)',await hash(token),Date.now()+DEVICE_LIFE,user.id),stmt(env,'INSERT INTO staff_audit VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),user.id,user.id,'self_pin_reset',null,null,now())]);
  return session(user,token);
 }
 if(path==='/api/staff/pin/pending'&&method==='GET'){
  allow(s,'staff.enroll');const rows=(await stmt(env,"SELECT s.id,s.name,p.created_at FROM staff_registration_pending p JOIN staff s ON s.id=p.staff_id WHERE s.active=1 AND s.permissions='[]' ORDER BY p.created_at DESC").all()).results;return result(rows);
 }
 if(path==='/api/staff/pin/complete'&&method==='POST'){
  allow(s,'staff.enroll');const b=await body(req);const enrolled=await device();if(!enrolled||(enrolled.staff_id&&enrolled.staff_id!==s.id))fail(403,'Use seu aparelho já vinculado.');
  const key=await hash('staff-complete|'+s.id);await throttle(key);if((await find(b.supervisorPin))?.id!==s.id)fail(403,'PIN do responsável incorreto.');
  const target=await one(env,"SELECT s.* FROM staff s JOIN staff_registration_pending p ON p.staff_id=s.id WHERE s.id=? AND s.active=1 AND s.permissions='[]'",b.id);
  if(!target||target.id===s.id)fail(409,'Cadastro não está aguardando conclusão.');
  const administrator=String(s.role).split(' / ').some(r=>r==='Administrador'||r==='Proprietário')&&JSON.parse(s.permissions).includes('staff.manage');const roles=Array.isArray(b.roles)?b.roles:[];const senior=roles.some(r=>r==='Administrador'||r==='Proprietário');const operational=['stock.read','stock.receive','stock.sell','stock.replenish','stock.adjust','audit.read','reports.read','pharma.read','pharma.manage',...(administrator&&roles.includes('Gerente')?['staff.enroll']:[]),...(administrator&&senior?['staff.manage','staff.enroll','stock.reminder.manage']:[])];
  if(!Array.isArray(b.roles)||!b.roles.length||b.roles.some(x=>!(administrator?['Proprietário','Administrador','Gerente','Farmacêutico','Balconista']:['Farmacêutico','Balconista']).includes(x))||!Array.isArray(b.permissions)||!b.permissions.length||b.permissions.some(p=>!operational.includes(p))||(senior&&!b.permissions.includes('staff.manage')))fail(400,'Selecione função e permissões de trabalho válidas.');
  const v=checkStaff({...authView(target),roles:b.roles,permissions:b.permissions});checkDelegation(s,v.permissions);
  const changes=await env.DB.batch([stmt(env,"INSERT INTO staff_audit SELECT ?,?,id,'complete_registration',NULL,?,? FROM staff WHERE id=? AND active=1 AND permissions='[]' AND EXISTS(SELECT 1 FROM staff_registration_pending p WHERE p.staff_id=staff.id)",crypto.randomUUID(),s.id,JSON.stringify({role:v.role,permissions:v.permissions}),now(),target.id),stmt(env,"UPDATE staff SET role=?,permissions=? WHERE id=? AND active=1 AND permissions='[]' AND EXISTS(SELECT 1 FROM staff_registration_pending p WHERE p.staff_id=staff.id)",v.role,JSON.stringify(v.permissions),target.id)]);
  if(!changes[1].meta.changes)fail(409,'Cadastro já concluído ou desativado.');
  await stmt(env,'DELETE FROM login_attempts WHERE key=?',key).run();return result({ok:true,id:target.id,permissions:v.permissions});
 }
 if(path==='/api/staff/pin/recovery-seed'&&method==='POST'){
  allow(s,'staff.manage');const b=await body(req);const target=await one(env,"SELECT * FROM staff WHERE id=? AND password_hash<>'deleted-account'",b.id);if(!target||target.id===s.id)fail(404,'Cadastro não encontrado.');checkDelegation(s,JSON.parse(target.permissions));
  if(!await one(env,'SELECT staff_id FROM staff_pins WHERE staff_id=?',target.id))fail(409,'Defina o PIN do funcionário antes dos dados de recuperação.');
  if(await one(env,'SELECT staff_id FROM staff_self_access WHERE staff_id=?',target.id))fail(409,'Dados de recuperação já cadastrados.');
  const {nk,birth}=await identity({name:target.name,birthDate:b.birthDate});
  await env.DB.batch([stmt(env,'INSERT INTO staff_self_access VALUES(?,?,?,?)',target.id,nk,birth,now()),stmt(env,'INSERT INTO staff_audit VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),s.id,target.id,'recovery_profile',null,null,now())]);return result({ok:true});
 }
 if(path==='/api/staff/pin/recovery-profile'&&method==='GET'){
  if(!s)fail(401,'Acesso necessário.');return result({configured:!!await one(env,'SELECT staff_id FROM staff_self_access WHERE staff_id=?',s.id)});
 }
 if(path==='/api/staff/pin/recovery-profile'&&method==='POST'){
  if(!s)fail(401,'Acesso necessário.');const b=await body(req),key=await hash('recovery-profile|'+s.id);await throttle(key);
  const enrolled=await device();if(!enrolled||(enrolled.staff_id&&enrolled.staff_id!==s.id))fail(403,'Use seu aparelho vinculado.');
  const user=await find(b.current);if(user?.id!==s.id)fail(403,'PIN atual incorreto.');
  const {nk,birth}=await identity({name:s.name,birthDate:b.birthDate});
  if(await one(env,'SELECT staff_id FROM staff_self_access WHERE staff_id=?',s.id))fail(409,'Dados de recuperação já cadastrados.');
  const token=random();await env.DB.batch([stmt(env,'INSERT INTO staff_self_access VALUES(?,?,?,?)',s.id,nk,birth,now()),stmt(env,'DELETE FROM pin_devices WHERE token_hash=?',deviceHash),stmt(env,'INSERT INTO pin_devices(token_hash,expires_at,staff_id) VALUES(?,?,?)',await hash(token),Date.now()+DEVICE_LIFE,s.id),stmt(env,'INSERT INTO staff_audit VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),s.id,s.id,'recovery_profile',null,null,now())]);return session(s,token);
 }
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
  const profile=b.birthDate===undefined?null:await identity({name:v.name,birthDate:b.birthDate});if(profile&&await one(env,'SELECT staff_id FROM staff_self_access WHERE name_key=?',profile.nk))fail(409,'Já existe um cadastro correspondente.');await env.DB.batch([stmt(env,'INSERT INTO staff VALUES(?,?,?,?,?,?,?,?,?)',id,v.login,v.name,v.role,1,JSON.stringify(v.permissions),await pwHash(random(),salt),salt,now()),stmt(env,'INSERT INTO staff_pins VALUES(?,?)',id,pinTag),...(profile?[stmt(env,'INSERT INTO staff_self_access VALUES(?,?,?,?)',id,profile.nk,profile.birth,now())]:[]),stmt(env,'INSERT INTO staff_audit VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),s.id,id,'create',null,JSON.stringify(v),now())]);return result({id},201);
 }
 if(path==='/api/staff/pin/roles'&&method==='POST'){
  allow(s,'staff.manage');const b=await body(req);if(!Array.isArray(b.roles)||!b.roles.some(r=>r==='Administrador'||r==='Proprietário'))fail(400,'Use Editar funcionário para retirar a função administrativa após cadastrar um substituto.');const v=checkStaff({...authView(s),roles:b.roles});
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
