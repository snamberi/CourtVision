# Career simulation and NBA ratings

Career uses **Fast** for standard careers. **Full** can be selected in the simulation controls between steps. Career of the Week uses Full, and Universe starts in Full with Fast available.

Fast uses the possession engine for the tracked player's team, even when the player misses a game. All-Star events and the postseason also use the full engine. Other regular-season games calculate minutes, shooting, rebounds, assists, turnovers, blocks, injuries and wins in the background. Their box scores feed the usual standings, award races, development, record books and playoffs. Fast outcomes are approximate and have no possession replay. Sandbox rules, target-score games, four-point rules and exact minute assignments use full games.

Custom Career starts support ages 18–39, historical seasons, direct team signings or the draft, and standard, half-speed, accelerated or fixed offseason progression. Custom starts are outside the Career Legacy leaderboard. Weekly events and careers transferred from an existing Universe draft use their original setup.

The player OVR scale raises former fringe and role-player scores and compresses the middle of the range. Automatic scores of 85 and above keep their prior values. Manual OVR and underlying player attributes are preserved. Historical attribute calibration and Franchise's trade valuation retain their original units.

In shared 5-on-5 games, the size of the OVR adjustment also gives ordinary players a modest increase in shot opportunities and effective shooting, ball security, passing, defense, and rebounding. The gain tapers off for very weak skills and elite ratings. The detailed and background engines both use it. New Milestone Hunts save this balance with their seed, and older hunts replay with their original balance.

Across 720 paired detailed games per historical team, the scoring gap fell from 9.95 to 9.17 points per 36 minutes for Curry and Livingston, from 19.61 to 15.64 for Jordan and Longley, and from 6.23 to 5.81 for LeBron and Chalmers. Across the three teams, scoring averaged 120.41 points before and 121.02 after. These were simulated games with the same historical rosters, matchups, and seeds.

## Reproducing the benchmarks

```text
node node_modules/rolldown/bin/cli.mjs scripts/bench/careerSpeed.ts --platform node --file node_modules/.cache/bench/career-speed.mjs --log-level silent
node node_modules/.cache/bench/career-speed.mjs volume
node node_modules/.cache/bench/career-speed.mjs games
node node_modules/.cache/bench/career-speed.mjs seasons 3
node node_modules/.cache/bench/career-speed.mjs seasons 3 --fast
```

In a paired Node run on the same machine, three 30-team, 82-game seasons with postseason, awards and draft rollovers took 39.1 seconds in Full and 20.9 seconds in Fast. The fixture played 82 detailed and 1,148 background regular-season games per season in Fast. This run excludes browser worker startup, save transfers and UI pacing.

The 450-game distribution check averaged 113.59 points and 23.44 assists per team in Full, compared with 114.99 and 23.23 in the background model. The stronger roster by the benchmark's basketball IQ measure won 71.2% in Full and 70.2% in the background sample. These rates describe that fixture.

Over 1,200 paired 2015–16 Stephen Curry matchups, the shared streak rules produced thirteen games with 20–25 three-point attempts and nine 50-point games. The classic rules produced zero of either. His average scoring moved from 21.96 to 21.41 points, and his minutes in games decided by at most ten points moved from 36.49 to 37.71.

Across a separate 1,230-game generated regular season, the league three-point rate was 35.37% under the classic rules and 35.40% under the shared streak rules. The best rate among players with at least 160 attempts was 46.70% under the classic rules and 45.32% under the shared streak rules.

## 2026 NBA draft

All 60 picks use the NBA's listed positions, ages, heights, weights, schools or clubs, and the confirmed draft-night rights destinations. The simulated draft can send a player to a different team. CourtVision estimates prospects' skills, tendencies and potential until the season data can support them. Existing historical seasons are preserved.

The 2026–27 post-deadline roster remains pending until the February 11, 2027 trade deadline. [NBA key dates](https://www.nba.com/news/key-dates?lid=tq0lbuge9kpu) · [Draft results](https://www.nba.com/news/2026-nba-draft-order) · [Prospect listings](https://www.nba.com/draft/2026/prospects)
