// auction logic that talks to firestore, with the service injected (S) so node tests can use an in-memory stand-in.
// no cdn imports here. app.js passes the real firebase-service.js module.
import * as E from './auctionEngine.js';
export const slug=n=>String(n??'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const rnd=(a,r)=>a[Math.floor(r()*a.length)];
// set order is fixed: the first set (by order) that still has an available player is the only one that can be drawn from.
export function pickMain(sets,av,rand=Math.random){
  const cur=sets.find(s=>av.some(p=>p.setId===s.name)); if(!cur) return null;
  const pool=av.filter(p=>p.setId===cur.name); return {player:rnd(pool,rand),pool:pool.length,set:cur.name,round:'main'};
}
// unsold round: only after no available player is left; each unsold player is re-offered once (reoffered flag), earliest set first.
export function pickUnsold(sets,un,rand=Math.random){
  un=un.filter(p=>!p.reoffered); if(!un.length) return null;
  const ord=new Map(sets.map((s,i)=>[s.name,i])), o=p=>ord.get(p.setId)??999, first=Math.min(...un.map(o)), pool=un.filter(p=>o(p)===first);
  return {player:rnd(pool,rand),pool:pool.length,set:pool[0].setId,round:'unsold'};
}
export function makeOps({S,cfg}){
  const AR=()=>S.ref('auctions','current'), liveOrPaused=d=>['live','paused'].includes(d.status);
  async function joinTeam(fid,user){
    const sd=await S.getDoc(S.ref('auctionSettings','main')), c={...E.DEFAULTS,...(sd.exists()?sd.data():{})};
    await S.runTransaction(S.db,async tx=>{
      const a=(await tx.get(AR())).data()||{}, t=await tx.get(S.ref('teams',fid)), m=await tx.get(S.ref('members',user.id));
      if(a.status&&a.status!=='idle') throw new Error('this auction has already started');
      if(m.exists()) return;
      if(t.exists()) throw new Error('this franchise is already taken in this auction');
      tx.set(S.ref('teams',fid),{franchiseId:fid,participant:user.id,name:user.name,initialPurse:c.purse,retentionSpend:0,spent:0,purse:c.purse,squad:[],overseas:0,prices:[],retained:[],retCosts:[],rtmLeft:c.rtmCount,rtmUsed:0});
      tx.set(S.ref('participants',user.id),{name:user.name,franchiseId:fid}); tx.set(S.ref('members',user.id),{role:'participant',teamId:fid,name:user.name}); });
  }
  // picker seats 1-10 per auction, first come first served, no password
  async function joinPicker(slot,user){
    const n=Number(slot); if(!Number.isInteger(n)||n<1||n>10) throw new Error('pick a slot from 1 to 10');
    await S.runTransaction(S.db,async tx=>{
      const sl=await tx.get(S.ref('pickerSlots',String(n))), m=await tx.get(S.ref('members',user.id));
      if(m.exists()) return;
      if(sl.exists()) throw new Error('picker slot '+n+' is already taken');
      tx.set(S.ref('pickerSlots',String(n)),{uid:user.id,name:user.name,at:Date.now()});
      tx.set(S.ref('members',user.id),{role:'picker',slot:n,name:user.name}); });
  }
  async function startPlayer(pid){
    await S.runTransaction(S.db,async tx=>{
      const a=(await tx.get(AR())).data()||{status:'idle'}, pl=await tx.get(S.ref('players',pid));
      if(a.status!=='idle') throw new Error('Finish the current player first'); if(a.closed) throw new Error('The auction has ended');
      const p=pl.exists()?pl.data():null, st=p&&p.status;
      if(!p||!(st==='available'||(st==='unsold'&&!p.reoffered))) throw new Error('Player is not available (already drawn?)');
      tx.update(S.ref('players',pid),st==='unsold'?{status:'live',reoffered:true}:{status:'live'});
      tx.set(AR(),{status:'live',player:p,prevStatus:st,bid:0,bidTeam:null,bidder:null,endsAt:Date.now()+cfg().timer*1000,log:[],hist:[],rtmTeam:null,pausedLeft:null}); });
  }
  async function drawNext(rand=Math.random){
    const sets=(await S.getDocs(S.col('auctionSets'))).docs.map(d=>d.data()).sort((x,y)=>(x.order??99)-(y.order??99)||x.name.localeCompare(y.name));
    const q=s=>S.getDocs(S.query(S.col('players'),S.where('status','==',s))).then(r=>r.docs.map(d=>d.data()));
    let r=pickMain(sets,await q('available'),rand); if(!r) r=pickUnsold(sets,await q('unsold'),rand);
    if(!r) throw new Error('auction complete: no players left');
    await startPlayer(r.player.id); return r;
  }
  // one place that finalises a player. reads first, writes after (firestore transaction rule).
  async function applySale(tx,d,teamId,how){
    const c=cfg(), pr=S.ref('players',d.player.id), hr=S.ref('auctionHistory',d.player.id);
    if(!teamId){ tx.update(pr,{status:'unsold'}); tx.set(hr,{player:d.player.name,team:null,price:0,bids:d.log||[],at:Date.now(),how:'unsold'}); }
    else{ const tr=S.ref('teams',teamId), t=(await tx.get(tr)).data(), err=E.bidError(t,d.player,d.bid,c); if(err) throw new Error(err);
      const sp=t.spent+d.bid;
      tx.update(tr,{spent:sp,purse:t.initialPurse-(t.retentionSpend||0)-sp,squad:[...t.squad,d.player.id],overseas:t.overseas+(d.player.overseas?1:0),prices:[...t.prices,d.bid],...(how==='rtm'?{rtmLeft:(t.rtmLeft??c.rtmCount)-1,rtmUsed:(t.rtmUsed||0)+1}:{})});
      tx.update(pr,{status:'sold',soldTo:teamId,price:d.bid});
      tx.set(hr,{player:d.player.name,team:teamId,price:d.bid,bids:d.log||[],at:Date.now(),how}); }
    tx.update(AR(),{status:'idle',rtmTeam:null,pausedLeft:null});
  }
  const sold=()=>S.runTransaction(S.db,async tx=>{
    const c=cfg(), d=(await tx.get(AR())).data(); if(!liveOrPaused(d)) throw new Error('Nothing live'); if(!d.bidTeam) throw new Error('No bids. Mark UNSOLD instead');
    const pv=d.player.prevTeam; let offer=false;
    if(c.rtmEnabled!==false&&pv&&pv!==d.bidTeam){ const ps=await tx.get(S.ref('teams',pv)); if(ps.exists()){ const t=ps.data(); offer=(t.rtmLeft??c.rtmCount)>0&&!E.bidError(t,d.player,d.bid,c); } }
    if(offer){ tx.update(AR(),{status:'rtm',rtmTeam:pv,pausedLeft:null}); return; }
    await applySale(tx,d,d.bidTeam,'auction'); });
  const unsold=()=>S.runTransaction(S.db,async tx=>{ const d=(await tx.get(AR())).data(); if(!liveOrPaused(d)) throw new Error('Nothing live'); await applySale(tx,d,null,'unsold'); });
  const rtmDecide=accept=>S.runTransaction(S.db,async tx=>{ const d=(await tx.get(AR())).data(); if(d.status!=='rtm') throw new Error('No RTM decision pending');
    await applySale(tx,d,accept?d.rtmTeam:d.bidTeam,accept?'rtm':'rtm-declined'); });
  const pauseResume=()=>S.runTransaction(S.db,async tx=>{ const d=(await tx.get(AR())).data();
    if(d.status==='live') tx.update(AR(),{status:'paused',pausedLeft:Math.max(0,(d.endsAt||0)-Date.now())});
    else if(d.status==='paused') tx.update(AR(),{status:'live',endsAt:Date.now()+Math.max(5000,d.pausedLeft||0),pausedLeft:null});
    else throw new Error('Nothing to pause'); });
  const rejectBid=()=>S.runTransaction(S.db,async tx=>{ const d=(await tx.get(AR())).data(); if(!liveOrPaused(d)) throw new Error('Nothing live');
    const h=[...(d.hist||[])]; if(!h.length) throw new Error('No bid to reject'); const rj=h.pop(), last=h[h.length-1];
    tx.update(AR(),{hist:h,bid:last?last.amt:0,bidTeam:last?last.team:null,bidder:last?last.bidder:null,log:[...(d.log||[]),`REJECTED ${rj.team.toUpperCase()} ${E.fmt(rj.amt)}`],...(d.status==='live'?{endsAt:Date.now()+cfg().timer*1000}:{})}); });
  async function redraw(){ if(cfg().allowRedraw===false) throw new Error('Redraw is switched off in Settings');
    await S.runTransaction(S.db,async tx=>{ const d=(await tx.get(AR())).data(); if(!liveOrPaused(d)) throw new Error('Nothing live'); if(d.bid) throw new Error('Bids exist. Reject them first');
      tx.update(S.ref('players',d.player.id),d.prevStatus==='unsold'?{status:'unsold',reoffered:false}:{status:'available'});
      tx.update(AR(),{status:'idle',player:null,log:[],hist:[],rtmTeam:null,pausedLeft:null}); }); }
  async function manualPick(name){ if(cfg().allowManual===false) throw new Error('Manual pick is switched off in Settings');
    const id=slug(name); if(!id) throw new Error('Type a player name'); const p=await S.getDoc(S.ref('players',id));
    if(!p.exists()) throw new Error('No player named "'+String(name).trim()+'" (matching ignores case)');
    const d=p.data(); if(!(d.status==='available'||(d.status==='unsold'&&!d.reoffered))) throw new Error(d.name+' is '+d.status);
    await startPlayer(id); }
  const toggleEnd=()=>S.runTransaction(S.db,async tx=>{ const d=(await tx.get(AR())).data(); if(d.status!=='idle') throw new Error('Finish the current player first'); tx.update(AR(),{closed:!d.closed}); });
  // jump = optional exact amount in lakhs (quick-bid). it must be at least the normal next bid.
  const placeBid=(teamId,bidder,jump)=>S.runTransaction(S.db,async tx=>{
    const c=cfg(), a=(await tx.get(AR())).data(), tm=(await tx.get(S.ref('teams',teamId))).data();
    if(!tm) throw new Error('No team assigned'); if(c.allowBids===false) throw new Error('Bidding is switched off');
    if(a.status!=='live') throw new Error(a.status==='paused'?'Auction is paused':'Not live');
    if(a.endsAt<Date.now()) throw new Error('Timer ended'); if(a.bidTeam===teamId) throw new Error('You lead');
    const nb=E.nextBid(a.bid,a.player.base,!!a.bid,c.incs); let amt=nb;
    if(jump!=null){ amt=Math.round(+jump); if(!(amt>=nb)) throw new Error('Quick bid must be at least '+E.fmt(nb)); if(!E.quickList(c.quick).includes(amt)) throw new Error('Not a quick-bid amount'); }
    const err=E.bidError(tm,a.player,amt,c); if(err) throw new Error(err);
    tx.update(AR(),{bid:amt,bidTeam:teamId,bidder,endsAt:Date.now()+c.timer*1000,log:[...a.log,`${teamId.toUpperCase()} ${E.fmt(amt)}`],hist:[...(a.hist||[]),{team:teamId,bidder,amt}]}); });
  // retention (admin, before the first sale): moved here from app.js so it can be tested against the stand-in
  async function retain(tid,pid){
    const c=cfg(); if(!pid) throw new Error('Pick a player');
    await S.runTransaction(S.db,async tx=>{
      const tr=S.ref('teams',tid), pr=S.ref('players',pid), a=(await tx.get(AR())).data()||{}, ts=await tx.get(tr), ps=await tx.get(pr);
      if(a.status&&a.status!=='idle') throw new Error('Auction already started');
      if(!ts.exists()) throw new Error('Team not found'); if(!ps.exists()) throw new Error('Player not found');
      const t=ts.data(), p=ps.data();
      if(p.status!=='available') throw new Error('Player is not available');
      const rl=t.retained||[]; if(rl.length>=c.maxRetention) throw new Error('No retention slots left');
      const cost=c.retSlabs[rl.length]; if(cost==null) throw new Error('No slab defined for this slot');
      if(t.squad.length>=c.maxSquad) throw new Error('Squad full');
      if(p.overseas&&t.overseas>=c.maxOverseas) throw new Error('Overseas limit reached');
      const rs=(t.retentionSpend||0)+cost, left=t.initialPurse-rs-t.spent;
      if(left<0) throw new Error('Exceeds purse');
      if(left<Math.max(0,c.minSquad-t.squad.length-1)*c.minBase) throw new Error('Must keep reserve for minimum squad');
      tx.update(tr,{retentionSpend:rs,purse:left,squad:[...t.squad,pid],overseas:t.overseas+(p.overseas?1:0),retained:[...rl,pid],retCosts:[...(t.retCosts||[]),cost]});
      tx.update(pr,{status:'retained',soldTo:tid,price:cost});
      tx.set(S.ref('retentions',pid),{player:p.name,team:tid,cost,slot:rl.length+1,at:Date.now()}); });
  }
  async function unretain(pid){
    await S.runTransaction(S.db,async tx=>{
      const pr=S.ref('players',pid), a=(await tx.get(AR())).data()||{}, ps=await tx.get(pr);
      if(a.status&&a.status!=='idle') throw new Error('Auction already started');
      if(!ps.exists()) throw new Error('Player not found'); const p=ps.data(); if(p.status!=='retained'||!p.soldTo) throw new Error('Not retained');
      const tr=S.ref('teams',p.soldTo), t=(await tx.get(tr)).data(), i=(t.retained||[]).indexOf(pid); if(i<0) throw new Error('Not retained');
      const cost=t.retCosts[i], rs=t.retentionSpend-cost;
      tx.update(tr,{retentionSpend:rs,purse:t.initialPurse-rs-t.spent,squad:t.squad.filter(x=>x!==pid),overseas:t.overseas-(p.overseas?1:0),retained:t.retained.filter((_,j)=>j!==i),retCosts:t.retCosts.filter((_,j)=>j!==i)});
      tx.update(pr,{status:'available',soldTo:null,price:null}); tx.delete(S.ref('retentions',pid)); });
  }
  return {joinTeam,joinPicker,startPlayer,drawNext,sold,unsold,rtmDecide,pauseResume,rejectBid,redraw,manualPick,toggleEnd,placeBid,retain,unretain};
}
