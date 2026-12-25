# How cloud saves are stored and synced

One row a player in `public.progress`.

| Column | What it holds |
| --- | --- |
| `data` | Everything small, readable as JSON. Database functions read `data->'storage'` (coins live there), so it stays there. |
| `careers` | Summaries of finished careers, gzip-compressed, once they pass 4,000 characters. |
| `cards` | The card album and team sets, gzip-compressed, once they pass 4,000 characters. |
| `marks` | A short fingerprint of each part and of the public rows last written. Only valid while `marks.at` equals `updated_at`. |

- **A sync** asks for `updated_at` and `marks` first, then downloads only parts whose fingerprint is new. The device keeps its copy in IndexedDB (`courtvision-cloud-copy`), the server in Cloudflare's cache for up to a day. Losing either copy only means one full download.
- **When it syncs:** on start, after signing in, a few seconds after progress that announces itself, and when the game is put away. Progress that doesn't announce itself (a Your Career season, a relic spin) goes up when the game is put away or within five minutes.
- **A finished career** is stored as a summary (`src/career/finished.ts`): who he is, his Legacy and Hall of Fame result, and each season's games, points, rebounds, assists, steals, blocks and awards. That is what the boards, XP and achievements are worked out from, and it is about 5 KB. The full career stays on the device where it was played, and a summary never replaces it there. The server turns full careers from older versions into summaries, and rewrites a save that still holds full ones at the player's next sync. A summary has the shape of a career, so older versions read it too. The season detail that is left out can't be put back from the cloud.
- **A write** touches only the parts that changed, and only if the row is still the one that was read. If another device got in first, the server answers 429 and the game tries again.
- **Older versions** of the game or the server write a whole save into `data`. The marks then no longer match `updated_at`, and the next read merges `data` over the parts, so nothing is lost.
- **Before the database file** (`supabase/migrations/20261225120000_lean_saves.sql`) saves stay whole in `data`. It can run before or after a release.
- **Old phones** without the browser's own unpacking (before iOS 16.4) read the compressed parts with `src/storage/inflate.ts`.
- **Changing a save by hand:** set `updated_at = now()` in the same update, or devices won't notice.
- **Going back** to a version from before this: old versions don't read `careers` and `cards`. Players' own devices still hold those and upload them again, but a new device wouldn't see them, so put the parts back into `data` first.
