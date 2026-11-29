CREATE TABLE leaflet_transcriptions (
 id TEXT PRIMARY KEY REFERENCES leaflet_docs(id), pdf_sha256 TEXT NOT NULL,
 sections TEXT NOT NULL CHECK(json_valid(sections)), reviewer TEXT NOT NULL,
 created_at TEXT NOT NULL
);
