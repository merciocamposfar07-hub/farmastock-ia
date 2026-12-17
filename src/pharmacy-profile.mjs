const fields={name:120,address:240,phone:60,email:120};
async function read(db){return await db.prepare('SELECT name,address,phone,email,updated_at FROM pharmacy_profile WHERE id=1').first()||{name:'',address:'',phone:'',email:'',updated_at:''};}
// The name was already displayed on the public login screen; no other fields are public.
export async function pharmacyIdentity(env,{result,fail}){
 if(env.FARMA_SPLIT_MODE==='1'&&(!env.REAL_DB||env.REAL_DB===env.DB||env.REAL_DB===env.TEST_DB))fail(503,'Identificação indisponível.');
 const profile=await read(env.REAL_DB||env.DB);
 return result({name:profile.name});
}
export async function pharmacyProfile(req,env,s,{allow,body,result,fail,now}){
 const real=env.REAL_DB||env.DB;
 if(req.method==='GET')return result(await read(real));
 if(req.method!=='POST')fail(405,'Método inválido.');
 allow(s,'staff.manage');
 if(env.TEST_DB&&env.DB===env.TEST_DB)fail(403,'Edite o cadastro da farmácia no modo real.');
 const b=await body(req);
 if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Cadastro inválido.');
 const updates=[];
 for(const [key,max] of Object.entries(fields)){
  if(!Object.hasOwn(b,key))continue;
  if(b[key]!==null&&typeof b[key]!=='string')fail(400,'Campo de cadastro inválido.');
  const value=(b[key]??'').trim().replace(/[\r\n\t]+/g,' ');
  if(value.length>max)fail(400,'Texto muito extenso: '+({name:'nome',address:'endereço',phone:'telefone',email:'e-mail'}[key])+'.');
  updates.push([key,value]);
 }
 if(updates.length){
  // A single update, touching only supplied fields. Missing fields never block or erase a save.
  await real.prepare('INSERT OR IGNORE INTO pharmacy_profile(id) VALUES(1)').run();
  await real.prepare('UPDATE pharmacy_profile SET '+updates.map(([k])=>k+'=?').join(',')+',updated_at=?,updated_by=? WHERE id=1').bind(...updates.map(([,v])=>v),now(),s.id).run();
 }
 return result(await read(real));
}
