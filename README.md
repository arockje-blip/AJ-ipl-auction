# IPL Mega Auction 2027

Live auction simulator: vanilla HTML/CSS/JS + Firebase **Cloud Firestore only** (no other Firebase service). Many auctions can run at the same time, each with its own join code.

## Roles
| role | what they do |
|---|---|
| **Admin & Auctioneer** | creates an auction (gets a code), controls bidding, SOLD/UNSOLD, RTM, retentions, sets, settings, reset |
| **Team Manager** | joins with the code, picks one of the 10 franchises, bids for it |
| **Player Picker** | joins with the code, draws players in the fixed set order |

## Run locally
```bash
python3 -m http.server 8080     # or: npx serve .
# open http://localhost:8080   (ES modules do not work from file://)
```

## Firebase setup (once)
1. Firebase console > your project > **Firestore Database** > create database.
2. **Rules** tab > paste `firestore.rules` > Publish.
3. Put your web config in `js/firebase-config.js` (only `apiKey`, `authDomain`, `projectId`, `appId` are used; web config is public by design).
4. First time the players list may ask for an index (`setOrder` + `index`). Open the link shown in the browser console and press Create, or use `firestore.indexes.json`.

## Use
1. Open the site > pick a card > **Sign up** (name, mail, date of birth (15+), role, password) > Login.
2. Admin: create auction > share the code > Players tab > **Load capped + uncapped pool (500 players)**.
3. Team managers and the picker log in, enter the code (team managers also choose a franchise).
4. Admin: settings, retentions, then start. Picker draws, teams bid, admin presses SOLD / UNSOLD (RTM via the previous team).

**Forgot password:** type your date of birth as the password (`YYYY-MM-DD`, `YYYY/MM/DD`, `YYYYMMDD` or `YYYY MM DD`).

## Auction rules in the data
- 10 franchises only: CSK, MI, RCB, KKR, RR, DC, PBKS, SRH, GT, LSG.
- 500 players: 200 overseas (2/5) + 300 Indian (3/5). Overseas players are always capped.
- Set order (fixed, no skipping): Marquee > Capped Batters, All-rounders, Wicketkeepers, Fast Bowlers, Spinners > Uncapped Batters, All-rounders, Wicketkeepers, Fast Bowlers, Spinners.
- Base price slabs: capped min 75 lakh, uncapped min 30 lakh (up to 2 crore).
- Capped = played for or named in an India squad (any format) in the last four years; overseas always capped. Roles, capped status and base prices are best-effort: please review.
- `players-all.csv` (everything), `players-capped.csv`, `players-uncapped.csv`, `removed-players.csv` (retired / inactive). `data/alt-sets/` has a larger 654-player list (not 2:3).

## Files
```
index.html            single page shell
css/style.css
js/app.js             UI + auction flows
js/auth.js, dob.js    sign up / login, date-of-birth helpers
js/auctionEngine.js   purse / bid maths
js/firebase-service.js, firebase-config.js, database-setup.js
firestore.rules, firestore.indexes.json
vercel.json           static deploy config
```
Firestore layout: global `users`, `franchises`, `games`; per auction `games/{code}/{players, teams, auctions, auctionSets, auctionSettings, auctionHistory, members, participants, ...}`.

## Deploy on Vercel
Push to GitHub > Vercel > Add New Project > import the repo > Framework: **Other**, no build command, output directory `.` > Deploy.

## Security limits (read)
- No Firebase Auth: roles and game membership are enforced in the browser, and the rules only check data shape. Anyone with the link can talk to the database directly. Use with people you trust.
- Passwords and dates of birth are stored only as salted PBKDF2 hashes. The date-of-birth login is a weaker second password: anyone who knows a birthday can log in, and the hash can be brute-forced offline (about 20,000 possible dates). No mail verification.
- Auction maths runs in the browser inside Firestore transactions: not tamper-proof.

## Not built
Server-side validation, mail verification, charts beyond the statistics bars.
