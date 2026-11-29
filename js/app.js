import * as S from './firebase-service.js';
import {signup,login,logout,session,saveSession,createUser,normDob,ageOf} from './auth.js';
import {ensureFranchises,initGame} from './database-setup.js';
import * as E from './auctionEngine.js';
const $=q=>document.querySelector(q), app=$('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let me=session(), cfg=E.DEFAULTS, unsubs=[], tab='participants', A={status:'idle'}, T=[];
const toast=m=>{const t=$('#toast');t.textContent=m;t.className='show';clearTimeout(toast.t);toast.t=setTimeout(()=>t.className='',Math.max(3000,String(m).length*70))};
const go=async f=>{try{await f()}catch(e){toast(e.message||e)}};
const badge=f=>`<span class="logo" style="background:${f.colors[0]};color:${f.colors[1]}">${esc(f.short)}</span>`;
const RL={admin:'admin & auctioneer',participant:'team manager',picker:'player picker'}, ICON={admin:'🎙️',participant:'🏏',picker:'🎴'};
const DESC={admin:'create an auction, share its code, run the bidding and control everything',participant:'join an auction with its code and bid for your franchise',picker:'join an auction with its code and draw the players one by one'};
async function start(){
  try{ await S.ping(); }catch(e){ app.innerHTML=`<div class="card"><h2>Firestore not connected</h2><p>Check js/firebase-config.js and rules. ${esc(e.message)}</p></div>`; return; }
  ensureFranchises().catch(()=>{});
  if(me&&me.game) return enterGame(me.game).catch(()=>lobby());
  me?lobby():landing();
}
function landing(){
  unsubs.forEach(u=>u());unsubs=[]; S.setGame(null);
  app.innerHTML=`<div class=landing><h1>🏏 IPL Mega Auction 2027</h1><p>choose how you want to enter</p><div class=roles>${Object.keys(RL).map(r=>`<div class="card role" data-r=${r}><div class=big>${ICON[r]}</div><h2>${RL[r]}</h2><p>${DESC[r]}</p></div>`).join('')}</div></div>`;
  app.querySelectorAll('[data-r]').forEach(c=>c.onclick=()=>authView(c.dataset.r));
}
function authView(role,mode='login'){
  const lg=mode==='login', today=new Date().toISOString().slice(0,10);
  app.innerHTML=`<div class="card narrow"><a id=back class=link>← back</a><h2>${ICON[role]} ${RL[role]}</h2>
  <div><button class=sm id=tl ${lg?'disabled':''}>login</button> <button class=sm id=ts ${lg?'':'disabled'}>sign up</button></div>
  ${lg?`<input id=li placeholder="name or mail" autocomplete=username><input id=lp type=password placeholder=password autocomplete=current-password><button id=go>login</button>
  <small>forgot your password? type your date of birth in the password box (YYYY-MM-DD, YYYY/MM/DD, YYYYMMDD or YYYY MM DD).</small>`
  :`<input id=sn placeholder=name autocomplete=name><input id=sm type=email placeholder=mail autocomplete=email><label>date of birth<input id=sd type=date max="${today}"></label><small id=sa></small>
  <select id=sr>${Object.keys(RL).map(r=>`<option value=${r} ${r===role?'selected':''}>${RL[r]}</option>`).join('')}</select><input id=sp type=password placeholder="password (min 6)" autocomplete=new-password><button id=go>sign up</button>`}</div>`;
  $('#back').onclick=landing; $('#tl').onclick=()=>authView(role,'login'); $('#ts').onclick=()=>authView(role,'signup');
  if(lg){ $('#go').onclick=()=>go(async()=>{ me=await login($('#li').value,$('#lp').value,role); lobby(); }); $('#lp').onkeydown=e=>{if(e.key==='Enter')$('#go').click()}; }
  else{
    $('#sd').oninput=()=>{const n=normDob($('#sd').value), a=n?ageOf(n):null; hint($('#sa'),a>=15,n?(a>=15?`age ${a} ✅`:`age ${a}: you must be 15 or older to sign up`):'')};
    $('#go').onclick=()=>go(async()=>{ await signup({name:$('#sn').value,mail:$('#sm').value,dob:$('#sd').value,role:$('#sr').value,password:$('#sp').value}); me=await login($('#sm').value,$('#sp').value); toast('account created'); lobby(); });
  }
}
const freeCode=async()=>{ const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; for(let k=0;k<20;k++){ const c=Array.from({length:6},()=>A[Math.floor(Math.random()*A.length)]).join(''); if(!(await S.getDoc(S.ref('games',c))).exists()) return c; } throw new Error('could not make a code, try again'); };
async function lobby(){
  unsubs.forEach(u=>u());unsubs=[]; S.setGame(null); me.game=null; saveSession(me);
  const head=`<div class="card narrow wide"><h2>${ICON[me.role]} ${esc(me.name)}</h2><small>${RL[me.role]}</small>`, foot=`<p><a id=lo class=link>logout</a></p></div>`;
  if(me.role==='admin'){
    const gs=(await S.getDocs(S.query(S.col('games'),S.where('adminId','==',me.id)))).docs.map(d=>d.data()).sort((a,b)=>b.createdAt-a.createdAt);
    app.innerHTML=head+`<h3>new auction</h3><input id=gn placeholder="auction name"><input id=gc placeholder="code (optional, 4-10 letters or digits)" maxlength=10><button id=cg>create auction</button>
    <h3>my auctions</h3>${gs.map(g=>`<div class=card><b>${esc(g.name)}</b> · code <b class=code>${esc(g.code)}</b> <button class=sm data-open=${esc(g.code)}>open</button></div>`).join('')||'<p>none yet</p>'}`+foot;
    $('#cg').onclick=()=>go(async()=>{ const name=$('#gn').value.trim(); if(name.length<3) throw new Error('give the auction a name'); let code=$('#gc').value.trim().toUpperCase();
      if(code){ if(!/^[A-Z0-9]{4,10}$/.test(code)) throw new Error('code must be 4-10 letters or digits'); if((await S.getDoc(S.ref('games',code))).exists()) throw new Error('this code is already used, pick another'); } else code=await freeCode();
      await initGame(code,name,me.id,me.name); await enterGame(code); });
    document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>go(()=>enterGame(b.dataset.open)));
  } else {
    app.innerHTML=head+`<h3>join an auction</h3><input id=jc placeholder="auction code" maxlength=10 value="${esc(localStorage.lastCode||'')}"><button id=jb>continue</button><div id=jx></div>`+foot;
    $('#jb').onclick=()=>go(async()=>{
      const code=$('#jc').value.trim().toUpperCase(); const g=await S.getDoc(S.ref('games',code)); if(!g.exists()) throw new Error('no auction with this code');
      S.setGame(code); if((await S.getDoc(S.ref('members',me.id))).exists()) return enterGame(code);
      if(me.role==='picker'){ const gd=g.data(); if(gd.picker&&gd.picker!==me.id) throw new Error('this auction already has a picker');
        await S.updateDoc(S.ref('games',code),{picker:me.id,pickerName:me.name}); await S.setDoc(S.ref('members',me.id),{role:'picker',name:me.name}); return enterGame(code); }
      const st=(await S.getDoc(S.ref('auctions','current'))).data()||{}; if(st.status&&st.status!=='idle') throw new Error('this auction has already started');
      const fr=(await S.getDocs(S.col('franchises'))).docs.map(d=>d.data()).filter(f=>f.status==='current'), taken=new Set((await S.getDocs(S.col('teams'))).docs.map(d=>d.id));
      $('#jx').innerHTML=`<p>pick your franchise</p><select id=jf>${fr.map(f=>`<option value=${f.id} ${taken.has(f.id)?'disabled':''}>${esc(f.name)}${taken.has(f.id)?' (taken)':''}</option>`).join('')}</select><button id=jt>join as team manager</button>`;
      $('#jt').onclick=()=>go(async()=>{ await joinTeam(code,$('#jf').value); await enterGame(code); }); });
  }
  $('#lo').onclick=()=>{logout();me=null;landing()};
}
async function joinTeam(code,fid){
  S.setGame(code); const sd=await S.getDoc(S.ref('auctionSettings','main')), c={...E.DEFAULTS,...(sd.exists()?sd.data():{})};
  const st=(await S.getDoc(S.ref('auctions','current'))).data()||{}; if(st.status&&st.status!=='idle') throw new Error('this auction has already started');
  if((await S.getDoc(S.ref('teams',fid))).exists()) throw new Error('this franchise is already taken');
  await S.setDoc(S.ref('teams',fid),{franchiseId:fid,participant:me.id,name:me.name,initialPurse:c.purse,retentionSpend:0,spent:0,purse:c.purse,squad:[],overseas:0,prices:[],retained:[],retCosts:[],rtmLeft:c.rtmCount,rtmUsed:0});
  await S.setDoc(S.ref('participants',me.id),{name:me.name,franchiseId:fid}); await S.setDoc(S.ref('members',me.id),{role:'participant',teamId:fid,name:me.name});
}
async function enterGame(code){
  S.setGame(code); const g=await S.getDoc(S.ref('games',code)); if(!g.exists()) throw new Error('auction not found'); const gd=g.data();
  if(me.role==='admin'&&gd.adminId!==me.id) throw new Error('this is not your auction');
  if(me.role!=='admin'){ const mem=await S.getDoc(S.ref('members',me.id)); if(!mem.exists()) throw new Error('you have not joined this auction'); me.teamId=mem.data().teamId||null; }
  const sd=await S.getDoc(S.ref('auctionSettings','main')); cfg={...E.DEFAULTS,...(sd.exists()?sd.data():{})};
  me.game=code; me.gameName=gd.name; saveSession(me); localStorage.lastCode=code; PC=null; shell();
}
function shell(){
  unsubs.forEach(u=>u());unsubs=[];
  tab={admin:'participants',picker:'draw',participant:'bid'}[me.role];
  const tabs={admin:['participants','players','sets','retention','auction','squads','stats','results','settings','reset'],picker:['draw','squads','results'],participant:['bid','squads','results']}[me.role];
  app.innerHTML=`<aside><h3>🏏 ${esc(me.name)}<small>${RL[me.role]}</small><small>${esc(me.gameName||'')}</small><small>code <b class=code>${esc(me.game||'')}</b></small></h3>${tabs.map(t=>`<a data-t=${t}>${t}</a>`).join('')}<a id=leave>switch auction</a><a id=out>Logout</a></aside><main id=v></main>`;
  app.querySelectorAll('[data-t]').forEach(a=>a.onclick=()=>{tab=a.dataset.t;view()});
  $('#out').onclick=()=>{logout();me=null;landing()}; $('#leave').onclick=()=>lobby();
  unsubs.push(S.onSnapshot(S.ref('auctions','current'),s=>{A=s.data()||{status:'idle'};live()}));
  unsubs.push(S.onSnapshot(S.col('teams'),s=>{T=s.docs.map(d=>d.data());live()}));
  view();
}
const live=()=>{ if(['auction','bid','draw','participants'].includes(tab)) view(); };
const view=()=>({participants,players,sets,users,retention,squads,stats,settings,reset,auction,results,draw,bid}[tab]||(()=>{}))();
const V=h=>$('#v').innerHTML=h;
async function participants(){
  const fr=(await S.getDocs(S.col('franchises'))).docs.map(d=>d.data()), gd=(await S.getDoc(S.ref('games',me.game))).data()||{};
  V(`<h2>${esc(me.gameName)}</h2><div class=card><p>share this code with the team managers and the picker:</p><h1 class=code>${esc(me.game)}</h1>
  <p>team managers: sign up as "team manager", enter the code, choose a franchise. picker: sign up as "player picker" and enter the same code.</p><p>picker: <b>${esc(gd.pickerName||'not joined yet')}</b></p></div>
  <h3>teams joined (${T.length}/10)</h3><div class=grid>${T.map(t=>{const f=fr.find(x=>x.id===t.franchiseId)||{colors:['#555','#fff'],short:t.franchiseId,name:t.franchiseId};return `<div class=card>${badge(f)}<b>${esc(f.name)}</b><p>${esc(t.name)}</p><p>Purse ${E.fmt(t.purse)}</p><button class=sm data-rm=${t.franchiseId}>Remove</button></div>`}).join('')||'<p>no teams yet</p>'}</div>`);
  document.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>go(async()=>{
    if(A.status!=='idle'||T.some(t=>(t.squad||[]).length)) throw new Error('auction already started');
    const t=T.find(x=>x.franchiseId===b.dataset.rm); await S.deleteDoc(S.ref('teams',t.franchiseId)); await S.deleteDoc(S.ref('participants',t.participant)); await S.deleteDoc(S.ref('members',t.participant)); toast('removed'); }));
}
async function users(){
  const allU=(await S.getDocs(S.col('users'))).docs.map(d=>d.data()), us=allU.filter(u=>u.role!=='participant');
  V(`<h2>Staff logins</h2><div class=card><p>Create the Player Picker (or an extra Admin). Participants are created on the Participants tab.</p>
  <input id=un placeholder="Username (saved in lowercase)" autocomplete=off><small id=uh></small><input id=pw type=password placeholder="Password (min 8)"><input id=nm placeholder="Display name">
  <select id=rl><option value=picker>Player Picker</option><option value=admin>Admin / Auctioneer</option></select><button id=add>Create login</button></div>
  <table><tr><th>Username<th>Role<th>Name</tr>${us.map(u=>`<tr><td>${esc(u.username)}<td>${esc(u.role)}<td>${esc(u.name||'')}</tr>`).join('')}</table>`);
  $('#un').oninput=()=>{const u=lc($('#un').value), t=allU.find(x=>x.username===u); hint($('#uh'),!t,!u?'':t?`⚠️ "${u}" already exists (${t.role})`:`✅ "${u}" is available`)};
  $('#add').onclick=()=>go(async()=>{ const u=$('#un').value.trim(); if(allU.some(x=>x.username===lc(u))) throw new Error('"'+lc(u)+'" already exists');
    if(!/^[a-z0-9_.-]{3,30}$/i.test(u)) throw new Error('Username: 3-30 letters, digits, _ . -');
    if($('#pw').value.length<8) throw new Error('Password too short');
    await createUser(u,$('#pw').value,$('#rl').value,{name:$('#nm').value.trim()||u}); toast('Login created'); users(); });
}


const runBatch=async ops=>{for(let i=0;i<ops.length;i+=400){const b=S.writeBatch(S.db);ops.slice(i,i+400).forEach(f=>f(b));await b.commit()}};
function reset(){
  V(`<h2>New Mega Auction</h2><div class=card><p>Puts <b>every player back in the pool</b> (available, no team, no price) and clears every team's squad, retentions, spending and purse, all bids and the auction history. Franchises, settings, player records and logins are kept.</p>
  <label><input type=checkbox id=ck style="width:auto;display:inline"> Also delete all participants, their franchise assignments and their logins</label>
  <input id=cf placeholder="Type RESET to confirm"><button id=rs>Reset for new mega auction</button></div>
  <div class=card><p>Tip: use Players → <b>Load capped + uncapped pool (500 players)</b> first if the pool is empty. Players already in the database are never overwritten.</p></div>`);
  $('#rs').onclick=()=>go(async()=>{
    if($('#cf').value!=='RESET') throw new Error('Type RESET to confirm'); if(A.status==='live') throw new Error('A player is on the block. Settle SOLD/UNSOLD first');
    const fresh=$('#ck').checked, ops=[];
    (await S.getDocs(S.col('players'))).docs.forEach(d=>{const p=d.data(); if(p.status!=='available'||p.soldTo||p.price) ops.push(b=>b.update(d.ref,{status:'available',soldTo:null,price:null}))});
    for(const c of ['auctionHistory','retentions','bids','rtmRights']) (await S.getDocs(S.col(c))).docs.forEach(d=>ops.push(b=>b.delete(d.ref)));
    (await S.getDocs(S.col('teams'))).docs.forEach(d=>ops.push(b=>fresh?b.delete(d.ref):b.update(d.ref,{initialPurse:cfg.purse,purse:cfg.purse,retentionSpend:0,spent:0,squad:[],overseas:0,prices:[],retained:[],retCosts:[],rtmLeft:cfg.rtmCount,rtmUsed:0})));
    if(fresh){ (await S.getDocs(S.col('participants'))).docs.forEach(d=>ops.push(b=>b.delete(d.ref))); (await S.getDocs(S.col('members'))).docs.forEach(d=>{ if(d.data().role==='participant') ops.push(b=>b.delete(d.ref)) });
       }
    ops.push(b=>b.set(S.ref('auctions','current'),{status:'idle'}));
    await runBatch(ops); cursor=null; dropCache(); toast('Reset complete: '+ops.length+' records updated'); reset(); });
}
const locked=()=>A.status!=='idle'||T.some(t=>t.spent>0);
async function retention(){
  if(!T.length) return V('<div class=card>Add participants first.</div>');
  const ps=(await S.getDocs(S.query(S.col('players'),S.where('status','in',['available','retained'])))).docs.map(d=>d.data()).sort((a,b)=>a.name.localeCompare(b.name));
  const av=ps.filter(p=>p.status==='available'), ret=ps.filter(p=>p.status==='retained');
  const slab=t=>cfg.retSlabs[(t.retained||[]).length];
  V(`<h2>Retentions</h2><div class=card><p>Slab cost by slot: ${cfg.retSlabs.slice(0,cfg.maxRetention).map((c,i)=>`#${i+1} ${E.fmt(c)}`).join(' · ')}. Max ${cfg.maxRetention} per team. Retention can only be changed before the first bid is sold.</p>
  <select id=rt>${T.map(t=>`<option value=${t.franchiseId}>${esc(t.franchiseId.toUpperCase())} — ${esc(t.name)} (${(t.retained||[]).length}/${cfg.maxRetention}, next ${slab(t)==null?'n/a':E.fmt(slab(t))})</option>`).join('')}</select>
  <select id=rp>${av.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} — ${esc(p.role)} · ${p.overseas?'OS':'IN'} · base ${E.fmt(p.base)}</option>`).join('')}</select><button id=ad ${av.length?'':'disabled'}>Retain player</button></div>
  <div class=grid>${T.map(t=>`<div class=card><b>${esc(t.franchiseId.toUpperCase())}</b> ${esc(t.name)}<p>Retention spend ${E.fmt(t.retentionSpend||0)} · Purse ${E.fmt(t.purse)}</p>
  ${ret.filter(p=>p.soldTo===t.franchiseId).map(p=>`<p>${esc(p.name)} — ${E.fmt(p.price)} <button class=sm data-un="${esc(p.id)}">Undo</button></p>`).join('')||'<p>None retained</p>'}</div>`).join('')}</div>`);
  $('#ad').onclick=()=>go(async()=>{
    if(locked()) throw new Error('Auction already started'); const tid=$('#rt').value,pid=$('#rp').value;
    await S.runTransaction(S.db,async tx=>{
      const tr=S.ref('teams',tid),pr=S.ref('players',pid),t=(await tx.get(tr)).data(),p=(await tx.get(pr)).data();
      if(p.status!=='available') throw new Error('Player is not available');
      const rl=t.retained||[]; if(rl.length>=cfg.maxRetention) throw new Error('No retention slots left');
      const cost=cfg.retSlabs[rl.length]; if(cost==null) throw new Error('No slab defined for this slot');
      if(t.squad.length>=cfg.maxSquad) throw new Error('Squad full');
      if(p.overseas&&t.overseas>=cfg.maxOverseas) throw new Error('Overseas limit reached');
      const rs=(t.retentionSpend||0)+cost, left=t.initialPurse-rs-t.spent;
      if(left<0) throw new Error('Exceeds purse');
      if(left<Math.max(0,cfg.minSquad-t.squad.length-1)*cfg.minBase) throw new Error('Must keep reserve for minimum squad');
      tx.update(tr,{retentionSpend:rs,purse:left,squad:[...t.squad,pid],overseas:t.overseas+(p.overseas?1:0),retained:[...rl,pid],retCosts:[...(t.retCosts||[]),cost]});
      tx.update(pr,{status:'retained',soldTo:tid,price:cost});
      tx.set(S.ref('retentions',pid),{player:p.name,team:tid,cost,slot:rl.length+1,at:Date.now()}); });
    retention(); });
  document.querySelectorAll('[data-un]').forEach(b=>b.onclick=()=>go(async()=>{
    if(locked()) throw new Error('Auction already started'); const pid=b.dataset.un;
    await S.runTransaction(S.db,async tx=>{
      const pr=S.ref('players',pid),p=(await tx.get(pr)).data(),tr=S.ref('teams',p.soldTo),t=(await tx.get(tr)).data();
      const i=(t.retained||[]).indexOf(pid); if(i<0) throw new Error('Not retained'); const cost=t.retCosts[i], rs=t.retentionSpend-cost;
      tx.update(tr,{retentionSpend:rs,purse:t.initialPurse-rs-t.spent,squad:t.squad.filter(x=>x!==pid),overseas:t.overseas-(p.overseas?1:0),retained:t.retained.filter((_,j)=>j!==i),retCosts:t.retCosts.filter((_,j)=>j!==i)});
      tx.update(pr,{status:'available',soldTo:null,price:null}); tx.delete(S.ref('retentions',pid)); });
    retention(); }));
}
async function squads(){
  const ps=(await S.getDocs(S.query(S.col('players'),S.where('status','in',['sold','retained'])))).docs.map(d=>d.data());
  V(`<h2>Team squads</h2>`+(T.length?'':'<div class=card>No teams yet.</div>')+T.map(t=>{
    const mine=ps.filter(p=>p.soldTo===t.franchiseId).sort((a,b)=>b.price-a.price), st=E.stats(mine.map(p=>p.price));
    return `<div class=card><h3>${esc(t.franchiseId.toUpperCase())} — ${esc(t.name)}${me.teamId===t.franchiseId?' (you)':''}</h3>
    <p>Initial ${E.fmt(t.initialPurse)} · Retention ${E.fmt(t.retentionSpend||0)} · Auction ${E.fmt(t.spent)} · <b>Remaining ${E.fmt(t.purse)}</b></p>
    <p>Squad ${t.squad.length}/${cfg.maxSquad} (min ${cfg.minSquad}) · Indian ${t.squad.length-t.overseas} · Overseas ${t.overseas}/${cfg.maxOverseas} · Avg ${E.fmt(Math.round(st.avg))}</p>
    <table><tr><th>Player<th>Role<th>Type<th>Price<th>How</tr>${mine.map(p=>`<tr><td>${esc(p.name)}<td>${esc(p.role)}<td>${p.overseas?'OS':'IN'}<td>${E.fmt(p.price)}<td>${p.status==='retained'?'Retained':'Auction'}</tr>`).join('')||'<tr><td colspan=5>No players yet</tr>'}</table></div>`}).join(''));
}
function settings(){
  const f=[['name','Auction name','text'],['purse','Starting purse (lakhs)'],['minSquad','Min squad'],['maxSquad','Max squad'],['maxOverseas','Max overseas'],['timer','Bid timer (seconds)'],['minBase','Min base price (lakhs)'],['maxRetention','Retention slots'],['retSlabs','Retention slab costs, lakhs, comma-separated','text'],['rules','Rule set label (custom / official-style)','text'],['rtmEnabled','RTM enabled','bool'],['rtmCount','RTM rights per team'],['allowRedraw','Allow Admin redraw','bool'],['allowManual','Allow Admin manual player pick','bool'],['allowBids','Participants can bid','bool'],['incs','Bid increments as below:step in lakhs, e.g. 100:5,200:10,500:20,99999:25','text']];
  V(`<h2>Settings</h2><div class=card><p>Rules are locked once the auction starts. 9 overseas is a custom simulator rule; official IPL is generally 8. Prices are in lakhs (100 = 1 Cr).</p>
  ${f.map(([k,l,ty])=>ty==='bool'?`<label>${l}<select id=s_${k}><option value=1 ${cfg[k]!==false?'selected':''}>Yes</option><option value=0 ${cfg[k]===false?'selected':''}>No</option></select></label>`:`<label>${l}<input id=s_${k} ${ty==='text'?'':'type=number'} value="${esc(Array.isArray(cfg[k])?cfg[k].join(','):cfg[k])}"></label>`).join('')}<button id=sv>Save settings</button></div>`);
  $('#sv').onclick=()=>go(async()=>{
    if(locked()) throw new Error('Auction already started');
    const n={}; for(const [k,,ty] of f){ const v=$('#s_'+k).value.trim(); n[k]=ty==='bool'?v==='1':k==='retSlabs'?v.split(',').map(x=>+x.trim()):ty==='text'?v:+v; }
    if(!E.parseIncs(n.incs).length) throw new Error('Bid increments: use below:step pairs like 100:5,200:10');
    if(n.retSlabs.some(x=>!(x>0))) throw new Error('Slabs must be positive numbers');
    if(['purse','minSquad','maxSquad','maxOverseas','timer','minBase','maxRetention','rtmCount'].some(k=>!(n[k]>=0))) throw new Error('Check numeric fields');
    if(n.minSquad>n.maxSquad) throw new Error('Min squad exceeds max squad');
    if(n.maxRetention>n.retSlabs.length) throw new Error('Need a slab cost for every retention slot');
    if(n.maxSquad>25) throw new Error('Max squad above 25 is blocked by the database rules');
    const b=S.writeBatch(S.db); b.set(S.ref('auctionSettings','main'),n,{merge:true});
    T.forEach(t=>b.update(S.ref('teams',t.franchiseId),{initialPurse:n.purse,purse:n.purse-(t.retentionSpend||0)-t.spent,rtmLeft:n.rtmCount}));
    await b.commit(); cfg={...cfg,...n}; toast('Saved'); settings(); });
}
let cursor=null, pickSet='';
const SET_ORDER={'Marquee':1,'Capped Batters':2,'Capped All-rounders':3,'Capped Wicketkeepers':4,'Capped Fast Bowlers':5,'Capped Spinners':6,'Uncapped Batters':7,'Uncapped All-rounders':8,'Uncapped Wicketkeepers':9,'Uncapped Fast Bowlers':10,'Uncapped Spinners':11};
const LEGACY_SETS=['Batters','All-rounders','Bowlers','Emerging Players'];
const ROLES=['Batter','Wicketkeeper','All-rounder','Fast Bowler','Spinner'];
const GRP={Batter:'Batters','All-rounder':'All-rounders',Bowler:'Fast Bowlers','Fast Bowler':'Fast Bowlers',Spinner:'Spinners',Wicketkeeper:'Wicketkeepers'};
const autoSet=(role,capped)=>`${capped?'Capped':'Uncapped'} ${GRP[role]||'Other Players'}`;
// Everything is MATCHED in lowercase; display text keeps the case you typed.
const lc=s=>String(s??'').trim().toLowerCase();
const isTrue=v=>['true','yes','y','1','capped','overseas','os'].includes(lc(v));
const slug=n=>lc(n).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const ROLE_ALIAS={batter:'Batter',batsman:'Batter',bat:'Batter',wicketkeeper:'Wicketkeeper',wk:'Wicketkeeper',keeper:'Wicketkeeper',allrounder:'All-rounder',ar:'All-rounder',bowler:'Fast Bowler',bowl:'Fast Bowler',fastbowler:'Fast Bowler',fast:'Fast Bowler',pacer:'Fast Bowler',spinner:'Spinner',spin:'Spinner'};
const canonRole=r=>ROLE_ALIAS[lc(r).replace(/[^a-z]/g,'')]||String(r||'').trim();
let PN=null; const nameIndex=async()=>PN||(PN=new Map((await S.getDocs(S.col('players'))).docs.map(d=>[d.id,d.data()]))), dropCache=()=>{PN=null};
const hint=(el,ok,msg)=>{el.textContent=msg;el.className=msg?(ok?'ok':'bad'):''};
let psearch='', editing=null, lastImport='';
// Set is the primary sort key: index = position in the WHOLE pool (set order, then name); setIndex = position inside its set.
async function reindex(){
  const order=new Map((await S.getDocs(S.col('auctionSets'))).docs.map(d=>[d.data().name,d.data().order??99]));
  const all=(await S.getDocs(S.col('players'))).docs.map(d=>d.data());
  all.sort((a,b)=>(order.get(a.setId)??99)-(order.get(b.setId)??99)||(a.setId<b.setId?-1:a.setId>b.setId?1:0)||(lc(a.name)<lc(b.name)?-1:1));
  const cnt={}, ops=[]; all.forEach((p,i)=>{cnt[p.setId]=(cnt[p.setId]||0)+1; if(p.index!==i+1||p.setIndex!==cnt[p.setId]) ops.push(b=>b.update(S.ref('players',p.id),{index:i+1,setIndex:cnt[p.setId]}))});
  await runBatch(ops); dropCache(); return ops.length;
}
// sync=true (pool files): existing players keep status/owner/base but get set, capped status and index refreshed.
async function importRows(rows,sync=false){
  dropCache();
  const fr=(await S.getDocs(S.col('franchises'))).docs.map(d=>d.data()), ex=(await S.getDocs(S.col('auctionSets'))).docs.map(d=>d.data().name);
  const setMap=new Map(ex.map(n=>[lc(n),n])), teamOf=v=>{const k=lc(v); const f=fr.find(f=>f.id===k||lc(f.short)===k||lc(f.name)===k); return f?f.id:''};
  const have=new Map(await nameIndex()), final=new Map([...have].map(([k,v])=>[k,v.setId])), dups=[], newSets=new Set(), ops=[]; let n=0,u=0;
  for(const o of rows){ const name=String(o.name||'').trim(); const id=slug(name); if(!id) continue;
    const os=isTrue(o.overseas), capped=os||isTrue(o.capped), role=canonRole(o.role);   // RULE: overseas players are always capped
    const want=String(o.set||'').trim()||autoSet(role,capped), key=lc(want); let set=setMap.get(key); if(!set){ set=want; setMap.set(key,set); newSets.add(set); }
    if(have.has(id)){ const h=have.get(id); dups.push(h.name===name?name:name+' (= '+h.name+')');
      if(sync){ ops.push(b=>b.update(S.ref('players',id),{setId:set,capped,...(['available','unsold'].includes(h.status)&&+o.base?{base:+o.base}:{}),...(+o.index?{index:+o.index}:{}),...(+o.setindex?{setIndex:+o.setindex}:{})})); final.set(id,set); u++; } continue; }
    const d={id,name,nationality:String(o.nationality||'').trim()||(os?'Overseas':'India'),overseas:os,capped,role,base:+o.base||20,setId:set,prevTeam:teamOf(o.prevteam),status:'available'};
    if(+o.index) d.index=+o.index; if(+o.setindex) d.setIndex=+o.setindex; if(o.lastprice) d.lastPrice=+o.lastprice; if(o.laststatus) d.lastStatus=lc(o.laststatus);
    have.set(id,d); final.set(id,set); ops.push(b=>b.set(S.ref('players',id),d)); n++; }
  await runBatch(ops);
  for(const s of newSets) await S.setDoc(S.ref('auctionSets',s),{name:s,order:SET_ORDER[s]??99},{merge:true});
  if(sync){ const used=new Set(final.values()); for(const l of LEGACY_SETS) if(ex.includes(l)&&!used.has(l)) await S.deleteDoc(S.ref('auctionSets',l)); }
  await reindex(); return {n,u,dups,sync};
}
const importMsg=r=>r.sync?`${r.n} new player(s) added. ${r.u} already in the database were kept (status and owner untouched) and had set, capped status, index and base price refreshed (base only for players not yet sold).`
  :`${r.n} new player(s) imported.`+(r.dups.length?` ${r.dups.length} already in the database, skipped: ${r.dups.slice(0,10).join(', ')}${r.dups.length>10?', …':''}`:' None were duplicates.');
const csvRows=txt=>{const [hd,...ls]=txt.trim().split(/\r?\n/), keys=hd.split(',').map(lc); return ls.filter(l=>l.trim()).map(l=>{const v=l.split(',');return Object.fromEntries(keys.map((k,i)=>[k,(v[i]||'').trim()]))})};
async function players(more){
  const fr=(await S.getDocs(S.col('franchises'))).docs.map(d=>d.data()), sets=(await S.getDocs(S.col('auctionSets'))).docs.map(d=>d.data().name);
  let idx=await nameIndex(); if([...idx.values()].some(p=>!p.index)){ await reindex(); idx=await nameIndex(); }
  let list, paged=!psearch;
  if(psearch){ const q=lc(psearch); list=(await S.getDocs(S.col('players'))).docs.map(d=>d.data()).filter(p=>[p.index,p.name,p.role,p.setId,p.prevTeam,p.nationality,p.status,p.soldTo,p.capped?'capped':'uncapped',p.overseas?'overseas':'indian'].some(x=>lc(x).includes(q))).sort((x,y)=>x.index-y.index); }
  else{ const q=S.query(S.col('players'),S.orderBy('index'),...(more&&cursor?[S.startAfter(cursor)]:[]),S.limit(25)); const sn=await S.getDocs(q); if(!more) cursor=null; cursor=sn.docs.at(-1)||cursor; list=sn.docs.map(d=>d.data()); }
  const rows=list.map(p=>`<tr><td>${p.index??''}<td>${esc(p.name)}<td>${esc(p.role)}<td>${p.overseas?'OS':'IN'}<td>${p.capped?'Capped':'Uncapped'}<td>${E.fmt(p.base)}<td>${esc(p.setId)} #${p.setIndex??''}<td>${esc((p.prevTeam||'').toUpperCase())}<td>${p.status}${p.soldTo?' → '+esc(p.soldTo):''}<td><button class=sm data-ed="${esc(p.id)}">Edit</button><button class=sm data-del="${esc(p.id)}">Delete</button></tr>`).join('');
  if(more){$('#rows').insertAdjacentHTML('beforeend',rows);bindRows();return}
  const all=[...idx.values()], tot=all.length, osN=all.filter(p=>p.overseas).length, cp=all.filter(p=>p.capped).length, okRule=tot>=500&&osN>=200;
  V(`<h2>Players</h2><p class=${okRule?'ok':'bad'}>${okRule?'✅':'⚠️'} Whole pool: ${tot} players (minimum 500) · ${osN} overseas (minimum 200) · ${cp} capped · ${tot-cp} uncapped. The minimums apply to the whole pool, not to a single set.</p>
  <div class=card><h3 id=ft>Add player</h3>
  <input id=pn placeholder="Full name" autocomplete=off><small id=nh></small><select id=pr>${ROLES.map(r=>`<option>${r}</option>`).join('')}</select>
  <select id=po><option value=false>Indian</option><option value=true>Overseas</option></select>
  <select id=pcap><option value=capped>Capped</option><option value=uncapped>Uncapped</option></select><small id=ch></small>
  <input id=pc placeholder="Nationality (e.g. India, Australia)">
  <input id=pb type=number placeholder="Base price in lakhs (200 = 2 Cr)"><input id=ps list=sl placeholder="Auction set (blank = automatic)" autocomplete=off><small id=sh></small><datalist id=sl>${sets.map(x=>`<option>${esc(x)}`).join('')}</datalist>
  <select id=pt><option value="">Previous franchise: none</option>${fr.map(f=>`<option value=${f.id}>${esc(f.name)}</option>`).join('')}</select>
  <button id=sv>Add player</button><button id=cl class=sm style="display:none">Cancel edit</button></div>
  ${lastImport?`<div class=card id=imsg>${esc(lastImport)}</div>`:''}
  <div class=card><input id=sq placeholder="Search index, name, role, set, team, capped/uncapped, status (any case)" value="${esc(psearch)}"><button id=go class=sm>Search</button><button id=clr class=sm>Clear</button>
  <input type=file id=csv accept=.csv><button id=imp>Import CSV</button> <button id=pool>Load capped + uncapped pool (500 players)</button> <button id=ri class=sm>Re-index</button> <a href="sample-players.csv" download>Template</a></div>
  <table><thead><tr><th>#<th>Name<th>Role<th>Type<th>Cap<th>Base<th>Set (#in set)<th>Prev<th>Status<th></tr></thead><tbody id=rows>${rows}</tbody></table>${paged?'<button id=more>Load more</button>':`<p>${list.length} match(es)</p>`}`);
  lastImport='';
  const nameHint=()=>{const v=$('#pn').value.trim(); if(!v) return hint($('#nh'),1,''); const id=slug(v), p=idx.get(id), dup=p&&id!==editing;
    hint($('#nh'),!dup,dup?`⚠️ Already in the database: ${p.name} (#${p.index}, ${p.role}, ${p.overseas?'overseas':'Indian'}, ${p.status}). Matching ignores upper/lower case.`:`✅ "${v}" is not in the database yet`)};
  const capNow=()=>$('#po').value==='true'||$('#pcap').value==='capped';
  const setHint=()=>{const v=$('#ps').value.trim(); if(!v) return hint($('#sh'),1,`Blank = automatic: "${autoSet($('#pr').value,capNow())}"`); const e=sets.find(x=>lc(x)===lc(v));
    hint($('#sh'),1,e?(e===v?`✅ Existing set "${e}"`:`ℹ️ Will use the existing set "${e}"`):`🆕 "${v}" is a new set and will be created`)};
  const syncCap=()=>{ const os=$('#po').value==='true'; if(os) $('#pcap').value='capped'; $('#pcap').disabled=os; hint($('#ch'),1,os?'Overseas players always come under Capped, even if they have never played internationally.':''); setHint(); };
  $('#pn').oninput=nameHint; $('#ps').oninput=setHint; $('#po').onchange=syncCap; $('#pcap').onchange=setHint; $('#pr').onchange=setHint; setHint();
  if($('#more')) $('#more').onclick=()=>players(true);
  const doSearch=()=>{psearch=$('#sq').value.trim();players()}; $('#go').onclick=doSearch; $('#sq').onkeydown=e=>{if(e.key==='Enter')doSearch()}; $('#clr').onclick=()=>{psearch='';players()};
  $('#ri').onclick=()=>go(async()=>{const n=await reindex(); toast(n+' player(s) re-indexed'); players();});
  $('#imp').onclick=()=>go(async()=>{const f=$('#csv').files[0]; if(!f) throw new Error('Choose a CSV file first'); lastImport=importMsg(await importRows(csvRows(await f.text()))); toast(lastImport); players();});
  $('#pool').onclick=()=>go(async()=>{ let rows=[]; for(const f of ['players-capped.csv','players-uncapped.csv']){ const r=await fetch(f); if(!r.ok) throw new Error(f+' not found next to index.html'); rows=rows.concat(csvRows(await r.text())); }
    let msg=importMsg(await importRows(rows,true));
    const rr=await fetch('removed-players.csv'); if(rr.ok){ const gone=csvRows(await rr.text()).map(o=>slug(o.name)), ix=await nameIndex();
      const del=gone.filter(id=>ix.has(id)&&['available','unsold'].includes(ix.get(id).status)), stuck=gone.filter(id=>ix.has(id)&&!del.includes(id));
      await runBatch(del.map(id=>b=>b.delete(S.ref('players',id)))); if(del.length) await reindex();
      msg+=` ${del.length} retired/inactive player(s) removed (list: removed-players.csv).`+(stuck.length?` Could not remove ${stuck.length} because they are sold/retained/live: ${stuck.map(id=>ix.get(id).name).join(', ')}. Run New Auction reset, then load the pool again.`:''); }
    lastImport=msg; toast(msg); players(); });
  $('#cl').onclick=()=>{editing=null;players()};
  $('#sv').onclick=()=>go(async()=>{
    const name=$('#pn').value.trim(), base=+$('#pb').value, os=$('#po').value==='true', capped=os||$('#pcap').value==='capped', role=$('#pr').value;
    const typed=$('#ps').value.trim()||autoSet(role,capped), set=sets.find(x=>lc(x)===lc(typed))||typed, id=slug(name);
    if(!name||!id) throw new Error('Name required'); if(!(base>0)) throw new Error('Base price must be a positive number of lakhs');
    const clash=(await S.getDoc(S.ref('players',id))); if(clash.exists()&&id!==editing) throw new Error('Already in the database: '+clash.data().name+' (#'+clash.data().index+', '+clash.data().status+')');
    const d={name,role,overseas:os,capped,nationality:$('#pc').value.trim()||(os?'Overseas':'India'),base,setId:set,prevTeam:$('#pt').value};
    if(editing){ if(id!==editing) throw new Error('Renaming to a different name is not supported. Delete and add the player instead (spelling/case changes are fine).');
      if(A.status==='live'&&A.player?.id===editing) throw new Error('Player is on the block right now'); await S.updateDoc(S.ref('players',editing),d); toast('Saved'); editing=null; }
    else{ await S.setDoc(S.ref('players',id),{id,...d,status:'available'}); toast('Player added'); }
    await S.setDoc(S.ref('auctionSets',set),{name:set,order:SET_ORDER[set]??99},{merge:true}); await reindex(); players(); });
  bindRows();
  function bindRows(){
    document.querySelectorAll('[data-ed]').forEach(b=>b.onclick=()=>go(async()=>{ const p=(await S.getDoc(S.ref('players',b.dataset.ed))).data(); editing=p.id;
      $('#pn').value=p.name;$('#pr').value=p.role;$('#po').value=String(!!p.overseas);$('#pcap').value=p.capped?'capped':'uncapped';$('#pc').value=p.nationality||'';$('#pb').value=p.base;$('#ps').value=p.setId||'';$('#pt').value=p.prevTeam||'';
      $('#ft').textContent='Edit player';$('#sv').textContent='Save changes';$('#cl').style.display='';nameHint();syncCap();scrollTo(0,0); }));
    document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>go(async()=>{ const p=(await S.getDoc(S.ref('players',b.dataset.del))).data();
      if(['sold','retained','live'].includes(p.status)) throw new Error('Cannot delete a '+p.status+' player. Use New Auction reset first.');
      if(!confirm('Delete '+p.name+'?')) return; await S.deleteDoc(S.ref('players',p.id)); await reindex(); toast('Deleted'); players(); }));
  }
}
async function startPlayer(pid){
  await S.runTransaction(S.db,async tx=>{
    const a=(await tx.get(S.ref('auctions','current'))).data(), pl=await tx.get(S.ref('players',pid));
    if(a.status!=='idle') throw new Error('Finish the current player first'); if(a.closed) throw new Error('The auction has ended');
    if(!pl.exists()||pl.data().status!=='available') throw new Error('Player is not available (already drawn?)');
    tx.update(S.ref('players',pid),{status:'live'});
    tx.set(S.ref('auctions','current'),{status:'live',player:pl.data(),bid:0,bidTeam:null,bidder:null,endsAt:Date.now()+cfg.timer*2000,log:[],hist:[],rtmTeam:null,pausedLeft:null}); });
}
let PC=null,PCst=null,PCt=0;
async function draw(){
  const sets=(await S.getDocs(S.col('auctionSets'))).docs.map(d=>d.data()).sort((x,y)=>(x.order??99)-(y.order??99)||x.name.localeCompare(y.name)), p=A.player, busy=A.status!=='idle'||A.closed; if(!PC||PCst!==A.status||Date.now()-PCt>15000){PC=(await S.getDocs(S.col('players'))).docs.map(d=>d.data());PCst=A.status;PCt=Date.now()} const prog=sets.map(x=>({...x,total:PC.filter(y=>y.setId===x.name).length,left:PC.filter(y=>y.setId===x.name&&y.status==='available').length})), cur=prog.find(x=>x.left>0);
  V(`<h2>Player Picker</h2><div class=card><p>now drawing: <b>${cur?esc(cur.name):'auction complete'}</b> (${cur?cur.left:0} left). sets run in a fixed order, no skipping.</p><button id=d ${busy?'disabled':''}>DRAW NEXT PLAYER</button></div><table>${prog.map(x=>`<tr><td>${x.order??''}<td>${esc(x.name)}<td>${x.left}/${x.total}<td>${x===cur?'current':x.left?'upcoming':'done'}</tr>`).join('')}</table>${A.closed?'<p class=bad>The auction has ended.</p>':''}
  ${p?`<div class="pcard flip"><h2>${esc(p.name)}</h2><p>${esc(p.role)} · ${esc(p.nationality)} · ${p.capped?'Capped':'Uncapped'}</p><p>Base ${E.fmt(p.base)}</p><p>${({live:'On the block',paused:'Paused',rtm:'RTM decision pending'})[A.status]||'Done'}</p></div>`:''}`);
  $('#d').onclick=()=>go(async()=>{
    const av=(await S.getDocs(S.query(S.col('players'),S.where('status','==','available')))).docs.map(d=>d.data()); const c2=sets.find(x=>av.some(y=>y.setId===x.name)); if(!c2) throw new Error('auction complete: no players left'); const pool=av.filter(y=>y.setId===c2.name), pick=pool[Math.floor(Math.random()*pool.length)]; await startPlayer(pick.id); toast(pick.name+' drawn. '+(pool.length-1)+' left in this set'); });
}
setInterval(()=>{const e=$('#tm'); if(!e) return; e.textContent=A.status==='paused'?'Paused':A.status==='rtm'?'':A.endsAt?Math.max(0,Math.ceil((A.endsAt-Date.now())/1000))+'s':''},500);
const panel=()=>{const p=A.player; if(!p||!['live','paused','rtm'].includes(A.status)) return '<div class=card>Waiting for the Player Picker to draw…</div>';
  const banner=A.status==='paused'?'<p class=bad>⏸ AUCTION PAUSED</p>':A.status==='rtm'?`<p class=bad>⚡ RTM: ${esc((A.rtmTeam||'').toUpperCase())} may match ${E.fmt(A.bid)}</p>`:'';
  return `<div class=pcard><h2>${esc(p.name)}</h2><p>${esc(p.role)} · ${esc(p.nationality)} · ${p.capped?'Capped':'Uncapped'} · Base ${E.fmt(p.base)}${p.prevTeam?' · Previous team '+esc(p.prevTeam.toUpperCase()):''}</p>${banner}
  <h1>${A.bid?E.fmt(A.bid):'No bids'}</h1><p>${esc(A.bidTeam||'')} ${esc(A.bidder||'')}</p><h3 id=tm></h3><ul>${(A.log||[]).slice(-6).reverse().map(l=>`<li>${esc(l)}</li>`).join('')}</ul></div>`};
// ---- one place that finalises a player: SOLD / RTM / UNSOLD. Reads first, writes after (Firestore transaction rule). ----
async function applySale(tx,d,teamId,how){
  const pr=S.ref('players',d.player.id), hr=S.ref('auctionHistory',d.player.id);
  if(!teamId){ tx.update(pr,{status:'unsold'}); tx.set(hr,{player:d.player.name,team:null,price:0,bids:d.log||[],at:Date.now(),how:'unsold'}); }
  else{ const tr=S.ref('teams',teamId), t=(await tx.get(tr)).data(), err=E.bidError(t,d.player,d.bid,cfg); if(err) throw new Error(err);
    const sp=t.spent+d.bid;
    tx.update(tr,{spent:sp,purse:t.initialPurse-(t.retentionSpend||0)-sp,squad:[...t.squad,d.player.id],overseas:t.overseas+(d.player.overseas?1:0),prices:[...t.prices,d.bid],...(how==='rtm'?{rtmLeft:(t.rtmLeft??cfg.rtmCount)-1,rtmUsed:(t.rtmUsed||0)+1}:{})});
    tx.update(pr,{status:'sold',soldTo:teamId,price:d.bid});
    tx.set(hr,{player:d.player.name,team:teamId,price:d.bid,bids:d.log||[],at:Date.now(),how}); }
  tx.update(S.ref('auctions','current'),{status:'idle',rtmTeam:null,pausedLeft:null});
}
const AR=()=>S.ref('auctions','current');
const liveOrPaused=d=>['live','paused'].includes(d.status);
async function sold(){ await S.runTransaction(S.db,async tx=>{
  const d=(await tx.get(AR())).data(); if(!liveOrPaused(d)) throw new Error('Nothing live'); if(!d.bidTeam) throw new Error('No bids. Mark UNSOLD instead');
  const pv=d.player.prevTeam; let offer=false;
  if(cfg.rtmEnabled!==false&&pv&&pv!==d.bidTeam){ const ps=await tx.get(S.ref('teams',pv)); if(ps.exists()){ const t=ps.data(); offer=(t.rtmLeft??cfg.rtmCount)>0&&!E.bidError(t,d.player,d.bid,cfg); } }   // RTM only if eligible: has a right left, can afford it, squad/overseas OK
  if(offer){ tx.update(AR(),{status:'rtm',rtmTeam:pv,pausedLeft:null}); return; }
  await applySale(tx,d,d.bidTeam,'auction'); }); }
async function unsold(){ await S.runTransaction(S.db,async tx=>{ const d=(await tx.get(AR())).data(); if(!liveOrPaused(d)) throw new Error('Nothing live'); await applySale(tx,d,null,'unsold'); }); }
async function rtmDecide(accept){ await S.runTransaction(S.db,async tx=>{ const d=(await tx.get(AR())).data(); if(d.status!=='rtm') throw new Error('No RTM decision pending');
  await applySale(tx,d,accept?d.rtmTeam:d.bidTeam,accept?'rtm':'rtm-declined'); }); }
async function pauseResume(){ await S.runTransaction(S.db,async tx=>{ const d=(await tx.get(AR())).data();
  if(d.status==='live') tx.update(AR(),{status:'paused',pausedLeft:Math.max(0,(d.endsAt||0)-Date.now())});
  else if(d.status==='paused') tx.update(AR(),{status:'live',endsAt:Date.now()+Math.max(5000,d.pausedLeft||0),pausedLeft:null});
  else throw new Error('Nothing to pause'); }); }
async function rejectBid(){ await S.runTransaction(S.db,async tx=>{ const d=(await tx.get(AR())).data(); if(!liveOrPaused(d)) throw new Error('Nothing live');
  const h=[...(d.hist||[])]; if(!h.length) throw new Error('No bid to reject'); const rj=h.pop(), last=h[h.length-1];
  tx.update(AR(),{hist:h,bid:last?last.amt:0,bidTeam:last?last.team:null,bidder:last?last.bidder:null,log:[...(d.log||[]),`REJECTED ${rj.team.toUpperCase()} ${E.fmt(rj.amt)}`],...(d.status==='live'?{endsAt:Date.now()+cfg.timer*1000}:{})}); }); }
async function redraw(){ if(cfg.allowRedraw===false) throw new Error('Redraw is switched off in Settings');
  await S.runTransaction(S.db,async tx=>{ const d=(await tx.get(AR())).data(); if(!liveOrPaused(d)) throw new Error('Nothing live'); if(d.bid) throw new Error('Bids exist. Reject them first');
    tx.update(S.ref('players',d.player.id),{status:'available'}); tx.update(AR(),{status:'idle',player:null,log:[],hist:[],rtmTeam:null,pausedLeft:null}); }); }
async function manualPick(name){ if(cfg.allowManual===false) throw new Error('Manual pick is switched off in Settings');
  const id=slug(name); if(!id) throw new Error('Type a player name'); const p=await S.getDoc(S.ref('players',id));
  if(!p.exists()) throw new Error('No player named "'+name.trim()+'" (matching ignores case)'); if(p.data().status!=='available') throw new Error(p.data().name+' is '+p.data().status);
  await startPlayer(id); }
const rtmBox=()=>{const t=T.find(x=>x.franchiseId===A.rtmTeam); return `<div class=card><b>RTM decision</b><p>${esc((A.rtmTeam||'').toUpperCase())}${t?' ('+esc(t.name)+')':''} can match ${E.fmt(A.bid)} to take the player. Current high bidder: ${esc((A.bidTeam||'').toUpperCase())}. RTM rights left: ${t?(t.rtmLeft??cfg.rtmCount):'?'}</p><button id=rtmy>ACCEPT RTM (match ${E.fmt(A.bid)})</button><button id=rtmn>DECLINE RTM</button></div>`};
const bindRtm=()=>{ if($('#rtmy')){ $('#rtmy').onclick=()=>go(()=>rtmDecide(true)); $('#rtmn').onclick=()=>go(()=>rtmDecide(false)); } };
function auction(){
  const lv=liveOrPaused(A);
  V(`<h2>Live Auction</h2>${A.closed?'<p class=bad>The auction has ended. Reopen it to continue.</p>':''}${panel()}${A.status==='rtm'?rtmBox():''}
  <div class=card><button id=sold ${lv?'':'disabled'}>SOLD</button><button id=uns ${lv?'':'disabled'}>UNSOLD</button><button id=ps ${lv?'':'disabled'}>${A.status==='paused'?'RESUME':'PAUSE'}</button>
  <button id=rj ${lv&&A.bid?'':'disabled'}>REJECT LAST BID</button>${cfg.allowRedraw===false?'':`<button id=rd ${lv&&!A.bid?'':'disabled'}>REDRAW (return player)</button>`}
  <button id=end ${A.status==='idle'?'':'disabled'}>${A.closed?'REOPEN AUCTION':'END AUCTION'}</button></div>
  ${cfg.allowManual!==false&&A.status==='idle'&&!A.closed?`<div class=card><input id=mn placeholder="Manual pick: full player name" autocomplete=off><small id=mh></small><button id=mp>Put on the block</button></div>`:''}
  <div class=grid>${T.map(t=>`<div class=card><b>${esc(t.franchiseId.toUpperCase())}</b> ${esc(t.name)}<p>${E.fmt(t.purse)} · ${t.squad.length}/${cfg.maxSquad} · OS ${t.overseas} · RTM ${t.rtmLeft??cfg.rtmCount}</p></div>`).join('')}</div>`);
  $('#sold').onclick=()=>go(sold); $('#uns').onclick=()=>go(unsold); $('#ps').onclick=()=>go(pauseResume); $('#rj').onclick=()=>go(rejectBid);
  if($('#rd')) $('#rd').onclick=()=>go(redraw);
  $('#end').onclick=()=>go(async()=>{ if(!A.closed&&!confirm('End the auction? No more players can be drawn until you reopen it.')) return; await S.updateDoc(AR(),{closed:!A.closed}); });
  if($('#mp')){ $('#mp').onclick=()=>go(()=>manualPick($('#mn').value));
    $('#mn').oninput=async()=>{ const v=$('#mn').value.trim(); if(!v) return hint($('#mh'),1,''); const p=(await nameIndex()).get(slug(v));
      hint($('#mh'),p&&p.status==='available',!p?'⚠️ No player with this name':p.status==='available'?`✅ ${p.name} (${p.setId}, base ${E.fmt(p.base)}) is available`:`⚠️ ${p.name} is already ${p.status}`); }; }
  bindRtm();
}
function bid(){
  const t=T.find(x=>x.franchiseId===me.teamId); if(!t) return V('<div class=card>No team assigned</div>');
  const p=A.player, nb=p?E.nextBid(A.bid,p.base,!!A.bid,cfg.incs):0;
  V(`<h2>${esc(t.franchiseId.toUpperCase())} — ${esc(t.name)}</h2><p>Purse ${E.fmt(t.purse)} · Max bid ${E.fmt(E.maxAffordable(t,cfg))} · Squad ${t.squad.length} · OS ${t.overseas} · RTM left ${t.rtmLeft??cfg.rtmCount}</p>${panel()}
  ${A.status==='rtm'&&A.rtmTeam===t.franchiseId?rtmBox():''}
  <button id=b ${A.status!=='live'||A.bidTeam===t.franchiseId||cfg.allowBids===false?'disabled':''}>BID ${p?E.fmt(nb):''}</button>`);
  bindRtm();
  $('#b').onclick=()=>go(()=>S.runTransaction(S.db,async tx=>{
    const a=(await tx.get(AR())).data(), tm=(await tx.get(S.ref('teams',me.teamId))).data();
    if(cfg.allowBids===false) throw new Error('Bidding is switched off'); if(a.status!=='live') throw new Error(a.status==='paused'?'Auction is paused':'Not live');
    if(a.endsAt<Date.now()) throw new Error('Timer ended'); if(a.bidTeam===me.teamId) throw new Error('You lead');
    const amt=E.nextBid(a.bid,a.player.base,!!a.bid,cfg.incs), err=E.bidError(tm,a.player,amt,cfg); if(err) throw new Error(err);
    tx.update(AR(),{bid:amt,bidTeam:me.teamId,bidder:me.name,endsAt:Date.now()+cfg.timer*1000,log:[...a.log,`${me.teamId.toUpperCase()} ${E.fmt(amt)}`],hist:[...(a.hist||[]),{team:me.teamId,bidder:me.name,amt}]}); }));
}
async function sets(){
  const q=(await S.getDocs(S.col('auctionSets'))).docs.map(d=>d.data()).sort((a,b)=>(a.order??99)-(b.order??99));
  V(`<h2>auction sets</h2><p>draw order, top to bottom. locked once the auction starts.</p><table>${q.map((x,i)=>`<tr><td>${i+1}<td>${esc(x.name)}<td><button class=sm data-up=${i}>up</button><button class=sm data-dn=${i}>down</button></tr>`).join('')}</table>`);
  $('#v').onclick=e=>{const u=e.target.dataset.up,d=e.target.dataset.dn; if(u===undefined&&d===undefined) return; const i=+(u??d), j=u!==undefined?i-1:i+1; if(j<0||j>=q.length) return;
    go(async()=>{ if(locked()) throw new Error('locked once the auction has started'); const arr=[...q]; [arr[i],arr[j]]=[arr[j],arr[i]]; const b=S.writeBatch(S.db); arr.forEach((x,k)=>b.set(S.ref('auctionSets',x.name),{name:x.name,order:k+1},{merge:true})); await b.commit(); PC=null; sets()})};
}
async function stats(){
  const h=(await S.getDocs(S.col('auctionHistory'))).docs.map(d=>d.data()), sold=h.filter(x=>x.team).sort((a,b)=>b.price-a.price);
  const tot=t=>(t.spent||0)+(t.retentionSpend||0), mx=Math.max(1,...T.map(tot));
  const bar=(l,v)=>`<div style="margin:4px 0"><span style="display:inline-block;width:70px">${esc(l)}</span><span style="display:inline-block;height:14px;background:#f5a623;width:${Math.round(v/mx*50)}%"></span> ${E.fmt(v)}</div>`;
  const os=T.reduce((a,t)=>a+(t.overseas||0),0), all=T.reduce((a,t)=>a+(t.squad||[]).length,0);
  V(`<h2>statistics</h2><p>sold ${sold.length} · unsold ${h.length-sold.length} · total ${E.fmt(sold.reduce((a,x)=>a+x.price,0))} · highest ${E.fmt(sold[0]?sold[0].price:0)} · overseas ${os}/${all}</p><h3>team spending</h3>${T.map(t=>bar(t.franchiseId.toUpperCase(),tot(t))).join('')||'no teams'}<h3>top buys</h3><table>${sold.slice(0,10).map(x=>`<tr><td>${esc(x.player)}<td>${esc(x.team)}<td>${E.fmt(x.price)}${x.how==='rtm'?' (rtm)':''}</tr>`).join('')}</table><button id=pr>Print / save as PDF</button>`);
  $('#pr').onclick=()=>window.print();
}
async function results(){
  const h=(await S.getDocs(S.query(S.col('auctionHistory'),S.orderBy('at','desc')))).docs.map(d=>d.data());
  const sold=h.filter(x=>x.team), st=E.stats(sold.map(x=>x.price));
  V(`<h2>Results</h2><p>Sold ${sold.length} · Unsold ${h.length-sold.length} · Total ${E.fmt(sold.reduce((a,x)=>a+x.price,0))} · Avg ${E.fmt(Math.round(st.avg))} · Max ${E.fmt(st.max)}</p>
  <table><tr><th>Player<th>Team<th>Price<th>Via</tr>${h.map(x=>`<tr><td>${esc(x.player)}<td>${esc(x.team||'UNSOLD')}<td>${x.team?E.fmt(x.price):''}<td>${x.how==='rtm'?'RTM':x.how==='rtm-declined'?'RTM declined':''}</tr>`).join('')}</table><button id=ex>Export CSV</button><button id=pr>Print / save as PDF</button>`);
  $('#pr').onclick=()=>window.print();
  $('#ex').onclick=()=>{const c='player,team,price,via\n'+h.map(x=>`"${x.player}",${x.team||'UNSOLD'},${x.price},${x.how||''}`).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c]));a.download='results.csv';a.click()};
}
start();
