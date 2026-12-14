import test from 'node:test'; import assert from 'node:assert/strict';
import {createService} from './fake-firestore.mjs';
import {makePlayers,csvRows,canonRole,autoSet,WHOLE_POOL} from '../js/players-data.js';
async function world(){
  const S=createService(); S.setGame('T1');
  const runBatch=async ops=>{ const b=S.writeBatch(S.db); ops.forEach(f=>f(b)); await b.commit(); };
  await S.setDoc(S.ref('franchises','csk'),{id:'csk',short:'CSK',name:'Chennai Super Kings'});
  return {S,P:makePlayers({S,runBatch})};
}
const names=async S=>(await S.getDocs(S.col('players'))).docs.map(d=>d.data());
test('helpers',()=>{ assert.equal(canonRole('wk'),'Wicketkeeper'); assert.equal(canonRole('Bowler'),'Fast Bowler'); assert.equal(autoSet('Spinner',false),'Uncapped Spinners'); assert.equal(csvRows('Name,Role\nA B,wk\n\nC,bat').length,2);
  assert.deepEqual(WHOLE_POOL([{overseas:true,capped:true},{overseas:false,capped:false}]),{tot:2,os:1,cp:1,un:1,ok:false}); });
test('import: new players, duplicates by name ignoring case, overseas are always capped, sets created and indexed',async()=>{
  const {S,P}=await world();
  const r=await P.importRows(csvRows('name,role,overseas,capped,base,set,prevteam\nAlpha One,Batter,no,yes,200,Marquee,csk\nBeta,Spinner,yes,no,100,,\nGamma,wk,no,no,30,,'));
  assert.equal(r.n,3); assert.equal(r.dups.length,0); const pl=await names(S), by=Object.fromEntries(pl.map(p=>[p.id,p]));
  assert.equal(by.beta.capped,true); assert.equal(by.beta.setId,'Capped Spinners'); assert.equal(by.gamma.setId,'Uncapped Wicketkeepers'); assert.equal(by['alpha-one'].prevTeam,'csk');
  assert.deepEqual([...pl].sort((a,b)=>a.index-b.index).map(p=>p.id),['alpha-one','beta','gamma']);   // Marquee(1), Capped Spinners(5), Uncapped Wicketkeepers(9)
  assert.equal((await S.getDoc(S.ref('auctionSets','Marquee'))).exists(),true);
  const again=await P.importRows(csvRows('name,role\nalpha one,Batter\nNew Guy,Batter')); assert.equal(again.n,1); assert.deepEqual(again.dups,['alpha one (= Alpha One)']);
});
test('sync keeps status and owner, refreshes set and base only for unsold players',async()=>{
  const {S,P}=await world(); await P.importRows(csvRows('name,role,base,set\nA,Batter,100,Marquee\nB,Batter,100,Marquee'));
  await S.updateDoc(S.ref('players','b'),{status:'sold',soldTo:'csk',price:500});
  const r=await P.importRows(csvRows('name,role,base,set\nA,Batter,250,Capped Batters\nB,Batter,250,Capped Batters'),true); assert.equal(r.u,2);
  const a=(await S.getDoc(S.ref('players','a'))).data(), b=(await S.getDoc(S.ref('players','b'))).data();
  assert.equal(a.base,250); assert.equal(a.setId,'Capped Batters'); assert.equal(b.base,100); assert.equal(b.status,'sold'); assert.equal(b.soldTo,'csk'); assert.equal(b.setId,'Capped Batters');
});
test('save: add, duplicate refused, edit keeps id, rename refused, on-the-block refused, overseas forced capped',async()=>{
  const {S,P}=await world(); const f={name:'Zed Zee',role:'Spinner',overseas:true,capped:false,nationality:'',base:150,set:'',prev:''};
  assert.equal(await P.save(f),'Player added'); const p=(await S.getDoc(S.ref('players','zed-zee'))).data(); assert.equal(p.capped,true); assert.equal(p.nationality,'Overseas'); assert.equal(p.setId,'Capped Spinners'); assert.equal(p.index,1);
  await assert.rejects(P.save({...f,name:'zed zee'}),/Already in the database/); await assert.rejects(P.save({...f,base:0}),/Base price/); await assert.rejects(P.save({...f,name:''}),/Name required/);
  assert.equal(await P.save({...f,name:'Zed ZEE',base:175},'zed-zee'),'Saved'); assert.equal((await S.getDoc(S.ref('players','zed-zee'))).data().base,175);
  await assert.rejects(P.save({...f,name:'Other'},'zed-zee'),/Renaming/); await assert.rejects(P.save(f,'zed-zee','zed-zee'),/on the block/);
});
test('remove: only available/unsold players, pool is reindexed',async()=>{
  const {S,P}=await world(); await P.importRows(csvRows('name,role,set\nA,Batter,Marquee\nB,Batter,Marquee\nC,Batter,Marquee'));
  await S.updateDoc(S.ref('players','b'),{status:'sold'}); await assert.rejects(P.remove('b'),/Cannot delete a sold/);
  assert.equal(await P.remove('a'),'A'); assert.deepEqual((await names(S)).sort((x,y)=>x.index-y.index).map(p=>[p.id,p.index]),[['b',1],['c',2]]);
});
test('loadPool: reads the two csv files, removes retired unsold players, keeps sold ones',async()=>{
  const {S,P}=await world(); const files={'players-capped.csv':'name,role,capped,base,set\nA,Batter,yes,200,Marquee\nB,Batter,yes,200,Marquee','players-uncapped.csv':'name,role,capped,base\nC,Spinner,no,30','removed-players.csv':'name\nB\nA\nGhost'};
  await P.importRows(csvRows('name,role,set\nB,Batter,Marquee\nA,Batter,Marquee')); await S.updateDoc(S.ref('players','a'),{status:'sold'});
  const msg=await P.loadPool(async f=>({ok:f in files,text:async()=>files[f]})); assert.match(msg,/1 retired\/inactive player\(s\) removed/); assert.match(msg,/Could not remove 1 because they are sold/);
  assert.deepEqual((await names(S)).map(p=>p.id).sort(),['a','c']);
  await assert.rejects(P.loadPool(async f=>({ok:false})),/not found next to index.html/);
});
