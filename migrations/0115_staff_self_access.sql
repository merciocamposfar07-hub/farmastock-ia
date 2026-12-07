-- Identity only; no changes to inventory or existing PIN hashes.
CREATE TABLE staff_self_access (
 staff_id TEXT PRIMARY KEY REFERENCES staff(id) ON DELETE CASCADE,
 name_key TEXT NOT NULL,
 birth_date TEXT NOT NULL,
 created_at TEXT NOT NULL,
 UNIQUE(name_key,birth_date)
);
CREATE UNIQUE INDEX staff_self_access_name ON staff_self_access(name_key);
