# GM awards, Award Races and Award History

GM awards go to the GMs who did the most in a week, month or year (GM of the Week, Month and Year, the All-GM First, Second and Third Team) and to the best finished Career Mode player of a month (Legacy Maker). The score is out of 100: up to 45 for XP, 45 for trophies, 8 for Ranked points and 2 for weekly boards won, each measured against the best in that race. The owner's account sits out.

| Page | Address | Reads |
| --- | --- | --- |
| Award Races | `#/awards`, `/month`, `/year`, `/teams`, `/legacy` | `GET /api/awards` |
| Award History | `#/awards/history`, `/history/2026`, `#/awards/gm/<name>` | `GET /api/awards?view=history` |

- **Races store nothing.** `cv_award_races()` works them out when asked: everyone's totals this minute against the daily marks in `cv_dev_private.gm_xp_marks`, which the awards already need. Place changes compare with the last mark (00:00 UTC). The five lines on the chart use the marks of the last week.
- **One answer for everyone.** The Worker keeps one copy of each answer (five minutes for races, ten for history), so the database is asked at most once per copy however many people look. Nobody's private data is in either.
- **History is the awards table.** `public.gm_awards` gains one row an award, about 90 a year, and nothing is ever trimmed. Since Update 51.2 a row also says who came second, their score and how many GMs were in the race. Records, streaks and the most decorated list are worked out in the browser (`src/cloud/awardHistory.ts`).
- **When awards are given** (UTC, within the hour): weekly on Monday, monthly and Legacy Maker on the 1st, yearly and All-GM Teams on December 30.

## Setting it up

Run `supabase/migrations/20261226180000_award_races.sql` before the release. Without it Award History still works and Award Races says it opens soon. The Dev Panel's Release Workspace shows whether it is there.
