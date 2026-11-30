-- Preserve foreign keys to immutable movements; the retained row is not a login account.
CREATE TRIGGER IF NOT EXISTS staff_deleted_no_restore BEFORE UPDATE ON staff WHEN OLD.password_hash='deleted-account' BEGIN SELECT RAISE(ABORT,'deleted_account_cannot_be_restored'); END;
