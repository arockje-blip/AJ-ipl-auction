// Custom client-side auth: salted PBKDF2 hashes in Firestore. NOT tamper-proof (see README).
import {ref,getDoc,getDocs,setDoc,col,query,where,limit} from './firebase-service.js';
import {normDob,ageOf} from './dob.js';
export {normDob,ageOf};
export const ROLE_LABEL={admin:'admin & auctioneer',picker:'player picker',participant:'team manager'};
const hex = b => [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const rnd = () => hex(crypto.getRandomValues(new Uint8Array(16)));
async function hash(pw,saltHex){
  const salt = new Uint8Array(saltHex.match(/../g).map(h=>parseInt(h,16)));
  const k = await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:150000,hash:'SHA-256'},k,256));
}
// legacy helper (admin-created username accounts)
export async function createUser(username,password,role,extra={}){
  const id = username.trim().toLowerCase();
  if((await getDoc(ref('users',id))).exists()) throw new Error('Username already exists');
  const salt = rnd();
  await setDoc(ref('users',id),{username:id,role,salt,hash:await hash(password,salt),...extra});
  return id;
}
export async function signup({name,mail,dob,role,password}){
  name=String(name||'').trim(); mail=String(mail||'').trim().toLowerCase();
  if(name.length<2) throw new Error('enter your name');
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) throw new Error('enter a valid mail');
  const nd=normDob(dob); if(!nd) throw new Error('pick your date of birth');
  if(ageOf(nd)<15) throw new Error('you must be at least 15 years old to sign up');
  if(!ROLE_LABEL[role]) throw new Error('pick a role');
  if(String(password||'').length<6) throw new Error('password needs at least 6 characters');
  if((await getDoc(ref('users',mail))).exists()) throw new Error('this mail is already registered');
  const nameLc=name.toLowerCase();
  if(!(await getDocs(query(col('users'),where('nameLc','==',nameLc),limit(1)))).empty) throw new Error('this name is taken, choose another');
  const salt=rnd(), dsalt=rnd();
  await setDoc(ref('users',mail),{mail,name,nameLc,role,salt,hash:await hash(password,salt),dsalt,dhash:await hash(nd,dsalt)});
}
// idOrName = mail or name. password = password, OR the date of birth (forgot-password route).
export async function login(idOrName,password,expectRole){
  const id=String(idOrName||'').trim().toLowerCase(); if(!id||!password) throw new Error('enter name or mail and password');
  let sid=id, s=await getDoc(ref('users',id)), u=s.exists()?s.data():null;
  if(!u){ const q=await getDocs(query(col('users'),where('nameLc','==',id),limit(1))); if(!q.empty){u=q.docs[0].data(); sid=q.docs[0].id;} }
  if(!u) throw new Error('invalid credentials');
  let ok=!!u.hash&&(await hash(password,u.salt))===u.hash;
  if(!ok&&u.dhash){ const nd=normDob(password); if(nd) ok=(await hash(nd,u.dsalt))===u.dhash; }
  if(!ok) throw new Error('invalid credentials');
  if(expectRole&&u.role!==expectRole) throw new Error('this account is a '+ROLE_LABEL[u.role]+'. use that card on the home page');
  const sess={id:sid,name:u.name||u.username,role:u.role,game:null,teamId:null}; saveSession(sess); return sess;
}
export const saveSession = s => sessionStorage.setItem('sess',JSON.stringify(s));
export const session = () => JSON.parse(sessionStorage.getItem('sess')||'null');
export const logout = () => sessionStorage.removeItem('sess');
