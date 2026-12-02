const tables=['received_label_volumes','operation_cancellations','pending_sales','promotion_campaign_audit','promotion_campaigns','finance_price_audit','finance_prices','finance_opening','finance_receipts','invoice_fiscal','invoice_sources','order_receipts','order_lines','orders','invoices','movements','batches','products','alert_reads','push_deliveries'];
export async function operationalBackup(db,actor,restoreId=null){
 const id=crypto.randomUUID(),p=(sql,...args)=>db.prepare(sql).bind(...args);
 if(restoreId&&!await p('SELECT id FROM operational_backups WHERE id=?',restoreId).first())throw Error('Backup inexistente');
 const cols={};for(const t of tables){const r=await db.prepare('PRAGMA table_info('+t+')').all();cols[t]=r.results.map(x=>'"'+x.name.replaceAll('"','""')+'"').join(',');if(!cols[t])throw Error('Tabela indisponível');}
 const triggers=['movement_no_delete','movement_revision','movement_apply','order_receipt_no_delete','order_receive_apply','promotion_audit_create'];
 const definitions=[];for(const name of triggers){const r=await p("SELECT sql FROM sqlite_master WHERE type='trigger' AND name=?",name).first();if(!r?.sql)throw Error('Proteção ausente: '+name);definitions.push(r.sql);}
 const q=[p('INSERT INTO operational_backups VALUES(?,?,?,?)',id,new Date().toISOString(),actor,restoreId?'before_restore':'before_reset')];
 for(const t of tables)q.push(p('INSERT INTO backup_'+t+' (backup_id,'+cols[t]+') SELECT ?,'+cols[t]+' FROM '+t,id));
 for(const name of triggers)q.push(db.prepare('DROP TRIGGER '+name));
 for(const t of tables)q.push(db.prepare('DELETE FROM '+t));
 if(restoreId)for(const t of [...tables].reverse())q.push(p('INSERT INTO '+t+' ('+cols[t]+') SELECT '+cols[t]+' FROM backup_'+t+' WHERE backup_id=?',restoreId));
 for(const sql of definitions)q.push(db.prepare(sql));
 await db.batch(q);return id;
}
