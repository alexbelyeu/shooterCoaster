# State of the game

_Rewritten by the Director on 2026-12-28 (eleventh weekly run, playtest on `main` @ 3e1ad857). The
Director rewrites this weekly; the Maintainer edits it when fixing things._

## Summary

Week 10 (21 – 27 Dec) and Monday morning landed **about 390 commits**. The game is much richer and in good health: on all ten
levels, desktop and upright phone, the chain holds and the boss falls. Nobody outside the studio has played it: 5 visitors in
the last measured week, no replay from Alex since 16 Dec. **M4 waits only on Alex (#2203). M5 "Ready to show" is one week in.**
Week 11 adds no new systems (decision 2026-12-28).

Weak spots:
- **A first ride is crowded.** A brand-new save meets six kinds of call in twelve seconds on level 1, four of them at once at
  10 s (#2966), and a score card with a dozen things on it (#2969).
- **No real phone has been measured.** The telemetry migrations never ran; #2967 goes round them.
- **`main` goes red after merges**: 20 `CI verify failed on main` issues between 21 and 28 Dec. At least ten repairs were two PRs that each fit a
  bundle ceiling and together didn't; the ceilings now have room (#2943).
- **No W52 report or metrics yet** at 16:20 UTC on Monday; W51's also came later in the day.

## What exists

### Levels (`src/levels/configs/`, `shippedLevels.ts`)

Every level runs 60 s on `levels/pacing.ts` and has: a boss whose fall ends the run, a 10 s flyover kept clear of scenery
(#2810), a ride-kit spline, a station and a car of its own, three medals, a Hidden Gold, set pieces, scenery that answers a
shot, a Showstopper, a prize gun and a trick of its own, a champion halfway, an encore for beating the boss early (level 1 has its prize balloons), a rare
visitor, an answer to a long chain, its own score and cues, and a Night Ride (levels 7 and 10 turn the lights up instead).

| Level | Director's playtest, 28 Dec | Open now |
|---|---|---|
| 1 Theme Park | strong and busy from the first second; the Blimp fight is over a real park | crowded calls on a first ride (#2966) |
| 2 Desert | the buried city and the scarab are the best middle of any ride | the scorpion is out of frame for 5.1 of 17.6 s on desktop (#2973) |
| 3 Ocean | strong all through; the Kraken fills the end | — |
| 4 Antarctica | walrus, Mammoth and Yeti read well | "Shatter!" everywhere (#2970) |
| 5 Inferno | violet finale and the Titan are strong | inside the volcano: a red wall and two black posts (#2949, in progress) |
| 6 Climbing Gym | the Flame, the rat and the Medusa read; holds and chalk are still the busiest picture of the ten | Medusa on a phone (#2950, PR #2972) |
| 7 Neon Metropolis | Lockdown and Grid Down are great; the black void at 50 s is fixed since (#2962) | "Blind!" (#2970); one picture for 7.0 s on a phone when measured |
| 8 Jungle Ruins | good; the pale Guardian in his dusk reads | vine arches, one picture for 5.0 / 6.2 s (#2951, waits on #2943) |
| 9 Sky Harbour | the weathercock and the Fortress read; the end is one picture for 7.2 s, fixed since (#2961) | "Read the Wind!" (#2970) |
| 10 Haunted Mine | bats, matriarch, crystal gate and Wyrm read in the dark | "Echo!" and "Quiet!" (#2970) |

Modes: campaign with an ending, Night Ride, Daily Run (all ten worlds and a house rule a day from 1 Jan 2027, a week's stamp
card), Boss Rush, Grand Tour, called house rules and dares (Mirror Ride, Full Steam, One Chain, Small Game), pass the gun, two
guns at once, "beat me" links. Prize booth, gun finishes, spotter's book, race your best. Settings add Stand-out targets.

### Systems

- **Track**: v2 splines and the ride kit (`src/track/elements/`), the `rideComfort.ts` gate, breakable spans, a station and a
  car per world.
- **Spawning**: waves are placed for the rider's view, upright phones included. The rules sit in `EnemySpawner.tsx` (990 lines)
  and `spawnPlacement.ts` (1,392): #2971.
- **Combat**: chain, trick shots, Showstopper, prize guns; a hit on a boss or a set piece keeps the chain; stars at 0.08 / 1.4 /
  4 x `maxScore`.
- **Audio**: a score and cue set per world; music that grows with a chain on 1, 3 and 7; night versions on 1, 2 and 3. Eight
  `Listen:` issues wait on Alex; everything in them has shipped.
- **Gates**: PR smoke shards and a pacing job per level a PR changes; a stranger's first visit has ceilings; the ride review does
  desktop, `--phone` and `--night`, with "same picture" and "one target or none" figures.
- **App / backend**: PWA and offline, leaderboard, Daily ghost, recovery from a stalled load or a lost WebGL context. Telemetry
  dead until `supabase/migrations/0002` and `0003` run.

## Numbers

Measured 28 Dec on `main` @ 3e1ad857 in a cloud session (software GL: frame ms is relative only). 6,283 unit tests, lint, build
and bundle green; Lighthouse 100 / 100 / 100 (SEO, accessibility, best practices).

- Startup 290 KB gz (ceiling now 296). Shared JS 496.3 of 496.5; #2959 frees 1.8 KB. Total 839 (ceiling now 856). Largest
  chunk 103 of 260. Worlds 28.5–53.3 KB, each with 1.5 KB or more under its new ceiling.
- First visit, link to first kill: 46.6 s desktop, 48.7 s phone here, of which about 29 s is loading on software GL.

Ride review, desktop / upright phone, seed 1337, 3 hits a second (`npm run review:table`). No chain lost and every boss beaten on all twenty rides:

| Level | Nothing shootable | Killed | One target or none before the boss | Longest same picture | Fight with one target or none |
|---|---|---|---|---|---|
| 1 | 5% / 4% | 67% / 67% | 11% / 14% | 4.2 s / 4.8 s | 15% / 12% |
| 2 | 2% / 4% | 63% / 54% | 2% / 13% | 3.8 s / 5.2 s | 16% / 22% |
| 3 | 1% / 3% | 55% / 53% | 6% / 13% | 3.8 s / 3.8 s | 16% / 22% |
| 4 | 2% / 4% | 58% / 54% | 7% / 15% | 3.8 s / 4.2 s | 13% / 17% |
| 5 | 3% / 4% | 70% / 70% | 12% / 14% | 4.4 s / 5.0 s | 11% / 13% |
| 6 | 1% / 6% | 77% / 70% | 7% / 14% | 4.8 s / 4.6 s | 0% / 18% |
| 7 | 5% / 4% | 67% / 65% | 19% / 14% | 3.8 s / 7.0 s | 12% / 4% |
| 8 | 3% / 3% | 55% / 55% | 15% / 16% | 5.0 s / 6.2 s | 6% / 10% |
| 9 | 1% / 2% | 67% / 66% | 9% / 15% | 7.2 s / 7.6 s | 0% / 14% |
| 10 | 2% / 5% | 64% / 62% | 5% / 15% | 4.8 s / 5.4 s | 18% / 26% |

Real players, W51 (`docs/marketing/metrics/2026-W51.md`): 5 visitors, 6 starts, 2 finishes, 0 shares. No public post yet
(held until M4, #610).

## Known bugs and problems (ranked)

1. **Production nightly** (#1203, `agent:prod-broken`): red every night from 23 to 31 Dec, on different steps. The 31 Dec run (production @
   d252374f) finished all its parts for the first time and had three red checks: `mobile-level1`'s pause card (fixed by #3251), `race` and `wave` (#3250).
   All three pass on `main` and are in the 1 Jan deploy (ab8c75d5), so the 1 Jan nightly is the next that can go green. M5 asks for three green nights running.
   Why `level2`'s results reveal was slow on 29 Dec is still not known; a red run now lists when each step came.
2. **Telemetry dead**: no errors or frame data from real players.
3. **The JS budgets are full** (1 Jan, `main` @ cc6b9e04, bytes left): `world-gym` 0 (87 with #3315), `world-sky` 4, `world-jungle` 21, `world-mine` 75,
   `world-city` 79, shared 99. #3312 merged with one byte free and turned `main` red by 2 (#3314): other chunks' hashed names move a gzip size by a few
   bytes; #3316 makes the merge gate allow for it. A PR that adds code to these has to cut some. Raises are the Director's.

## Tech debt / architecture notes

- `EnemySpawner.tsx` and `spawnPlacement.ts` (above).
- Two issues carry the `studio-status` label (#57 live, #78 stale since 23 Oct).
- One React component + `useFrame` per enemy for most types (#294's follow-ups, parked).
- The build's custom minifier steps (names, shaders, getters, error prose) are many; each can hide a bug the unit tests don't
  see (#2959's `unsafe` trap). No more of them for bytes alone.

## Half-done

- Night moves for bosses: levels 3 and 6 in progress (#2948), six more after (#2952).
- Growing music on seven worlds (#2742) and night music on five (#2521), both held for Alex's ear.
- Alex's sign-off and theme picks (#2203, #1436).
