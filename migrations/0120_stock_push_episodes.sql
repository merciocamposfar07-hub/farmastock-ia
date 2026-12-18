-- One active episode per staff member and stock condition. Historical episodes
-- remain in notification_inbox and are already covered by backup/reset.
CREATE UNIQUE INDEX IF NOT EXISTS notification_stock_active_key
ON notification_inbox(staff_id, json_extract(detail,'$.conditionKey'))
WHERE id LIKE 'stock:%' AND CASE WHEN json_valid(detail) THEN json_extract(detail,'$.active')=1 ELSE 0 END;
