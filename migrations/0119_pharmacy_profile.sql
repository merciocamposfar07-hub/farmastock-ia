-- Presentation identity, deliberately independent of fiscal recipient validation.
CREATE TABLE IF NOT EXISTS pharmacy_profile (
  id INTEGER PRIMARY KEY CHECK(id=1),
  name TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO pharmacy_profile(id,name,address)
VALUES(1,'Farmácia Barata do Trabalhador','Avenida São José, 44 - Centro, Chã Grande - Pernambuco');
