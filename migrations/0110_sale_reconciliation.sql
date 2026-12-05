-- Preserve the original sale; record physical reconciliation separately from stock movements.
ALTER TABLE pending_sales ADD COLUMN source_product_id TEXT;
ALTER TABLE pending_sales ADD COLUMN reconciled_at TEXT;
ALTER TABLE pending_sales ADD COLUMN reconciled_batch_id TEXT;
ALTER TABLE pending_sales ADD COLUMN reconciled_product_id TEXT;
ALTER TABLE backup_pending_sales ADD COLUMN source_product_id TEXT;
ALTER TABLE backup_pending_sales ADD COLUMN reconciled_at TEXT;
ALTER TABLE backup_pending_sales ADD COLUMN reconciled_batch_id TEXT;
ALTER TABLE backup_pending_sales ADD COLUMN reconciled_product_id TEXT;
CREATE INDEX pending_sales_code ON pending_sales(code);
CREATE INDEX pending_sales_source_product ON pending_sales(source_product_id);
-- Recover the original selected lot from historical short-stock sale payloads.
UPDATE pending_sales SET source_product_id=(SELECT COALESCE(json_extract(b.payload,'$.items['||substr(pending_sales.id,length(pending_sales.batch_id)+8)||'].productId'),json_extract(b.payload,'$['||substr(pending_sales.id,length(pending_sales.batch_id)+8)||'].productId')) FROM batches b WHERE b.id=pending_sales.batch_id)
WHERE substr(id,length(batch_id)+1,7)='-short-' AND substr(id,length(batch_id)+8) NOT GLOB '*[^0-9]*' AND length(substr(id,length(batch_id)+8))>0;
-- For unknown lots, an exact barcode or complete product label identifies a presentation,
-- not a sold lot. Different conversions or conflicting identities remain unresolved.
CREATE VIEW pending_sale_matches AS
WITH candidates AS (
 SELECT s.id,s.created_at,s.qty,s.unit,p.id AS product_id,
   CAST(json_extract(p.data,'$.stripsPerPack') AS INTEGER) AS strips_per_pack,
   CAST(json_extract(p.data,'$.pillsPerStrip') AS INTEGER) AS pills_per_strip,
   COALESCE(NULLIF(p.code,''),json_array(json_extract(p.data,'$.name'),json_extract(p.data,'$.lab'),json_extract(p.data,'$.strength'),json_extract(p.data,'$.form'))) AS identity,
   CASE WHEN s.unit='strip' THEN json_extract(p.data,'$.stripsCountedAt') ELSE json_extract(p.data,'$.shelfCountedAt') END AS counted_at
 FROM pending_sales s JOIN products p ON (
   (s.reconciled_product_id IS NOT NULL AND p.id=s.reconciled_product_id) OR
   (s.reconciled_product_id IS NULL AND s.source_product_id IS NOT NULL AND p.id=s.source_product_id) OR
   (s.reconciled_product_id IS NULL AND s.source_product_id IS NULL AND (
      (s.code<>'' AND p.code=s.code) OR
      (s.code='' AND s.name<>'' AND upper(trim(s.name))=upper(trim(json_extract(p.data,'$.name')||' '||json_extract(p.data,'$.strength')||' '||json_extract(p.data,'$.lab')||' '||json_extract(p.data,'$.form'))) AND coalesce(json_extract(p.data,'$.strength'),'')<>'' AND coalesce(json_extract(p.data,'$.lab'),'')<>'' AND coalesce(json_extract(p.data,'$.form'),'')<>'')
   ) AND json_extract(p.data,'$.expiry')>=date(s.created_at,'-3 hours'))
 )
 WHERE NOT EXISTS(SELECT 1 FROM operation_cancellations c WHERE c.batch_id=s.batch_id)
 AND (s.unit='pack' OR json_extract(p.data,'$.fraction')=1)
)
SELECT id,created_at,qty,unit,MIN(product_id) AS matched_product_id,MIN(strips_per_pack) AS strips_per_pack,MIN(pills_per_strip) AS pills_per_strip,
 MIN(CASE WHEN julianday(counted_at)>julianday(created_at) THEN 1 ELSE 0 END) AS all_counted,COUNT(*) AS matched_lots
FROM candidates GROUP BY id,created_at,qty,unit
HAVING COUNT(DISTINCT identity)=1 AND COUNT(DISTINCT json_array(strips_per_pack,pills_per_strip))=1 AND MIN(strips_per_pack)>0 AND MIN(pills_per_strip)>0;
