// React front end (no build step: react + htm from a cdn). auction logic lives in app.js and is used through `api`.
import React,{useState,useEffect} from 'https://esm.sh/react@18.3.1';
import {createRoot} from 'https://esm.sh/react-dom@18.3.1/client?deps=react@18.3.1';
import htm from 'https://esm.sh/htm@3.1.1';
import {api,RL,toast,go} from './app.js';
import {TEAMS} from './auth.js';
import {FRANCHISES} from './database-setup.js';
import {crest} from './art.js';
const html=htm.bind(React.createElement);
const ICON={admin:'🎙️',participant:'🏏',picker:'🎴'};
const DESC={admin:'create an auction, share its code, run the bidding and control everything',participant:'pick your team, join an auction with its code and bid',picker:'join an auction with its code and draw the players one by one'};
const F=Object.fromEntries(FRANCHISES.map(f=>[f.id,f]));
const Crest=({f,size=48})=>html`<img className="crest" width=${size} height=${size} src=${'logos/'+f.id+'.png'} alt=${f.short} onError=${e=>{e.target.onerror=null;e.target.src=crest(f)}}/>`;

// liquid background: gooey blobs + glass everywhere else
const Liquid=()=>html`<div className="liquid" aria-hidden="true"><div className="goo">${[1,2,3,4,5].map(i=>html`<i key=${i} className=${'blob b'+i}/>`)}</div></div>`;

const Landing=({pick})=>html`<div className="landing">
  <h1 className="title">🏏 IPL Mega Auction <span>2027</span></h1><p className="sub">choose how you want to enter</p>
  <div className="roles">${Object.keys(RL).map(r=>html`<button key=${r} className="role glass" onClick=${()=>pick(r)}><span className="big">${ICON[r]}</span><h2>${RL[r]}</h2><p>${DESC[r]}</p></button>`)}</div>
  <div className="crests">${FRANCHISES.filter(f=>f.status==='current').map(f=>html`<${Crest} key=${f.id} f=${f} size=${58}/>`)}</div></div>`;

function Auth({role,back,done}){
  const [who,setWho]=useState(role==='participant'?'':''), [pw,setPw]=useState(''), [busy,setBusy]=useState(false);
  const submit=()=>{ if(busy) return; setBusy(true); go(async()=>{ await api.login(role,who,pw); done(); }).finally(()=>setBusy(false)); };
  return html`<div className="card narrow glass"><a className="link" onClick=${back}>← back</a><h2>${ICON[role]} ${RL[role]}</h2>
    ${role==='participant'
      ? html`<p className="hint">select your team</p><div className="teampick">${TEAMS.map(t=>html`<button key=${t.fid} className=${'tp'+(who===t.fid?' on':'')} onClick=${()=>setWho(t.fid)}><${Crest} f=${F[t.fid]} size=${46}/><span>${t.name}</span></button>`)}</div>`
      : html`<input placeholder="username" autoComplete="username" value=${who} onChange=${e=>setWho(e.target.value)}/>`}
    <input type="password" placeholder="password" autoComplete="current-password" value=${pw} onChange=${e=>setPw(e.target.value)} onKeyDown=${e=>e.key==='Enter'&&submit()}/>
    <button className="wide-btn" disabled=${busy} onClick=${submit}>${busy?'checking…':'login'}</button></div>`;
}

function Lobby({me,enter,out}){
  const [games,setGames]=useState(null), [name,setName]=useState(''), [code,setCode]=useState(''), [jc,setJc]=useState(localStorage.lastCode||'');
  useEffect(()=>{ if(me.role==='admin') api.games().then(setGames).catch(e=>{toast(e.message);setGames([])}); },[]);
  const crestOf=me.fid&&F[me.fid];
  return html`<div className="card narrow wide glass"><div className="who">${crestOf?html`<${Crest} f=${crestOf} size=${64}/>`:html`<span className="big">${ICON[me.role]}</span>`}<div><h2>${me.name}</h2><small>${RL[me.role]}</small></div></div>
    ${me.role==='admin'?html`<h3>new auction</h3><input placeholder="auction name" value=${name} onChange=${e=>setName(e.target.value)}/><input placeholder="code (optional, 4-10 letters or digits)" maxLength=${10} value=${code} onChange=${e=>setCode(e.target.value)}/>
      <button className="wide-btn" onClick=${()=>go(async()=>{await api.createGame(name,code);enter()})}>create auction</button>
      <h3>my auctions</h3>${games===null?html`<p>loading…</p>`:games.length?games.map(g=>html`<div key=${g.code} className="row glass2"><span><b>${g.name}</b> · code <b className="code">${g.code}</b></span><button className="sm" onClick=${()=>go(async()=>{await api.enter(g.code);enter()})}>open</button></div>`):html`<p>none yet</p>`}`
    :html`<h3>join an auction</h3><input placeholder="auction code" maxLength=${10} value=${jc} onChange=${e=>setJc(e.target.value)} onKeyDown=${e=>e.key==='Enter'&&go(async()=>{await api.join(jc);enter()})}/>
      <button className="wide-btn" onClick=${()=>go(async()=>{await api.join(jc);enter()})}>${me.role==='picker'?'join as picker':'join as '+me.name}</button>`}
    <p><a className="link" onClick=${out}>logout</a></p></div>`;
}

function Game({me,leave,out}){
  const tabs=api.tabs(), [tab,setTab]=useState(tabs[0]);
  useEffect(()=>{ api.start(); return ()=>api.stop(); },[]);
  const f=me.fid&&F[me.fid];
  return html`<div className="shell"><aside className="side glass">
      <div className="who">${f?html`<${Crest} f=${f} size=${56}/>`:html`<span className="big">${ICON[me.role]}</span>`}<div><b>${me.name}</b><small>${RL[me.role]}</small></div></div>
      <small>${me.gameName}</small><small>code <b className="code">${me.game}</b></small>
      <nav>${tabs.map(t=>html`<a key=${t} className=${t===tab?'on':''} onClick=${()=>{setTab(t);api.tab(t)}}>${t}</a>`)}</nav>
      <a onClick=${leave}>switch auction</a><a onClick=${out}>logout</a></aside>
    <main id="v" className="main"></main></div>`;
}

function App(){
  const [stage,setStage]=useState('boot'), [role,setRole]=useState(null), [err,setErr]=useState(''), [me,setMe]=useState(null);
  useEffect(()=>{ api.init().then(async()=>{ const m=api.me(); setMe(m); if(m&&m.game){ try{ await api.enter(m.game); return setStage('game'); }catch(e){} } setStage(m?'lobby':'landing'); }).catch(e=>{setErr(e.message);setStage('error')}); },[]);
  const logout=()=>{ api.logout(); setMe(null); setStage('landing'); };
  const body=stage==='boot'?html`<div className="card narrow glass"><h2>loading…</h2></div>`
   :stage==='error'?html`<div className="card narrow glass"><h2>Firestore not connected</h2><p>check js/firebase-config.js and publish firestore.rules.</p><small>${err}</small></div>`
   :stage==='landing'?html`<${Landing} pick=${r=>{setRole(r);setStage('auth')}}/>`
   :stage==='auth'?html`<${Auth} role=${role} back=${()=>setStage('landing')} done=${()=>{setMe(api.me());setStage('lobby')}}/>`
   :stage==='lobby'?html`<${Lobby} me=${me} enter=${()=>{setMe({...api.me()});setStage('game')}} out=${logout}/>`
   :html`<${Game} me=${me} leave=${()=>{api.leave();setStage('lobby')}} out=${logout}/>`;
  return html`<${React.Fragment}><${Liquid}/>${body}<//>`;
}
createRoot(document.getElementById('root')).render(html`<${App}/>`);
