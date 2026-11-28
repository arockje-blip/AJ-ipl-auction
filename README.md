# IPL Mega Auction 2027 (Firestore only)
## Setup
1. console.firebase.google.com → Add project (new) → no Analytics needed.
2. Project settings → Add app → Web (</>) → copy config into `js/firebase-config.js` (already filled in for project `ipl-auction-6365a`). You do NOT need `npm install firebase` or Analytics: the app loads Firestore straight from Google's CDN.
3. Build → Firestore Database → Create database (production mode) → pick region.
4. Firestore → Rules → paste `firestore.rules` → Publish.
5. Serve the folder over HTTP (ES modules fail on file://): `python3 -m http.server 8080` → open http://localhost:8080
6. First load shows **First-run setup**: creates the 10 IPL 2027 franchises (CSK, MI, RCB, KKR, RR, DC, PBKS, SRH, GT, LSG; no historical teams), settings, auction state and your Admin. (Idempotent; never overwrites.)
7. Test connectivity: the app pings `_health/ping` on load; an error screen appears if Firestore is unreachable.
## Use
Admin: Participants (name + franchise + login) → Players (import `sample-players.csv`; columns: name,nationality,overseas,role,base,set,prevTeam; base in lakhs; no commas inside fields) → Auction.
Create the Player Picker login: Admin → **Staff logins** tab → role Player Picker. (Participants are created on the Participants tab.)
Retention: Admin → Retention (pick team + player; cost comes from the slab for that slot; undo allowed until the first sale). Settings tab edits purse, squad limits, timer and slabs before the auction starts. Squads tab shows every team's purse breakdown and players.
Players tab: add, edit (click Edit, form fills at top), delete (only players not sold/retained), search any text (case-insensitive), import any CSV, **Load capped + uncapped pool (500 players)**, or **Re-index**. Duplicates are shown while you type and reported on import.
**New Mega Auction** tab: type RESET to put every player back in the pool and clear all squads, retentions, purses, bids and history. Optional checkbox also deletes participants and their logins.
Picker draws → Admin sees card → participants bid → Admin SOLD/UNSOLD.
## Security limitations (read)
- Passwords are salted PBKDF2 hashes, but user docs must be readable for login, so anyone can download hashes and brute-force offline.
- Roles live in sessionStorage; anyone with devtools can call Firestore directly. Rules can't identify callers without Firebase Auth. Bid/purse validation runs in client transactions and is NOT tamper-proof.
- Use only among trusted friends. For real security you need Firebase Auth (or Cloud Functions) — I did not add them, as you asked.
## Not included in this build
auction-set management screen (create/rename/reorder/delete sets), Overview dashboard, Statistics charts, PDF / full-report export, JSON import and validation, per-team squad CSV export. (RTM, pause/resume, reject bid, redraw, manual pick, player add/edit/delete and the 500-player pool are done.)

## Player pool (500 players: 200 overseas = 2/5, 300 Indian = 3/5)
The minimums (500 players, 200 overseas) and the 2:3 overseas:Indian share apply to the WHOLE pool, never to a single set.

Files: `players-capped.csv` (284), `players-uncapped.csv` (216), `players-all.csv` (both together), `removed-players.csv` (who was dropped and why). The app loads the first two. Every row has `index` (1-500 across the whole pool, ordered by set then name) and `setIndex` (position inside its set). The set is the primary sort key.

Sets (in auction order): Marquee Set 1, Marquee Set 2, Capped Batters, Capped All-rounders, Capped Bowlers, Uncapped Batters, Uncapped All-rounders, Uncapped Bowlers. Marquee sets are the top 2026 price picks plus KL Rahul and may contain uncapped Indians (Kartik Sharma, Prashant Veer).

### Capped / uncapped rules used
- **Overseas players are always Capped**, even if they have never played internationally.
- **Indian players are Capped if they played for India, or were named in a senior India squad / the Asian Games contingent, on or after 7 Nov 2022 (past four years, any format).** Everyone else is Uncapped.
- **MS Dhoni is Uncapped** (retired internationally in 2020). Also Uncapped: Ishant Sharma, Venkatesh Iyer, Krunal Pandya, Rahul Chahar, Mayank Agarwal, Manish Pandey, Nitish Rana and other players whose last India involvement is older than four years.
- **Ajinkya Rahane is Capped** under this literal rule (played Tests in 2023), even though he retired internationally in July 2026. Flip him on the Players tab if you prefer the IPL convention that retired players count as uncapped.
- Moved to Capped after checking 2026 squads on the web (Nov 2026): Anshul Kamboj, Naman Dhir, Gurnoor Brar, Manav Suthar, Prince Yadav, Suryansh Shedge, Vaibhav Sooryavanshi, Yash Thakur, Auqib Nabi, Kumar Kushagra, Harsh Dubey, Prabhsimran Singh, Ashok Sharma, Tushar Deshpande, Vipraj Nigam, Harpreet Brar, Ayush Badoni, and travelling Asian Games reserves Rasikh Salam, Kartik Tyagi, Vicky Ostwal. Squad-only call-ups since 2022 (Prithvi Shaw, Yash Dayal, Vijaykumar Vyshak, Abhimanyu Easwaran) are also Capped.
- Not fully verified: fringe squad call-ups from before 2024 (for example Navdeep Saini, Jayant Yadav) and the exact squad membership of Harpreet Brar and Ayush Badoni. Please spot-check; every player can be edited (Capped / Uncapped) from the Players tab.

### Removed because retired / not playing IPL (data as of 7 Nov 2026)
Confirmed by web search: Mohit Sharma, Karn Sharma, Vijay Shankar, Andre Russell (retired); Kane Williamson (advisor), Faf du Plessis, Glenn Maxwell, Moeen Ali (not in IPL 2026); Harry Brook (BCCI ban). Others removed from my own knowledge (Dhawan, Saha, Pujara, Kedar Jadhav, Piyush Chawla, Amit Mishra, Southee, Wade, Pollard, Cottrell, Vihari, Sheldon Jackson) and about 40 overseas names trimmed to keep overseas at exactly 2/5. See `removed-players.csv`; add anyone back from the Players tab.
- MS Dhoni stays in the pool: he has NOT retired from the IPL and says he will decide before December 2026 (he missed all of IPL 2026 injured). Remove him if he announces retirement.
- Sunil Narine, Trent Boult, Ishant Sharma and Ajinkya Rahane were tipped to retire after 2026 but I found no announcement, so they stay.

### Honest limits
- Roles are only Batter / All-rounder / Bowler (your source list has no wicketkeeper/pace/spin split). Base prices for retained players and for players I added are my assumptions (editable).
- The 93 overseas and 42 Indian players I added (`lastStatus` = added) are real names chosen from my knowledge of recent IPL squads and auctions. I could not verify each one's current IPL status, so please review them. No stats were invented.
- Your database may still hold the previous pool: press **Load capped + uncapped pool** once. It refreshes sets/capped/index for existing players (status, owner and base untouched), adds new ones and removes the retired ones that are still available. Players already sold/retained are not deleted; run New Auction reset first if you need that.

## Real IPL 2027 status (checked 7 Nov 2026) and trades applied
- The real IPL 2027 auction is a **mini-auction** on 16 Dec 2026 in Goa (not a mega auction; the next mega auction is before 2028). Retentions/releases are due 17 Nov 2026, registration closes 23 Nov. Real mini-auction rules: no RTM, no retention limit, max 25 players and 8 overseas. This simulator runs a **custom mega auction** (RTM, 6 retention slots, 9 overseas), so it deliberately differs from the real event.
- Retention and release lists are NOT out yet, so the pool is every player from your 2026 list (plus the extras), not the real 2027 pool. After 17 Nov you can reset and re-import with the real released players.
- `prevTeam` reflects confirmed trades since the 2026 auction: Rishabh Pant LSG to DC, Kuldeep Yadav DC to LSG, T Natarajan DC to SRH, Zeeshan Ansari SRH to DC, Liam Livingstone and Jack Edwards SRH to CSK, Khaleel Ahmed and Nathan Ellis CSK to SRH.

## Base prices (IPL slabs)
Slabs used: 2 Cr, 1.5 Cr, 1 Cr, 75 L, 50 L, 40 L, 30 L. **Capped players start at 75 L or more, uncapped players at 30 L or more** (the real rule; 20 L is only used in some years, so it is not used here).
Where each base price comes from: the official base from your 2026 list (154 players), the official base from your 2025 list (116 added players found there), a derived base for the 173 retained players (their lists show no base: top-priced capped players get 2 Cr, then 1.5 Cr, 1 Cr, 75 L; uncapped retained players get 30-75 L by price), and my own tier for the 57 extras that are in neither list. Values off the slab list (for example 1.25 Cr) are snapped to the nearest slab, and any capped player below 75 L is raised to 75 L (for example Naman Dhir, who is capped now). Everything is editable on the Players tab. The default minimum base in Settings is now 30 L (it feeds the minimum-squad reserve), but a saved Settings document keeps its old value until you change it.

## Franchises: exactly the 10 teams in IPL 2027
CSK, MI, RCB, KKR, RR, DC, PBKS, SRH, GT, LSG. The five historical teams (Deccan Chargers, Kochi, Pune Warriors, Gujarat Lions, Rising Pune Supergiant) are gone. If your database was seeded earlier with 15, the app removes the extra five automatically the next time it loads (it never removes a franchise that already has a participant/team). Every `prevTeam` in the player files is one of these 10.

## Live auction controls and RTM (new)
**Admin / Auctioneer (Live Auction tab):** SOLD, UNSOLD, PAUSE / RESUME (the timer is frozen and restarts from where it stopped), REJECT LAST BID (steps back to the previous bidder and price, repeatable), REDRAW (returns a player with no bids to the pool), manual pick by player name (any case; shows whether the name exists and is still available), END / REOPEN AUCTION (no more draws while ended). Redraw, manual pick and participant bidding can each be switched off in Settings.

**RTM flow:** when you press SOLD and the player's previous team (`prevTeam`) is in the auction, is not the high bidder, still has an RTM right, and can afford the price (purse, minimum-squad reserve, squad size and overseas limit), the player is not sold yet. The auction goes to an **RTM decision**: that team's participant (or you, on their behalf) presses ACCEPT or DECLINE. Accept: the team gets the player at the matched price, loses one RTM right, and the bidder pays nothing. Decline: the high bidder gets the player and nobody loses an RTM right. Anything ineligible is sold straight to the high bidder. Results show the sale as RTM or RTM declined. Settings: RTM on/off and RTM rights per team (default 3). This is the simple "match the final bid" RTM; there is no counter-raise by the original bidder.

**Bid increments** are configurable in Settings as `below:step` pairs in lakhs (default `100:5,200:10,500:20,99999:25`).

## What was actually tested
The auction transaction code (draw, bids history, SOLD, RTM accept/decline, ineligible RTM, pause/resume, reject, redraw, manual pick, UNSOLD, ended auction) was run against an in-memory Firestore stand-in that enforces Firestore's "all reads before writes" rule: 24 checks, all passing. It was NOT run in a browser or against a real Firestore project, so the screens and the security rules are untested. Role checks (only Admin sees these buttons, only the right team sees the RTM prompt) are enforced in the browser only, as explained in the security section.

## Connecting project ipl-auction-6365a (do these in order)
1. Firebase Console → Build → **Firestore Database** → Create database (any region; start in production mode).
2. Firestore → **Rules** tab → delete everything (the default `allow read, write: if false;` blocks the app) → paste the full contents of `firestore.rules` from this folder → **Publish**.
3. In this folder run `python3 -m http.server 8000` and open http://localhost:8000 (ES modules do not work from file://).
4. First visit shows the first-run screen: create the Admin account. Then Players → **Load capped + uncapped pool (500 players)**, add participants, and so on.
5. If you see "Firestore not connected": the rules were not published, Firestore was not created, or the config is wrong.
Optional hardening after deploying: Google Cloud Console → APIs & Services → Credentials → restrict the API key to your site's address.

## MERGED BUILD (final): best of both
**Base app** is the fuller build (RTM using previous team, reject last bid, redraw, manual pick, end/reopen auction, pause/resume, staff logins, new-mega-auction reset, player search/edit, load-pool button).
**Added from the other build:**
- the 11 auction sets in your order: Marquee, Capped Batters / All-rounders / Wicketkeepers / Fast Bowlers / Spinners, then Uncapped Batters / All-rounders / Wicketkeepers / Fast Bowlers / Spinners.
- the Player Picker now follows that order automatically: it always draws from the first set that still has available players (no skipping). A progress table shows left/total per set. Admin redraw / manual pick still work.
- Admin > sets: move sets up/down (locked once the auction starts). Admin > stats: totals, team spending bars, top buys. Results and stats have Print / save as PDF.
- roles now include Fast Bowler and Spinner (and Wicketkeeper), and the importer understands them.
**Data (500 players, 200 overseas = 2/5, 300 Indian = 3/5):** `players-capped.csv` (Marquee + capped sets) and `players-uncapped.csv`; `players-all.csv` has everything. Base prices are on the IPL slabs, `prevTeam` is the 2026 franchise (used by RTM), overseas players are always capped, retired players are listed in `removed-players.csv`. Marquee = the 25 top stars; wicketkeeper/fast/spinner roles come from my own classification (468 of 500 matched my data, the rest default: bowler -> fast bowler). Indians who were in an india squad since Nov 2022 are capped (3 more were moved to capped by that rule: please verify).
**Extra data:** `data/alt-sets/` has my 654-player mega list (224 overseas, so it does not meet the 2:3 split) and the earlier 500-player variants.
**How to load:** Players tab > "Load capped + uncapped pool (500 players)" (or import the two csv files). If you loaded the old pool before, wipe players first so the new set names take effect.
**Tested:** syntax-checked only. The previous build's 24 in-memory transaction tests were not re-run on this merge, and nothing has run against real Firestore.

## v16: home page, accounts, game codes (many auctions at once)
- **home page** (index): three cards: Admin & Auctioneer, Team Manager, Player Picker. each leads to login / sign up.
- **sign up:** name, mail, date of birth (calendar; under 15 is blocked), role (admin & auctioneer / team manager / player picker), password (min 6). name and mail must be unique.
- **login:** name or mail + password. **forgot password:** type your date of birth as the password in any of YYYY-MM-DD, YYYY/MM/DD, YYYYMMDD, YYYY MM DD. the account role must match the card you used.
- **game codes:** the admin creates an auction (auto code like K7M2QX, or a custom 4-10 letter/digit code). every auction lives under `games/{code}/...` in firestore, so any number of auctions can run at the same time without mixing data.
- **team managers** enter the code and choose a franchise (first come, first served, only before the auction starts). the **picker** enters the code and becomes that auction's picker (one picker per auction). admin sees the code, the joined teams and the picker on the first tab, and can remove a team before the auction starts.
- accounts are global; the same admin can run several auctions ("switch auction" in the sidebar).
- **security notes:** passwords and dates of birth are stored only as salted PBKDF2 hashes. the date-of-birth route is a weaker second password: anyone who knows someone's birthday can log in as them, and a birthday has only about 20,000 possible values, so the stored hash can be brute-forced offline. there is no mail verification. roles and game membership are enforced in the browser only, because there is no Firebase Auth. use it with people you trust.
- republish `firestore.rules` (they changed: data now lives under `games/{code}`). old single-auction data at the top level is not used any more.
