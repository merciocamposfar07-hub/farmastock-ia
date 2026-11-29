CREATE TABLE staff (id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL CHECK(active IN (0,1)), permissions TEXT NOT NULL CHECK(json_valid(permissions)), password_hash TEXT NOT NULL, salt TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff(id), expires_at INTEGER NOT NULL);
CREATE INDEX sessions_staff ON sessions(staff_id);
CREATE TABLE login_attempts (key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL);
CREATE TABLE products (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)), revision INTEGER NOT NULL DEFAULT 0, code TEXT NOT NULL DEFAULT '', lot TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE UNIQUE INDEX product_ean_lot ON products(code,lot) WHERE code<>'';
CREATE TABLE movements (id TEXT PRIMARY KEY, batch_id TEXT NOT NULL, product_id TEXT NOT NULL REFERENCES products(id), actor_id TEXT NOT NULL REFERENCES staff(id), actor_name TEXT NOT NULL, type TEXT NOT NULL, unit TEXT NOT NULL, quantity INTEGER NOT NULL, channel TEXT NOT NULL, reason TEXT NOT NULL, expected_revision INTEGER NOT NULL, before_data TEXT NOT NULL CHECK(json_valid(before_data)), after_data TEXT NOT NULL CHECK(json_valid(after_data)), created_at TEXT NOT NULL);
CREATE INDEX movement_batch ON movements(batch_id);
CREATE INDEX movement_product ON movements(product_id,created_at);
CREATE TRIGGER movement_revision BEFORE INSERT ON movements BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM products WHERE id=NEW.product_id AND revision=NEW.expected_revision AND data=NEW.before_data) THEN RAISE(ABORT,'stale_revision') END;
END;
CREATE TRIGGER movement_apply AFTER INSERT ON movements BEGIN
 UPDATE products SET data=NEW.after_data, revision=revision+1, code=json_extract(NEW.after_data,'$.code'), lot=json_extract(NEW.after_data,'$.lot'), updated_at=NEW.created_at WHERE id=NEW.product_id;
END;
CREATE TRIGGER movement_no_update BEFORE UPDATE ON movements BEGIN SELECT RAISE(ABORT,'immutable_audit'); END;
CREATE TRIGGER movement_no_delete BEFORE DELETE ON movements BEGIN SELECT RAISE(ABORT,'immutable_audit'); END;
CREATE TABLE batches (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES staff(id), payload TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE staff_audit (id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES staff(id), target_id TEXT NOT NULL REFERENCES staff(id), action TEXT NOT NULL, before_data TEXT, after_data TEXT, created_at TEXT NOT NULL);
