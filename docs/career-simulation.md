# Career simulation and NBA ratings

Career uses **Fast** for standard careers. **Full** can be selected in the simulation controls between steps. Career of the Week uses Full, and Universe starts in Full with Fast available.

Fast uses the possession engine for the tracked player's team, even when the player misses a game. All-Star events and the postseason also use the full engine. Other regular-season games calculate minutes, shooting, rebounds, assists, turnovers, blocks, injuries and wins in the background. Their box scores feed the usual standings, award races, development, record books and playoffs. Fast outcomes are approximate and have no possession replay. Sandbox rules, target-score games, four-point rules and exact minute assignments use full games.

Custom Career starts support ages 18–39, historical seasons, direct team signings or the draft, and standard, half-speed, accelerated or fixed offseason progression. Custom starts are outside the Career Legacy leaderboard. Weekly events and careers transferred from an existing Universe draft use their original setup.

The player OVR scale raises former fringe and role-player scores and compresses the middle of the range. Automatic scores of 85 and above keep their prior values. Manual OVR and underlying player attributes are preserved. Historical attribute calibration and Franchise's trade valuation retain their original units.

In the earlier calibrated balance, the size of the OVR adjustment gave ordinary players a modest increase in shot opportunities and effective shooting, ball security, passing, defense, and rebounding. Milestone Hunt configs saved with that balance continue to select it for games.

Across 720 paired detailed games per historical team, the scoring gap fell from 9.95 to 9.17 points per 36 minutes for Curry and Livingston, from 19.61 to 15.64 for Jordan and Longley, and from 6.23 to 5.81 for LeBron and Chalmers. Across the three teams, scoring averaged 120.41 points before and 121.02 after. These were simulated games with the same historical rosters, matchups, and seeds.

## Specialty stats and historical matchups

The shared five-on-five engine gives playmakers a better chance to create made shots and cut passing turnovers. On-ball defenders can disrupt more possessions, and strong rebounders get extra weight when individual recorded rebounding rates are unavailable. Detailed historical games steer players toward their recorded shot volume through pass decisions and shot opportunities. Hot streaks, historic performances, and explicit usage settings can still increase opportunities.

Historical starting rosters use their recorded offensive and defensive efficiencies and pace relative to their league. Both engines compare their own expected matchup margin with that historical context when enough data is available. Injuries and roster moves reduce its weight, and later simulated seasons use their active rosters. The simulation still decides the outcome possession by possession. Recorded wins and losses are used for the benchmark comparison.

The benchmark commands below compare the preceding specialist balance with the current one. New Milestone Hunts save the newer balance in their config. Older seeded hunts use the version saved with the run.

The comparison ran 7,298 games per engine and balance version over paired 1995–96, 2012–13, and 2015–16 schedules. It used fixed rosters, matching seeds, and injuries off. Stat errors include 1,048 player-seasons in Detailed and 801 in Fast with at least 400 recorded NBA minutes and appearances in both versions.

| Mean absolute error | Detailed before → after | Fast before → after |
| --- | ---: | ---: |
| Team wins against the real record | 5.73 → 5.19 | 5.97 → 3.76 |
| Player points per game | 2.08 → 1.87 | 1.15 → 1.12 |
| Player rebounds per game | 1.00 → 0.98 | 0.50 → 0.48 |
| Player assists per game | 0.52 → 0.54 | 0.50 → 0.44 |
| Player three-point attempts per game | 0.55 → 0.47 | 0.23 → 0.23 |

| Team | Detailed mean wins | Fast mean wins | NBA record |
| --- | ---: | ---: | ---: |
| 1995–96 Chicago | 67 → 72 | 60.5 → 61.5 | 72–10 |
| 2012–13 Miami | 64 → 58.5 | 74 → 66.5 | 66–16 |
| 2015–16 Golden State | 64 → 68.5 | 67 → 62.5 | 73–9 |

In Detailed, Michael Jordan went from 34.59 to 30.81 PPG against 30.38 recorded, and Stephen Curry went from 25.64 to 27.74 PPG against 30.06. In Fast, Dennis Rodman went from 15.80 to 15.30 RPG against 14.88. Two additional checks used one matched season in 2007–08 and 2017–18. Average team-win error fell from 6.93 to 6.60 and from 7.67 to 7.53 in Detailed, and from 6.87 to 5.53 and from 5.73 to 4.67 in Fast, respectively.

## Season accuracy and award voting (current)

New games use the `role-v5` balance with `season-v4` attributes. The change was measured by simulating full schedules with real rosters and comparing every total with the recorded season. One simulated season per cell, injuries off; real totals come from the bundled Basketball-Reference data.

| Detailed engine | 2018–19 NBA | before → after | 2023–24 NBA | before → after |
| --- | ---: | ---: | ---: | ---: |
| Points per team | 111.2 | 113.9 → 112.5 | 114.2 | 116.9 → 115.3 |
| Offensive rebounds | 10.3 | 13.3 → 10.4 | 10.6 | 13.1 → 10.6 |
| Blocks | 5.0 | 4.2 → 4.9 | 5.1 | 3.9 → 5.1 |
| Spread of win percentages | .144 | .199 → .152 | .161 | .198 → .159 |
| Average margin | n/a | 15.3 → 12.1 | 12.6 | 15.6 → 12.2 |
| Average team win error | | 6.7 → 4.7 | | 5.9 → 4.7 |

The Fast engine called 11.0 fouls per team in 2018–19 against 20.9 recorded and now calls 20.0. Its average player scoring error went from 1.33 to 1.15 points in 2018–19 and from 1.25 to 1.00 in 2023–24. In later simulated Career seasons the scoring leader had reached 50 to 63 points a game; he now finishes around 31 to 37.

`season-v4` rates speed, agility, strength, vertical, stamina, passing, ball security, shot blocking, steals and both kinds of defense from the season's own statistics, size and age. Automatic ratings from earlier models upgrade when a Franchise or Career save opens, unless the player was edited or has already developed. Cards (`CARD_HISTORICAL_ATTRIBUTES`) stay on `season-v3`, and 82–0, Draft Battle, League Hunt, PvP, Legend Challenges, Survival and Story Mode stay on `role-v4` (`CARD_GAME_SETTINGS`), so shared codes and boards rebuild identical games. Milestone Hunts use the balance and attribute model saved in their config. On an older balance they also keep the earlier award formulas and champions-only Finals MVP.

Award formulas were fitted on recorded ballots (MVP and Rookie from 1978, the others from when voting began or defensive records exist), with the panel simulated on real season statistics. The real winner also won the simulated vote in 36 of 48 MVP races (28 before), 20 of 43 Defensive Player (15), 43 of 48 Rookie (40), 26 of 42 Sixth Man (21) and 12 of 39 Most Improved (6). All-League picks matched 82% of real selections (78% before).

The Finals MVP panel has eleven voters who see both teams (`finalsMvp.ts`). Fed the real box scores, it elects Jerry West in 1969 and gives LeBron James about three of eleven votes in 2015 (four in reality). In simulated Finals the winner came from the losing team in 2 of 200 series with 1985 and 1996 rosters, 6 of 200 with 2005 and 2018 rosters, and 9 of 180 between generated teams.

```text
npm run bench:accuracy -- 1 2018,2023 detailed role-v5
npm run bench:seasons -- 2018 3 fast 3
```

## Overall scale and specialist ratings

Automatic OVR and potential use the new scale across rosters, scouting, player profiles, Career history, and Milestone Hunt. At the same ability, old 60 is new 40, old 80 is new 60, and old 100 is new 80. Individual attributes still use their existing scale. Manual OVR uses the entered value. Existing saves and new saves share the same stored units for progression, scouting, thresholds, and historical records.

The specialist model rewards a player's strongest group of related skills and gives smaller credit for a second strength. Shooting, creation, playmaking, perimeter defense, rim protection, screening, and rebounding all contribute. Real player profiles with standout rebounding on both ends receive additional credit. The detailed engine uses perimeter pressure on jumpers and stronger spacing, screening, and rim help. The Fast engine allocates shots using scoring ability and shot tendencies and applies defensive specialties to opponent shot quality.

New Milestone Hunts record the specialist rules with their seed. Earlier balance options remain available to saves that reference them.

In the three historical test leagues, specialization changed the underlying evaluation for 523 of 1,324 player-seasons beyond the scale conversion. It also changed 214 of 390 generated players. The 1995–96 versions of Dennis Rodman and Steve Kerr would be 52 and 51 on the new scale alone. Their specialist OVRs were 57 and 53. The 2015–16 version of Stephen Curry moved from a translated 77 to 78.

Each engine simulated 7,298 games per balance version with matched seeds. Average player scoring error was 2.09 → 2.08 points in Detailed and 1.14 → 1.15 in Fast. Average team win error was 5.63 → 5.73 in Detailed and 5.75 → 5.97 in Fast. The changes primarily separate player roles. The audit showed mixed changes in historical accuracy.

## Player impact rollout

Automatic OVR uses the shared skill model across historical, generated, and custom rosters. Shooting, creation, playmaking, perimeter and interior defense, and screening and rebounding can all contribute through a player's strongest group of related skills. Recorded seasons combine that skill rating with sample-weighted box plus/minus and evidence from rebounding and NBA honors. Players without a matching recorded-season profile use the skill-based model. Custom manual ratings use the entered value.

The detailed engine uses teammates' spacing, screening, and rim help on possessions. The background engine applies approximate lineup effects and the same recorded shot mix, passing and rebounding rates where available. Historical teams on automatic rotations start with a rotation based on recorded minutes and starts. Explicit rotation orders, coaching starters, minute settings and Milestone Hunt overrides take precedence.

The original rollout audit at commit `c732865` ran two schedules per season across every team in 1995–96, 2012–13, and 2015–16. Each engine simulated 7,298 games per balance version. Of 1,324 historical roster entries, 1,241 changed OVR. The generated league covered 390 players, with 227 OVR changes. For stat errors, the sample includes recorded seasons with at least 400 NBA minutes and at least one appearance under each balance. The detailed engine compared 1,048 player-seasons and Fast compared 713.

| Mean absolute error vs. recorded stats | Detailed before → after | Fast before → after |
| --- | ---: | ---: |
| Points per game | 3.27 → 2.09 | 3.52 → 1.18 |
| Rebounds per game | 1.55 → 1.00 | 1.40 → 0.52 |
| Assists per game | 0.80 → 0.52 | 0.83 → 0.54 |
| Three-point attempts per game | 0.88 → 0.54 | 0.85 → 0.24 |
| Regular-season wins per team | 7.45 → 5.63 | 6.75 → 5.75 |

In detailed games, the 2015–16 Warriors averaged 62.5 wins before and 64.5 after, compared with 73 in the NBA. Chicago moved from 72 to 69 against 72 real wins, and Miami moved from 70.5 to 61 against 66. Jordan's scoring remained high at 35.0 per game and Curry's remained low at 25.5. The audit used recorded player-season rates and fixed rosters, so it measures historical replay accuracy.

Run these commands from the repository root. The benchmark reports data coverage, standings accuracy, and per-game errors. Add a start year after the repeat count for one league. Use `generated` for a generated roster or `--fast` for the background engine.

```text
node node_modules/rolldown/bin/cli.mjs scripts/bench/overallImpact.ts --platform node --file node_modules/.cache/bench/overall-impact.mjs --log-level silent
node node_modules/.cache/bench/overall-impact.mjs 2
node node_modules/.cache/bench/overall-impact.mjs 2 --fast
node node_modules/.cache/bench/overall-impact.mjs 2 generated
```

## Historical calibration trial

The historical replay uses the archive's player-season minutes, starts, and rates to set the rotation, shot mix, playmaking, and rebounding. Attempts, makes, assists, and rebounds still resolve through possessions. Defenders, fatigue, streaks, and shot context can change each result. We checked the common rules with 2007–08 Boston and 2017–18 Houston. After an initial validation run on Golden State, Chicago, and Miami, we reduced how strongly shooting volume steers possessions and reran the comparison with fresh seeds. The validation uses tracked players' real season rates as inputs and measures how closely the engine reproduces known seasons. Forecast accuracy would require prior-season inputs.

The updated OVR uses historical box plus/minus, with bounded adjustments for exceptional rebounding and All-Defensive and All-Star selections. It blends in a smaller simulated replacement effect. Four same-position rotation players near −2 historical BPM serve as replacements at their actual ratings. The replacement stays in the original rotation slot. Less certain simulations carry less weight, and historical scores are capped at 99 to keep 100+ available for exceptional custom players. The calibration is available through the detailed-engine benchmark.

Each row below uses eight paired runs of CourtVision's 82-game schedule with fixed rosters and injuries disabled. All versions use the same generated opponents and home and away fixtures.

| Team | Before, average wins | Calibrated, average wins | Actual NBA record |
| --- | ---: | ---: | ---: |
| 2015–16 Golden State | 62.25 | 66.50 | 73–9 |
| 1995–96 Chicago | 71.38 | 69.13 | 72–10 |
| 2012–13 Miami | 72.13 | 65.38 | 66–16 |

The Boston and Houston checks used four paired seasons each with the same seed offset. Boston moved from 62.25 to 61.00 mean wins against 66 actual wins. Houston moved from 62.75 to 68.25 against 65 actual wins.

| Player and stat | Before | Calibrated | Actual |
| --- | ---: | ---: | ---: |
| Stephen Curry points | 20.24 | 26.91 | 30.06 |
| Stephen Curry 3-point attempts | 6.71 | 10.23 | 11.22 |
| Klay Thompson points | 21.56 | 27.05 | 22.14 |
| Draymond Green assists | 3.58 | 6.34 | 7.38 |
| Michael Jordan points | 27.53 | 35.09 | 30.38 |
| Dennis Rodman rebounds | 6.65 | 15.88 | 14.88 |
| LeBron James points | 23.77 | 27.25 | 26.79 |
| Chris Bosh points | 10.42 | 12.69 | 16.65 |

Across all 12 tracked players, mean absolute error per game fell from 3.72 to 2.43 points, 1.59 to 0.49 rebounds, and 0.85 to 0.55 assists. Minute error fell from 4.01 to 0.91 and 3-point-attempt error fell from 0.98 to 0.86. Scoring overshoots for Jordan and Thompson and undershoots for Curry and Bosh demonstrate the remaining shot-allocation error. Team wins moved closer for Golden State and Miami, and farther away for Chicago.

| Player | Current OVR | First trial | Calibrated trial |
| --- | ---: | ---: | ---: |
| Stephen Curry | 91 | 130 | 99 |
| Draymond Green | 65 | 82 | 85 |
| Shaun Livingston | 61 | 95 | 56 |
| Michael Jordan | 92 | 125 | 98 |
| Dennis Rodman | 67 | 86 | 74 |
| Steve Kerr | 65 | 91 | 71 |
| LeBron James | 92 | 130 | 99 |
| Chris Bosh | 67 | 91 | 63 |

The calibration trial was measured at commit `2f54c5e`.

## First impact-based OVR trial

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

The first trial was measured at commit `0ea00b4`.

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
