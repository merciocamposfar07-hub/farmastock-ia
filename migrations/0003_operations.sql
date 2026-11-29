CREATE TABLE invoices (access_key TEXT PRIMARY KEY, batch_id TEXT NOT NULL REFERENCES batches(id), number TEXT NOT NULL, supplier TEXT NOT NULL, carrier TEXT NOT NULL, issued TEXT NOT NULL, actor_id TEXT NOT NULL REFERENCES staff(id), received_at TEXT NOT NULL);
CREATE TABLE popular_codes (code TEXT PRIMARY KEY, source TEXT NOT NULL, version TEXT NOT NULL, imported_by TEXT NOT NULL REFERENCES staff(id), imported_at TEXT NOT NULL);
CREATE TABLE push_subscriptions (endpoint TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff(id), created_at TEXT NOT NULL);
CREATE TABLE push_deliveries (endpoint TEXT NOT NULL REFERENCES push_subscriptions(endpoint) ON DELETE CASCADE, alert_key TEXT NOT NULL, attempted_at TEXT NOT NULL, PRIMARY KEY(endpoint,alert_key));
