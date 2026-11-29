CREATE TABLE sheet_sync_state (id INTEGER PRIMARY KEY CHECK(id=1), lease TEXT NOT NULL DEFAULT '', lease_until INTEGER NOT NULL DEFAULT 0, last_success TEXT NOT NULL DEFAULT '', last_error TEXT NOT NULL DEFAULT '');
INSERT INTO sheet_sync_state(id) VALUES(1);
