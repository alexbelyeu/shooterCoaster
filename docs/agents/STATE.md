# State of the game

_Rewritten by the Director on 2026-12-21 (tenth Director run, `main` @ a874b288). The
Director rewrites this weekly; the Maintainer edits it when fixing things._

## Summary

Week 9 (14 – 20 Dec) cleared the merge gate and then landed the most work the studio has done in one week:
**~200 commits on `main`**, 50 of them on 20–21 Dec alone. PR CI stopped being cancelled from outside the repo on
16 Dec (#1829), `main` went green the same day (#1812), and the sixteen finished PRs that had been waiting all merged.
Every note from Alex's 7 Dec playtest is on `main`, and so are both missing bosses: level 9's Kite Fortress and
level 10's Mine Wyrm. In the Director's playtest the ride step passes on all ten levels. **M4 is a release
candidate.** What it still needs is Alex's: his replay verdict, his theme picks and the telemetry migrations (#2203).

Weak spots this week:
- **Budgets at the ceiling.** Every world chunk is within 0.6 KB gz of its budget, and shared JS is 527.5 / 528. Week 9
  took fifteen Director budget PRs (#2204).
- **Flaky gates.** The per-level flicker ceiling and the pacing step's chain gate go red on PRs that don't touch the
  level (#2200, #2190's level8 flicker 10 over 9). Under the "no known flakes" rule these are P1 bugs in the check.
- **No W51 report.** The Reporter's W51 report and the Marketer's W51 metrics weren't in the repo at 16:00 UTC Monday.
  The last of each is W50.

## What exists

### Levels (`src/levels/LevelRegistry.ts`, `shippedLevels.ts`)

Every level runs 60 s on `levels/pacing.ts`. It has a boss whose fall ends the run, a 10 s intro tour, a ride-kit v2
spline, three medals and a Hidden Gold, #1347's set pieces, an enemy behaviour of its own (#1607), its own score and
cue set, a Night Ride (levels 7 and 10 are dark already) and a fairground station at GO (#2049).

| Level | Since 14 Dec | Open now | Director's playtest, 21 Dec |
|---|---|---|---|
| 1 Theme Park | tow readable (car set down, Blimp crashes beside), Hall of Mirrors glass, no hole at 29.6 s | — | a plain beige box beside the rails in the 10 s shot (#2208) |
| 2 Desert | light and a blue zenith, sandstone mesas and arches, the run ends on the scorpion's fall | scorpion windows central (#2176, PR #2190 approved) | open desert good; the canyon run is flat dark walls (#2209) |
| 3 Ocean | Maelstrom and roar, Kraken always visible, its head reads under the sea, water with whitecaps and foam | — | strong |
| 4 Antarctica | Yeti solid, lit and whole in frame; the Yeti Boards seen | Yeti hidden by a crest (#2192, PR #2194 approved) | strong (aurora, crystals) |
| 5 Inferno | Titan's weak points framed, caldera seen, no tunnel strobe | — | the 10 s shot is inside the lava tube: fine as a moment, empty as a showcase |
| 6 Climbing Gym | the catch, the Flame doused, lanternflies at ×10 landing face-on, Medusa's fall ends the run | — | **2 enemies on screen at 10 s (largest 18 px), 2 of 154 hit at 11 s** (#2205) |
| 7 Neon Metropolis | Big Screen at a glance, Grid Down relights districts, busy from the first second | flicker over its ceiling on CI (#2200, PR #2202 approved) | strong |
| 8 Jungle Ruins | the Bloom, leaves not paper, toucans drop clutches, lit "In the Dark!" shrine | Swallowed's maw parked for M5 (#2130, PR #2159 draft) | good |
| 9 Sky Harbour | grass on hills, **Kite Fortress** seen whole and beatable, raiders launch from it, sky mantas, Into the Storm | Fortress gap at 50.6 s (#2177, PR #2188 approved) | town and kites read; **cloud section blown out at ~19 s** (#2207) |
| 10 Haunted Mine | **Mine Wyrm** (falls, reads as scaled, the Coil), Ghost Shift, Echo without strobes, floor, cave lit | miners at 10 s (#2185, PR #2191 sent back) | reads in the dark; bats, headframe |

Modes: campaign, Night Ride, Daily Run (all ten worlds from 1 Jan 2027, #2125), Boss Rush, the Grand Tour. Settings
have aim assist, a large crosshair, reduced camera motion and remappable input.

### Systems

- **Track**: v2 splines and the ride kit (`src/track/elements/`), the `rideComfort.ts` gate, breakable spans, the GO
  station.
- **Gates**: PR smoke shards and a `pacing (<level>)` job per level a PR changes. The pacing step now gates flicker
  (#2059), a boss left standing (#2048), time after the boss (#2010) and the chain through a boss fight (#2193). The
  ride review (`npm run review`) prints score by source, enemy sizes and chain breaks. The nightly `deep` part is
  split in two (#2164).
- **Mechanics**: each level's mechanics register themselves (#1726, #1877); `LevelRegistry` no longer edited per
  mechanic.
- **Scoring**: one score scale; an escaped enemy is a miss (#2114); the combo holds through a boss's arrival and its
  fight (#2148, #2183). Stars are 20–25 % of `maxScore` for 1★, which real players mostly miss (#2206).
- **Audio**: every world its own score and cue set (#1765). Ambience beds are on `main`. Alex's picks for levels
  8–10, the tow mix and the Maelstrom's loudness are pending (#1436, #1961, #2000).
- **App / backend**: PWA and offline, haptics, leaderboard with Daily ghost. **Telemetry still dead** until Alex runs
  `supabase/migrations/0002`/`0003`.

## Numbers

Measured 21 Dec on `main` @ a874b288 in this sandbox (SwiftShader, so frame ms is relative only). Build green.
`check:bundle` green with no room left:

- Startup 319 / 321 KB gz.
- Shared JS 527.5 / 528.
- Total 833 / 836.
- Largest chunk 125 / 260.
- Worlds at 24.4–50.9 KB, each within 0.6 KB of its budget.

Ride step at 10 s (`node e2e/smoke.mjs --steps ride`). Every level PASSes:

| Level | Draws | Triangles | On screen / readable / largest px |
|---|---|---|---|
| 3 | 66 | 181k | 12 / 12 / 42 |
| 4 | 170 | 189k | 20 / 19 / 36 |
| 5 | 154 | 117k | 31 / 23 / 36 |
| 6 | 49 | 207k | **2 / 2 / 18** |
| 7 | 37 | 207k | 22 / 22 / 109 |
| 8 | 61 | 197k | 8 / 8 / 77 |
| 9 | 40 | **233k** | 16 / 16 / 38 |
| 10 | 40 | 179k | 51 / 49 / 48 |

Levels 1 and 2 were captured in the title + ride run, which hit its time cap before printing their lines. Level 9 is
the nearest to the 250k triangle gate.

Real players, W50 (`docs/marketing/metrics/2026-W50.md`): 11 visitors, 46 starts, 28 completes (61 %), **23 of them
at 0★**, 0 shares. No public post yet (held until M4, #610).

## Known bugs and problems (ranked)

_Updated by the Maintainer on 2026-12-25. Fixed since the Director's list: the flaky pacing gates (#2200, #2211), the
bundle ceiling (#2204, #2222), level 6's empty opening (#2205) and level 9's cloud white-out (#2207)._

1. **Production nightly** (#1203, `agent:prod-broken`): the 24 Dec run's only red step was `loadStall`. A WebGL context lost
   just as three first used a shader program threw `Cannot read properties of null (reading 'trim')`, in the game and not
   only in the check. Builds now read a lost context's null logs as empty (`scripts/threeCuts.mjs` `nullSafeInfoLogs`).
   The nightly runs the deployed commit, so it can stay red on this until a deploy has it. Levels 6 and 7's results
   screens, red on 23 Dec, passed.
2. **Telemetry dead**: no real-player frame data, so M4's phone criterion can't be measured.

## Tech debt / architecture notes

- `budgets.json`'s `_comment` fields are long histories; they should say what each field means.
- Two issues carry the `studio-status` label (#57 live, #78 stale since 23 Oct).
- One React component + `useFrame` per enemy for most types (#294's follow-ups, parked).
- The Director's budget decisions come one PR at a time. Decision 2026-12-21 stopped raises until #2204,
  which closed on 22 Dec.

## Half-done / placeholders

- Swallowed's maw (#2130, draft #2159) is parked for M5: world-jungle has no room (decision 2026-12-20).
- Alex's theme picks for levels 8–10 (#1436) and his M4 sign-off (#2203).
