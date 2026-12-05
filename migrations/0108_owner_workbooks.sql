-- Original owner workbooks: restricted central storage, independent of sales and pricing.
CREATE TABLE IF NOT EXISTS owner_workbooks(id TEXT PRIMARY KEY, name TEXT NOT NULL, size INTEGER NOT NULL CHECK(size>0 AND size<=5000000), sha256 TEXT NOT NULL, version TEXT NOT NULL, updated_at TEXT NOT NULL, actor_id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS owner_workbook_chunks(file_id TEXT NOT NULL REFERENCES owner_workbooks(id) ON DELETE CASCADE, part INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(file_id,part));
CREATE TABLE IF NOT EXISTS owner_workbook_guard(ok INTEGER CHECK(ok=1));
CREATE TABLE IF NOT EXISTS backup_owner_workbooks AS SELECT CAST(NULL AS TEXT) AS backup_id,t.* FROM owner_workbooks t WHERE 0;
CREATE INDEX IF NOT EXISTS backup_owner_workbooks_id ON backup_owner_workbooks(backup_id);
CREATE TABLE IF NOT EXISTS backup_owner_workbook_chunks AS SELECT CAST(NULL AS TEXT) AS backup_id,t.* FROM owner_workbook_chunks t WHERE 0;
CREATE INDEX IF NOT EXISTS backup_owner_workbook_chunks_id ON backup_owner_workbook_chunks(backup_id);
CREATE TABLE IF NOT EXISTS backup_owner_workbook_state(backup_id TEXT PRIMARY KEY);
