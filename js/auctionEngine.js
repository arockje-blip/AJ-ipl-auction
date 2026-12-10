// Pure calculation module. Prices are in LAKHS (100 = 1 crore).
export const DEFAULTS = {name:'IPL Mega Auction 2027',purse:12000,minSquad:18,maxSquad:25,maxOverseas:9,timer:30,minBase:30,rules:'custom',maxRetention:6,retSlabs:[1800,1400,1100,1800,1400,1100],rtmEnabled:true,rtmCount:3,allowRedraw:true,allowManual:true,allowBids:true,incs:'500:10,1000:25,99999:50',quick:'300,500,800,1000'};
// Bid increments come from a setting like "100:5,200:10,500:20,99999:25" = below 1 Cr step 5 L, below 2 Cr step 10 L ...
export const parseIncs = s => String(s||'').split(',').map(x=>x.trim().split(':').map(Number)).filter(p=>p.length===2&&p[0]>0&&p[1]>0).sort((a,b)=>a[0]-b[0]);
export const increment = (cur,incs=DEFAULTS.incs) => { const t=parseIncs(incs); return (t.find(([upto])=>cur<upto)||t[t.length-1]||[0,25])[1]; };
// quick-bid jump buttons, lakhs, e.g. '300,500,800,1000' = 3, 5, 8, 10 Cr. blank = none
export const quickList = q => String(q??'').split(',').map(x=>+x.trim()).filter(x=>x>0).sort((a,b)=>a-b);
export const nextBid = (cur,base,hasBid,incs) => hasBid ? cur+increment(cur,incs) : base;
export const remainingPurse = t => t.initialPurse - (t.retentionSpend||0) - (t.spent||0);
export function maxAffordable(t,s){
  const need = Math.max(0, s.minSquad - t.squad.length - 1);
  return Math.max(0, t.purse - need*s.minBase);
}
export function bidError(t,p,amt,s){
  if(t.squad.includes(p.id)) return 'Player already owned';
  if(t.squad.length >= s.maxSquad) return 'Squad full';
  if(p.overseas && t.overseas >= s.maxOverseas) return 'Overseas limit reached';
  if(amt > t.purse) return 'Exceeds purse';
  if(amt > maxAffordable(t,s)) return 'Must keep reserve for minimum squad';
  return null;
}
export const stats = prices => prices.length ? {avg:prices.reduce((a,b)=>a+b,0)/prices.length,max:Math.max(...prices),min:Math.min(...prices)} : {avg:0,max:0,min:0};
export const fmt = l => l>=100 ? (l/100).toFixed(2).replace(/\.?0+$/,'')+' Cr' : l+' L';
