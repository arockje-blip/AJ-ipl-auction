// usage: node tools/make-account.mjs "new password"   -> paste the salt and hash into js/accounts.js
import crypto from 'node:crypto';
const pw=process.argv[2]; if(!pw){console.log('usage: node tools/make-account.mjs <password>');process.exit(1)}
const salt=crypto.randomBytes(16);
console.log(JSON.stringify({salt:salt.toString('hex'),hash:crypto.pbkdf2Sync(pw,salt,150000,32,'sha256').toString('hex')},null,1));
