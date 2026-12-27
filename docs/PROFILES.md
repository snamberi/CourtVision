# Profile pages

Two pages show a GM, and both read in the same order: who they are, About, the record, the showcase, then the rest.

- **Your own** (`#/profile`, `components/locker/ProfileHub.tsx`), in four tabs:
  - **Profile**: your card (name, level, awards, Closet, public profile, sync), active reward boosts, About with Edit profile, Your record, Trophy case and Relic museum (`ProfilePanel`).
  - **Progress**: level and XP, this week's award race, time played, and your account's anniversaries (`ProgressPanel`).
  - **Achievements**: GM Mode's and every mode's.
  - **Trophy room** (`#/locker`): trophies by mode, the Hall of Fame and the all-leagues table.
- **Public** (`#/u/name`, `components/cloud/PublicProfile.tsx`): the top card (level, Court Score, followers, clan, awards, Follow, link; Block or report folded), About, Record, Play and compare, Showcase, Recent activity and Time played, Achievements (the rarest 12, then Show all), Rebuilds, Best created players.

`components/ProfileParts.tsx` holds what both share: the record's four lists and the About details. Spacing is in `components/profileLayout.css`.

Rules to keep: a number has one place on a page, so add a new one to the record rather than to a second box; an empty part stays off the public page; an achievement's stored id goes through `achievementOf`, never straight onto the page (mode achievements are stored as `mode-` and their id). `src/tests/profilePages.test.tsx` checks all three. Nothing here needs a database change: the public page reads the same synced stats as before.
