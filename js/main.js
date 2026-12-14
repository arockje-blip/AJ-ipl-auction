// React front end (no build step: react + htm from a cdn). auction logic lives in app.js and is used through `api`.
import React,{useState,useEffect} from 'https://esm.sh/react@18.3.1';
import {createRoot} from 'https://esm.sh/react-dom@18.3.1/client?deps=react@18.3.1';
import htm from 'https://esm.sh/htm@3.1.1';
import {api,RL,toast,go} from './app.js';
import {FRANCHISES} from './database-setup.js';
import {crest} from './art.js';
import {VIEWS} from './views.js';
const html=htm.bind(React.createElement);
const REACT_VIEWS=!/[?&]vanilla=1/.test(location.search);
if(REACT_VIEWS) Object.keys(VIEWS).forEach(k=>api.ported.add(k));
const ICON={admin:'🎙️',participant:'🏏',picker:'🎴'};
const DESC={admin:'create an auction, share its code, run the bidding and control everything',participant:'pick your team, join an auction with its code and bid',picker:'join an auction with its code and draw the players one by one'};
const F=Object.fromEntries(FRANCHISES.map(f=>[f.id,f]));
const TEAMS=FRANCHISES.filter(f=>f.status==='current');
const Crest=({f,size=48})=>html`<img className="crest" width=${size} height=${size} src=${'logos/'+f.id+'.png'} alt=${f.short} onError=${e=>{e.target.onerror=null;e.target.src=crest(f)}}/>`;

// liquid background: gooey blobs + glass everywhere else
const Liquid=()=>html`<div className="liquid" aria-hidden="true"><div className="goo">${[1,2,3,4,5].map(i=>html`<i key=${i} className=${'blob b'+i}/>`)}</div></div>`;

const Landing=({pick,me,out})=>html`<div className="landing">
  <h1 className="title">🏏 IPL Mega Auction <span>2027</span></h1><p className="sub">choose how you want to enter</p>
  ${me?html`<p className="hint">signed in as <b>${me.name}</b> · <a className="link" onClick=${out}>logout</a></p>`:null}
  <div className="roles">${Object.keys(RL).map(r=>html`<button key=${r} className="role glass" onClick=${()=>pick(r)}><span className="big">${ICON[r]}</span><h2>${RL[r]}</h2><p>${DESC[r]}</p></button>`)}</div>
  <div className="crests">${FRANCHISES.filter(f=>f.status==='current').map(f=>html`<${Crest} key=${f.id} f=${f} size=${58}/>`)}</div></div>`;

function Auth({role,back,done}){
  const [mode,setMode]=useState('in'), [name,setName]=useState(''), [email,setEmail]=useState(''), [phone,setPhone]=useState(''), [dob,setDob]=useState(''), [pw,setPw]=useState(''), [busy,setBusy]=useState(false);
  const run=fn=>{ if(busy) return; setBusy(true); go(async()=>{ await fn(); done(); }).finally(()=>setBusy(false)); };
  const submit=()=>run(()=>mode==='in'?api.signIn(email,pw):api.signUp({name,email,phone,dob,pw}));
  return html`<div className="card narrow glass"><a className="link" onClick=${back}>← back</a><h2>${ICON[role]} ${RL[role]}</h2>
    <div className="seg"><button className=${mode==='in'?'on':''} onClick=${()=>setMode('in')}>log in</button><button className=${mode==='up'?'on':''} onClick=${()=>setMode('up')}>sign up</button></div>
    ${mode==='up'?html`<input placeholder="your name" autoComplete="name" value=${name} onChange=${e=>setName(e.target.value)}/>`:null}
    <input type="email" placeholder="email" autoComplete="email" value=${email} onChange=${e=>setEmail(e.target.value)}/>
    ${mode==='up'?html`<input type="tel" placeholder="phone number" autoComplete="tel" value=${phone} onChange=${e=>setPhone(e.target.value)}/>
      <label className="hint">date of birth (you must be 15 or older)</label><input type="date" max=${new Date().toISOString().slice(0,10)} autoComplete="bday" value=${dob} onChange=${e=>setDob(e.target.value)}/>`:null}
    <input type="password" placeholder=${mode==='up'?'password (6+ characters)':'password'} autoComplete=${mode==='up'?'new-password':'current-password'} value=${pw} onChange=${e=>setPw(e.target.value)} onKeyDown=${e=>e.key==='Enter'&&submit()}/>
    <button className="wide-btn" disabled=${busy} onClick=${submit}>${busy?'please wait…':mode==='in'?'log in':'create account'}</button>
    ${mode==='in'?html`<p><a className="link" onClick=${()=>go(async()=>{ await api.reset(email); toast('password reset link sent to '+email.trim()); })}>forgot password?</a></p>`:null}</div>`;
}

function Lobby({me,enter,out,back}){
  const [games,setGames]=useState(null), [name,setName]=useState(''), [code,setCode]=useState(''), [jc,setJc]=useState(localStorage.lastCode||''), [info,setInfo]=useState(null), [fid,setFid]=useState('');
  useEffect(()=>{ if(me.role==='admin') api.games().then(setGames).catch(e=>{toast(e.message);setGames([])}); },[]);
  const find=()=>go(async()=>{ const r=await api.lookup(jc); setInfo(r); setFid(r.mine||''); });
  const joinNow=()=>go(async()=>{ await api.join(jc,fid); enter(); });
  const head=html`<div className="who"><span className="big">${ICON[me.role]}</span><div><h2>${me.name}</h2><small>${RL[me.role]}</small></div></div>`;
  const foot=html`<p><a className="link" onClick=${back}>← change role</a> · <a className="link" onClick=${out}>logout</a></p>`;
  if(me.role==='admin') return html`<div className="card narrow wide glass">${head}
      <h3>new auction</h3><input placeholder="auction name" value=${name} onChange=${e=>setName(e.target.value)}/><input placeholder="code (optional, 4-10 letters or digits)" maxLength=${10} value=${code} onChange=${e=>setCode(e.target.value)}/>
      <button className="wide-btn" onClick=${()=>go(async()=>{await api.createGame(name,code);enter()})}>create auction</button>
      <h3>my auctions</h3>${games===null?html`<p>loading…</p>`:games.length?games.map(g=>html`<div key=${g.code} className="row glass2"><span><b>${g.name}</b> · code <b className="code">${g.code}</b></span><button className="sm" onClick=${()=>go(async()=>{await api.enter(g.code);enter()})}>open</button></div>`):html`<p>none yet</p>`}${foot}</div>`;
  // team manager: pick a free franchise. picker: pick a free seat 1-10. no password; taken ones are greyed out
  const isP=me.role==='picker';
  const items=isP?Array.from({length:10},(_,k)=>({id:String(k+1),name:'picker '+(k+1)})):TEAMS, takenL=info?(isP?info.takenSlots:info.taken):[], mineId=info?(isP?info.mineSlot:info.mine):null;
  return html`<div className="card narrow wide glass">${head}<h3>join an auction</h3>
    ${!info?html`<input placeholder="auction code" maxLength=${10} value=${jc} onChange=${e=>setJc(e.target.value)} onKeyDown=${e=>e.key==='Enter'&&find()}/><button className="wide-btn" onClick=${find}>find auction</button>`
    :html`<p className="hint"><b>${info.name}</b> · code <b className="code">${info.code}</b> · <a className="link" onClick=${()=>setInfo(null)}>change</a></p>
      <p className="hint">${mineId?'you already have a seat here':isP?'pick your picker seat (1-10)':'pick your team'}</p>
      <div className="teampick">${items.filter(t=>!mineId||t.id===mineId).map(t=>{ const taken=!mineId&&takenL.includes(t.id); return html`<button key=${t.id} disabled=${taken} className=${'tp'+(fid===t.id?' on':'')+(taken?' taken':'')} onClick=${()=>setFid(t.id)}>${isP?html`<span className="big">🎴</span>`:html`<${Crest} f=${t} size=${46}/>`}<span>${t.name}${taken?' (taken)':''}</span></button>`; })}</div>
      <button className="wide-btn" disabled=${!fid} onClick=${joinNow}>${fid?'join as '+(isP?'picker '+fid:F[fid].name):isP?'pick a seat':'pick a team'}</button>`}${foot}</div>`;
}

function Game({me,leave,out}){
  const tabs=api.tabs(), [tab,setTab]=useState(tabs[0]), [,bump]=useState(0);
  useEffect(()=>{ api.onKick=()=>{ toast('the admin reset this auction. you were logged out of it, join again'); leave(); }; api.start(); return ()=>{ api.onKick=null; api.stop(); }; },[]);
  useEffect(()=>api.subscribe(()=>bump(n=>n+1)),[]);
  useEffect(()=>{ api.tab(tab); },[tab]);   // vanilla tabs draw into #v after react has mounted it
  const View=REACT_VIEWS?VIEWS[tab]:null;
  const f=me.fid&&F[me.fid];
  return html`<div className="shell"><aside className="side glass">
      <div className="who">${f?html`<${Crest} f=${f} size=${56}/>`:html`<span className="big">${ICON[me.role]}</span>`}<div><b>${me.name}</b><small>${RL[me.role]}</small></div></div>
      <small>${me.gameName}</small><small>code <b className="code">${me.game}</b></small>
      <nav>${tabs.map(t=>html`<a key=${t} className=${t===tab?'on':''} onClick=${()=>setTab(t)}>${t}</a>`)}</nav>
      <a onClick=${leave}>switch auction</a><a onClick=${out}>logout</a></aside>
    <main key=${tab} id="v" className="main">${View?html`<${View} ctx=${api.ctx}/>`:null}</main></div>`;
}

function App(){
  const [stage,setStage]=useState('boot'), [role,setRole]=useState(null), [err,setErr]=useState(''), [me,setMe]=useState(null);
  useEffect(()=>{ api.init().then(async()=>{ const m=api.me(); setMe(m&&{...m}); if(m&&m.role&&m.game){ try{ await api.enter(m.game); return setStage('game'); }catch(e){} } setStage(m&&m.role?'lobby':'landing'); }).catch(e=>{setErr(e.message);setStage('error')}); },[]);
  const logout=()=>{ go(async()=>{ await api.logout(); setMe(null); setRole(null); setStage('landing'); }); };
  const chosen=r=>{ api.setRole(r); setRole(r); setMe({...api.me()}); setStage('lobby'); };
  const body=stage==='boot'?html`<div className="card narrow glass"><h2>loading…</h2></div>`
   :stage==='error'?html`<div className="card narrow glass"><h2>Firestore not connected</h2><p>check js/firebase-config.js and publish firestore.rules.</p><small>${err}</small></div>`
   :stage==='landing'?html`<${Landing} me=${me} out=${logout} pick=${r=>{ if(api.me()) chosen(r); else {setRole(r);setStage('auth');} }}/>`
   :stage==='auth'?html`<${Auth} role=${role} back=${()=>setStage('landing')} done=${()=>chosen(role)}/>`
   :stage==='lobby'?html`<${Lobby} me=${me} back=${()=>setStage('landing')} enter=${()=>{setMe({...api.me()});setStage('game')}} out=${logout}/>`
   :html`<${Game} me=${me} leave=${()=>{api.leave();setStage('lobby')}} out=${logout}/>`;
  return html`<${React.Fragment}><${Liquid}/>${body}<//>`;
}
createRoot(document.getElementById('root')).render(html`<${App}/>`);
