// in-memory stand-in for the parts of firebase-service.js the auction logic uses.
// it is stricter than needed on purpose: rejects undefined values, rejects reads after writes in a transaction,
// and re-runs a transaction when a document it read changed (like the real sdk).
export function createService(){
  let store=new Map(); const ver=new Map(); let GAME=null;
  const GLOBAL=new Set(['users','franchises','games','_health']), clone=x=>structuredClone(x), mk=path=>({path,id:path.split('/').at(-1)});
  const check=(v,p='')=>{ if(v===undefined) throw new Error('Unsupported field value: undefined at '+p); if(Array.isArray(v)) v.forEach((x,i)=>check(x,p+'['+i+']')); else if(v&&typeof v==='object') for(const k in v) check(v[k],p+'.'+k); };
  const need=n=>{ if(!GLOBAL.has(n)&&!GAME) throw new Error('no auction selected'); };
  const ref=(n,id)=>{ need(n); return mk(GLOBAL.has(n)?`${n}/${id}`:`games/${GAME}/${n}/${id}`); };
  const col=n=>{ need(n); return {col:true,path:GLOBAL.has(n)?n:`games/${GAME}/${n}`,wheres:[]}; };
  const snap=r=>({id:r.id,ref:r,exists:()=>store.has(r.path),data:()=>store.has(r.path)?clone(store.get(r.path)):undefined});
  function applyOps(ops){ const next=new Map(store), bumped=[];
    for(const o of ops){
      if(o.t==='set'){ check(o.d); next.set(o.p,o.merge?{...(next.get(o.p)||{}),...clone(o.d)}:clone(o.d)); }
      else if(o.t==='update'){ if(!next.has(o.p)) throw new Error('No document to update: '+o.p); check(o.d); next.set(o.p,{...next.get(o.p),...clone(o.d)}); }
      else next.delete(o.p);
      bumped.push(o.p); }
    store=next; for(const p of bumped) ver.set(p,(ver.get(p)||0)+1); }
  async function runTransaction(_db,fn){
    for(let i=0;i<6;i++){ const reads=new Map(), ops=[]; let wrote=false;
      const tx={ get:async r=>{ if(wrote) throw new Error('Firestore transactions require all reads to be executed before all writes'); reads.set(r.path,ver.get(r.path)||0); return snap(r); },
        set:(r,d,o)=>{wrote=true;ops.push({t:'set',p:r.path,d,merge:o&&o.merge})}, update:(r,d)=>{wrote=true;ops.push({t:'update',p:r.path,d})}, delete:r=>{wrote=true;ops.push({t:'delete',p:r.path})} };
      const out=await fn(tx); let stale=false; for(const [p,v] of reads) if((ver.get(p)||0)!==v) stale=true;
      if(stale) continue; applyOps(ops); return out; }
    throw new Error('transaction retries exhausted'); }
  const where=(f,op,v)=>({w:[f,op,v]}), query=(c,...cs)=>({...c,wheres:[...c.wheres,...cs.filter(x=>x&&x.w).map(x=>x.w)]});
  const match=(d,[f,op,v])=>op==='=='?d[f]===v:op==='in'?v.includes(d[f]):false;
  async function getDocs(q){ const pre=q.path+'/', docs=[...store].filter(([p])=>p.startsWith(pre)&&!p.slice(pre.length).includes('/')&&q.wheres.every(w=>match(store.get(p),w)))
      .map(([p])=>({id:p.split('/').at(-1),ref:mk(p),data:()=>clone(store.get(p))})); return {docs,empty:!docs.length,size:docs.length}; }
  const setDoc=async(r,d,o)=>applyOps([{t:'set',p:r.path,d,merge:o&&o.merge}]), updateDoc=async(r,d)=>applyOps([{t:'update',p:r.path,d}]), deleteDoc=async r=>applyOps([{t:'delete',p:r.path}]);
  const writeBatch=()=>{ const ops=[]; return {set:(r,d,o)=>ops.push({t:'set',p:r.path,d,merge:o&&o.merge}),update:(r,d)=>ops.push({t:'update',p:r.path,d}),delete:r=>ops.push({t:'delete',p:r.path}),commit:async()=>applyOps(ops)}; };
  return {db:{},ref,col,getDoc:async r=>snap(r),getDocs,setDoc,updateDoc,deleteDoc,runTransaction,writeBatch,query,where,orderBy:()=>({}),limit:()=>({}),
    setGame:c=>{GAME=c||null}, _dump:()=>new Map(store)};
}
