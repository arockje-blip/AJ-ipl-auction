// date-of-birth helpers (no imports, so they can be unit tested)
// accepts YYYY-MM-DD, YYYY/MM/DD, YYYYMMDD, YYYY MM DD -> returns 'YYYYMMDD' or null
export function normDob(s){
  const m=String(s??'').trim().match(/^(\d{4})[-\/ ]?(\d{2})[-\/ ]?(\d{2})$/); if(!m) return null;
  const [y,mo,d]=[+m[1],+m[2],+m[3]], t=new Date(Date.UTC(y,mo-1,d));
  if(t.getUTCFullYear()!==y||t.getUTCMonth()!==mo-1||t.getUTCDate()!==d||y<1900) return null;
  return m[1]+m[2]+m[3];
}
export function ageOf(nd,now=new Date()){
  const y=+nd.slice(0,4), m=+nd.slice(4,6), d=+nd.slice(6,8);
  let a=now.getFullYear()-y; if(now.getMonth()+1<m||(now.getMonth()+1===m&&now.getDate()<d)) a--; return a;
}
