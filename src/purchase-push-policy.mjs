// Purchase notifications follow the pharmacy's local calendar. Preserve inbox
// episodes on Sundays; do not claim a delivery or restart the reminder clock.
export const isPurchasePush=category=>['critical','urgentPurchase','nextPurchase','forecast'].includes(category);
const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Recife',weekday:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
export function purchasePushTTL(stamp=Date.now()){
 const p=Object.fromEntries(formatter.formatToParts(new Date(stamp)).map(x=>[x.type,x.value]));
 if(p.weekday==='Sun')return 0;
 // On Saturday expire queued purchase pushes before Sunday begins in Recife.
 return p.weekday==='Sat'?Math.max(0,Math.min(3600,86400-Number(p.hour)*3600-Number(p.minute)*60-Number(p.second)-1)):3600;
}
