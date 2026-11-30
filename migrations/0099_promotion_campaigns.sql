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

CREATE TRIGGER IF NOT EXISTS test_guard_campaign_insert BEFORE INSERT ON promotion_campaigns WHEN (SELECT test_guard=1 AND mode<>'test' FROM app_mode WHERE id=1) BEGIN SELECT RAISE(ABORT,'test_environment_closed'); END;
CREATE TRIGGER IF NOT EXISTS test_guard_campaign_update BEFORE UPDATE ON promotion_campaigns WHEN (SELECT test_guard=1 AND mode<>'test' FROM app_mode WHERE id=1) BEGIN SELECT RAISE(ABORT,'test_environment_closed'); END;
CREATE TRIGGER IF NOT EXISTS test_guard_campaign_audit_insert BEFORE INSERT ON promotion_campaign_audit WHEN (SELECT test_guard=1 AND mode<>'test' FROM app_mode WHERE id=1) BEGIN SELECT RAISE(ABORT,'test_environment_closed'); END;
CREATE TRIGGER IF NOT EXISTS promotion_no_overlap BEFORE UPDATE ON promotion_campaigns WHEN NEW.status='approved' AND EXISTS(SELECT 1 FROM promotion_campaigns c WHERE c.id<>NEW.id AND c.product_id=NEW.product_id AND c.status='approved' AND c.starts_at<NEW.ends_at AND c.ends_at>NEW.starts_at) BEGIN SELECT RAISE(ABORT,'overlapping_campaign'); END;
CREATE TRIGGER IF NOT EXISTS promotion_audit_create AFTER INSERT ON promotion_campaigns BEGIN INSERT INTO promotion_campaign_audit VALUES(lower(hex(randomblob(16))),NEW.id,NEW.actor_id,'create',json_object('status',NEW.status,'revision',NEW.revision,'price_cents',NEW.price_cents),NEW.updated_at); END;
CREATE TRIGGER IF NOT EXISTS promotion_audit_update AFTER UPDATE ON promotion_campaigns BEGIN INSERT INTO promotion_campaign_audit VALUES(lower(hex(randomblob(16))),NEW.id,NEW.actor_id,CASE WHEN NEW.status='approved' AND OLD.status='draft' THEN 'approve' WHEN NEW.status='ended' THEN 'end' ELSE 'edit' END,json_object('status',NEW.status,'revision',NEW.revision,'price_cents',NEW.price_cents,'starts_at',NEW.starts_at,'ends_at',NEW.ends_at,'product_id',NEW.product_id,'title',NEW.title,'cost_cents',NEW.cost_cents,'original_cents',NEW.original_cents),NEW.updated_at); END;
