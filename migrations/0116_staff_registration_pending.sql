-- Public self-registration is not authorization to operate the pharmacy.
CREATE TABLE staff_registration_pending(staff_id TEXT PRIMARY KEY REFERENCES staff(id) ON DELETE CASCADE,created_at TEXT NOT NULL);
CREATE TRIGGER staff_registration_complete AFTER UPDATE OF permissions,password_hash ON staff WHEN NEW.permissions<>'[]' OR NEW.password_hash='deleted-account' BEGIN DELETE FROM staff_registration_pending WHERE staff_id=NEW.id; END;
