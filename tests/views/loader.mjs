import {createRequire} from 'node:module'; import {pathToFileURL} from 'node:url';
const req=createRequire(import.meta.url), here=s=>({url:pathToFileURL(req.resolve(s)).href,shortCircuit:true});   // npm copies from tests/views, not from js/
export async function resolve(spec,ctx,next){
  if(spec.startsWith('https://esm.sh/react@')) return here('react');
  if(spec.startsWith('https://esm.sh/htm@')) return here('htm');
  if(spec.endsWith('/firebase-service.js')) return {url:new URL('./stub-service.mjs',import.meta.url).href,shortCircuit:true};
  return next(spec,ctx);
}
