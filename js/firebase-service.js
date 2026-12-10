import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import * as F from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {firebaseConfig} from "./firebase-config.js";
export const app = initializeApp(firebaseConfig);
export const db = F.getFirestore(app);
export const {collection,doc,getDoc,getDocs,setDoc,updateDoc,deleteDoc,onSnapshot,runTransaction,writeBatch,query,where,orderBy,limit,startAfter} = F;
// users, franchises, games are global; everything else lives under games/{code}/ so many auctions can run at once.
const GLOBAL=new Set(['users','franchises','games','_health']);
export let GAME=null; export const setGame=c=>{GAME=c||null};
const need=()=>{ if(!GAME) throw new Error('no auction selected'); };
export const col = n => GLOBAL.has(n)?collection(db,n):(need(),collection(db,'games',GAME,n));
export const ref = (n,id) => GLOBAL.has(n)?doc(db,n,id):(need(),doc(db,'games',GAME,n,id));
export async function ping(){ await setDoc(ref('_health','ping'),{t:Date.now()}); return true; }
