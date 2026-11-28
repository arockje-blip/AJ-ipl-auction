import {ref,getDoc,setDoc,getDocs,deleteDoc,col,setGame} from './firebase-service.js';
import {DEFAULTS} from './auctionEngine.js';
import {createUser} from './auth.js';
const F=(id,name,short,c1,c2,seasons,status)=>({id,name,short,colors:[c1,c2],seasons,status});
export const FRANCHISES=[
F('csk','Chennai Super Kings','CSK','#fdb913','#0b3d91','2008-present','current'),
F('mi','Mumbai Indians','MI','#004ba0','#d1ab3e','2008-present','current'),
F('rcb','Royal Challengers Bengaluru','RCB','#d4122e','#111','2008-present','current'),
F('kkr','Kolkata Knight Riders','KKR','#3a225d','#b3a123','2008-present','current'),
F('rr','Rajasthan Royals','RR','#ea1a85','#254aa5','2008-present','current'),
F('dc','Delhi Capitals','DC','#17449b','#ef1b23','2008-present','current'),
F('pbks','Punjab Kings','PBKS','#dd1f2d','#a7a9ac','2008-present','current'),
F('srh','Sunrisers Hyderabad','SRH','#ff822a','#111','2013-present','current'),
F('gt','Gujarat Titans','GT','#1b2133','#b59b5b','2022-present','current'),
F('lsg','Lucknow Super Giants','LSG','#00a3e0','#ffcc00','2022-present','current')];
export const ACTIVE_IDS=FRANCHISES.map(f=>f.id);   // exactly the 10 franchises playing IPL 2027
// Idempotent: never overwrites existing docs.
export async function seed(adminUser,adminPass){
  const log=[];
  for(const f of FRANCHISES){ const r=ref('franchises',f.id); if(!(await getDoc(r)).exists()){await setDoc(r,f);log.push('franchise '+f.id);} }
  const sr=ref('auctionSettings','main'); if(!(await getDoc(sr)).exists()){await setDoc(sr,DEFAULTS);log.push('settings');}
  const ar=ref('auctions','current'); if(!(await getDoc(ar)).exists()){await setDoc(ar,{status:'idle'});log.push('auction state');}
  if(adminUser){ await createUser(adminUser,adminPass,'admin',{name:adminUser}); log.push('admin user'); }
  return log;
}
export const needsSetup = async()=> (await getDocs(col('users'))).empty;
// Removes any franchise that is not one of the 10 IPL 2027 teams (older databases were seeded with 15). Never removes a franchise that has a team.
export async function pruneFranchises(){
  const teams=new Set((await getDocs(col('teams'))).docs.map(d=>d.id)), gone=[];
  for(const d of (await getDocs(col('franchises'))).docs) if(!ACTIVE_IDS.includes(d.id)&&!teams.has(d.id)){ await deleteDoc(d.ref); gone.push(d.id); }
  return gone;
}

export async function ensureFranchises(){ for(const f of FRANCHISES){ const r=ref('franchises',f.id); if(!(await getDoc(r)).exists()) await setDoc(r,f); } }
// creates a new auction (game) with its own settings and state
export async function initGame(code,name,adminId,adminName){
  setGame(code);
  await setDoc(ref('auctionSettings','main'),{...DEFAULTS,name});
  await setDoc(ref('auctions','current'),{status:'idle'});
  await setDoc(ref('games',code),{code,name,adminId,adminName,picker:null,pickerName:null,createdAt:Date.now()});
}
