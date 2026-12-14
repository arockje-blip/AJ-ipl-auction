// sign-up checks, pure (no cdn imports) so node tests can run them. the age check runs BEFORE any account is created.
export const MIN_AGE=15;
// whole years between a yyyy-mm-dd date of birth and `today`; NaN if dob is not a real date
export function ageOn(dob,today=new Date()){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dob||'')); if(!m) return NaN;
  const y=+m[1], mo=+m[2], d=+m[3], t=new Date(Date.UTC(y,mo-1,d));
  if(t.getUTCFullYear()!==y||t.getUTCMonth()!==mo-1||t.getUTCDate()!==d) return NaN;
  const ty=today.getFullYear(), tm=today.getMonth()+1, td=today.getDate();
  return ty-y-((tm<mo||(tm===mo&&td<d))?1:0);
}
// returns the cleaned details or throws an Error with the message to show
export function checkSignup(f,today=new Date()){
  const name=String(f.name||'').trim(), email=String(f.email||'').trim(), phone=String(f.phone||'').replace(/[\s-]/g,''), dob=String(f.dob||'').trim(), pw=String(f.pw||'');
  if(name.length<2) throw new Error('type your name');
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('type a valid email');
  if(!/^\+?\d{10,14}$/.test(phone)) throw new Error('type a valid phone number (10 to 14 digits, a leading + is fine)');
  if(!dob) throw new Error('pick your date of birth');
  const age=ageOn(dob,today);
  if(Number.isNaN(age)||age<0||age>120) throw new Error('date of birth is not valid');
  if(age<MIN_AGE) throw new Error('no. you must be '+MIN_AGE+' or older to sign up');
  if(pw.length<6) throw new Error('password needs at least 6 characters');
  return {name,email,phone,dob,pw};
}
