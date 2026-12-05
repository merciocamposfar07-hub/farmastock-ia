const ownerTables=['owner_workbook_chunks','owner_workbooks'];
const tables=[...ownerTables,'received_label_volumes','operation_cancellations','pending_sales','promotion_campaign_audit','promotion_campaigns','finance_price_audit','finance_prices','finance_opening','finance_receipts','invoice_fiscal','invoice_sources','order_receipts','order_lines','orders','invoices','movements','batches','products','notification_inbox','alert_reads','push_deliveries'];
export async function operationalBackup(db,actor,restoreId=null,options={}){
 const id=crypto.randomUUID(),p=(sql,...args)=>db.prepare(sql).bind(...args);
 if(restoreId&&!await p('SELECT id FROM operational_backups WHERE id=?',restoreId).first())throw Error('Backup inexistente');
 const restoreTables=restoreId&&!await p('SELECT backup_id FROM backup_owner_workbook_state WHERE backup_id=?',restoreId).first()?tables.filter(t=>!ownerTables.includes(t)):tables;
 const cols={};for(const t of tables){const r=await db.prepare('PRAGMA table_info('+t+')').all();cols[t]=r.results.map(x=>'"'+x.name.replaceAll('"','""')+'"').join(',');if(!cols[t])throw Error('Tabela indisponível: '+t);}
 const triggers=['movement_no_delete','movement_revision','movement_apply','order_receipt_no_delete','order_receive_apply','promotion_audit_create'];
 const definitions=[];for(const name of triggers){const r=await p("SELECT sql FROM sqlite_master WHERE type='trigger' AND name=?",name).first();if(!r?.sql)throw Error('Proteção ausente: '+name);definitions.push(r.sql);}
 const q=[p('INSERT INTO operational_backups VALUES(?,?,?,?)',id,new Date().toISOString(),actor,restoreId?'before_restore':options.snapshotOnly?'manual':'before_reset')];
 q.push(p('INSERT INTO backup_owner_workbook_state VALUES(?)',id));
 for(const t of tables)q.push(p('INSERT INTO backup_'+t+' (backup_id,'+cols[t]+') SELECT ?,'+cols[t]+' FROM '+t,id));
 if(options.snapshotOnly){await db.batch(q);return id;}
 if(options.existingId){
 const existing=options.existingId;
 if(!await p('SELECT id FROM operational_backups WHERE id=?',existing).first())throw Object.assign(Error('Backup inexistente.'),{code:'BACKUP_MISSING'});
 // Compare actual content, not timestamps or record counts alone. The same
 // predicates are checked again inside the atomic destructive batch.
 const mismatch=t=>{const c=cols[t];return '(EXISTS(SELECT '+c+' FROM '+t+' EXCEPT SELECT '+c+' FROM backup_'+t+' WHERE backup_id=?) OR EXISTS(SELECT '+c+' FROM backup_'+t+' WHERE backup_id=? EXCEPT SELECT '+c+' FROM '+t+') OR (SELECT count(*) FROM '+t+')<>(SELECT count(*) FROM backup_'+t+' WHERE backup_id=?))';};
 // Cloudflare D1 permits at most five terms in a compound SELECT.
 // Check four tables per statement; aggregate ALL mismatches before proceeding.
 // The destructive batch still rechecks each table independently and atomically.
 const changedTables=[];
 for(let i=0;i<tables.length;i+=4){
   const group=tables.slice(i,i+4);
   const probe=await p(group.map(t=>"SELECT '"+t+"' AS table_name WHERE "+mismatch(t)).join(' UNION ALL '),...group.flatMap(()=>[existing,existing,existing])).all();
   changedTables.push(...probe.results.map(r=>r.table_name));
 }
 if(changedTables.length)throw Object.assign(Error('O estoque ou histórico mudou após o backup.'),{code:'BACKUP_STALE',changedTables});
 // Use a migration-provisioned guard, never create a schema object in the
 // destructive transaction. A failing CHECK rolls back every statement.
 q.length=0;
 q.push(db.prepare('DELETE FROM operational_reset_guard'));
 q.push(p("INSERT INTO operational_reset_guard SELECT CASE WHEN EXISTS(SELECT 1 FROM operational_backups WHERE id=?) THEN 1 ELSE 0 END",existing));
 for(const t of tables)q.push(p('INSERT INTO operational_reset_guard SELECT CASE WHEN '+mismatch(t)+' THEN 0 ELSE 1 END',existing,existing,existing));
 q.push(db.prepare('DELETE FROM operational_reset_guard'));
 }
 for(const name of triggers)q.push(db.prepare('DROP TRIGGER '+name));
 for(const t of restoreTables)q.push(db.prepare('DELETE FROM '+t));
 // Verify every live operational table inside the same atomic transaction.
 // A non-empty table aborts the complete reset; archived copies are excluded.
 if(!restoreId){
   const nonempty=tables.map(t=>'EXISTS(SELECT 1 FROM '+t+')').join(' OR ');
   q.push(db.prepare('INSERT INTO operational_reset_guard SELECT CASE WHEN '+nonempty+' THEN 0 ELSE 1 END'));
   q.push(db.prepare('DELETE FROM operational_reset_guard'));
 }
 if(restoreId)for(const t of [...restoreTables].reverse())q.push(p('INSERT INTO '+t+' ('+cols[t]+') SELECT '+cols[t]+' FROM backup_'+t+' WHERE backup_id=?',restoreId));
 for(const sql of definitions)q.push(db.prepare(sql));
 try{await db.batch(q);}catch(err){if(options.existingId&&/CHECK constraint failed.*ok\s*=\s*1/i.test(String(err?.message||err)))throw Object.assign(Error('Dados alterados durante a confirmação.'),{code:'BACKUP_STALE'});throw err;}return options.existingId||id;
}

export async function inspectBackup(db,id,table='products',offset=0){if(!tables.includes(table)||!Number.isSafeInteger(offset)||offset<0)throw Object.assign(Error('Consulta inválida'),{status:400});const backup=await db.prepare('SELECT * FROM operational_backups WHERE id=?').bind(id).first();if(!backup)throw Object.assign(Error('Backup inexistente'),{status:404});const counts=await Promise.all(tables.map(t=>db.prepare('SELECT count(*) n FROM backup_'+t+' WHERE backup_id=?').bind(id).all()));const rows=(await db.prepare('SELECT '+(table==='owner_workbook_chunks'?'backup_id,file_id,part,length(data) AS encoded_length':'*')+' FROM backup_'+table+' WHERE backup_id=? ORDER BY rowid LIMIT 25 OFFSET ?').bind(id,offset).all()).results.map(({backup_id,...row})=>row);return {backup,counts:tables.map((t,i)=>({table:t,count:counts[i].results[0].n})),table,offset,rows};}

// Read-only live totals, independent of archived snapshots. One SELECT avoids
// D1's compound SELECT limit and reports counts from a single read snapshot.
export async function operationalCounts(db){
 const row=await db.prepare('SELECT '+tables.map(t=>'(SELECT count(*) FROM '+t+') AS "'+t+'"').join(',')+', (SELECT count(*) FROM operational_backups) AS archived_backups').first();
 const counts=tables.map(table=>({table,count:Number(row[table])}));
 if(counts.some(x=>!Number.isSafeInteger(x.count)||x.count<0))throw Error('Contagem operacional inválida.');
 return {counts,total:counts.reduce((n,x)=>n+x.count,0),archivedBackups:Number(row.archived_backups)};
}
