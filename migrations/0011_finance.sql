
CREATE TABLE finance_policy(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL CHECK(json_valid(data)), updated_by TEXT NOT NULL REFERENCES staff(id), updated_at TEXT NOT NULL);
CREATE TABLE finance_policy_audit(id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)), actor_id TEXT NOT NULL REFERENCES staff(id), created_at TEXT NOT NULL);
CREATE TABLE finance_receipts(id TEXT PRIMARY KEY, access_key TEXT NOT NULL REFERENCES invoices(access_key), product_id TEXT NOT NULL REFERENCES products(id), data TEXT NOT NULL CHECK(json_valid(data)), created_at TEXT NOT NULL);
CREATE INDEX finance_receipts_product ON finance_receipts(product_id,created_at);
CREATE TABLE finance_opening(product_id TEXT PRIMARY KEY REFERENCES products(id), source_hash TEXT NOT NULL, cost_cents INTEGER, sale_cents INTEGER, created_at TEXT NOT NULL, actor_id TEXT NOT NULL REFERENCES staff(id));
CREATE TABLE finance_prices(product_id TEXT PRIMARY KEY REFERENCES products(id), sale_cents INTEGER NOT NULL CHECK(sale_cents>0), data TEXT NOT NULL CHECK(json_valid(data)), actor_id TEXT NOT NULL REFERENCES staff(id), updated_at TEXT NOT NULL);
CREATE TABLE finance_price_audit(id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id), data TEXT NOT NULL CHECK(json_valid(data)), actor_id TEXT NOT NULL REFERENCES staff(id), created_at TEXT NOT NULL);
