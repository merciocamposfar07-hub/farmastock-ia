import '../public/turnover.js';
export const analyzeTurnover=(products,history,now)=>globalThis.FarmaTurnover.analyze(products,history,now);
export async function turnoverRoutes(req,env,s,h){const path=new URL(req.url).pathname,{allow,result,stmt,text}=h;if(path!=='/api/turnover/months'||req.method!=='GET')return null;allow(s,'stock.read');const after=text(new URL(req.url).searchParams.get('after'),80);
const rows=(await stmt(env,"SELECT id FROM products WHERE id>? ORDER BY id LIMIT 50",after).all()).results;if(!rows.length)return result([]);
return result(await readTurnoverHistory(env,stmt,rows.map(r=>r.id)));}
export async function readTurnoverHistory(env,stmt,productIds){
if(!productIds.length)return [];const cancellations=await stmt(env,"SELECT name FROM sqlite_master WHERE type='table' AND name='operation_cancellations'").first();
const active=cancellations?" AND NOT EXISTS(SELECT 1 FROM operation_cancellations c WHERE c.batch_id=movements.batch_id)":"";
const ids=JSON.stringify(productIds),cutoff=new Date(Date.now()-400*86400000).toISOString();const sales=(await stmt(env,"SELECT product_id,strftime('%Y-%m',created_at,'-3 hours') AS month,SUM(CASE WHEN unit='pack' THEN quantity WHEN unit='strip' THEN quantity*1.0/json_extract(before_data,'$.stripsPerPack') ELSE 0 END) AS sold,SUM(CASE WHEN channel='popular' THEN quantity ELSE 0 END) AS popular FROM movements WHERE type='sell'"+active+" AND created_at>=? AND product_id IN (SELECT value FROM json_each(?)) GROUP BY product_id,month",cutoff,ids).all()).results,starts=(await stmt(env,"SELECT product_id,MIN(created_at) AS first,MAX(CASE WHEN type='sell'"+active+" THEN created_at END) AS lastSale FROM movements WHERE product_id IN (SELECT value FROM json_each(?)) GROUP BY product_id",ids).all()).results;
const first=new Map(starts.map(x=>[x.product_id,x])),groups=new Map();for(const x of sales){const g=groups.get(x.product_id)||{};g[x.month]=x.sold;groups.set(x.product_id,g)}return productIds.map(id=>({id,months:groups.get(id)||{},first:first.get(id)?.first??null,lastSale:first.get(id)?.lastSale??null}));}

