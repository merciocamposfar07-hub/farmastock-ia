CREATE TABLE app_mode(id INTEGER PRIMARY KEY CHECK(id=1), mode TEXT NOT NULL CHECK(mode IN ('real','test')), generation INTEGER NOT NULL DEFAULT 0);
INSERT INTO app_mode(id,mode,generation) VALUES(1,'real',0);
