import test from 'node:test'; import assert from 'node:assert/strict';
import {ageOn,checkSignup} from '../js/signup.js';
const T=new Date(2026,11,13), ok={name:'AJ',email:'aj@example.com',phone:'+91 98765-43210',dob:'2000-05-01',pw:'secret1'};
test('age counts whole years, birthday day included',()=>{ assert.equal(ageOn('2011-12-13',T),15); assert.equal(ageOn('2011-12-14',T),14); assert.equal(ageOn('2011-12-12',T),15); assert.equal(ageOn('2000-02-29',new Date(2026,1,28)),25); });
test('bad dates are NaN',()=>{ for(const d of ['','2026-02-30','13-12-2000','2000-13-01','abc']) assert.ok(Number.isNaN(ageOn(d,T)),d); });
test('15 or older passes, phone is cleaned',()=>{ const r=checkSignup({...ok,dob:'2011-12-13'},T); assert.equal(r.phone,'+919876543210'); assert.equal(r.dob,'2011-12-13'); });
test('under 15 is refused with "no"',()=>{ assert.throws(()=>checkSignup({...ok,dob:'2011-12-14'},T),/^Error: no\. you must be 15 or older/); assert.throws(()=>checkSignup({...ok,dob:'2020-01-01'},T),/15 or older/); });
test('future and absurd dates are refused',()=>{ assert.throws(()=>checkSignup({...ok,dob:'2027-01-01'},T),/not valid/); assert.throws(()=>checkSignup({...ok,dob:'1800-01-01'},T),/not valid/); });
test('other fields are checked',()=>{ for(const [k,v,re] of [['name','a',/name/],['email','ma@27',/email/],['phone','12345',/phone/],['phone','98765abc10',/phone/],['dob','',/date of birth/],['pw','12345',/6 characters/]]) assert.throws(()=>checkSignup({...ok,[k]:v},T),re,k); });
