-- Retain distinct expiration observations for the same printed lot and EAN.
-- An unknown date is stored as an empty string, never substituted with another lot's date.
DROP INDEX product_ean_lot;
CREATE UNIQUE INDEX product_ean_lot ON products(code,lot,json_extract(data,'$.expiry')) WHERE code<>'' AND lot<>'';
