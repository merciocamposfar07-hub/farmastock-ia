-- A missing manufacturer lot is an empty value, never a fictitious lot number.
DROP INDEX product_ean_lot;
CREATE UNIQUE INDEX product_ean_lot ON products(code,lot) WHERE code<>'' AND lot<>'';
CREATE UNIQUE INDEX product_ean_pending_lot ON products(code,json_extract(data,'$.expiry')) WHERE code<>'' AND lot='';
