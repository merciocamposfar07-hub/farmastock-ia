-- Persistent per-staff inbox. No dependency on product rows or push subscriptions.
CREATE TABLE notification_inbox(staff_id TEXT NOT NULL, id TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, read_at TEXT, PRIMARY KEY(staff_id,id));
CREATE INDEX notification_inbox_unread ON notification_inbox(staff_id,read_at,created_at);
CREATE INDEX notification_inbox_order ON notification_inbox(staff_id,created_at,id);
CREATE TABLE backup_notification_inbox AS SELECT CAST(NULL AS TEXT) AS backup_id,t.* FROM notification_inbox t WHERE 0;
CREATE INDEX backup_notification_inbox_id ON backup_notification_inbox(backup_id);
