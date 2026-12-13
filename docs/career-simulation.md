# Career simulation and NBA ratings

Career uses **Fast** for standard careers. **Full** can be selected in the simulation controls between steps. Career of the Week uses Full, and Universe starts in Full with Fast available.

Fast uses the possession engine for the tracked player's team, even when the player misses a game. All-Star events and the postseason also use the full engine. Other regular-season games calculate minutes, shooting, rebounds, assists, turnovers, blocks, injuries and wins in the background. Their box scores feed the usual standings, award races, development, record books and playoffs. Fast outcomes are approximate and have no possession replay. Sandbox rules, target-score games, four-point rules and exact minute assignments use full games.

Custom Career starts support ages 18–39, historical seasons, direct team signings or the draft, and standard, half-speed, accelerated or fixed offseason progression. Custom starts are outside the Career Legacy leaderboard. Weekly events and careers transferred from an existing Universe draft use their original setup.

The player OVR scale raises former fringe and role-player scores and compresses the middle of the range. Automatic scores of 85 and above keep their prior values. Manual OVR and underlying player attributes are preserved. Historical attribute calibration and Franchise's trade valuation retain their original units.

In shared 5-on-5 games, the size of the OVR adjustment also gives ordinary players a modest increase in shot opportunities and effective shooting, ball security, passing, defense, and rebounding. The gain tapers off for very weak skills and elite ratings. The detailed and background engines both use it. New Milestone Hunts save this balance with their seed, and older hunts replay with their original balance.

Across 720 paired detailed games per historical team, the scoring gap fell from 9.95 to 9.17 points per 36 minutes for Curry and Livingston, from 19.61 to 15.64 for Jordan and Longley, and from 6.23 to 5.81 for LeBron and Chalmers. Across the three teams, scoring averaged 120.41 points before and 121.02 after. These were simulated games with the same historical rosters, matchups, and seeds.

## Impact-based OVR trial

The detailed-engine trial substitutes off-ball shooting gravity, pick-and-roll screening, and help at the rim for the generic calibrated attribute and star-efficiency boosts. It uses existing ability ratings and shot tendencies. The trial is enabled explicitly by the benchmark. Live ratings, saves, and Fast games use their existing rules.

The benchmark replays each team's CourtVision-generated 82-game schedule 12 times with historical rosters. Both versions use the same opponents, home and away fixtures, and seeds. Rosters and ratings are held fixed, and injuries are disabled to isolate the rating changes. These are regular-season game results without trades, development, or playoffs. Records and box-score statistics below come from 984 games per team per version.

| Team | First seed before → trial | Mean wins before → trial | Points per game before → trial | Opponent points per game before → trial |
| --- | --- | ---: | ---: | ---: |
| 2015–16 Golden State | 67–15 → 64–18 | 63.08 → 61.33 | 120.12 → 118.90 | 109.08 → 108.93 |
| 1995–96 Chicago | 75–7 → 73–9 | 72.17 → 71.25 | 122.68 → 121.05 | 107.37 → 106.27 |
| 2012–13 Miami | 70–12 → 74–8 | 70.25 → 70.83 | 120.14 → 119.95 | 105.88 → 105.32 |

Across the 12 paired schedule runs, the approximate 95% intervals for the changes in mean wins were −4.31 to +0.81 for Golden State, −3.63 to +1.80 for Chicago, and −0.81 to +1.98 for Miami.

| Player | Points per game | Rebounds per game | Assists per game | Current → trial OVR | Estimated net points per 100 possessions above replacement |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stephen Curry | 20.30 → 21.17 | 4.24 → 4.36 | 8.04 → 8.46 | 91 → 130 | +21.98 |
| Klay Thompson | 20.90 → 21.24 | 3.73 → 3.71 | 3.68 → 3.68 | 73 → 100 | +13.13 |
| Draymond Green | 17.93 → 17.91 | 5.87 → 5.97 | 3.40 → 3.31 | 65 → 82 | +8.47 |
| Shaun Livingston | 5.66 → 5.42 | 2.09 → 2.05 | 2.84 → 2.69 | 61 → 95 | +11.55 |
| Michael Jordan | 27.83 → 28.64 | 5.27 → 5.34 | 5.11 → 5.46 | 92 → 125 | +20.45 |
| Dennis Rodman | 12.02 → 12.10 | 6.47 → 6.62 | 2.55 → 2.43 | 67 → 86 | +9.21 |
| Steve Kerr | 10.80 → 10.53 | 1.14 → 1.11 | 2.21 → 2.18 | 65 → 91 | +10.25 |
| Luc Longley | 6.27 → 5.89 | 3.32 → 3.46 | 1.51 → 1.37 | 54 → 66 | +5.28 |
| LeBron James | 23.24 → 24.47 | 8.94 → 9.25 | 7.23 → 7.29 | 92 → 130 | +21.87 |
| Chris Bosh | 10.36 → 9.93 | 6.11 → 6.09 | 2.40 → 2.38 | 67 → 91 | +10.33 |
| Shane Battier | 9.57 → 9.53 | 2.22 → 2.25 | 1.42 → 1.43 | 64 → 84 | +8.79 |
| Mario Chalmers | 11.53 → 11.03 | 1.42 → 1.47 | 3.01 → 2.91 | 62 → 82 | +8.43 |

For impact estimates, the benchmark replays each trial game with one player swapped out at a time. Each swap uses one of four contemporary, same-position player profiles scaled to 40 OVR and placed in the same rotation slot. The benchmark divides the paired scoring-margin change by estimated possessions during the original player's minutes. The replacement and lineup context matter. For example, Livingston's estimate of +11.55 has an approximate 95% interval of ±3.09, while Green's +8.47 has an interval of ±1.71. The estimates overlap, and the initial mapping put multiple historical players past the 100 OVR reserved for exceptional custom players. These scores need independent calibration and validation across more lineups and eras before use in saves.

To rerun from the repository root, use the commands below. Add `GSW`, `CHI`, or `MIA` after the number of repeats to run a single team.

```text
node node_modules/rolldown/bin/cli.mjs scripts/bench/overallImpact.ts --platform node --file node_modules/.cache/bench/overall-impact.mjs --log-level silent
node node_modules/.cache/bench/overall-impact.mjs 12
```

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
