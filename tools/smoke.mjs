// smoke test: serves this repo on :8080, opens it in playwright chromium, reports console errors, failed requests, and what rendered.
// run from the repo root:  npm i --no-save playwright@1.65.2   then   node tools/smoke.mjs
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join,normalize} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=join(fileURLToPath(import.meta.url),'..','..'), PORT=8080;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.csv':'text/csv','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const srv=http.createServer(async(q,r)=>{ try{ let p=decodeURIComponent(q.url.split('?')[0]); if(p.endsWith('/')) p+='index.html';
  const f=normalize(join(root,p)); if(!f.startsWith(root)) throw 0; const b=await readFile(f); r.writeHead(200,{'content-type':MIME[extname(f)]||'application/octet-stream'}); r.end(b); }catch{ r.writeHead(404); r.end('nf'); } }).listen(PORT);
const out={console:[],pageerrors:[],failed:[],bad:[]};
const br=await chromium.launch(), pg=await br.newPage({viewport:{width:1280,height:800}});
pg.on('console',m=>{ if(['error','warning'].includes(m.type())) out.console.push(m.type()+': '+m.text()) });
pg.on('pageerror',e=>out.pageerrors.push(String(e.stack||e)));
pg.on('requestfailed',q=>out.failed.push(q.url()+' '+(q.failure()||{}).errorText));
pg.on('response',s=>{ if(s.status()>=400) out.bad.push(s.status()+' '+s.url()) });
await pg.goto(`http://localhost:${PORT}/`,{waitUntil:'load'});
await pg.waitForTimeout(8000);
const state=await pg.evaluate(()=>({rootChildren:document.getElementById('root').children.length,text:document.body.innerText.slice(0,400)}));
await pg.screenshot({path:'smoke-landing.png'});
const cards=await pg.$$('.role');
if(cards.length){ await cards[0].click(); await pg.waitForTimeout(1000); await pg.screenshot({path:'smoke-login.png'}); }
console.log(JSON.stringify({state,roleCards:cards.length,...out},null,2));
await br.close(); srv.close();
