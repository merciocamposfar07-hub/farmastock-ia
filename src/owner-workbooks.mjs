const MAX=5000000,CHUNK=192000;
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const fileId=v=>typeof v==='string'&&/^[0-9a-f-]{36}$/.test(v);
export async function ownerWorkbookRoutes(req,env,s,h){
 const path=new URL(req.url).pathname;if(!path.startsWith('/api/owner-workbooks'))return null;
 const {allow,result,fail}=h;allow(s,'staff.manage');const db=env.DB,p=(q,...a)=>db.prepare(q).bind(...a);
 const get=id=>p('SELECT * FROM owner_workbooks WHERE id=?',id).first();
 const meta=()=>p('SELECT * FROM owner_workbooks ORDER BY updated_at DESC,id').all();
 if(req.method==='GET'&&path==='/api/owner-workbooks')return result((await meta()).results);
 if(req.method==='GET'&&path==='/api/owner-workbooks/file'){
  const id=new URL(req.url).searchParams.get('id');if(!fileId(id))fail(400,'Arquivo inválido.');
  // One read snapshot so a concurrent replacement cannot mix versions.
  const rows=(await p('SELECT w.*,c.part,c.data FROM owner_workbooks w JOIN owner_workbook_chunks c ON c.file_id=w.id WHERE w.id=? ORDER BY c.part',id).all()).results;
  if(!rows.length)fail(404,'Planilha não encontrada.');
  const {part,data,...file}=rows[0];return result({...file,chunks:rows.map(r=>r.data)});
 }
 if(req.method!=='POST'||!['/api/owner-workbooks/save','/api/owner-workbooks/rename','/api/owner-workbooks/delete'].includes(path))fail(405,'Operação inválida.');
 if(Number(req.headers.get('Content-Length')||0)>6900000)fail(413,'Planilha acima de 5 MB.');
 const raw=await req.text();if(raw.length>6900000)fail(413,'Planilha acima de 5 MB.');let b;try{b=JSON.parse(raw)}catch{fail(400,'JSON inválido.');}
 if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Dados inválidos.');
 const id=b.id||crypto.randomUUID(),existing=!!b.id;if(!fileId(id))fail(400,'Arquivo inválido.');
 const current=existing?await get(id):null;if(existing&&(!current||current.version!==b.version))fail(409,'Planilha alterada ou excluída. Atualize a lista.');
 const save=path.endsWith('/save'),rename=path.endsWith('/rename'),remove=path.endsWith('/delete');
 if(!save&&!existing||existing&&b.confirm!==true)fail(400,'Confirme a alteração da planilha.');
 const version=crypto.randomUUID(),updated=new Date().toISOString(),name=typeof b.name==='string'?b.name.trim():'';
 if(!remove&&(!/\.(xlsx|csv)$/i.test(name)||name.length>180||/[\\/\x00-\x1f]/.test(name)))fail(400,'Nome de arquivo inválido. Use XLSX ou CSV.');
 if(rename&&name.split('.').pop().toLowerCase()!==current.name.split('.').pop().toLowerCase())fail(400,'Mantenha a extensão original.');
 let chunks=[],size=0,digest='';
 if(save){
  if(!Array.isArray(b.chunks)||!b.chunks.length||b.chunks.length>Math.ceil(MAX/CHUNK))fail(400,'Arquivo inválido ou acima de 5 MB.');
  const bytes=[];for(let i=0;i<b.chunks.length;i++){const v=b.chunks[i];if(typeof v!=='string'||v.length>CHUNK*4/3+4||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(v))fail(400,'Arquivo codificado inválido.');let bin;try{bin=atob(v)}catch{fail(400,'Arquivo inválido.');}if(!bin.length||bin.length>CHUNK||i<b.chunks.length-1&&bin.length!==CHUNK)fail(400,'Partes inválidas.');size+=bin.length;if(size>MAX)fail(413,'Planilha acima de 5 MB.');bytes.push(Uint8Array.from(bin,x=>x.charCodeAt(0)));chunks.push(v);}
  const content=new Uint8Array(size);let off=0;for(const a of bytes){content.set(a,off);off+=a.length;}
  if(/\.xlsx$/i.test(name)&&(content[0]!==80||content[1]!==75||content[2]!==3||content[3]!==4))fail(400,'Arquivo XLSX inválido.');
  digest=hex(await crypto.subtle.digest('SHA-256',content));if(digest!==b.sha256)fail(400,'Integridade do arquivo não confirmada.');
 }
 const q=[db.prepare('DELETE FROM owner_workbook_guard')];
 if(existing)q.push(p('INSERT INTO owner_workbook_guard SELECT CASE WHEN EXISTS(SELECT 1 FROM owner_workbooks WHERE id=? AND version=?) THEN 1 ELSE 0 END',id,b.version));
 else q.push(p('INSERT INTO owner_workbook_guard SELECT CASE WHEN (SELECT count(*) FROM owner_workbooks)<20 THEN 1 ELSE 0 END'));
 if(remove){q.push(p('DELETE FROM owner_workbook_chunks WHERE file_id=?',id),p('DELETE FROM owner_workbooks WHERE id=?',id));}
 else if(rename)q.push(p('UPDATE owner_workbooks SET name=?,version=?,updated_at=?,actor_id=? WHERE id=?',name,version,updated,s.id,id));
 else{
  if(existing)q.push(p('DELETE FROM owner_workbook_chunks WHERE file_id=?',id),p('UPDATE owner_workbooks SET name=?,size=?,sha256=?,version=?,updated_at=?,actor_id=? WHERE id=?',name,size,digest,version,updated,s.id,id));
  else q.push(p('INSERT INTO owner_workbooks VALUES(?,?,?,?,?,?,?)',id,name,size,digest,version,updated,s.id));
  chunks.forEach((v,i)=>q.push(p('INSERT INTO owner_workbook_chunks VALUES(?,?,?)',id,i,v)));
 }
 q.push(db.prepare('DELETE FROM owner_workbook_guard'));
 try{await db.batch(q)}catch(err){if(/CHECK constraint failed/i.test(String(err.message)))fail(409,'Limite de 20 planilhas ou alteração concorrente. Atualize a lista.');throw err;}
 return result(remove?{ok:true}:await get(id),save&&!existing?201:200);
}
