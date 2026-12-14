// player pool logic (csv import, index, add/edit/delete). moved out of app.js so node tests can run it against the stand-in firestore.
// no cdn imports: app.js passes the real firebase-service module as S.
import * as E from './auctionEngine.js';
import {slug} from './auction-ops.js';
export {slug};
export const SET_ORDER={'Marquee':1,'Capped Batters':2,'Capped All-rounders':3,'Capped Wicketkeepers':4,'Capped Fast Bowlers':5,'Capped Spinners':6,'Uncapped Batters':7,'Uncapped All-rounders':8,'Uncapped Wicketkeepers':9,'Uncapped Fast Bowlers':10,'Uncapped Spinners':11};
export const LEGACY_SETS=['Batters','All-rounders','Bowlers','Emerging Players'];
export const ROLES=['Batter','Wicketkeeper','All-rounder','Fast Bowler','Spinner'];
const GRP={Batter:'Batters','All-rounder':'All-rounders',Bowler:'Fast Bowlers','Fast Bowler':'Fast Bowlers',Spinner:'Spinners',Wicketkeeper:'Wicketkeepers'};
export const autoSet=(role,capped)=>`${capped?'Capped':'Uncapped'} ${GRP[role]||'Other Players'}`;
// everything is MATCHED in lowercase; display text keeps the case you typed.
export const lc=s=>String(s??'').trim().toLowerCase();
export const isTrue=v=>['true','yes','y','1','capped','overseas','os'].includes(lc(v));
const ROLE_ALIAS={batter:'Batter',batsman:'Batter',bat:'Batter',wicketkeeper:'Wicketkeeper',wk:'Wicketkeeper',keeper:'Wicketkeeper',allrounder:'All-rounder',ar:'All-rounder',bowler:'Fast Bowler',bowl:'Fast Bowler',fastbowler:'Fast Bowler',fast:'Fast Bowler',pacer:'Fast Bowler',spinner:'Spinner',spin:'Spinner'};
export const canonRole=r=>ROLE_ALIAS[lc(r).replace(/[^a-z]/g,'')]||String(r||'').trim();
export const csvRows=txt=>{const [hd,...ls]=txt.trim().split(/\r?\n/), keys=hd.split(',').map(lc); return ls.filter(l=>l.trim()).map(l=>{const v=l.split(',');return Object.fromEntries(keys.map((k,i)=>[k,(v[i]||'').trim()]))})};
export const importMsg=r=>r.sync?`${r.n} new player(s) added. ${r.u} already in the database were kept (status and owner untouched) and had set, capped status, index and base price refreshed (base only for players not yet sold).`
  :`${r.n} new player(s) imported.`+(r.dups.length?` ${r.dups.length} already in the database, skipped: ${r.dups.slice(0,10).join(', ')}${r.dups.length>10?', …':''}`:' None were duplicates.');
export const WHOLE_POOL=pl=>{ const tot=pl.length, os=pl.filter(p=>p.overseas).length, cp=pl.filter(p=>p.capped).length; return {tot,os,cp,un:tot-cp,ok:tot>=500&&os>=200}; };

export function makePlayers({S,runBatch}){
  let PN=null; const nameIndex=async()=>PN||(PN=new Map((await S.getDocs(S.col('players'))).docs.map(d=>[d.id,d.data()]))), dropCache=()=>{PN=null};
  // set is the primary sort key: index = position in the WHOLE pool (set order, then name); setIndex = position inside its set.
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
  // the 500-player pool from players-capped.csv + players-uncapped.csv, then removes retired players listed in removed-players.csv. get = (url)=>fetch-like
  async function loadPool(get){
    let rows=[]; for(const f of ['players-capped.csv','players-uncapped.csv']){ const r=await get(f); if(!r.ok) throw new Error(f+' not found next to index.html'); rows=rows.concat(csvRows(await r.text())); }
    let msg=importMsg(await importRows(rows,true));
    const rr=await get('removed-players.csv'); if(rr.ok){ const gone=csvRows(await rr.text()).map(o=>slug(o.name)), ix=await nameIndex();
      const del=gone.filter(id=>ix.has(id)&&['available','unsold'].includes(ix.get(id).status)), stuck=gone.filter(id=>ix.has(id)&&!del.includes(id));
      await runBatch(del.map(id=>b=>b.delete(S.ref('players',id)))); if(del.length){ dropCache(); await reindex(); }
      msg+=` ${del.length} retired/inactive player(s) removed (list: removed-players.csv).`+(stuck.length?` Could not remove ${stuck.length} because they are sold/retained/live: ${stuck.map(id=>ix.get(id).name).join(', ')}. Run New Auction reset, then load the pool again.`:''); }
    return msg;
  }
  // f = {name,role,overseas:bool,capped:bool,nationality,base,set,prev}; editing = player id or null; onBlock = id of the player on the block (or null)
  async function save(f,editing=null,onBlock=null){
    const name=String(f.name||'').trim(), base=+f.base, os=!!f.overseas, capped=os||!!f.capped, role=f.role||ROLES[0], id=slug(name);
    if(!name||!id) throw new Error('Name required'); if(!(base>0)) throw new Error('Base price must be a positive number of lakhs');
    const sets=(await S.getDocs(S.col('auctionSets'))).docs.map(d=>d.data().name), typed=String(f.set||'').trim()||autoSet(role,capped), set=sets.find(x=>lc(x)===lc(typed))||typed;
    const clash=await S.getDoc(S.ref('players',id)); if(clash.exists()&&id!==editing) throw new Error('Already in the database: '+clash.data().name+' (#'+clash.data().index+', '+clash.data().status+')');
    const d={name,role,overseas:os,capped,nationality:String(f.nationality||'').trim()||(os?'Overseas':'India'),base,setId:set,prevTeam:f.prev||''}; let msg;
    if(editing){ if(id!==editing) throw new Error('Renaming to a different name is not supported. Delete and add the player instead (spelling/case changes are fine).');
      if(onBlock===editing) throw new Error('Player is on the block right now'); await S.updateDoc(S.ref('players',editing),d); msg='Saved'; }
    else{ await S.setDoc(S.ref('players',id),{id,...d,status:'available'}); msg='Player added'; }
    await S.setDoc(S.ref('auctionSets',set),{name:set,order:SET_ORDER[set]??99},{merge:true}); dropCache(); await reindex(); return msg;
  }
  async function remove(id){
    const p=(await S.getDoc(S.ref('players',id))).data(); if(!p) throw new Error('Player not found');
    if(['sold','retained','live'].includes(p.status)) throw new Error('Cannot delete a '+p.status+' player. Use New Auction reset first.');
    await S.deleteDoc(S.ref('players',p.id)); dropCache(); await reindex(); return p.name;
  }
  return {nameIndex,dropCache,reindex,importRows,loadPool,save,remove};
}
