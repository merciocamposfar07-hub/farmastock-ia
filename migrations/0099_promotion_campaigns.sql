CREATE TABLE IF NOT EXISTS promotion_campaigns (
 id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id),
 title TEXT NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL,
 price_cents INTEGER NOT NULL CHECK(price_cents>0), original_cents INTEGER NOT NULL,
 cost_cents INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('draft','approved','ended')),
 revision INTEGER NOT NULL DEFAULT 1, actor_id TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS promotion_campaign_product ON promotion_campaigns(product_id,starts_at,ends_at);
CREATE TABLE IF NOT EXISTS promotion_campaign_audit (
 id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL REFERENCES promotion_campaigns(id),
 actor_id TEXT NOT NULL, action TEXT NOT NULL, snapshot TEXT NOT NULL, created_at TEXT NOT NULL
);
