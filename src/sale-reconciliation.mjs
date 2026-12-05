// An absolute physical count already includes prior sales. Never create another sale or debit here.
export function reconcileCountStatement(env,stmt,batchId,at){
 return stmt(env,`UPDATE pending_sales SET reconciled_at=?,reconciled_batch_id=?,reconciled_product_id=(SELECT m.matched_product_id FROM pending_sale_matches m WHERE m.id=pending_sales.id)
 WHERE reconciled_at IS NULL AND EXISTS(SELECT 1 FROM pending_sale_matches m WHERE m.id=pending_sales.id AND m.all_counted=1)`,at,batchId);
}
export async function pendingDemandAvailable(env,stmt){return !!await stmt(env,"SELECT name FROM sqlite_master WHERE type='view' AND name='pending_sale_matches'").first();}
