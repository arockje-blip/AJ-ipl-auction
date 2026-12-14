// react views (liquid-glass). each view = a data-loading wrapper + a pure component (the pure ones are what tests/views renders).
// ported so far: participants, sets, squads, stats, results, settings, reset, bid, auction, draw. all twelve tabs are ported (the vanilla copies stay in app.js until the react ones are confirmed).
// all auction logic stays in app.js / auction-ops.js and arrives through `ctx` (see ctx in app.js).
import React,{useState,useEffect,useRef} from 'https://esm.sh/react@18.3.1';
import htm from 'https://esm.sh/htm@3.1.1';
import {crest as crestSrc,avatar,pslug,shrink} from './art.js';
import {ROLES,autoSet,lc,slug,csvRows,importMsg,WHOLE_POOL} from './players-data.js';
import * as E from './auctionEngine.js';
import {FRANCHISES} from './database-setup.js';
const html=htm.bind(React.createElement);
const FR=Object.fromEntries(FRANCHISES.map(f=>[f.id,f]));
const fmt=E.fmt;

// ---- pictures: crest = logos/<id>.png -> generated svg. face = photos/<slug>.jpg -> uploaded photo -> generated avatar
export const Crest=({id,size=30})=>{
  const f=FR[id]||{id,short:String(id||'?').toUpperCase(),colors:['#555','#fff']};
  return html`<img className="crest" width=${size} height=${size} src=${'logos/'+f.id+'.png'} alt=${f.short} onError=${e=>{e.target.onerror=null;e.target.src=crestSrc(f)}}/>`;
};
export const Face=({p,size=30})=>{
  const srcs=[`photos/${pslug(p.name)}.jpg`,p.photo,avatar(p.name)].filter(Boolean), [i,setI]=useState(0);
  useEffect(()=>setI(0),[p.name,p.photo]);
  return html`<img className="face" width=${size} height=${size} loading="lazy" src=${srcs[Math.min(i,srcs.length-1)]} alt=${p.name} onError=${()=>setI(n=>n+1)}/>`;
};

// ---- loading helper: fn() -> promise, reloaded when deps change or reload() is called
function useAsync(fn,deps){
  const [st,setSt]=useState({loading:true,data:null,err:null}), [n,setN]=useState(0);
  useEffect(()=>{ let dead=false; setSt(s=>({...s,loading:true}));
    fn().then(data=>{ if(!dead) setSt({loading:false,data,err:null}); }).catch(err=>{ if(!dead) setSt({loading:false,data:null,err}); });
    return ()=>{ dead=true; }; },[...deps,n]);
  return {...st,reload:()=>setN(x=>x+1)};
}
const wait=r=>r.err?html`<div className="card bad">could not load: ${r.err.message||String(r.err)}</div>`:r.data===null?html`<div className="card">loading…</div>`:null;
const docs=async q=>(await q).docs.map(d=>d.data());

// ---- participants (admin)
export const Participants=({me,T,fr,pk,remove})=>html`<div>
  <h2>${me.gameName}</h2>
  <div className="card"><p>share this code with the team managers and the picker:</p><h1 className="code">${me.game}</h1>
    <p>team managers: sign up as "team manager", enter the code, choose a franchise. picker: sign up as "player picker", enter the same code and choose a seat (1-10).</p>
    <p>pickers: <b>${pk.length?pk.map(x=>x.slot+' '+x.name).join(' · '):'none joined yet'}</b></p></div>
  <h3>teams joined (${T.length}/10)</h3>
  ${T.length?html`<div className="grid">${T.map(t=>{ const f=fr.find(x=>x.id===t.franchiseId)||{name:t.franchiseId};
    return html`<div className="card" key=${t.franchiseId}><${Crest} id=${t.franchiseId} size=${44}/> <b>${f.name}</b><p>${t.name}</p><p>purse ${fmt(t.purse)}</p><button className="sm" onClick=${()=>remove(t)}>remove</button></div>`; })}</div>`:html`<p>no teams yet</p>`}
</div>`;
function ParticipantsView({ctx}){
  const {S,me}=ctx, [pk,setPk]=useState([]);
  const r=useAsync(()=>docs(S.getDocs(S.col('franchises'))),[]);
  useEffect(()=>S.onSnapshot(S.col('pickerSlots'),s=>setPk(s.docs.map(d=>({slot:d.id,name:d.data().name})).sort((a,b)=>a.slot-b.slot))),[]);
  const remove=t=>ctx.go(async()=>{
    if(ctx.A.status!=='idle'||ctx.T.some(x=>(x.squad||[]).length)) throw new Error('auction already started');
    await S.deleteDoc(S.ref('teams',t.franchiseId)); await S.deleteDoc(S.ref('participants',t.participant)); await S.deleteDoc(S.ref('members',t.participant)); ctx.toast('removed'); });
  return wait(r)||html`<${Participants} me=${me} T=${ctx.T} fr=${r.data} pk=${pk} remove=${remove}/>`;
}

// ---- sets (admin): draw order
export const Sets=({q,move})=>html`<div><h2>auction sets</h2><p>draw order, top to bottom. locked once the auction starts.</p>
  <table><tbody>${q.map((x,i)=>html`<tr key=${x.name}><td>${i+1}</td><td>${x.name}</td><td><button className="sm" onClick=${()=>move(i,i-1)}>up</button><button className="sm" onClick=${()=>move(i,i+1)}>down</button></td></tr>`)}</tbody></table></div>`;
function SetsView({ctx}){
  const {S}=ctx, r=useAsync(async()=>(await docs(S.getDocs(S.col('auctionSets')))).sort((a,b)=>(a.order??99)-(b.order??99)),[]);
  const move=(i,j)=>{ const q=r.data; if(!q||j<0||j>=q.length) return;
    ctx.go(async()=>{ if(ctx.locked()) throw new Error('locked once the auction has started');
      const arr=[...q]; [arr[i],arr[j]]=[arr[j],arr[i]]; const b=S.writeBatch(S.db);
      arr.forEach((x,k)=>b.set(S.ref('auctionSets',x.name),{name:x.name,order:k+1},{merge:true})); await b.commit(); ctx.dropDraw(); r.reload(); }); };
  return wait(r)||html`<${Sets} q=${r.data} move=${move}/>`;
}

// ---- squads (everyone)
export const Squads=({T,ps,cfg,me})=>html`<div><h2>team squads</h2>${T.length?null:html`<div className="card">no teams yet.</div>`}
  ${T.map(t=>{ const mine=ps.filter(p=>p.soldTo===t.franchiseId).sort((a,b)=>b.price-a.price), st=E.stats(mine.map(p=>p.price)), n=(t.squad||[]).length, os=t.overseas||0;
    return html`<div className="card" key=${t.franchiseId}>
      <h3><${Crest} id=${t.franchiseId} size=${36}/> ${t.franchiseId.toUpperCase()} — ${t.name}${me.teamId===t.franchiseId?' (you)':''}</h3>
      <p>initial ${fmt(t.initialPurse)} · retention ${fmt(t.retentionSpend||0)} · auction ${fmt(t.spent||0)} · <b>remaining ${fmt(t.purse)}</b></p>
      <p>squad ${n}/${cfg.maxSquad} (min ${cfg.minSquad}) · indian ${n-os} · overseas ${os}/${cfg.maxOverseas} · avg ${fmt(Math.round(st.avg))}</p>
      <table><thead><tr><th>player</th><th>role</th><th>type</th><th>price</th><th>how</th></tr></thead>
        <tbody>${mine.length?mine.map(p=>html`<tr key=${p.id||p.name}><td><${Face} p=${p} size=${30}/> ${p.name}</td><td>${p.role}</td><td>${p.overseas?'OS':'IN'}</td><td>${fmt(p.price)}</td><td>${p.status==='retained'?'retained':'auction'}</td></tr>`):html`<tr><td colSpan="5">no players yet</td></tr>`}</tbody></table></div>`; })}</div>`;
function SquadsView({ctx}){
  const {S}=ctx, r=useAsync(()=>docs(S.getDocs(S.query(S.col('players'),S.where('status','in',['sold','retained'])))),[ctx.T.map(t=>(t.squad||[]).length).join(',')]);
  return wait(r)||html`<${Squads} T=${ctx.T} ps=${r.data} cfg=${ctx.cfg} me=${ctx.me}/>`;
}

// ---- stats (admin)
export const Stats=({h,T})=>{
  const sold=h.filter(x=>x.team).sort((a,b)=>b.price-a.price), tot=t=>(t.spent||0)+(t.retentionSpend||0), mx=Math.max(1,...T.map(tot)),
    os=T.reduce((a,t)=>a+(t.overseas||0),0), all=T.reduce((a,t)=>a+(t.squad||[]).length,0);
  return html`<div><h2>statistics</h2>
    <p>sold ${sold.length} · unsold ${h.length-sold.length} · total ${fmt(sold.reduce((a,x)=>a+x.price,0))} · highest ${fmt(sold[0]?sold[0].price:0)} · overseas ${os}/${all}</p>
    <h3>team spending</h3>${T.length?T.map(t=>html`<div className="bar" key=${t.franchiseId}><span className="bl"><${Crest} id=${t.franchiseId} size=${20}/> ${t.franchiseId.toUpperCase()}</span><span className="bf" style=${{width:Math.round(tot(t)/mx*50)+'%'}}></span> ${fmt(tot(t))}</div>`):'no teams'}
    <h3>top buys</h3><table><tbody>${sold.slice(0,10).map((x,i)=>html`<tr key=${i}><td>${x.player}</td><td>${x.team}</td><td>${fmt(x.price)}${x.how==='rtm'?' (rtm)':''}</td></tr>`)}</tbody></table>
    <button onClick=${()=>window.print()}>print / save as pdf</button></div>`;
};
function StatsView({ctx}){ const {S}=ctx, r=useAsync(()=>docs(S.getDocs(S.col('auctionHistory'))),[ctx.T.map(t=>t.spent).join(',')]); return wait(r)||html`<${Stats} h=${r.data} T=${ctx.T}/>`; }

// ---- results (everyone)
export const csv=h=>'player,team,price,via\n'+h.map(x=>`"${String(x.player).replace(/"/g,'""')}",${x.team||'UNSOLD'},${x.price??''},${x.how||''}`).join('\n');
export const Results=({h})=>{
  const sold=h.filter(x=>x.team), st=E.stats(sold.map(x=>x.price));
  const exp=()=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv(h)])); a.download='results.csv'; a.click(); };
  return html`<div><h2>results</h2><p>sold ${sold.length} · unsold ${h.length-sold.length} · total ${fmt(sold.reduce((a,x)=>a+x.price,0))} · avg ${fmt(Math.round(st.avg))} · max ${fmt(st.max)}</p>
    <table><thead><tr><th>player</th><th>team</th><th>price</th><th>via</th></tr></thead><tbody>${h.map((x,i)=>html`<tr key=${i}><td>${x.player}</td><td>${x.team?html`<span><${Crest} id=${x.team} size=${20}/> ${x.team}</span>`:'UNSOLD'}</td><td>${x.team?fmt(x.price):''}</td><td>${x.how==='rtm'?'rtm':x.how==='rtm-declined'?'rtm declined':''}</td></tr>`)}</tbody></table>
    <button onClick=${exp}>export csv</button><button onClick=${()=>window.print()}>print / save as pdf</button></div>`;
};
function ResultsView({ctx}){ const {S}=ctx, r=useAsync(()=>docs(S.getDocs(S.query(S.col('auctionHistory'),S.orderBy('at','desc')))),[ctx.A.status,ctx.A.closed||0]); return wait(r)||html`<${Results} h=${r.data}/>`; }

// ---- settings (admin)
export const FIELDS=[['name','Auction name','text'],['purse','Starting purse (lakhs)'],['minSquad','Min squad'],['maxSquad','Max squad'],['maxOverseas','Max overseas'],['timer','Bid timer (seconds)'],['minBase','Min base price (lakhs)'],['maxRetention','Retention slots'],['retSlabs','Retention slab costs, lakhs, comma-separated','text'],['rules','Rule set label (custom / official-style)','text'],['rtmEnabled','RTM enabled','bool'],['rtmCount','RTM rights per team'],['allowRedraw','Allow Admin redraw','bool'],['allowManual','Allow Admin manual player pick','bool'],['allowBids','Participants can bid','bool'],['incs','Bid increments as below:step in lakhs, e.g. 100:5,200:10,500:20,99999:25','text'],['quick','Quick-bid buttons in lakhs, e.g. 300,500,800,1000 = 3, 5, 8, 10 Cr (blank = none)','text']];
export const toForm=cfg=>Object.fromEntries(FIELDS.map(([k,,ty])=>[k,ty==='bool'?(cfg[k]===false?'0':'1'):Array.isArray(cfg[k])?cfg[k].join(','):String(cfg[k]??'')]));
// form strings -> settings object, throws the same errors as the old screen
export function parseForm(form){
  const n={}; for(const [k,,ty] of FIELDS){ const v=String(form[k]??'').trim(); n[k]=ty==='bool'?v==='1':k==='retSlabs'?v.split(',').map(x=>+x.trim()):ty==='text'?v:+v; }
  if(!E.parseIncs(n.incs).length) throw new Error('Bid increments: use below:step pairs like 100:5,200:10');
  if(n.retSlabs.some(x=>!(x>0))) throw new Error('Slabs must be positive numbers');
  if(['purse','minSquad','maxSquad','maxOverseas','timer','minBase','maxRetention','rtmCount'].some(k=>!(n[k]>=0))) throw new Error('Check numeric fields');
  if(n.minSquad>n.maxSquad) throw new Error('Min squad exceeds max squad');
  if(n.maxRetention>n.retSlabs.length) throw new Error('Need a slab cost for every retention slot');
  if(n.maxSquad>25) throw new Error('Max squad above 25 is blocked by the database rules');
  return n;
}
export const Settings=({form,set,save})=>html`<div><h2>settings</h2><div className="card"><p>rules are locked once the auction starts. 9 overseas is a custom simulator rule; official ipl is generally 8. prices are in lakhs (100 = 1 cr).</p>
  ${FIELDS.map(([k,l,ty])=>html`<label key=${k}>${l}${ty==='bool'
    ?html`<select value=${form[k]} onChange=${e=>set(k,e.target.value)}><option value="1">Yes</option><option value="0">No</option></select>`
    :html`<input type=${ty==='text'?'text':'number'} value=${form[k]} onChange=${e=>set(k,e.target.value)}/>`}</label>`)}
  <button onClick=${save}>save settings</button></div></div>`;
function SettingsView({ctx}){
  const [form,setForm]=useState(()=>toForm(ctx.cfg));
  const save=()=>ctx.go(async()=>{ const {S}=ctx;
    if(ctx.locked()) throw new Error('Auction already started');
    const n=parseForm(form), b=S.writeBatch(S.db); b.set(S.ref('auctionSettings','main'),n,{merge:true});
    ctx.T.forEach(t=>b.update(S.ref('teams',t.franchiseId),{initialPurse:n.purse,purse:n.purse-(t.retentionSpend||0)-t.spent,rtmLeft:n.rtmCount}));
    await b.commit(); ctx.setCfg(n); ctx.toast('Saved'); });
  return html`<${Settings} form=${form} set=${(k,v)=>setForm(f=>({...f,[k]:v}))} save=${save}/>`;
}

// ---- reset (admin): total reset, bumps the game epoch so everyone else is logged out
export const Reset=({cf,setCf,go,busy})=>html`<div><h2>new mega auction</h2><div className="card">
  <p>puts <b>every player back in the pool</b> (available, no team, no price) and clears every team's squad, retentions, spending and purse, all bids and the auction history. franchises, settings and player records are kept.</p>
  <p className="bad">this is a total reset: every player goes back to the pool, all teams, retentions, history and picker seats are deleted, and every team manager and picker is logged out of this auction and must join again. settings and sets are kept.</p>
  <input placeholder="type RESET to confirm" value=${cf} onChange=${e=>setCf(e.target.value)}/><button disabled=${busy} onClick=${go}>${busy?'resetting…':'reset for new mega auction'}</button></div>
  <div className="card"><p>tip: use players → <b>load capped + uncapped pool (500 players)</b> first if the pool is empty. players already in the database are never overwritten.</p></div></div>`;
function ResetView({ctx}){
  const [cf,setCf]=useState(''), [busy,setBusy]=useState(false);
  const run=()=>{ if(busy) return; setBusy(true); ctx.go(async()=>{ const {S,cfg}=ctx;
      if(cf!=='RESET') throw new Error('Type RESET to confirm'); if(ctx.A.status==='live') throw new Error('A player is on the block. Settle SOLD/UNSOLD first');
      const ops=[];
      (await S.getDocs(S.col('players'))).docs.forEach(d=>{ const p=d.data(); if(p.status!=='available'||p.soldTo||p.price) ops.push(b=>b.update(d.ref,{status:'available',soldTo:null,price:null})); });
      for(const c of ['auctionHistory','retentions','bids','rtmRights','teams','participants','members','pickerSlots']) (await S.getDocs(S.col(c))).docs.forEach(d=>ops.push(b=>b.delete(d.ref)));
      ops.push(b=>b.set(S.ref('auctions','current'),{status:'idle'}));
      await ctx.runBatch(ops);
      const gr=S.ref('games',ctx.me.game); await S.updateDoc(gr,{epoch:((await S.getDoc(gr)).data().epoch||0)+1});   // new epoch = everyone else is logged out
      ctx.setEpoch((await S.getDoc(gr)).data().epoch); ctx.dropCache(); ctx.dropDraw(); setCf('');
      ctx.toast('Reset complete: '+ops.length+' records updated. teams and pickers were logged out'); }).finally(()=>setBusy(false)); };
  return html`<${Reset} cf=${cf} setCf=${setCf} go=${run} busy=${busy}/>`;
}

// ---- live panel (draw / auction / bid): the player on the block, the high bid, the log, the timer
const useTick=ms=>{ const [,n]=useState(0); useEffect(()=>{ const i=setInterval(()=>n(x=>x+1),ms); return ()=>clearInterval(i); },[ms]); };
const clock=A=>A.status==='paused'?'Paused':A.status==='rtm'?'':A.endsAt?Math.max(0,Math.ceil((A.endsAt-Date.now())/1000))+'s':'';
const Timer=({A})=>{ useTick(500); return html`<h3>${clock(A)}</h3>`; };
const STATUS={live:'On the block',paused:'Paused',rtm:'RTM decision pending'};
export const Panel=({A})=>{ const p=A.player;
  if(!p||!['live','paused','rtm'].includes(A.status)) return html`<div className="card">waiting for the player picker to draw…</div>`;
  return html`<div className="pcard"><div className="pic"><${Face} p=${p} size=${150}/></div><h2>${p.name}</h2>
    <p>${p.role} · ${p.nationality} · ${p.capped?'capped':'uncapped'} · base ${fmt(p.base)}${p.prevTeam?html`<span> · previous team <${Crest} id=${p.prevTeam} size=${22}/> ${p.prevTeam.toUpperCase()}</span>`:''}</p>
    ${A.status==='paused'?html`<p className="bad">⏸ auction paused</p>`:A.status==='rtm'?html`<p className="bad">⚡ rtm: <${Crest} id=${A.rtmTeam} size=${26}/> ${(A.rtmTeam||'').toUpperCase()} may match ${fmt(A.bid)}</p>`:null}
    <h1>${A.bid?fmt(A.bid):'no bids'}</h1><p>${A.bidTeam?html`<${Crest} id=${A.bidTeam} size=${36}/>`:null} ${A.bidTeam||''} ${A.bidder||''}</p>
    <${Timer} A=${A}/><ul>${(A.log||[]).slice(-6).reverse().map((l,i)=>html`<li key=${i}>${l}</li>`)}</ul></div>`; };
export const RtmBox=({A,T,cfg,decide})=>{ const t=T.find(x=>x.franchiseId===A.rtmTeam);
  return html`<div className="card"><b>rtm decision</b><p><${Crest} id=${A.rtmTeam} size=${26}/> ${(A.rtmTeam||'').toUpperCase()}${t?' ('+t.name+')':''} can match ${fmt(A.bid)} to take the player. current high bidder: ${(A.bidTeam||'').toUpperCase()}. rtm rights left: ${t?(t.rtmLeft??cfg.rtmCount):'?'}</p>
    <button onClick=${()=>decide(true)}>accept rtm (match ${fmt(A.bid)})</button><button onClick=${()=>decide(false)}>decline rtm</button></div>`; };

// ---- bid (team manager)
export const Bid=({t,A,T,cfg,place,decide})=>{
  const p=A.player, nb=p?E.nextBid(A.bid,p.base,!!A.bid,cfg.incs):0, off=A.status!=='live'||A.bidTeam===t.franchiseId||cfg.allowBids===false;
  return html`<div><h2><${Crest} id=${t.franchiseId} size=${44}/> ${t.franchiseId.toUpperCase()} — ${t.name}</h2>
    <p>purse ${fmt(t.purse)} · max bid ${fmt(E.maxAffordable(t,cfg))} · squad ${(t.squad||[]).length} · os ${t.overseas||0} · rtm left ${t.rtmLeft??cfg.rtmCount}</p>
    <${Panel} A=${A}/>${A.status==='rtm'&&A.rtmTeam===t.franchiseId?html`<${RtmBox} A=${A} T=${T} cfg=${cfg} decide=${decide}/>`:null}
    <button disabled=${off} onClick=${()=>place()}>bid ${p?fmt(nb):''}</button>
    <div className="quick">${E.quickList(cfg.quick).filter(q=>p&&q>nb).map(q=>html`<button key=${q} className="sm" disabled=${off} onClick=${()=>place(q)}>${fmt(q)}</button>`)}</div></div>`; };
function BidView({ctx}){
  const {me,T,A,cfg,ops}=ctx, t=T.find(x=>x.franchiseId===me.teamId);
  if(!t) return html`<div className="card">no team assigned</div>`;
  return html`<${Bid} t=${t} A=${A} T=${T} cfg=${cfg} place=${amt=>ctx.go(()=>ops.placeBid(me.teamId,me.name,amt))} decide=${y=>ctx.go(()=>ops.rtmDecide(y))}/>`;
}

// ---- auction (admin)
export const Auction=({A,T,cfg,act,decide,manual,setManual,hint,pick})=>{
  const lv=['live','paused'].includes(A.status);
  return html`<div><h2>live auction</h2>${A.closed?html`<p className="bad">the auction has ended. reopen it to continue.</p>`:null}
    <${Panel} A=${A}/>${A.status==='rtm'?html`<${RtmBox} A=${A} T=${T} cfg=${cfg} decide=${decide}/>`:null}
    <div className="card"><button disabled=${!lv} onClick=${()=>act('sold')}>SOLD</button><button disabled=${!lv} onClick=${()=>act('unsold')}>UNSOLD</button>
      <button disabled=${!lv} onClick=${()=>act('pause')}>${A.status==='paused'?'resume':'pause'}</button><button disabled=${!(lv&&A.bid)} onClick=${()=>act('reject')}>reject last bid</button>
      ${cfg.allowRedraw===false?null:html`<button disabled=${!(lv&&!A.bid)} onClick=${()=>act('redraw')}>redraw (return player)</button>`}
      <button disabled=${A.status!=='idle'} onClick=${()=>act('end')}>${A.closed?'reopen auction':'end auction'}</button></div>
    ${cfg.allowManual!==false&&A.status==='idle'&&!A.closed?html`<div className="card"><input placeholder="manual pick: full player name" autoComplete="off" value=${manual} onChange=${e=>setManual(e.target.value)}/>
      ${hint?html`<small className=${hint.ok?'ok':'bad'}>${hint.msg}</small>`:null}<button onClick=${pick}>put on the block</button></div>`:null}
    <div className="grid">${T.map(t=>html`<div className="card" key=${t.franchiseId}><${Crest} id=${t.franchiseId} size=${28}/> <b>${t.franchiseId.toUpperCase()}</b> ${t.name}<p>${fmt(t.purse)} · ${(t.squad||[]).length}/${cfg.maxSquad} · os ${t.overseas||0} · rtm ${t.rtmLeft??cfg.rtmCount}</p></div>`)}</div></div>`; };
function AuctionView({ctx}){
  const {A,T,cfg,ops}=ctx, [manual,setManual]=useState(''), [hint,setHint]=useState(null);
  useEffect(()=>{ let dead=false, v=manual.trim(); if(!v){ setHint(null); return; }
    ctx.nameIndex().then(m=>{ if(dead) return; const p=m.get(ctx.slug(v));
      setHint(!p?{ok:false,msg:'⚠️ no player with this name'}:p.status==='available'?{ok:true,msg:`✅ ${p.name} (${p.setId}, base ${fmt(p.base)}) is available`}:{ok:false,msg:`⚠️ ${p.name} is already ${p.status}`}); }).catch(()=>{});
    return ()=>{ dead=true; }; },[manual]);
  const act=k=>ctx.go(async()=>{ if(k==='sold') return ops.sold(); if(k==='unsold') return ops.unsold(); if(k==='pause') return ops.pauseResume(); if(k==='reject') return ops.rejectBid(); if(k==='redraw') return ops.redraw();
    if(k==='end'){ if(!A.closed&&!confirm('End the auction? No more players can be drawn until you reopen it.')) return; await ops.toggleEnd(); } });
  return html`<${Auction} A=${A} T=${T} cfg=${cfg} act=${act} decide=${y=>ctx.go(()=>ops.rtmDecide(y))} manual=${manual} setManual=${setManual} hint=${hint} pick=${()=>ctx.go(()=>ops.manualPick(manual))}/>`;
}

// ---- draw (picker)
export const Draw=({A,prog,cur,unL,draw})=>{ const p=A.player, busy=A.status!=='idle'||A.closed;
  return html`<div><h2>player picker</h2><div className="card"><p>now drawing: <b>${cur?cur.name:unL?'unsold round':'auction complete'}</b> (${cur?cur.left:unL} left). sets run in a fixed order, no skipping.</p><button disabled=${busy} onClick=${draw}>draw next player</button></div>
    <table><tbody>${prog.map(x=>html`<tr key=${x.name}><td>${x.order??''}</td><td>${x.name}</td><td>${x.left}/${x.total}</td><td>${x===cur?'current':x.left?'upcoming':'done'}</td></tr>`)}</tbody></table>
    ${A.closed?html`<p className="bad">the auction has ended.</p>`:null}
    ${p?html`<div className="pcard flip"><div className="pic"><${Face} p=${p} size=${150}/></div><h2>${p.name}</h2><p>${p.role} · ${p.nationality} · ${p.capped?'capped':'uncapped'}</p><p>base ${fmt(p.base)}</p><p>${STATUS[A.status]||'done'}</p></div>`:null}</div>`; };
// progress per set from the player list (pure, tested)
export const progress=(sets,pl)=>{ const prog=sets.map(x=>({...x,total:pl.filter(y=>y.setId===x.name).length,left:pl.filter(y=>y.setId===x.name&&y.status==='available').length}));
  return {prog,cur:prog.find(x=>x.left>0),unL:pl.filter(y=>y.status==='unsold'&&!y.reoffered).length}; };
function DrawView({ctx}){
  const {S,A}=ctx, r=useAsync(async()=>({sets:(await docs(S.getDocs(S.col('auctionSets')))).sort((x,y)=>(x.order??99)-(y.order??99)||x.name.localeCompare(y.name)),pl:await docs(S.getDocs(S.col('players')))}),[A.status,!!A.closed]);
  const draw=()=>ctx.go(async()=>{ const x=await ctx.ops.drawNext(); ctx.toast(x.player.name+' drawn. '+(x.pool-1)+' left in '+(x.round==='unsold'?'the unsold round':'this set')); });
  if(wait(r)) return wait(r);
  const g=progress(r.data.sets,r.data.pl);
  return html`<${Draw} A=${A} prog=${g.prog} cur=${g.cur} unL=${g.unL} draw=${draw}/>`;
}

// ---- retention (admin): retain / undo, all the maths is in auction-ops.js (retain, unretain)
export const Retention=({T,cfg,av,ret,tid,setTid,q,setQ,pid,setPid,retain,undo})=>{
  const slab=t=>cfg.retSlabs[(t.retained||[]).length], shown=av.filter(p=>!q.trim()||p.name.toLowerCase().includes(q.trim().toLowerCase())), sel=shown.some(p=>p.id===pid)?pid:(shown[0]?shown[0].id:'');
  return html`<div><h2>retentions</h2><div className="card"><p>slab cost by slot: ${cfg.retSlabs.slice(0,cfg.maxRetention).map((c,i)=>`#${i+1} ${fmt(c)}`).join(' · ')}. max ${cfg.maxRetention} per team. retention can only be changed before the first sale.</p>
    <select value=${tid} onChange=${e=>setTid(e.target.value)}>${T.map(t=>html`<option key=${t.franchiseId} value=${t.franchiseId}>${t.franchiseId.toUpperCase()} — ${t.name} (${(t.retained||[]).length}/${cfg.maxRetention}, next ${slab(t)==null?'n/a':fmt(slab(t))})</option>`)}</select>
    ${av.length?html`<input placeholder="search player name" autoComplete="off" value=${q} onChange=${e=>setQ(e.target.value)}/>`:html`<p className="bad">no available players in this auction. open the players tab and press "load capped + uncapped pool (500 players)" first.</p>`}
    <select value=${sel} onChange=${e=>setPid(e.target.value)}>${shown.map(p=>html`<option key=${p.id} value=${p.id}>${p.name} — ${p.role} · ${p.overseas?'OS':'IN'} · base ${fmt(p.base)}</option>`)}</select>
    <button disabled=${!sel} onClick=${()=>retain(tid,sel)}>retain player</button></div>
    <div className="grid">${T.map(t=>{ const mine=ret.filter(p=>p.soldTo===t.franchiseId);
      return html`<div className="card" key=${t.franchiseId}><${Crest} id=${t.franchiseId} size=${28}/> <b>${t.franchiseId.toUpperCase()}</b> ${t.name}<p>retention spend ${fmt(t.retentionSpend||0)} · purse ${fmt(t.purse)}</p>
        ${mine.length?mine.map(p=>html`<p key=${p.id}><${Face} p=${p} size=${26}/> ${p.name} — ${fmt(p.price)} <button className="sm" onClick=${()=>undo(p.id)}>undo</button></p>`):html`<p>none retained</p>`}</div>`; })}</div></div>`; };
function RetentionView({ctx}){
  const {S,T,cfg}=ctx, [tid,setTid]=useState(''), [q,setQ]=useState(''), [pid,setPid]=useState('');
  const r=useAsync(async()=>(await docs(S.getDocs(S.query(S.col('players'),S.where('status','in',['available','retained']))))).sort((a,b)=>a.name.localeCompare(b.name)),[]);
  if(!T.length) return html`<div className="card">add participants first.</div>`;
  if(wait(r)) return wait(r);
  const run=f=>ctx.go(async()=>{ if(ctx.locked()) throw new Error('Auction already started'); await f(); r.reload(); });
  return html`<${Retention} T=${T} cfg=${cfg} av=${r.data.filter(p=>p.status==='available')} ret=${r.data.filter(p=>p.status==='retained')} tid=${T.some(t=>t.franchiseId===tid)?tid:T[0].franchiseId} setTid=${setTid} q=${q} setQ=${setQ} pid=${pid} setPid=${setPid}
    retain=${(t,p)=>run(()=>ctx.ops.retain(t,p))} undo=${p=>run(()=>ctx.ops.unretain(p))}/>`;
}

// ---- players (admin): pool summary, add/edit form, csv import, search, paged table. logic lives in players-data.js
export const EMPTY_FORM={name:'',role:ROLES[0],overseas:'false',capped:'capped',nationality:'',base:'',set:'',prev:''};
export const PlayerForm=({f,set,sets,fr,idx,editing,save,cancel})=>{
  const id=slug(f.name), dup=f.name.trim()&&idx.get(id)&&id!==editing, os=f.overseas==='true', capNow=os||f.capped==='capped', typed=f.set.trim(), ex=typed&&sets.find(x=>lc(x)===lc(typed));
  const nameHint=!f.name.trim()?null:dup?{ok:false,msg:`⚠️ Already in the database: ${idx.get(id).name} (#${idx.get(id).index}, ${idx.get(id).role}, ${idx.get(id).overseas?'overseas':'Indian'}, ${idx.get(id).status}). Matching ignores upper/lower case.`}:{ok:true,msg:`✅ "${f.name.trim()}" is not in the database yet`};
  const setHint=!typed?{ok:true,msg:`Blank = automatic: "${autoSet(f.role,capNow)}"`}:ex?{ok:true,msg:ex===typed?`✅ Existing set "${ex}"`:`ℹ️ Will use the existing set "${ex}"`}:{ok:true,msg:`🆕 "${typed}" is a new set and will be created`};
  const H=h=>h?html`<small className=${h.ok?'ok':'bad'}>${h.msg}</small>`:null;
  return html`<div className="card"><h3>${editing?'edit player':'add player'}</h3>
    <input placeholder="Full name" autoComplete="off" value=${f.name} onChange=${e=>set('name',e.target.value)}/>${H(nameHint)}
    <select value=${f.role} onChange=${e=>set('role',e.target.value)}>${ROLES.map(r=>html`<option key=${r}>${r}</option>`)}</select>
    <select value=${f.overseas} onChange=${e=>set('overseas',e.target.value)}><option value="false">Indian</option><option value="true">Overseas</option></select>
    <select value=${os?'capped':f.capped} disabled=${os} onChange=${e=>set('capped',e.target.value)}><option value="capped">Capped</option><option value="uncapped">Uncapped</option></select>
    ${os?html`<small>Overseas players always come under Capped, even if they have never played internationally.</small>`:null}
    <input placeholder="Nationality (e.g. India, Australia)" value=${f.nationality} onChange=${e=>set('nationality',e.target.value)}/>
    <input type="number" placeholder="Base price in lakhs (200 = 2 Cr)" value=${f.base} onChange=${e=>set('base',e.target.value)}/>
    <input list="setlist" placeholder="Auction set (blank = automatic)" autoComplete="off" value=${f.set} onChange=${e=>set('set',e.target.value)}/>${H(setHint)}
    <datalist id="setlist">${sets.map(x=>html`<option key=${x} value=${x}/>`)}</datalist>
    <select value=${f.prev} onChange=${e=>set('prev',e.target.value)}><option value="">Previous franchise: none</option>${fr.map(x=>html`<option key=${x.id} value=${x.id}>${x.name}</option>`)}</select>
    <button onClick=${save}>${editing?'save changes':'add player'}</button>${editing?html`<button className="sm" onClick=${cancel}>cancel edit</button>`:null}</div>`; };
export const PlayersTable=({list,photo,edit,del})=>html`<table><thead><tr><th>#</th><th>name</th><th>role</th><th>type</th><th>cap</th><th>base</th><th>set (#in set)</th><th>prev</th><th>status</th><th></th></tr></thead>
  <tbody>${list.map(p=>html`<tr key=${p.id}><td>${p.index??''}</td><td><${Face} p=${p} size=${30}/> ${p.name}</td><td>${p.role}</td><td>${p.overseas?'OS':'IN'}</td><td>${p.capped?'capped':'uncapped'}</td><td>${fmt(p.base)}</td><td>${p.setId} #${p.setIndex??''}</td>
    <td>${p.prevTeam?html`<span><${Crest} id=${p.prevTeam} size=${20}/> ${p.prevTeam.toUpperCase()}</span>`:''}</td><td>${p.status}${p.soldTo?' → '+p.soldTo:''}</td>
    <td><button className="sm" onClick=${()=>photo(p)}>photo</button><button className="sm" onClick=${()=>edit(p.id)}>edit</button><button className="sm" onClick=${()=>del(p.id)}>delete</button></td></tr>`)}</tbody></table>`;
export const Players=({pool,form,list,more,query,setQuery,doSearch,clear,msg,loadMore,tools,table})=>html`<div><h2>players</h2>
  <p className=${pool.ok?'ok':'bad'}>${pool.ok?'✅':'⚠️'} whole pool: ${pool.tot} players (minimum 500) · ${pool.os} overseas (minimum 200) · ${pool.cp} capped · ${pool.un} uncapped. the minimums apply to the whole pool, not to a single set.</p>
  ${form}${msg?html`<div className="card">${msg}</div>`:null}
  <div className="card"><input placeholder="Search index, name, role, set, team, capped/uncapped, status (any case)" value=${query} onChange=${e=>setQuery(e.target.value)} onKeyDown=${e=>e.key==='Enter'&&doSearch()}/><button className="sm" onClick=${doSearch}>search</button><button className="sm" onClick=${clear}>clear</button>${tools}</div>
  ${table}${more?html`<button onClick=${loadMore}>load more</button>`:null}</div>`;
function PlayersView({ctx}){
  const {S,pd}=ctx, [f,setF]=useState(EMPTY_FORM), [editing,setEditing]=useState(null), [ver,setVer]=useState(0), [query,setQuery]=useState(''), [applied,setApplied]=useState(''), [rows,setRows]=useState([]), [more,setMore]=useState(false), [msg,setMsg]=useState(''), cur=useRef(null), csv=useRef(null);
  const base=useAsync(async()=>{ const sets=(await docs(S.getDocs(S.col('auctionSets')))).map(x=>x.name), fr=await docs(S.getDocs(S.col('franchises')));
    let idx=await pd.nameIndex(); if([...idx.values()].some(p=>!p.index)){ await pd.reindex(); idx=await pd.nameIndex(); } return {sets,fr,idx}; },[ver]);
  const bump=()=>setVer(v=>v+1), set=(k,v)=>setF(x=>({...x,[k]:v}));
  useEffect(()=>{ cur.current=null; fetchRows(false).catch(e=>ctx.toast(e.message||String(e))); },[applied,ver]);
  async function fetchRows(append){
    if(applied){ const q=lc(applied); const all=(await docs(S.getDocs(S.col('players')))).filter(p=>[p.index,p.name,p.role,p.setId,p.prevTeam,p.nationality,p.status,p.soldTo,p.capped?'capped':'uncapped',p.overseas?'overseas':'indian'].some(x=>lc(x).includes(q))).sort((x,y)=>x.index-y.index); setRows(all); setMore(false); return; }
    const qq=S.query(S.col('players'),S.orderBy('index'),...(append&&cur.current?[S.startAfter(cur.current)]:[]),S.limit(25)), sn=await S.getDocs(qq); cur.current=sn.docs.at(-1)||cur.current;
    const got=sn.docs.map(d=>d.data()); setRows(r=>append?[...r,...got]:got); setMore(sn.docs.length===25); }
  const after=m=>{ ctx.dropCache(); if(m) { setMsg(m); ctx.toast(m); } bump(); };
  const save=()=>ctx.go(async()=>{ const onBlock=ctx.A.status==='live'&&ctx.A.player?ctx.A.player.id:null;
    const m=await pd.save({...f,overseas:f.overseas==='true',capped:f.capped==='capped'},editing,onBlock); setF(EMPTY_FORM); setEditing(null); ctx.toast(m); after(); });
  const edit=id=>ctx.go(async()=>{ const p=(await S.getDoc(S.ref('players',id))).data(); setEditing(p.id); setF({name:p.name,role:p.role,overseas:String(!!p.overseas),capped:p.capped?'capped':'uncapped',nationality:p.nationality||'',base:String(p.base),set:p.setId||'',prev:p.prevTeam||''}); scrollTo(0,0); });
  const del=id=>ctx.go(async()=>{ const p=(await S.getDoc(S.ref('players',id))).data(); if(p&&['sold','retained','live'].includes(p.status)) throw new Error('Cannot delete a '+p.status+' player. Use New Auction reset first.');
    if(!confirm('Delete '+(p?p.name:id)+'?')) return; await pd.remove(id); ctx.toast('Deleted'); after(); });
  const photo=p=>{ const inp=document.createElement('input'); inp.type='file'; inp.accept='image/*'; inp.onchange=()=>ctx.go(async()=>{ const file=inp.files[0]; if(!file) return; await S.updateDoc(S.ref('players',p.id),{photo:await shrink(file)}); ctx.toast('photo saved'); bump(); }); inp.click(); };
  const importCsv=()=>ctx.go(async()=>{ const file=csv.current&&csv.current.files[0]; if(!file) throw new Error('Choose a CSV file first'); after(importMsg(await pd.importRows(csvRows(await file.text())))); });
  const pool=()=>ctx.go(async()=>{ after(await pd.loadPool(u=>fetch(u))); });
  const reindex=()=>ctx.go(async()=>{ const n=await pd.reindex(); ctx.toast(n+' player(s) re-indexed'); after(); });
  const w=wait(base); if(w) return w;
  const {sets,fr,idx}=base.data, stats=WHOLE_POOL([...idx.values()]);
  const tools=html`<span><input type="file" accept=".csv" ref=${csv}/><button onClick=${importCsv}>import csv</button> <button onClick=${pool}>load capped + uncapped pool (500 players)</button> <button className="sm" onClick=${reindex}>re-index</button> <a href="sample-players.csv" download>template</a></span>`;
  return html`<${Players} pool=${stats} msg=${msg} query=${query} setQuery=${setQuery} doSearch=${()=>setApplied(query.trim())} clear=${()=>{ setQuery(''); setApplied(''); }} more=${more} loadMore=${()=>fetchRows(true).catch(e=>ctx.toast(e.message))} list=${rows} tools=${tools}
    form=${html`<${PlayerForm} f=${f} set=${set} sets=${sets} fr=${fr} idx=${idx} editing=${editing} save=${save} cancel=${()=>{ setEditing(null); setF(EMPTY_FORM); }}/>`}
    table=${html`<${PlayersTable} list=${rows} photo=${photo} edit=${edit} del=${del}/>`}/>`;
}

export const VIEWS={participants:ParticipantsView,sets:SetsView,squads:SquadsView,stats:StatsView,results:ResultsView,settings:SettingsView,reset:ResetView,bid:BidView,auction:AuctionView,draw:DrawView,retention:RetentionView,players:PlayersView};
