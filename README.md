# player photos
Drop a square-ish jpg here named after the player: `virat-kohli.jpg`, `jasprit-bumrah.jpg`, `ms-dhoni.jpg` ...
The name is the player name in lowercase with every run of non-letters/digits replaced by `-`.
Run `node tools/photo-names.mjs` to print the exact file name for every player in players-all.csv.
If a photo is missing the app shows a generated avatar with the player's initials.
You can also upload a photo from the app: admin > players > Photo (stored inside the player document, resized to 220px).
Only add photos you have the right to use.
