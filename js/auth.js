// predefined-account login (no sign up). passwords are checked against salted PBKDF2 hashes in accounts.js.
// NOTE: client-side only, so it is not tamper-proof (see README).
import {ACCOUNTS} from './accounts.js';
export const ROLE_LABEL={admin:'admin & auctioneer',picker:'player picker',participant:'team manager'};
export const TEAMS=ACCOUNTS.filter(a=>a.role==='participant').map(a=>({fid:a.fid,name:a.name}));
const hex = b => [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function hash(pw,saltHex){
  const salt = new Uint8Array(saltHex.match(/../g).map(h=>parseInt(h,16)));
  const k = await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:150000,hash:'SHA-256'},k,256));
}
// role=admin|picker: who = username. role=participant: who = team id (chosen from the team list).
export async function login(role,who,password){
  const w=String(who||'').trim().toLowerCase(); if(!w||!password) throw new Error(role==='participant'?'select your team and type the password':'type username and password');
  const a=ACCOUNTS.find(x=>x.role===role&&(role==='participant'?x.fid===w:x.u===w));
  if(!a||(await hash(String(password),a.salt))!==a.hash) throw new Error(role==='participant'?'wrong team or password':'wrong username or password');
  const sess={id:a.u,name:a.name,role:a.role,fid:a.fid||null,game:null,teamId:null}; saveSession(sess); return sess;
}
export const saveSession = s => sessionStorage.setItem('sess',JSON.stringify(s));
export const session = () => JSON.parse(sessionStorage.getItem('sess')||'null');
export const logout = () => sessionStorage.removeItem('sess');
