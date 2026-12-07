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
if(cards.length){ await cards[0].click(); await pg.waitForTimeout(800); await pg.screenshot({path:'smoke-login.png'}); }
// optional admin walk-through. credentials come from env vars (never put them in this file):
//   $env:SMOKE_USER='...'; $env:SMOKE_PW='...'; node tools/smoke.mjs
// it creates ONE test auction (code SMK + 5 chars) in your firestore; the rules do not allow deleting games, so it stays there.
const flow=[];
if(process.env.SMOKE_USER&&process.env.SMOKE_PW&&cards.length){
  const step=async(n,f)=>{ try{ flow.push({step:n,ok:true,info:await f()}); }catch(e){ flow.push({step:n,ok:false,err:String(e.message||e).split('\n')[0]}); await pg.screenshot({path:'smoke-fail-'+n.replace(/\W+/g,'_')+'.png'}); return false; } return true; };
  const code='SMK'+Math.random().toString(36).slice(2,7).toUpperCase();
  (await step('login',async()=>{ await pg.fill('input[placeholder=username]',process.env.SMOKE_USER); await pg.fill('input[type=password]',process.env.SMOKE_PW); await pg.click('button.wide-btn'); await pg.waitForSelector('text=new auction',{timeout:15000}); }))
  && (await step('create auction',async()=>{ await pg.fill('input[placeholder="auction name"]','smoke test'); await pg.fill('input[placeholder^="code"]',code); await pg.click('text=create auction'); await pg.waitForSelector('main#v',{timeout:15000}); await pg.waitForTimeout(1500); return code; }))
  && (await step('tabs render in main#v',async()=>{ const names=await pg.$$eval('aside nav a',a=>a.map(x=>x.textContent)), res={};
      for(const n of names){ await pg.click(`aside nav a:text-is("${n}")`); await pg.waitForTimeout(1200); res[n]=await pg.$eval('#v',e=>e.innerHTML.length); }
      const empty=Object.entries(res).filter(([,v])=>v<20).map(([k])=>k); if(empty.length) throw new Error('empty tabs: '+empty.join(',')); return res; }))
  && (await step('react re-render keeps #v',async()=>{ await pg.click('aside nav a:text-is("settings")'); await pg.waitForTimeout(800); const before=await pg.$eval('#v',e=>e.innerHTML.length); await pg.click('aside nav a:text-is("participants")'); await pg.waitForTimeout(800); const after=await pg.$eval('#v',e=>e.innerHTML.length); return {settings:before,participants:after}; }));
  await pg.screenshot({path:'smoke-admin.png'});
}
const expected=out.bad.filter(x=>/\/(logos|photos)\//.test(x)), real=out.bad.filter(x=>!/\/(logos|photos)\//.test(x));
console.log(JSON.stringify({state,roleCards:cards.length,flow,pageerrors:out.pageerrors,failed:out.failed,bad:real,missingLogoOrPhotoFiles:expected.length,console:out.console.filter(c=>!/status of 404/.test(c))},null,2));
await br.close(); srv.close();
