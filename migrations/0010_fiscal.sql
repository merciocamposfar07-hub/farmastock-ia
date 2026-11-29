
CREATE TABLE fiscal_company (id INTEGER PRIMARY KEY CHECK(id=1), legal_name TEXT NOT NULL, cnpj TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL, updated_by TEXT NOT NULL REFERENCES staff(id));
CREATE TABLE invoice_fiscal (access_key TEXT PRIMARY KEY REFERENCES invoices(access_key), data TEXT NOT NULL CHECK(json_valid(data)));
