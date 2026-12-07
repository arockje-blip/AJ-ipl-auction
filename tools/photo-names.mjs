// prints the photo file name expected for every player: node tools/photo-names.mjs > photo-names.txt
import fs from 'node:fs';
const rows=fs.readFileSync(new URL('../players-all.csv',import.meta.url),'utf8').trim().split(/\r?\n/), h=rows[0].split(','), ni=h.indexOf('name');
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
for(const r of rows.slice(1)){ const n=r.split(',')[ni]; console.log('photos/'+slug(n)+'.jpg'); }
