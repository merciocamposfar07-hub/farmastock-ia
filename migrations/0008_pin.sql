CREATE TABLE staff_pins (staff_id TEXT PRIMARY KEY REFERENCES staff(id), pin_tag TEXT NOT NULL UNIQUE);
CREATE TABLE pin_devices (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
CREATE INDEX pin_devices_expiry ON pin_devices(expires_at);
