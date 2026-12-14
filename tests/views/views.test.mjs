// renders the pure react view components to html with fixture data (node, no browser). this checks the templates build and show the right numbers; it does not run firestore or the data loading.
import test from 'node:test'; import assert from 'node:assert/strict';
import React from 'react'; import {renderToStaticMarkup as R} from 'react-dom/server';
import htm from 'htm';
const V=await import('../../js/views.js'); const html=htm.bind(React.createElement);
const cfg={maxSquad:25,minSquad:18,maxOverseas:9,purse:12000,rtmEnabled:true,retSlabs:[1800,1400],incs:'100:5,200:10',quick:'300,500',name:'x',rules:'custom',timer:30,minBase:30,maxRetention:2,rtmCount:1};
const T=[{franchiseId:'csk',name:'amy',purse:9000,initialPurse:12000,spent:3000,retentionSpend:0,squad:['a','b'],overseas:1}];
const ps=[{name:'Alpha One',role:'Batter',overseas:false,price:2000,soldTo:'csk',status:'sold'},{name:'Beta',role:'Spinner',overseas:true,price:1000,soldTo:'csk',status:'retained'}];
const h=[{player:'Alpha One',team:'csk',price:2000,how:'',at:2},{player:'Gamma "G"',price:0,at:1}];
test('squads',()=>{ const o=R(html`<${V.Squads} T=${T} ps=${ps} cfg=${cfg} me=${{teamId:'csk'}}/>`); assert.match(o,/CSK — amy \(you\)/); assert.match(o,/<b>remaining 90 Cr<\/b>/); assert.match(o,/Alpha One/); assert.match(o,/logos\/csk\.png/); assert.match(o,/photos\/alpha-one\.jpg/); assert.match(o,/retained/); });
test('squads, no teams',()=>assert.match(R(html`<${V.Squads} T=${[]} ps=${[]} cfg=${cfg} me=${{}}/>`),/no teams yet/));
test('results + csv',()=>{ const o=R(html`<${V.Results} h=${h}/>`); assert.match(o,/sold 1 · unsold 1/); assert.match(o,/UNSOLD/); assert.equal(V.csv(h).split('\n')[2],'"Gamma ""G""",UNSOLD,0,'); });
test('stats',()=>{ const o=R(html`<${V.Stats} h=${h} T=${T}/>`); assert.match(o,/sold 1 · unsold 1/); assert.match(o,/width:50%/); });
test('sets',()=>assert.match(R(html`<${V.Sets} q=${[{name:'Marquee'},{name:'Capped Batters'}]} move=${()=>{}}/>`),/Marquee.*Capped Batters/));
test('participants',()=>{ const o=R(html`<${V.Participants} me=${{gameName:'G',game:'AB12CD'}} T=${T} fr=${[{id:'csk',name:'Chennai Super Kings'}]} pk=${[{slot:'1',name:'ravi'}]} remove=${()=>{}}/>`); assert.match(o,/AB12CD/); assert.match(o,/Chennai Super Kings/); assert.match(o,/1 ravi/); assert.match(o,/teams joined \(1\/10\)/); });
test('settings form round trip',()=>{ const f=V.toForm(cfg); const n=V.parseForm(f); assert.equal(n.purse,12000); assert.deepEqual(n.retSlabs,[1800,1400]); assert.equal(n.rtmEnabled,true); assert.match(R(html`<${V.Settings} form=${f} set=${()=>{}} save=${()=>{}}/>`),/save settings/); });
test('settings validation',()=>{ const f=V.toForm(cfg);
  assert.throws(()=>V.parseForm({...f,minSquad:'30'}),/Min squad exceeds/); assert.throws(()=>V.parseForm({...f,maxSquad:'26',minSquad:'18'}),/above 25/);
  assert.throws(()=>V.parseForm({...f,incs:'x'}),/increments/); assert.throws(()=>V.parseForm({...f,maxRetention:'3'}),/slab cost/); });
test('reset',()=>{ const o=R(html`<${V.Reset} cf="" setCf=${()=>{}} go=${()=>{}} busy=${false}/>`); assert.match(o,/type RESET to confirm/); assert.match(o,/logged out/); });
test('every ported tab has a view',()=>assert.deepEqual(Object.keys(V.VIEWS).sort(),['auction','bid','draw','participants','players','reset','results','retention','sets','settings','squads','stats']));

const P={name:'Virat K',role:'Batter',nationality:'India',capped:true,base:200,prevTeam:'rcb'};
const AL={status:'live',player:P,bid:500,bidTeam:'csk',bidder:'amy',log:['a','b'],endsAt:Date.now()+20000};
test('bid: quick buttons only above the next bid, disabled for the high bidder',()=>{
  const c={...cfg,quick:'300,500,800,1000',incs:'100:5,200:10,500:20,99999:25',allowBids:true};
  const mi={...T[0],franchiseId:'mi',name:'bo',squad:[],overseas:0};
  const o=R(html`<${V.Bid} t=${mi} A=${AL} T=${[T[0],mi]} cfg=${c} place=${()=>{}} decide=${()=>{}}/>`);
  assert.match(o,/bid 5\.25 Cr/); assert.doesNotMatch(o,/disabled=""[^>]*>bid/); assert.match(o,/>8 Cr</); assert.match(o,/>10 Cr</); assert.doesNotMatch(o,/>3 Cr</); assert.match(o,/Virat K/);
  const hi=R(html`<${V.Bid} t=${T[0]} A=${AL} T=${T} cfg=${c} place=${()=>{}} decide=${()=>{}}/>`); assert.match(hi,/disabled=""[^>]*>bid/); });
test('bid: rtm box only for the rtm team',()=>{ const A={...AL,status:'rtm',rtmTeam:'csk'}; const o=R(html`<${V.Bid} t=${T[0]} A=${A} T=${T} cfg=${cfg} place=${()=>{}} decide=${()=>{}}/>`); assert.match(o,/accept rtm/); assert.match(o,/decline rtm/); });
test('panel: waiting / live / paused',()=>{ assert.match(R(html`<${V.Panel} A=${{status:'idle'}}/>`),/waiting for the player picker/); assert.match(R(html`<${V.Panel} A=${AL}/>`),/5 Cr/); assert.match(R(html`<${V.Panel} A=${{...AL,status:'paused'}}/>`),/auction paused/); });
test('auction: buttons follow state',()=>{ const mk=A=>R(html`<${V.Auction} A=${A} T=${T} cfg=${{...cfg,allowManual:true}} act=${()=>{}} decide=${()=>{}} manual="" setManual=${()=>{}} hint=${null} pick=${()=>{}}/>`);
  const live=mk(AL); assert.match(live,/>SOLD</); assert.doesNotMatch(live,/disabled=""[^>]*>SOLD/); assert.match(live,/>pause</);
  const idle=mk({status:'idle'}); assert.match(idle,/disabled=""[^>]*>SOLD/); assert.match(idle,/manual pick/); assert.match(idle,/end auction/);
  assert.match(mk({status:'idle',closed:true}),/reopen auction/); });
test('draw + progress',()=>{ const sets=[{name:'Marquee',order:1},{name:'Capped Batters',order:2}]; const pl=[{setId:'Marquee',status:'sold'},{setId:'Capped Batters',status:'available'},{setId:'Capped Batters',status:'available'},{setId:'Marquee',status:'unsold'}];
  const g=V.progress(sets,pl); assert.equal(g.cur.name,'Capped Batters'); assert.equal(g.cur.left,2); assert.equal(g.unL,1);
  const o=R(html`<${V.Draw} A=${{status:'idle'}} prog=${g.prog} cur=${g.cur} unL=${g.unL} draw=${()=>{}}/>`); assert.match(o,/now drawing: <b>Capped Batters<\/b> \(2 left\)/); assert.match(o,/current/); assert.match(o,/done/);
  assert.match(R(html`<${V.Draw} A=${{status:'live',player:P}} prog=${g.prog} cur=${g.cur} unL=${0} draw=${()=>{}}/>`),/disabled=""[^>]*>draw next player/); });

test('retention: filter by search, slab text, undo list',()=>{
  const av=[{id:'a1',name:'Alpha One',role:'Batter',overseas:false,base:200},{id:'b1',name:'Beta Two',role:'Spinner',overseas:true,base:100}], ret=[{id:'r1',name:'Rho',soldTo:'csk',price:1800}];
  const mk=q=>R(html`<${V.Retention} T=${T} cfg=${cfg} av=${av} ret=${ret} tid="csk" setTid=${()=>{}} q=${q} setQ=${()=>{}} pid="" setPid=${()=>{}} retain=${()=>{}} undo=${()=>{}}/>`);
  const all=mk(''); assert.match(all,/Alpha One/); assert.match(all,/Beta Two/); assert.match(all,/#1 18 Cr · #2 14 Cr/); assert.match(all,/Rho — 18 Cr/); assert.match(all,/CSK — amy \(0\/2, next 18 Cr\)/);
  const f=mk('beta'); assert.doesNotMatch(f,/Alpha One — Batter/); assert.match(f,/Beta Two — Spinner · OS/);
  assert.match(R(html`<${V.Retention} T=${T} cfg=${cfg} av=${[]} ret=${[]} tid="csk" setTid=${()=>{}} q="" setQ=${()=>{}} pid="" setPid=${()=>{}} retain=${()=>{}} undo=${()=>{}}/>`),/no available players/); });

const IDX=new Map([['alpha-one',{id:'alpha-one',name:'Alpha One',index:1,role:'Batter',overseas:false,status:'sold'}]]);
const pf=(f,editing=null)=>R(html`<${V.PlayerForm} f=${{...V.EMPTY_FORM,...f}} set=${()=>{}} sets=${['Marquee','Capped Batters']} fr=${[{id:'csk',name:'Chennai Super Kings'}]} idx=${IDX} editing=${editing} save=${()=>{}} cancel=${()=>{}}/>`);
test('player form: duplicate name hint ignores case, edit mode allows own name',()=>{ assert.match(pf({name:'alpha ONE'}),/Already in the database: Alpha One \(#1, Batter, Indian, sold\)/); assert.match(pf({name:'Fresh Face'}),/is not in the database yet/);
  assert.doesNotMatch(pf({name:'alpha one'},'alpha-one'),/Already in the database/); assert.match(pf({name:''}),/add player/); assert.match(pf({name:'x'},'x'),/save changes/); });
test('player form: overseas locks capped, set hints',()=>{ const o=pf({overseas:'true',capped:'uncapped',role:'Spinner'}); assert.match(o,/always come under Capped/); assert.match(o,/Blank = automatic: &quot;Capped Spinners&quot;/);
  assert.match(pf({set:'marquee'}),/Will use the existing set &quot;Marquee&quot;/); assert.match(pf({set:'Brand New'}),/is a new set and will be created/); assert.match(pf({set:'Marquee'}),/Existing set/); });
test('players table + page: rows, pool warning, load more',()=>{ const list=[{id:'a',index:1,name:'Alpha One',role:'Batter',overseas:false,capped:true,base:200,setId:'Marquee',setIndex:1,prevTeam:'csk',status:'sold',soldTo:'mi'}];
  const tb=R(html`<${V.PlayersTable} list=${list} photo=${()=>{}} edit=${()=>{}} del=${()=>{}}/>`); assert.match(tb,/Alpha One/); assert.match(tb,/sold → mi/); assert.match(tb,/Marquee #1/); assert.match(tb,/logos\/csk\.png/);
  const pg=(pool,more)=>R(html`<${V.Players} pool=${pool} form=${null} list=${list} more=${more} query="" setQuery=${()=>{}} doSearch=${()=>{}} clear=${()=>{}} msg="done" loadMore=${()=>{}} tools=${null} table=${null}/>`);
  assert.match(pg({tot:3,os:1,cp:2,un:1,ok:false},true),/⚠️ whole pool: 3 players/); assert.match(pg({tot:3,os:1,cp:2,un:1,ok:false},true),/load more/); assert.doesNotMatch(pg({tot:500,os:200,cp:300,un:200,ok:true},false),/load more/); assert.match(pg({tot:500,os:200,cp:300,un:200,ok:true},false),/✅ whole pool/); });
