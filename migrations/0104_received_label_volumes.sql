CREATE TABLE IF NOT EXISTS received_label_volumes (volume_key TEXT PRIMARY KEY, batch_id TEXT NOT NULL REFERENCES batches(id));
