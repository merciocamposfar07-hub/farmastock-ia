CREATE TABLE IF NOT EXISTS pending_sales(id TEXT PRIMARY KEY,batch_id TEXT NOT NULL REFERENCES batches(id),actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,code TEXT NOT NULL,name TEXT NOT NULL,qty INTEGER NOT NULL CHECK(qty>0 AND qty<=1000),created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS pending_sales_batch ON pending_sales(batch_id);
