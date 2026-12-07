-- Device-specific last test and explicit acknowledgement, independent of stock.
CREATE TABLE push_device_checks(endpoint TEXT PRIMARY KEY REFERENCES push_subscriptions(endpoint) ON DELETE CASCADE, staff_id TEXT NOT NULL, test_id TEXT NOT NULL, requested_at TEXT NOT NULL, status TEXT NOT NULL, finished_at TEXT, confirmed_at TEXT);
CREATE INDEX push_device_checks_staff ON push_device_checks(staff_id);
CREATE TRIGGER push_device_checks_rebind AFTER UPDATE OF staff_id,p256dh,auth ON push_subscriptions
WHEN OLD.staff_id<>NEW.staff_id OR OLD.p256dh IS NOT NEW.p256dh OR OLD.auth IS NOT NEW.auth
BEGIN DELETE FROM push_device_checks WHERE endpoint=NEW.endpoint; END;
