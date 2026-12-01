ALTER TABLE pending_sales ADD COLUMN unit TEXT NOT NULL DEFAULT 'pack' CHECK (unit IN ('pack','strip'));
