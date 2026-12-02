-- Persistent, empty transaction guard. A mismatch aborts the complete reset.
CREATE TABLE IF NOT EXISTS operational_reset_guard (ok INTEGER CHECK(ok=1));
