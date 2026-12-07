-- Identity only; no changes to inventory or existing PIN hashes.
CREATE TABLE staff_self_access (
 staff_id TEXT PRIMARY KEY REFERENCES staff(id) ON DELETE CASCADE,
 name_key TEXT NOT NULL,
 birth_date TEXT NOT NULL,
 created_at TEXT NOT NULL,
 UNIQUE(name_key,birth_date)
);
CREATE UNIQUE INDEX staff_self_access_name ON staff_self_access(name_key);

CREATE TRIGGER IF NOT EXISTS staff_self_access_identity_change AFTER UPDATE OF name,password_hash ON staff WHEN NEW.name<>OLD.name OR NEW.password_hash='deleted-account' BEGIN DELETE FROM staff_self_access WHERE staff_id=NEW.id; END;
