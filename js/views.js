// react views (liquid-glass). each view = a data-loading wrapper + a pure component (the pure ones are what tests/views renders).
// ported so far: participants, sets, squads, stats, results, settings, reset. the rest still live in app.js (vanilla).
// all auction logic stays in app.js / auction-ops.js and arrives through `ctx` (see ctx in app.js).
import React,{useState,useEffect} from 'https://esm.sh/react@18.3.1';
import htm from 'https://esm.sh/htm@3.1.1';
import {crest as crestSrc,avatar,pslug} from './art.js';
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

export const VIEWS={participants:ParticipantsView,sets:SetsView,squads:SquadsView,stats:StatsView,results:ResultsView,settings:SettingsView,reset:ResetView};
