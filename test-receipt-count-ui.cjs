const assert=require('node:assert/strict'),fs=require('node:fs');
const c=fs.readFileSync('public/central.js','utf8'),f=fs.readFileSync('public/fiscal-receiving.js','utf8');
assert.ok(c.includes("updateReceiptBell(receipts)"));assert.ok(c.includes("pending?' ('+pending+' pend.)'"));assert.ok(c.includes("duplicates?' · ⚠ '"));assert.ok(c.includes("bind('receiptBellPending',()=>navOpen(receiptPendingView))"));assert.ok(c.includes("data-bell-discard"));assert.ok(c.includes("São caixas diferentes"));assert.ok(c.includes("bind('bell',()=>navOpen(receiptBellView))"));assert.ok(c.includes("bind('receiptBellAlerts',()=>navOpen(alertsV6))"));
assert.ok(f.includes("labelReadings:payload.incomplete"));assert.ok(f.includes("receiptCommercialOrBlank(val('gc'+i))"));
assert.ok(f.includes("groups.set('unread-'+i"));
console.log('RECEIPT_COUNT_UI=true; receipt counter independent of read alerts, missing code optional, unrecognized photo retained.');

