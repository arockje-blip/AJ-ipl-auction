// predefined accounts. passwords are stored only as salted PBKDF2 hashes; there is no sign up.
// admin: username. team: pick the team + password. picker: username. make a new hash with: node tools/make-account.mjs <password>
export const ACCOUNTS = [
 {
  "u": "ma.27",
  "role": "admin",
  "name": "MA.27",
  "salt": "7a9a20836aa755fb746a59ea165b46e4",
  "hash": "22c7e00a8349e176cf9dc23e285b00c6b6bdd7526c656d04e616b2e2ee9f78cc"
 },
 {
  "u": "superkings",
  "role": "participant",
  "name": "CSK",
  "fid": "csk",
  "salt": "36dbf3a2ceecc55fae64271eadf3cebb",
  "hash": "b81c6a8d21c879252d6a7944a8d7b6955c92261160ff2f40e338637072dbf32e"
 },
 {
  "u": "paltans",
  "role": "participant",
  "name": "MI",
  "fid": "mi",
  "salt": "1e12bb479fe2e10a0214dc16461328c1",
  "hash": "b3cb0dd1a86ab8c080cb182d9b59279313baa57ec7cb9bc7abf0cf019b52f903"
 },
 {
  "u": "chalengers",
  "role": "participant",
  "name": "RCB",
  "fid": "rcb",
  "salt": "66c56ce85b86bc7540443a8dcc164fbb",
  "hash": "59b92e9614446f402d0bee32b8c863d798032749a577698c3a1f9b8a0fe606bf"
 },
 {
  "u": "royals",
  "role": "participant",
  "name": "RR",
  "fid": "rr",
  "salt": "26108ce5b8d6c3c8848d3f4be6afe510",
  "hash": "7dd78b405369ddca4a0178ed910524370a1ae6e36254f1f1be0b6b7fecabe32e"
 },
 {
  "u": "capitals",
  "role": "participant",
  "name": "DC",
  "fid": "dc",
  "salt": "b3040f5c3a4d0db285be2484101ee3e6",
  "hash": "3813ff89e1d62996e78b85323fc41753f2c8d63f6bd689c61b8025e712c12392"
 },
 {
  "u": "kings",
  "role": "participant",
  "name": "PBKS",
  "fid": "pbks",
  "salt": "15af3331876a94d2f31e20dc89879a36",
  "hash": "2cab89a79c27fb1b69f30794c592006d4daf4c64f55ba992a873dda45044d92d"
 },
 {
  "u": "titans",
  "role": "participant",
  "name": "GT",
  "fid": "gt",
  "salt": "be8039c965098ef3e7d75524b970b68b",
  "hash": "56fb836e3df2c846b8300819044244648635392239f46eafabaa2b7e13e218c5"
 },
 {
  "u": "gaints",
  "role": "participant",
  "name": "LSG",
  "fid": "lsg",
  "salt": "884acd8d2198d70f7b0020ef629ad939",
  "hash": "15d6cfb788a46fb14bbd65754deec3f05b65b47f4d11d55a41d28f77b7fe0cfc"
 },
 {
  "u": "riders",
  "role": "participant",
  "name": "KKR",
  "fid": "kkr",
  "salt": "3aff54dacd35144376fd49453f14a5e6",
  "hash": "0b7ce28cda7d16913a4ed9f228e09a3fd358ec7125499543553fb409fa0ba7d5"
 },
 {
  "u": "sunrisers",
  "role": "participant",
  "name": "SRH",
  "fid": "srh",
  "salt": "b5dd3fe97b3264439668cb80c15829d4",
  "hash": "ad6a7fe60b047aca844c1f4e2253ae74daf987e569185fba654fc98ecf1751ed"
 },
 {
  "u": "picks1",
  "role": "picker",
  "name": "Picker 1",
  "salt": "4248b5c642adca6bbe645ed3af88c32d",
  "hash": "8cec675a222a9b44b3686584a9b0767dbc255224e6296a3291ea4a79116afaef"
 },
 {
  "u": "picks2",
  "role": "picker",
  "name": "Picker 2",
  "salt": "75eeda9bb715747501ab127de3305ad9",
  "hash": "c4ce97a0d0dc36a1660a22253032fbd8deb122640073ecc5ab1952153ac32b27"
 },
 {
  "u": "picks3",
  "role": "picker",
  "name": "Picker 3",
  "salt": "c6d3ac693c4a346f981608952be879b6",
  "hash": "0025715f0e9a94bab4d77a6a934c8fcd995a9a7590e255b2088b1c0ff9251032"
 },
 {
  "u": "picks4",
  "role": "picker",
  "name": "Picker 4",
  "salt": "5c8e2cdb6e78e69dd424c4ad01125e95",
  "hash": "3720d925800be715454fce72978ce38c67d65a14f43bd1d2de645bd4081a715c"
 },
 {
  "u": "picks5",
  "role": "picker",
  "name": "Picker 5",
  "salt": "0ef96d68e4312ec0c0b950015f211b24",
  "hash": "58de6c0acd402a06d98b6d260b6a9d9df66cba517577bafef5283c0ff6b9cf16"
 }
];
