# CourtVision Update 51 | Watch Mode

## Live playback and ball timing follow-up

This section covers the changes after `125450b`. The earlier overhaul and its benchmarks are preserved below. The Update 51 branch remains unreleased.

**Three full possessions.** The new 27.33-second clip uses fictional rosters, seed 298 and consecutive game log entries 209–211. The Lakers start with the ball. At 0:06 Dre Collier blocks Jules Tucker, then comes away with the rebound. Miami runs the break and Jules Wilkes dunks at 0:15. Los Angeles inbounds, runs a pick and pop and finds Tucker for a contested three at 0:25. The score moves from 115–93 to 118–95. The 1280 × 720 H.264 export uses the shared replay timeline and the SVG drawing path for recording. All 1,640 frames decoded at 60 FPS. The export rate is independent of the measurements below.

### Live measurements

The tests ran the actual WatchGame component in a production-mode Vite harness in headless Edge on Windows. They used the original theme and application styles, broadcast camera, 1× speed and automatic slow-motion replay disabled. The phone profile uses a 390 × 844 CSS viewport, 2× pixel density and touch emulation. Desktop uses 1440 × 960 at 1× density. The phone profile runs on the PC processor. Physical handsets, battery use and thermal throttling remain untested.

| Same six-second window, seed 44 from cursor 160.12 | Desktop | Phone emulation |
| --- | ---: | ---: |
| Visible ball position changes per second, before | 30.5 | 31.4 |
| Visible ball position changes per second, after | 83.1 | 87.3 |
| Browser style work per update, before | 20.76 ms | 20.25 ms |
| Browser style work per update, after | 0.74 ms | 0.65 ms |

Position changes count distinct on-court coordinates observed on animation frames. A held ball or a ball that remains on one pixel can produce fewer changes than player frames. The old measurement read the SVG transform and the new measurement read the ball image draw coordinates. The pacing also changed between versions, so the instantaneous action can differ even when starting at the same log offset.

| Live playback during the three-play sequence, seed 298 | Desktop | Phone emulation |
| --- | ---: | ---: |
| Average court updates per second | 98.3 | 108.5 |
| Lowest complete one-second interval | 79 | 93 |
| 95th percentile interval | 16.6 ms | 11.3 ms |
| Intervals over 34 ms | 10 | 9 |

The longer run started at entry 209 and measured 27.2 seconds. It counted refresh callbacks with a new ball draw, including stationary positions. The browser was uncapped. The results show headroom for 60 FPS in this environment, with isolated long frames. Display refresh and physical device performance vary. Use **Camera & display → Show FPS** to measure committed replay updates during play. The optional counter resets on pause and stays hidden in Clean court.

### What changed

- `src/components/WatchCourt.tsx`, `WatchAthletes.tsx`, `WatchGame.tsx`, `watchLayers.ts`, `watchArt.ts` and `presentation/watchBroadcast.css` split live players and the ball into two transparent pixel layers on either side of the basket. The scoreboard and court remain in the existing style. Video recording, GIFs and browsers without canvas access retain the complete SVG path.
- `src/visuals/watchCamera.ts` pans the scenery separately from the moving objects. `actionSprites.ts`, `chibiSprite.ts` and `courtBitmap.ts` reuse the same poses, palettes and jersey shapes in both renderers. A bounded cache holds at most 64 images per sprite style. Each live surface is capped at 1,920 pixels wide.
- `src/simulation/courtBallistics.ts`, `courtMotion.ts` and `src/visuals/watchTimeline.ts` use the travel distance to a moving receiver and independently time each foul shot and recovery. Across 895 log entries and 2,722 passes, the median pass took 420 ms, down from 650 ms. For passes up to 70 court units the median fell from 649 to 215 ms. Free-throw flight fell from a median 2,877 ms to 920 ms. The median dead turnover ending shortened from 4,672 to 1,880 ms. The game engine and official results are unchanged.
- `src/simulation/courtTracks.ts` smooths a rare crossing in which a shooter and defender had to swap sides on the last step of a play. A separate four-game audit at 60 samples per second checked 511,951 frames and over 21 million player pairs. It found no non-finite ball positions, off-floor players, distances below 28 projected units or end-of-possession score mismatches.
- New and expanded tests in `src/tests/courtBitmap.test.ts`, `watchLayers.test.tsx`, `courtBallistics.test.ts` and `courtFootwork.test.ts` cover pixel parity, cache bounds, depth order at the rim, fallback and export behavior, passing, free throws and late crossings.

All 252 tests in the final 39-suite Watch Mode run passed. The live browser checks also exercised both player styles, zoom, the optional meter, the ball trail and skipping to the correct final score. The wider suite status below is from the earlier overhaul.

## Earlier Watch Mode overhaul

Branch `feat/update-51-universe` · Compared with `2d17e3c` · No production deployment or release change

## What to watch

In **Camera & display**, turn on **Clean court** to hide the score, names and event text. Follow the guard around the screen, the screener's turn toward the rim, and the defender recovering to challenge the finish. Turn the overlays back on to compare the live player strip with the recorded box score.

The accompanying 29.65-second clip uses fictional demo players in a simulated LAL–MIA game, seed 40. It covers three consecutive log entries, including a second chance on the same trip downcourt.

| Time | Look for |
| --- | --- |
| 0:00–0:10 | The post player seals, a defender blocks the shot and the offense recovers. |
| 0:10–0:18 | The ball goes to the corner for a contested three. The defense secures the miss. |
| 0:18–0:29 | An outlet starts the break. The guard uses a screen and the roll ends in a contested dunk. |

## How the replay works

1. **Read the game log.** New possessions retain the play choice already made by the simulation in `debug.playCall`. No new simulation random draw is needed. Existing logs can fall back to the recorded action, shot, participants and result. Missing positioning and handedness are inferred consistently for display.
2. **Plan the possession.** Size, position, shooting, handling and athleticism guide the screener, cutter and spacing. The playbook uses five-out, four-out, three-out, horns, isolation, post and transition spacing. A corner shooter can stay in the corner while another player screens. Help defenders can recover, switch, chase, go under or drop, with reaction timing tied to defensive skill.
3. **Move the players.** Curved paths anticipate crossings and preserve room for screens, box-outs and post contact. Players brake for turns, plant, pivot, shuffle and backpedal. Distance traveled drives the foot cycle. The existing pixel rigs use the same action cues for both sprite styles, including a braced screen, a roll with a target hand, a protected dribble, a shot gather and a landing.
4. **Move the ball.** Each live sample includes position, height, velocity, state and ownership. Passes move between hands. Flight time depends on distance and finish type. Blocks deflect the ball and misses lead to the credited rebounder or a dead ball. The same timeline drives shot release, rim and net contact, score changes, individual free throws, clock and audio cues.
5. **Present the action.** The camera leads the break and holds the shooter and basket in frame. Phones get a larger ball and an external score and player strip in portrait. Jersey numbers, labels, trails, Clean court and court volume are configurable. The scorer's table, crowd, benches, backboard and defensive chants react to play. Playback pauses when the document is hidden.

## Fixes found during playback review

- A receiver could take possession while still far from the ball. A pickup now follows the retrieval and a long inbound gets more time in flight. A separate 12-seed check covered 1,380 pickups with no transfer farther than 24 court units.
- A guard could cut through a screener between sampled positions. The path solver now checks the closest approach during the crossing and protects the endpoints.
- A second-chance shot could inherit a full clock. Replays now use the shorter clock where applicable. A legal heave can still be in flight at the horn.
- The live box could lag the score or show credit twice after seeking. Only events already visible are added to the preceding completed box. Scrubbing back removes the partial credit.
- On compact phones the ball was easy to lose. At 320 and 390 pixels wide its measured diameter grew from 4 to 6 and from 5 to 7 CSS pixels respectively.

## Evidence and performance

The browser comparison used the same seeded demo game (44) in headless Edge on Windows with a local Vite development server. The first five of 65 possessions warmed up the sampler. Each remaining possession supplied 90 frame samples. The two live counts below measure changes to the ball transform during a six-second playback window per viewport. They include browser and rendering work and can vary with machine load.

| Measurement | Before | After |
| --- | ---: | ---: |
| Median possession preparation | 3.2 ms | 3.7 ms |
| 95th percentile preparation | 5.9 ms | 7.9 ms |
| Mean cached frame calculation | 0.0473 ms | 0.0538 ms |
| 95th percentile cached frame | 0.1 ms | 0.1 ms |
| Elements in the Watch stage | 1,795 | 1,579 |
| Ball transform changes per second, 1440 × 960 | 15.51 | 16.21 |
| Ball transform changes per second, 390 × 844 | 16.16 | 18.26 |

The extra tactics, separation and ball calculations cost more per possession. Caching the static floor, actors and action cues reduces repeated work. The browser measurements do **not** establish smooth 60 FPS. The MP4 was rendered offline at 40 FPS, 1440 × 810, with 1,186 frames.

A separate Node benchmark isolates optional trail sampling. It compares the prior algorithm of four full frames with three ball-only samples **on the same updated engine**. Over 90 measured possessions after ten warmups, with 120 samples each, the median dropped from 0.2007 to 0.00994 ms per frame, about 95% less work for trails alone. The median ordinary cached frame took 0.0552 ms. Reproduce from the repository root with installed project dependencies.

```sh
node node_modules/rolldown/bin/cli.mjs scripts/bench/watchReplay.ts --platform node --file node_modules/.tmp/watchReplay.mjs --log-level silent
node node_modules/.tmp/watchReplay.mjs
```

## Verification

- **Simulation integrity.** With demo teams and injuries disabled, seeds 37, 44, 82, 88, 227, 505, 909 and 18 produced 1,778 logged possessions. Serialized game results matched the baseline across all eight seeds after excluding only the new play-call metadata.
- **Spacing and scores.** Four of those games (37, 44, 82 and 18) supplied 179,895 frames and 7,408,860 player pairs. The minimum projected distance rose from 27.83 to 29.06 court units. Samples below 28 units fell from one to zero. Neither version had off-floor positions or end-of-possession score errors in this sample. The check used `hypot(dx, 0.78 × dy)` at the feet. Sprite outlines can still touch during contact.
- **Browser checks.** Tested 1440 × 960 desktop, 768 × 1024 tablet, 390 × 844 and 320 × 640 portrait phones and 844 × 390 landscape. Checked score placement, court visibility, horizontal overflow, touch controls, pause and resume, previous and next possession, skip to final score, both sprite styles, zoom, labels, jersey numbers, Clean court, trails, sound controls and speeds from 0.5× to 8×. Reviewed rendered frames for the screen, rebound, block and dunk. The export check found ten players and the ball throughout the clip.
- **Final checks.** TypeScript project build, Vite build and theme palette verification passed. All 250 tests in 38 focused suites passed, including the new animation, inbound, ballistics, tactics, timing and legacy-log cases. Lint reported two existing React effect warnings in the highlight controls in `WatchGame.tsx`.
- **Wider suite.** During development, the full run passed 1,851 tests and failed 16. A separate clean copy of `2d17e3c` reproduced 15 failures. The remaining Deadline Day timeout passed on rerun. The regenerated palette fixed the theme check, and both suites passed in the final focused run. The entire suite was not repeated after those changes.
- **Unresolved baseline failures.** Fourteen failures across 13 other test files remain outside this change. They cover `aiFrontOffice`, `cloud`, `createAnything`, `franchisePlayers` (two), `leagueAnalytics`, `leagueHunt`, `publicProfileExtras`, `reboundBalance`, `rosterGamePlan`, `shootingBalance`, `shopSecrets`, `summerCamp` and `trophyRoad`.

## Limits and next checks

- The log records outcomes and participants. It lacks full tracking data, so exact routes, some moves and off-ball decisions are visual reconstructions. A timeout or substitution can still require a cut between lineups.
- Responsive checks used browser emulation. Physical phones, sustained thermal load and audible sound quality remain unverified. Sound activation, mute and volume were tested through the interface.
- The main remaining performance question is how much time physical devices spend painting sprites and compositing the arena. Profile those steps in a release build before changing the renderer or promising 60 FPS. The short headless runs cannot answer that question.

## Files changed

Paths in each row share the directory shown.

| Directory | Files |
| --- | --- |
| `src/simulation/engine` | `possession.ts` |
| `src/simulation` | `courtBallistics.ts`, `courtCoverage.ts`, `courtMotion.ts`, `courtOffense.ts`, `courtPlaybook.ts`, `courtProfiles.ts`, `courtTactics.ts`, `courtTracks.ts` |
| `src/visuals` | `actionSprites.ts`, `courtActions.ts`, `courtPresentation.ts`, `courtStride.ts`, `watchBox.ts`, `watchCamera.ts`, `watchTimeline.ts` |
| `src/components` | `WatchArena.tsx`, `WatchAthletes.tsx`, `WatchCourt.tsx`, `WatchGame.tsx`, `presentation/watchBroadcast.css` |
| `src/audio` | `courtAudio.ts`, `gameAudio.ts` |
| `src/theme` | `palette.gen.ts` |
| `src/tests` | `courtActions.test.ts`, `courtBallistics.test.ts`, `courtInbound.test.ts`, `courtTactics.test.ts`, `watchRealism.test.ts` |
| `scripts/bench` | `watchReplay.ts` |
| `docs` | `UPDATE_51_RELEASE.md`, `WATCH_MODE_51.md` |
