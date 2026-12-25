# Milestone Hunt implementation report

## Player features

- Open **Play → More modes → Milestone Hunt**. Pick an NBA player, select a historical season version, and preview their ratings, position, team and attributes. Setup includes injury, pace, trade-difficulty, schedule-length, seed, and worker controls. Career & league setup also lets you choose a starting age, team, season, and offseason progression rate while using the selected version’s ratings.
- Configure one to ten milestones for a regular-season game, season, playoff run, playoff game, playoff series, or career. Comparisons support five operators. Conditions within a group use AND, and groups use OR. Averages and shooting percentages can require minimum samples.
- Independent Hunts can meet goals on different attempts and stop evaluating a goal after its first success. Combined Hunts use the largest required scope and require one valid timeline containing all goals. Fixed samples keep testing all goals to measure a rate. Results give the first success, applicable stats, best eligible miss, and the attempt seed. Wilson 95% intervals appear after a completed fixed sample with at least 100 evaluations.
- Each result card also shows the latest eligible result and the next closest attempt. The comparison uses the milestone's conditions, including exact targets and upper bounds. Checkpoints and hunt history keep these results for inspection.
- Hunts support pause, resume, stop, restart, and a fixed sample of up to 10 million attempts or no attempt limit. The dashboard refreshes every 250 ms and shows in-flight progress at season boundaries. History and checkpoints live on the device. The game keeps up to 12 finished hunt summaries, and can rebuild game box scores from their seeds. The browser writes no hunt attempts to Supabase.
- **Unrealistic** opens optional controls for the selected player. Choose the original rotation, bench (10–18), sixth man (20–28), starter (30–34), superstar (36–40), or custom (1–48) regulation minutes. Usage and three-point settings change opportunity and shot selection. Fatigue can be disabled for the selected player. Injuries, foul-outs, and overtime can alter final minutes.
- New hunts default to Career’s **Fast** league simulation for season, playoff and career pursuits. It uses detailed games for the selected player’s team and the postseason. Other regular-season games generate box scores for standings, development, and awards. Full remains available for detailed league games across all teams.
- **Lightweight simulation** is on by default and can be used with either league setting. It skips commentary, replay annotations, league record-book updates, teammate assist histories, and unrelated milestone calculations. It keeps the compact box-score and development data required by rotation reviews, injuries, progression, awards, and playoffs. A permanent career target such as 10,000 points can finish during the career. Goals that depend on a final average, rank, Hall of Fame decision, or retirement age still use the completed timeline.
- Desktop hunts can request one, two, four, eight, or sixteen workers. Browser-reported hardware and memory constrain the pool. Touch-first browsers use one worker. Workers take independent attempts as they become free, and results are committed in seed order. The NBA history asset downloads once per page and the hunt runs on the device.

## Performance benchmark

Timings are single-worker Node 22.22.2 measurements on an Intel Core i5-14400F. Both builds used the same seeds, rules, and fixtures. Timing starts after fixture creation. The old build is Update 51 commit `7481dfa`, which ran the detailed engine with its normal logs. The new build uses the headless engine. Values exclude browser and worker startup, history-file loading, and parallel throughput.

| Workload | Runs per build | Before | Rapid | Less wall time |
|---|---:|---:|---:|---:|
| Individual games | 200 | 14.23 ms/game | 12.76 ms/game | 10.3% |
| 8 teams, 14 games per team, plus playoffs and awards | 3 | 2.15 s/season | 2.00 s/season | 6.9% |
| 4 teams, 6 games per team, late-career timelines | 3 | 3.60 s/career | 3.29 s/career | 8.6% |
| 30 teams, 82 games per team, plus playoffs and awards | 1 | 29.07 s/season | 25.55 s/season | 12.1% |

The full season ran 1,315 regular-season and postseason games in each build. The career fixture starts a generated player at age 33 and follows retirement. A rookie's full-length historical career needs much more work. The 1 ms game, 50 ms season, and 500 ms career targets remain unmet.

The V8 profile concentrated time in the possession loop and showed recurring allocation and garbage-collection costs. The new path skips replay annotations and retained possession logs, precomputes game-level player factors, reuses on-court lookups, and copies each attempt's schedule once. Season and career attempts retain the box scores needed by coaching evidence, injuries, regular-season awards, team statistics, playoff awards, and offseason development. Independent attempts can run in parallel, with fewer workers for full timelines and a one-worker cap on touch-first devices.

To reproduce, bundle `scripts/bench/milestoneBench.ts` with Rolldown's Node platform and run it with `rapid --full`. Baseline timings come from running the same script with `baseline --full` against a checkout of `7481dfa`. Use Node's `--cpu-prof` to collect a CPU profile.

## Statistical accuracy and verification

- The detailed and rapid paths produced identical output across 256 paired seeds for both teams' complete box scores, injuries, and final fatigue. This comparison checks the whole distribution within the sample, because every paired observation matches exactly.
- Three seeded rollover timelines, each sampled for three seasons, matched team and player states, coaching and training development, standings scores, injuries, records, awards, retirement records, and contracts.
- Additional tests cover actual historical player loading, deterministic box-score reconstruction, playoff qualification and retirement, multi-scope hunts, minimum samples, impossible bounds, and fixed-sample confidence intervals.
- Browser verification used the actual website and workers. A 1995–96 Michael Jordan scoring run completed and reconstructed both box scores. At a 390 px viewport override, the setup fit without horizontal scrolling. A 10-game season hunt paused, restored after reload, resumed, and completed. Mobile layout was checked on desktop hardware.
- TypeScript and production builds passed. Across the two regression runs, 128 tests passed. The existing league analytics test for offseason rating deltas failed identically on the original Update 51 commit and on this change. The standard detailed-engine benchmark retained checksum `953005102` across the original and updated source.

## Files changed

- Entry point and release notes in `src/App.tsx`, `src/menu/modeCatalog.ts`, `src/components/menu/PlayHub.tsx`, and `src/components/DevExpansion.tsx`.
- Player setup, milestone form, dashboard, results and styling in `src/components/milestone/`.
- Player versions and settings, rule definitions, evaluation, worker coordination and storage in `src/milestone/` and `src/workers/milestoneWorker.ts`.
- The headless execution path in `src/simulation/autoPlay.ts`, `src/simulation/league.ts`, `src/simulation/playoffs.ts`, and `src/simulation/engine/{game,matchups,possession}.ts`. Historical data loading in `src/history/nbaHistoryData.ts` accepts the same static asset URL in module workers.
- Benchmark and regressions in `scripts/bench/milestoneBench.ts` and `src/tests/milestoneHunt.test.ts`.

## Remaining limitations and optimization opportunities

- Pause and resume preserve completed attempts. A partly simulated attempt restarts from its seed when resumed. Restart begins a fresh hunt with the same settings and seed. A career can finish early when every active condition group has already exceeded a counting-stat upper bound. Full-length careers can take minutes, and each individual career is capped at 55 simulated seasons. Hunts offer timed limits up to 24 hours and a No runtime limit option. The attempt limit and stop rule can end a hunt independently.
- Career totals and awards count the simulated seasons. Hall of Fame evaluation and league all-time ranks include prior real career history where the selected version has it. Individual-game attempts start with the opening roster and use a matchup from its schedule. The game count covers scheduled games, play-ins and playoffs.
- Browser history and replay seeds are local to the device. Exact seed replay also depends on the underlying dataset and engine rules remaining compatible.
- The highest-value next optimization is to profile and reduce allocations in the rotation and possession-stat loops. A second opportunity is to accumulate compact season inputs for awards while retaining detailed equivalence tests, so the rapid path can release more box scores sooner. Actual throughput on a physical low-end phone remains unmeasured.

## Follow-up tuning

New hunts use seeded, game-local shot and usage variation. A player earns extra touches after a run of makes, and elite three-point shooters get occasional green-light games. Late rotations use more star minutes in close games and fewer in blowouts. Saved hunts keep their original settings for replay.

In 1,200 paired games with 2015–16 Stephen Curry and matchups from Golden State's schedule, the new profile produced 13 games with 20–25 three-point attempts and nine 50-point games. The standard profile produced none of either. Average points went from 21.96 to 21.41, average three-point attempts from 7.38 to 7.25, and average minutes in games decided by ten or fewer from 36.49 to 37.71.

The shared engine now reuses on-court lineups and matchups, updates fatigue in place, and copies each day's schedule once. On the same host, the standard engine benchmark dropped from 7.24 to 5.84 ms per game. The season segment dropped from 12.01 to 10.84 ms per game. Its seeded score checksum remained `953005102`, and a separate 56-game detailed replay comparison matched byte for byte.

## Lightweight mode and parallel attempts

The benchmark below compares Update 51 commit `7d42b76` with the lightweight path on the same machine with Node 22.22.2. It measures one worker and excludes browser startup and history loading. The full-season workload used 30 teams and an 82-game schedule. The career fixture uses 12 teams, a 20-game schedule, and a player starting at age 38.

| Workload | Games evaluated | Before | Lightweight | Elapsed time reduction |
|---|---:|---:|---:|---:|
| 240 single-game attempts | 240 | 2.06 s | 1.99 s | 3.4% |
| Three full seasons with playoffs | 3,935 | 28.72 s | 20.35 s | 29.1% |
| Four late-career attempts | 628 | 6.17 s | 4.77 s | 22.7% |

The seeded milestone checksums matched all three workloads, including season MVP, championships, scoring average, and retirement age. A separate 32-seed comparison matched both player box scores, injuries, fatigue, development evidence, and shooting feats. CPU time fell by 24.0% for the season fixture and 22.6% for the late-career fixture. The short single-game workload showed timing variation across runs.

In Edge, 1,000 historical single-game attempts took 7.03 seconds with one worker and 5.11 seconds with four, including worker startup. The attempts returned identical seeded results. The browser requested the history asset once and issued zero hunt requests to Supabase. This measurement covers one desktop and the tested game sample. The eight- and sixteen-worker settings depend on the device's capabilities.

In the baseline profile, the record book's insertions and garbage collection accounted for about 1.6 and 2.2 seconds of sampled time. Training and possession calculations remained major costs. The lightweight path skips the record book for milestone attempts, shares immutable play data, copies fewer training objects, caches background-player selection weights, and computes requested milestone statistics on demand. The numerical engine remains JavaScript. WebAssembly and a typed-array rewrite were deferred pending evidence that either would help the remaining hot paths.

To reproduce the workload, bundle `scripts/bench/milestoneThroughput.ts` with Rolldown for Node and run the bundle. Use `node --cpu-prof` to collect a V8 profile. Copy the benchmark script to a checkout of the baseline commit for the paired comparison.

Leaderboard views cache each page for 90 seconds and request only the fields they display. Reopening the same page and simultaneous consumers share the request. The public profile fetches retired-career stat lines when its career section opens. Automatic progress uploads send changed keys and career records for the server to merge, while ordinary screen visits share recently synced progress.

## Historic scoring nights and endgame tactics

New Milestone Hunts use a game-specific scoring profile. Makes earn more touches and a small make-probability bonus that fades after misses. Teammates look for players approaching 50, 60, 70 or more points or a historic three-point total. Eligible star scorers occasionally receive a green light for unusually high shot volume. Coaches extend shifts during exceptional performances, while stamina, recovery, injuries, foul trouble, and exact-minute overrides still affect playing time.

In the final three minutes of competitive games, stars and hot scorers get more of the offense. Trailing teams look for fast shots and lean on threes when an era has a three-point line. A trailing defense can foul the ball handler to stop the clock. When its team fouls stay below the penalty threshold, the offense keeps the ball. A penalty foul sends the ball handler to the line. [NBA foul and penalty rules](https://official.nba.com/rule-no-12-fouls-and-penalties/)

These rules apply to the selected player's games in Fast and Full hunts. Fast still uses the existing background engine for unrelated regular-season games. Detailed replays and lightweight simulations use the same seeded outcomes. Replaying an archived hunt uses the rules saved with it.

Each player below used 1,200 paired games with the same seeds and historical matchups.

| Player version | Points per game | Games with 50+ points | Games with 40+ field-goal attempts | Highest score |
|---|---:|---:|---:|---:|
| 2015–16 Stephen Curry | 20.99 → 21.15 | 2 → 32 | 0 → 22 | 53 → 97 |
| 2005–06 Kobe Bryant | 24.64 → 24.69 | 3 → 45 | 0 → 18 | 63 → 87 |
| 1961–62 Wilt Chamberlain | 32.36 → 35.15 | 63 → 215 | 0 → 9 | 67 → 91 |

Curry's games with 20–25 three-point attempts went from 12 to 21. Wilt attempted zero threes in both samples. Bundle `scripts/bench/milestoneScoring.ts` with Rolldown for Node to reproduce the comparison.
