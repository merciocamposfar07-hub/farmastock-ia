-- Global schedule only; legacy individual preferences retained for historical compatibility.
CREATE TABLE stock_review_policy(id INTEGER PRIMARY KEY CHECK(id=1),period TEXT NOT NULL CHECK(period IN ('wed','sat','both','15','20','off')),minute INTEGER NOT NULL CHECK(minute BETWEEN 0 AND 1425 AND minute%15=0),start_date TEXT NOT NULL,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL);
