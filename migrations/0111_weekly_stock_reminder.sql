-- Personal reminder preferences, independent of stock movements and operational backup/reset.
CREATE TABLE weekly_stock_preferences(staff_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 6), minute INTEGER NOT NULL CHECK(minute BETWEEN 0 AND 1425 AND minute%15=0));
