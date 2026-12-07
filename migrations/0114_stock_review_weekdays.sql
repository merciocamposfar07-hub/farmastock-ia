-- Preserve prior schedule and dates; use a separate policy table for selectable weekdays.
CREATE TABLE stock_review_schedule(id INTEGER PRIMARY KEY CHECK(id=1),period TEXT NOT NULL CHECK(period IN ('weekly','15','20','off')),days_mask INTEGER NOT NULL CHECK(days_mask BETWEEN 1 AND 63),minute INTEGER NOT NULL CHECK(minute BETWEEN 0 AND 1425 AND minute%15=0),start_date TEXT NOT NULL,updated_at TEXT NOT NULL,updated_by TEXT NOT NULL);
INSERT INTO stock_review_schedule(id,period,days_mask,minute,start_date,updated_at,updated_by)
SELECT id,CASE WHEN period IN ('wed','sat','both') THEN 'weekly' ELSE period END,CASE period WHEN 'wed' THEN 4 WHEN 'both' THEN 36 ELSE 32 END,minute,start_date,updated_at,updated_by FROM stock_review_policy;
