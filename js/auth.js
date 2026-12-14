// sign up / login with Firebase Authentication: email + password only. no predefined accounts.
// the role (admin / team manager / picker) is chosen per session; admin = whoever creates an auction. see README for security limits.
import {app} from './firebase-service.js';
import {checkSignup} from './signup.js';
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,updateProfile,sendPasswordResetEmail,signOut} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
export const ROLE_LABEL={admin:'admin & auctioneer',picker:'player picker',participant:'team manager'};
const auth=getAuth(app);
const MSG={
  'auth/invalid-credential':'wrong email or password','auth/wrong-password':'wrong email or password','auth/user-not-found':'wrong email or password','auth/invalid-login-credentials':'wrong email or password',
  'auth/email-already-in-use':'this email already has an account. log in instead','auth/weak-password':'password needs at least 6 characters','auth/invalid-email':'type a valid email',
  'auth/missing-password':'type your password','auth/too-many-requests':'too many tries. wait a few minutes','auth/network-request-failed':'no network',
  'auth/operation-not-allowed':'this sign-in method is not switched on in the firebase console (authentication > sign-in method)',
  'auth/unauthorized-domain':'this site is not in firebase console > authentication > settings > authorized domains'
};
const nice=e=>new Error(MSG[e&&e.code]||(e&&e.message)||'sign in failed');
const wrap=async f=>{ try{ return await f(); }catch(e){ throw nice(e); } };
// resolves once firebase has restored (or not) the signed-in user
export const authReady=()=>new Promise(res=>{ const un=onAuthStateChanged(auth,u=>{un();res(u);}); });
// f = {name,email,phone,dob,pw}. checkSignup throws (e.g. under 15) before firebase is called, so no account is made for them.
export const signUp=f=>wrap(async()=>{
  const c=checkSignup(f), cr=await createUserWithEmailAndPassword(auth,c.email,c.pw); await updateProfile(cr.user,{displayName:c.name});
  return {user:auth.currentUser||cr.user,profile:{name:c.name,email:c.email,phone:c.phone,dob:c.dob}}; });
export const signIn=(email,pw)=>wrap(async()=>(await signInWithEmailAndPassword(auth,String(email||'').trim(),String(pw||''))).user);
export const resetPassword=email=>wrap(async()=>{ email=String(email||'').trim(); if(!email) throw new Error('type your email first'); await sendPasswordResetEmail(auth,email); });
export const signOutUser=async()=>{ sessionStorage.removeItem('sess'); await signOut(auth); };
// only the chosen role and open auction are kept per tab. who you are always comes from firebase auth.
export const saveSession = s => sessionStorage.setItem('sess',JSON.stringify({role:s.role||null,game:s.game||null}));
export const session = () => JSON.parse(sessionStorage.getItem('sess')||'null');
