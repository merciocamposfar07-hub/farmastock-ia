ALTER TABLE pin_devices ADD COLUMN staff_id TEXT REFERENCES staff(id);
CREATE TABLE device_invites (token_hash TEXT PRIMARY KEY, staff_id TEXT NOT NULL REFERENCES staff(id), created_by TEXT NOT NULL REFERENCES staff(id), expires_at INTEGER NOT NULL, consumed_by TEXT);
CREATE INDEX device_invites_expiry ON device_invites(expires_at);
