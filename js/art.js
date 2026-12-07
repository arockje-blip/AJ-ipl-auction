// pictures: team crests (generated svg) and player faces (photos/<name>.jpg, uploaded photo, or generated avatar). no imports.
export const pslug=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const enc=s=>'data:image/svg+xml;utf8,'+encodeURIComponent(s).replace(/'/g,'%27');
const x=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function crest(f){
  const [a,b]=f.colors||['#555','#fff'], t=x(f.short||'');
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${a}" stop-opacity=".6"/></linearGradient></defs><path d="M60 6 112 24V70C112 104 88 126 60 136 32 126 8 104 8 70V24Z" fill="url(#g)" stroke="${b}" stroke-width="5"/><ellipse cx="46" cy="34" rx="30" ry="14" fill="#fff" opacity=".2"/><text x="60" y="84" font-family="Arial Black,Arial,sans-serif" font-size="${t.length>3?25:34}" font-weight="900" text-anchor="middle" fill="${b}">${t}</text></svg>`);
}
export function avatar(name){
  const w=String(name||'?').trim().split(/\s+/), ini=x(((w[0]||'?')[0]||'?')+(w.length>1?w[w.length-1][0]:'')).toUpperCase();
  let h=0; for(const c of String(name)) h=(h*31+c.charCodeAt(0))%360;
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h} 70% 48%)"/><stop offset="1" stop-color="hsl(${(h+55)%360} 70% 26%)"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><circle cx="50" cy="38" r="17" fill="#fff" opacity=".22"/><path d="M18 100C18 72 34 60 50 60S82 72 82 100Z" fill="#fff" opacity=".22"/><text x="50" y="92" font-family="Arial Black,Arial,sans-serif" font-size="22" font-weight="900" text-anchor="middle" fill="#fff">${ini}</text></svg>`);
}
export const faceHTML=(p,size=40)=>{ const src=p.photo||`photos/${pslug(p.name)}.jpg`; return `<img class="face" width="${size}" height="${size}" loading="lazy" src="${x(src)}" onerror="this.onerror=null;this.src='${avatar(p.name)}'" alt="${x(p.name)}">`; };
export const crestHTML=(f,size=44)=>{ const id=f.id||String(f.short||'').toLowerCase(); return `<img class="crest" width="${size}" height="${size}" src="logos/${x(id)}.png" onerror="this.onerror=null;this.src='${crest(f)}'" alt="${x(f.short||id)}">`; };
// resize an uploaded photo to a small square jpeg data url (stored in the player document)
export async function shrink(file,max=220){
  const bmp=await createImageBitmap(file), s=Math.min(bmp.width,bmp.height), c=document.createElement('canvas'); c.width=c.height=max;
  c.getContext('2d').drawImage(bmp,(bmp.width-s)/2,(bmp.height-s)/2,s,s,0,0,max,max); return c.toDataURL('image/jpeg',0.82);
}
