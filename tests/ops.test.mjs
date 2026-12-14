import test from 'node:test'; import assert from 'node:assert/strict';
import {createService} from './fake-firestore.mjs';
import {makeOps,pickMain,pickUnsold,slug} from '../js/auction-ops.js';
import * as E from '../js/auctionEngine.js';
const SETS=[{name:'Marquee',order:1},{name:'Capped Batters',order:2},{name:'Uncapped Batters',order:7}];
const pl=(name,o={})=>({id:slug(name),name,role:'Batter',overseas:false,capped:true,base:200,setId:'Marquee',prevTeam:'',nationality:'India',status:'available',...o});
async function world({cfg:over={},players,teams=['csk','mi','rcb']}={}){
  const S=createService(); S.setGame('T1'); const conf={...E.DEFAULTS,...over};
  await S.setDoc(S.ref('games','T1'),{code:'T1'}); await S.setDoc(S.ref('auctionSettings','main'),conf); await S.setDoc(S.ref('auctions','current'),{status:'idle'});
  for(const s of SETS) await S.setDoc(S.ref('auctionSets',s.name),s);
  for(const p of players||[pl('Alpha'),pl('Beta',{setId:'Capped Batters'}),pl('Gamma',{setId:'Uncapped Batters',capped:false,base:30})]) await S.setDoc(S.ref('players',p.id),p);
  const ops=makeOps({S,cfg:()=>conf});
  for(const t of teams) await ops.joinTeam(t,{id:'u-'+t,name:t.toUpperCase()+' mgr'});
  return {S,ops,conf};
}
const au=async S=>(await S.getDoc(S.ref('auctions','current'))).data(), P=async(S,id)=>(await S.getDoc(S.ref('players',id))).data(), T=async(S,id)=>(await S.getDoc(S.ref('teams',id))).data(), H=async(S,id)=>(await S.getDoc(S.ref('auctionHistory',id))).data();
const rej=(p,re)=>assert.rejects(p,re);

test('bid increments: 10 L to 5 Cr, 25 L to 10 Cr, 50 L after',()=>{
  assert.equal(E.DEFAULTS.incs,'500:10,1000:25,99999:50');
  const inc=c=>E.increment(c,E.DEFAULTS.incs);
  assert.deepEqual([30,200,490].map(inc),[10,10,10]); assert.deepEqual([500,750,990].map(inc),[25,25,25]); assert.deepEqual([1000,1500,2500].map(inc),[50,50,50]);
  assert.equal(E.nextBid(0,30,false,E.DEFAULTS.incs),30); assert.equal(E.nextBid(490,30,true,E.DEFAULTS.incs),500); assert.equal(E.nextBid(500,30,true,E.DEFAULTS.incs),525); assert.equal(E.nextBid(990,30,true,E.DEFAULTS.incs),1015); assert.equal(E.nextBid(1000,30,true,E.DEFAULTS.incs),1050);
});
test('fake firestore: rejects undefined and read-after-write',async()=>{
  const S=createService(); S.setGame('X'); await rej(S.setDoc(S.ref('players','a'),{x:undefined}),/undefined/);
  await rej(S.runTransaction(S.db,async tx=>{ tx.set(S.ref('players','a'),{n:1}); await tx.get(S.ref('players','a')); }),/reads to be executed before/);
});
test('joinTeam: creates team/participant/member; second join of same franchise fails; race has one winner; blocked after start',async()=>{
  const {S,ops}=await world({teams:['csk']}); const t=await T(S,'csk'); assert.equal(t.purse,E.DEFAULTS.purse); assert.equal(t.rtmLeft,3);
  assert.equal((await S.getDoc(S.ref('members','u-csk'))).data().teamId,'csk');
  const r=await Promise.allSettled([ops.joinTeam('mi',{id:'a',name:'A'}),ops.joinTeam('mi',{id:'b',name:'B'})]);
  assert.deepEqual(r.map(x=>x.status).sort(),['fulfilled','rejected']); assert.match(r.find(x=>x.status==='rejected').reason.message,/already taken/);
  await ops.drawNext(); await rej(ops.joinTeam('rcb',{id:'c',name:'C'}),/already started/);
});
test('draw: fixed set order, no skipping, timer is timer*1000',async()=>{
  const {S,ops,conf}=await world({players:[pl('A1'),pl('A2'),pl('B1',{setId:'Capped Batters'}),pl('C1',{setId:'Uncapped Batters'})]}); const seen=[];
  for(let i=0;i<4;i++){ const t0=Date.now(), r=await ops.drawNext(); seen.push(r.set); const a=await au(S); assert.ok(a.endsAt-t0>=conf.timer*1000-1000&&a.endsAt-t0<=conf.timer*1000+2000,'endsAt '+(a.endsAt-t0));
    await rej(ops.drawNext(),/Finish the current player/); await ops.unsold(); }
  assert.deepEqual(seen,['Marquee','Marquee','Capped Batters','Uncapped Batters']);
});
test('pickMain never returns a later set while an earlier one has players',()=>{
  const sets=SETS, av=[pl('A',{setId:'Uncapped Batters'}),pl('B',{setId:'Capped Batters'})]; for(let i=0;i<20;i++) assert.equal(pickMain(sets,av).set,'Capped Batters'); assert.equal(pickMain(sets,[]),null);
});
test('bids: base, increments, leader cannot re-bid, timer reset, purse and overseas limits',async()=>{
  const {S,ops,conf}=await world({players:[pl('Alpha',{base:30})]}); await ops.drawNext();
  await ops.placeBid('csk','C'); assert.equal((await au(S)).bid,30); await rej(ops.placeBid('csk','C'),/You lead/);
  await ops.placeBid('mi','M'); assert.equal((await au(S)).bid,40); const t0=Date.now(); await ops.placeBid('csk','C'); const a=await au(S); assert.equal(a.bid,50); assert.ok(a.endsAt-t0<=conf.timer*1000+2000&&a.endsAt-t0>=conf.timer*1000-1000);
  assert.deepEqual(a.log,['CSK 30 L','MI 40 L','CSK 50 L']);
  await S.updateDoc(S.ref('teams','mi'),{purse:45}); await rej(ops.placeBid('mi','M'),/Exceeds purse/);
});
test('bid errors: overseas limit, paused, timer ended, bidding off, no team',async()=>{
  const {S,ops}=await world({cfg:{maxOverseas:1},players:[pl('Os',{overseas:true})]}); await S.updateDoc(S.ref('teams','csk'),{overseas:1}); await ops.drawNext();
  await rej(ops.placeBid('csk','C'),/Overseas limit/); await rej(ops.placeBid('nope','X'),/No team/);
  await ops.pauseResume(); await rej(ops.placeBid('mi','M'),/paused/); await ops.pauseResume();
  await S.updateDoc(S.ref('auctions','current'),{endsAt:Date.now()-1}); await rej(ops.placeBid('mi','M'),/Timer ended/);
  const w=await world({cfg:{allowBids:false}}); await w.ops.drawNext(); await rej(w.ops.placeBid('csk','C'),/switched off/);
});
test('SOLD: purse, squad, spent, history, state idle; UNSOLD: status + history; invariants hold',async()=>{
  const {S,ops}=await world({players:[pl('Alpha',{overseas:true,base:200}),pl('Beta',{base:200})]}); const r=await ops.drawNext(), id=r.player.id;
  await rej(ops.sold(),/No bids/); await ops.placeBid('csk','C'); await ops.placeBid('mi','M'); await ops.sold();
  const t=await T(S,'mi'), p=await P(S,id); assert.equal(p.status,'sold'); assert.equal(p.soldTo,'mi'); assert.equal(p.price,210);
  assert.equal(t.spent,210); assert.equal(t.purse,t.initialPurse-t.retentionSpend-t.spent); assert.deepEqual(t.squad,[id]); assert.equal(t.overseas,p.overseas?1:0);
  assert.equal((await H(S,id)).how,'auction'); assert.equal((await au(S)).status,'idle');
  const id2=(await ops.drawNext()).player.id; await ops.unsold(); assert.equal((await P(S,id2)).status,'unsold'); assert.equal((await H(S,id2)).team,null); await rej(ops.unsold(),/Nothing live/);
});
test('RTM: offered to previous team, accept, decline, and not offered when ineligible',async()=>{
  const mk=async o=>{ const w=await world({cfg:o.cfg,players:[pl('Alpha',{prevTeam:o.prev??'mi'})]}); await w.ops.drawNext(); await w.ops.placeBid('csk','C'); return w; };
  let w=await mk({}); await w.ops.sold(); let a=await au(w.S); assert.equal(a.status,'rtm'); assert.equal(a.rtmTeam,'mi');
  await w.ops.rtmDecide(true); let mi=await T(w.S,'mi'); assert.equal(mi.rtmLeft,2); assert.equal(mi.rtmUsed,1); assert.equal(mi.spent,200); assert.equal((await T(w.S,'csk')).spent,0); assert.equal((await H(w.S,'alpha')).how,'rtm'); assert.equal((await au(w.S)).status,'idle');
  w=await mk({}); await w.ops.sold(); await w.ops.rtmDecide(false); assert.equal((await T(w.S,'csk')).spent,200); assert.equal((await T(w.S,'mi')).rtmLeft,3); assert.equal((await H(w.S,'alpha')).how,'rtm-declined');
  await rej(w.ops.rtmDecide(true),/No RTM decision/);
  w=await mk({prev:'csk'}); await w.ops.sold(); assert.equal((await T(w.S,'csk')).spent,200);        // previous team is the high bidder
  w=await mk({cfg:{rtmEnabled:false}}); await w.ops.sold(); assert.equal((await au(w.S)).status,'idle');
  w=await world({players:[pl('Alpha',{prevTeam:'mi'})]}); await w.S.updateDoc(w.S.ref('teams','mi'),{rtmLeft:0}); await w.ops.drawNext(); await w.ops.placeBid('csk','C'); await w.ops.sold(); assert.equal((await au(w.S)).status,'idle');
  w=await world({players:[pl('Alpha',{prevTeam:'mi'})]}); await w.S.updateDoc(w.S.ref('teams','mi'),{purse:100}); await w.ops.drawNext(); await w.ops.placeBid('csk','C'); await w.ops.sold(); assert.equal((await au(w.S)).status,'idle'); assert.equal((await T(w.S,'csk')).spent,200);
});
test('pause / resume',async()=>{
  const {S,ops}=await world(); await rej(ops.pauseResume(),/Nothing to pause/); await ops.drawNext(); await ops.pauseResume(); let a=await au(S); assert.equal(a.status,'paused'); assert.ok(a.pausedLeft>0);
  await ops.pauseResume(); a=await au(S); assert.equal(a.status,'live'); assert.ok(a.endsAt>=Date.now()+4000); assert.equal(a.pausedLeft,null);
});
test('reject last bid',async()=>{
  const {S,ops}=await world(); await ops.drawNext(); await rej(ops.rejectBid(),/No bid to reject/); await ops.placeBid('csk','C'); await ops.placeBid('mi','M');
  await ops.rejectBid(); let a=await au(S); assert.equal(a.bidTeam,'csk'); assert.equal(a.bid,200); assert.match(a.log.at(-1),/REJECTED MI/);
  await ops.rejectBid(); a=await au(S); assert.equal(a.bid,0); assert.equal(a.bidTeam,null);
});
test('redraw: returns player, not with bids, can be switched off',async()=>{
  const {S,ops}=await world(); const id=(await ops.drawNext()).player.id; await ops.placeBid('csk','C'); await rej(ops.redraw(),/Bids exist/); await ops.rejectBid();
  await ops.redraw(); assert.equal((await P(S,id)).status,'available'); assert.equal((await au(S)).status,'idle'); await rej(ops.redraw(),/Nothing live/);
  const w=await world({cfg:{allowRedraw:false}}); await w.ops.drawNext(); await rej(w.ops.redraw(),/switched off/);
});
test('manual pick: any case, only drawable players, can be switched off',async()=>{
  const {S,ops}=await world(); await ops.manualPick('  gAmMa '); assert.equal((await au(S)).player.name,'Gamma'); await ops.unsold(); await rej(ops.manualPick('nobody'),/No player named/); await rej(ops.manualPick(''),/Type a player name/);
  await ops.manualPick('alpha'); await ops.placeBid('csk','C'); await ops.sold(); await rej(ops.manualPick('Alpha'),/is sold/);
  const w=await world({cfg:{allowManual:false}}); await rej(w.ops.manualPick('Alpha'),/switched off/);
});
test('end / reopen auction',async()=>{
  const {S,ops}=await world(); await ops.drawNext(); await rej(ops.toggleEnd(),/Finish the current player/); await ops.unsold();
  await ops.toggleEnd(); assert.equal((await au(S)).closed,true); await rej(ops.drawNext(),/auction has ended/); await ops.toggleEnd(); assert.ok(!(await au(S)).closed); await ops.drawNext();
});
test('unsold round: after the main round, each unsold player is offered once; redraw puts it back',async()=>{
  const {S,ops}=await world({players:[pl('A1'),pl('A2'),pl('B1',{setId:'Capped Batters'})]});
  let r=await ops.drawNext(()=>0); await ops.unsold(); r=await ops.drawNext(()=>0); await ops.placeBid('csk','C'); await ops.sold(); r=await ops.drawNext(()=>0); await ops.unsold();
  const un=['a1','b1'], first=await ops.drawNext(()=>0); assert.equal(first.round,'unsold'); assert.equal(first.player.id,'a1'); assert.equal((await P(S,'a1')).reoffered,true);
  await ops.redraw(); let a1=await P(S,'a1'); assert.equal(a1.status,'unsold'); assert.equal(a1.reoffered,false);
  await ops.drawNext(()=>0); await ops.unsold(); assert.equal((await P(S,'a1')).status,'unsold'); const second=await ops.drawNext(()=>0); assert.equal(second.player.id,'b1'); await ops.placeBid('mi','M'); await ops.sold();
  assert.equal((await P(S,'b1')).status,'sold'); await rej(ops.drawNext(()=>0),/auction complete/);
  assert.equal(pickUnsold(SETS,[pl('X',{status:'unsold',reoffered:true})]),null);
});
test('a full round: totals add up',async()=>{
  const {S,ops}=await world({players:[pl('A1'),pl('A2'),pl('B1',{setId:'Capped Batters'})]}); let spent=0;
  for(const [team,sell] of [['csk',1],['mi',1],['rcb',0]]){ await ops.drawNext(); if(sell){ await ops.placeBid(team,team); await ops.sold(); } else await ops.unsold(); }
  const ts=await Promise.all(['csk','mi','rcb'].map(t=>T(S,t))); for(const t of ts){ assert.equal(t.purse,t.initialPurse-t.retentionSpend-t.spent); spent+=t.spent; }
  const hist=(await S.getDocs(S.col('auctionHistory'))).docs.map(d=>d.data()); assert.equal(hist.length,3); assert.equal(hist.filter(h=>h.team).reduce((a,h)=>a+h.price,0),spent); assert.equal(hist.filter(h=>!h.team).length,1);
});

test('joinPicker: seats 1-10, one winner per seat, one seat per person, bad seat refused',async()=>{
  const {S,ops}=await world(); const u=id=>({id,name:id}), mem=async id=>(await S.getDoc(S.ref('members',id))).data(), slot=async n=>(await S.getDoc(S.ref('pickerSlots',String(n)))).exists();
  const r=await Promise.allSettled([ops.joinPicker(3,u('a')),ops.joinPicker(3,u('b'))]);
  assert.equal(r.filter(x=>x.status==='fulfilled').length,1); assert.equal(r.filter(x=>x.status==='rejected').length,1);
  await ops.joinPicker(4,u('c')); assert.equal((await mem('c')).slot,4);
  await ops.joinPicker(7,u('c'));                       // already seated: no second seat
  assert.equal((await mem('c')).slot,4); assert.equal(await slot(7),false);
  await rej(ops.joinPicker(11,u('d')),/1 to 10/); await rej(ops.joinPicker(0,u('d')),/1 to 10/);
});

test('quick bid: jump to 3/5/8/10 Cr only when at least the next step and listed',async()=>{
  assert.deepEqual(E.quickList('300,500,800,1000'),[300,500,800,1000]); assert.deepEqual(E.quickList(''),[]);
  const {S,ops}=await world(); await ops.drawNext();
  await ops.placeBid('csk','x',500); assert.equal((await au(S)).bid,500); assert.equal((await au(S)).bidTeam,'csk');
  await rej(ops.placeBid('mi','y',300),/at least/);          // below the next normal bid
  await rej(ops.placeBid('mi','y',555),/Not a quick-bid amount/);
  await ops.placeBid('mi','y',800); assert.equal((await au(S)).bid,800);
  await ops.placeBid('csk','x'); assert.equal((await au(S)).bid,825);   // normal 25 L step continues after a jump (800 is below 10 Cr)
});

test('retain: slab cost by slot, purse/squad/overseas update, then undo restores everything',async()=>{
  const {S,ops,conf}=await world({players:[pl('R1'),pl('R2',{overseas:true})]}); const c0=await T(S,'csk');
  await ops.retain('csk','r1'); let t=await T(S,'csk'); assert.equal(t.retentionSpend,conf.retSlabs[0]); assert.equal(t.purse,c0.purse-conf.retSlabs[0]); assert.deepEqual(t.retained,['r1']);
  assert.equal((await P(S,'r1')).status,'retained'); assert.equal((await P(S,'r1')).price,conf.retSlabs[0]);
  await ops.retain('csk','r2'); t=await T(S,'csk'); assert.equal(t.retentionSpend,conf.retSlabs[0]+conf.retSlabs[1]); assert.equal(t.overseas,1); assert.deepEqual(t.retCosts,[conf.retSlabs[0],conf.retSlabs[1]]);
  await rej(ops.retain('mi','r1'),/not available/);
  await ops.unretain('r1'); t=await T(S,'csk'); assert.deepEqual(t.retained,['r2']); assert.deepEqual(t.retCosts,[conf.retSlabs[1]]); assert.equal(t.retentionSpend,conf.retSlabs[1]); assert.equal(t.purse,c0.purse-conf.retSlabs[1]);
  assert.equal((await P(S,'r1')).status,'available'); await rej(ops.unretain('r1'),/Not retained/);
});
test('retain: blocked once the auction started, and over the slot limit',async()=>{
  const {S,ops}=await world({cfg:{maxRetention:1},players:[pl('R1'),pl('R2'),pl('R3')]}); await ops.retain('csk','r1'); await rej(ops.retain('csk','r2'),/No retention slots/);
  await ops.drawNext(); await rej(ops.retain('mi','r3'),/already started/); await rej(ops.unretain('r1'),/already started/);
});
