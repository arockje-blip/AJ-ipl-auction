# IPL Mega Auction 2027

Live auction simulator: HTML/CSS/JS, React 18 via cdn + htm (no build step), Firebase **Cloud Firestore + Authentication** (email/password and google; nothing else from Firebase). Many auctions can run at the same time, each with its own join code.

## Roles
| role | what they do |
|---|---|
| **Admin & Auctioneer** | anyone who is signed in can be one: creates an auction (gets a code), controls bidding, SOLD/UNSOLD, RTM, retentions, sets, settings, reset |
| **Team Manager** | joins with the code, picks any free franchise (no password), bids for it |
| **Player Picker** | joins with the code, takes a free picker seat (1-10, no password; taken seats are greyed out), draws players in the fixed set order |

## Run locally
```bash
python3 -m http.server 8080     # or: npx serve .
# open http://localhost:8080   (ES modules do not work from file://)
```

## Firebase setup (once)
1. Firebase console > your project > **Firestore Database** > create database.
2. **Rules** tab > paste `firestore.rules` > Publish.
3. Put your web config in `js/firebase-config.js` (only `apiKey`, `authDomain`, `projectId`, `appId` are used; web config is public by design).
4. **Authentication** > Get started > Sign-in method: switch on **Email/Password** and **Google**. Settings > Authorized domains: add your Vercel domain (localhost is there by default). Apple sign-in is not built yet (needs a paid Apple developer account).
4. First time the players list may ask for an index (`setOrder` + `index`). Open the link shown in the browser console and press Create, or use `firestore.indexes.json`.

## Use
1. Open the site > pick a card > **sign up** (name, email, password) or **continue with google**, or log in if you already have an account. New users can sign up freely; there are no predefined accounts or passwords.
2. Admin: create auction > share the code > Players tab > **Load capped + uncapped pool (500 players)**.
3. Team managers: pick the role, enter the code, pick any free team. A picker enters the code and takes a free seat 1-10.
4. Admin: settings, retentions, then start. Picker draws, teams bid, admin presses SOLD / UNSOLD (RTM via the previous team).

## Auction rules in the data
- 10 franchises only: CSK, MI, RCB, KKR, RR, DC, PBKS, SRH, GT, LSG.
- 500 players: 200 overseas (2/5) + 300 Indian (3/5). Overseas players are always capped.
- Set order (fixed, no skipping): Marquee > Capped Batters, All-rounders, Wicketkeepers, Fast Bowlers, Spinners > Uncapped Batters, All-rounders, Wicketkeepers, Fast Bowlers, Spinners.
- Base price slabs: capped min 75 lakh, uncapped min 30 lakh (up to 2 crore).
- Capped = played for or named in an India squad (any format) in the last four years; overseas always capped. Roles, capped status and base prices are best-effort: please review.
- Bid steps (default): 10 L up to 5 Cr, 25 L from 5 to 10 Cr, 50 L from 10 Cr. Team managers also get quick-bid buttons for 3, 5, 8 and 10 Cr (admin > settings > quick-bid buttons; blank turns them off). Only amounts above the next normal bid show.
- Data checks by script are in `data/REVIEW.md` (structure only; capped dates, roles and retirements still need a human check).
- `players-all.csv` (everything), `players-capped.csv`, `players-uncapped.csv`, `removed-players.csv` (retired / inactive). `data/alt-sets/` has a larger 654-player list (not 2:3).

## Files
```
index.html            page shell (React mounts into #root)
photos/  logos/       optional player photos and team logos (see their README)
tools/                photo-names.mjs (make-account.mjs is a leftover from the old login and is unused)
css/style.css
js/app.js             auction logic + the screens not yet ported (exposed to React through `api`, `api.ctx`)
js/views.js           react views: participants, sets, squads, stats, results, settings, reset (render-tested in node only)
tests/                ops.test.mjs (`node --test tests/ops.test.mjs`); views/ (`cd tests/views && npm i && npm test`)
js/auth.js            firebase authentication (sign up, login, google). js/accounts.js is the old predefined login and is unused: delete it if you like
js/auctionEngine.js   purse / bid maths
js/firebase-service.js, firebase-config.js, database-setup.js
firestore.rules, firestore.indexes.json
vercel.json           static deploy config
```
Firestore layout: global `franchises`, `games`; per auction `games/{code}/{players, teams, auctions, auctionSets, auctionSettings, auctionHistory, members, participants, ...}`.

## Deploy on Vercel
Push to GitHub > Vercel > Add New Project > import the repo > Framework: **Other**, no build command, output directory `.` > Deploy.

## Security limits (read)
- **Reset** (admin > reset) is total: players back to the pool, teams, retentions, history and picker seats deleted, and every team manager and picker is logged out of that auction and must join again (a counter on the game doc changes and their open pages react to it). Settings and sets are kept.
- Sign-in is real (Firebase Auth), and `firestore.rules` use the signed-in user: only the admin can change settings, teams, players and results; a picker (a member with a picker seat) can draw; team managers can only join and bid. **These rules are untested** (written without the emulator). Check them in the console Rules Playground and with a real round before you trust them.
- Anyone on the internet can sign up and then read every auction (reads only need a signed-in user), and can join any auction whose code they know.
- Auction maths (bid steps, prices, purse) runs in the browser inside Firestore transactions. A signed-in team manager can write to the live auction document directly, so the rules cannot stop a cheating bid. Not tamper-proof.
- Email addresses are not verified. Use people you trust.

## Not built
Server-side validation, mail verification, charts beyond the statistics bars.

## UI
React 18 (loaded from a cdn, no build step) with a liquid-glass theme: animated gooey background, glass panels, morphing role cards, liquid buttons. Ported to react so far: participants, sets, squads, stats, results, settings, reset. Still the earlier vanilla views: players, retention, auction, draw, bid. Add `?vanilla=1` to the url to switch the ported ones back to the old views while they are being tested.

## Pictures
Teams: generated crests in team colours (or `logos/<team>.png`). Players: `photos/<name>.jpg`, or a photo uploaded from admin > players, or a generated initials avatar. See `photos/README.md`.
