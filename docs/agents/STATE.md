# State of the game

_Rewritten by the Director on 2026-12-14 (ninth Director run, `main` @ a17d4fb3). The
Director rewrites this weekly; the Maintainer edits it when fixing things._

## Summary

Week 8 (7 – 13 Dec) merged ~45 commits, all of them by 12 Dec 07:14 UTC. It worked through Alex's 7 Dec playtest:
his notes on levels 1, 4, 6 and 7 are all on `main` (#1737, #1738, #1745, #1746, #1751–#1753). Level 9 got its
dressed islands (#1754), the clouds parting (#1400) and a new score (#1757). Level 10 got its new score (#1758).
Level 8 got Overgrowth and Swallowed, level 5 the Titan's surge and the Overflow, and level 7 repair drones.

**Then the studio stalled at the merge gate.** Since 11 Dec ~10:40 UTC, every `pull_request` CI run has been
cancelled a few seconds to minutes after it starts. The check runs say "The run was canceled by @alexbelyeu", and
nothing in the repo sends that request (#1829). Runs on `main` aren't affected. `main` has been red since 12 Dec
(#1812) on `world-sky`'s bundle budget (26.1 KB gz over 24, #1820). Its fix (#1822, carried by #1827 with the
level 7 smoke fix #1826) can't get a `verify`. **Nothing has merged since 12 Dec.** Sixteen finished PRs wait,
most of them already QA-approved or held only by a budget. Neither the Reporter's W50 report nor the Marketer's
W50 metrics exist yet this Monday.

## What exists

### Levels (`src/levels/LevelRegistry.ts`, `shippedLevels.ts`)

Every level: 60 s, waves on `levels/pacing.ts`, a boss at ~40 s whose defeat ends the run, a 10 s intro tour, a
ride-kit v2 spline, three medals and a Hidden Gold, set pieces from #1347, an enemy behaviour of its own (#1607)
and its own score.

| Level | On `main` | Waiting to merge (PR) | Next |
|---|---|---|---|
| 1 Theme Park | Blimp clear of the ground, turf lawn, Runaway Wheel, the tow | balloon animals (#1632, approved) | #1463, #1677 |
| 2 Desert | Scorpion in its sinkhole, carrion crows, whip drum | dune slip (#1553), its rumble (#1585, approved) | #1749 (scorpion open to shots) |
| 3 Ocean | Kraken Dragged Under, Free the Whale, Rogue Wave | the Maelstrom (#1563, approved), its roar (#1594, stacked) | #1747 (Kraken always visible), #1748 (water) |
| 4 Antarctica | score in band, Yeti opens with a throw, shelf break | — | #1385 (the Yeti Boards), now ready |
| 5 Inferno | Titan's surge, crown 15 hp, the Overflow | Titan weak points (#1819, approved) | — |
| 6 Climbing Gym | rats on the mats, chalk, Medusa snakes-only, crash pads | the catch (#1704, approved) | #1475 (alarm sound), #1627 |
| 7 Neon Metropolis | hits ≤ targets, as demanding as the rest, repair drones | drone cleanups (#1813) | — |
| 8 Jungle Ruins | Overgrowth, Swallowed, rope bridge | the Bloom (#1542, approved; needs world-jungle 29) | #1504 (pacing share), #1612 |
| 9 Sky Harbour | dressed islands, clouds part, thunderheads, new score | **Kite Fortress boss** (#1795) | #1531, #1555, turf (new) |
| 10 Haunted Mine | ride, geode and lake, Echo, roosts, miners, new score; **boss still the Blimp stand-in** | **Mine Wyrm** (#1718, approved; needs themePark 21), Ghost Shift (#1817) | #1756 (Echo without strobes), floor (new), Geode / Coil |

Modes: campaign, Night Ride (levels 1–6 at 3★), Daily Run (levels 1–3; all ten filed this week), Boss Rush (every
level's boss, from the registry), the Grand Tour. Settings already have aim-assist strength and a large crosshair
(#1286). Reduced camera motion is waiting in #1824 (approved).

### Systems

- **Track**: every level on v2 splines; the ride kit (`src/track/elements/`, `rideV2.ts`, `mechanics.ts`),
  `rideComfort.ts` gate, breakable spans (level 9).
- **Gates**: the PR smoke as shards plus a `pacing (<level>)` job per level a PR changes. The pacing jobs are
  packed by measured time (#1739). Ride-less shards are scaled by a render probe (#1804). The e2e hook is split per
  mechanic (#1621).
- **Enemies / bosses**: 20+ enemy types in `docs/art/ENEMIES.md`'s style (the scorpion and snow family redrawn,
  #1798); nine bosses on `main` (level 10 borrows the Blimp until #1718).
- **Audio**: a score of its own for every world; levels 9 and 10 rescored after the playtest. Ambience beds
  (#1818) and world cues (#1765, draft) are waiting.
- **App / backend**: PWA and offline, remappable input, haptics, leaderboard with Daily ghost. **Telemetry still
  dead** until Alex runs `supabase/migrations/0002`/`0003`.
- **Automerge**: re-runs a cancelled `verify` up to twice (#1771), then gives up. That is why the approved PRs sit.

## Numbers

Measured 14 Dec on `main` @ a17d4fb3 in this sandbox (SwiftShader; frame ms relative only). The full smoke doesn't
finish in a Director session. Build green. `check:bundle` **red**:

- `world-sky` 26.1 KB gz against 24.
- Shared JS 529.1 / 530.
- Startup 321 / 321.
- Total 771 / 802.
- Largest chunk 125 / 260.

| Scene (ride at 10 s) | Draw calls | Triangles | Enemies on screen / readable / largest px | avg frame ms |
|---|---|---|---|---|
| level9 | 38 | 204,663 | 16 / 16 / 38 | 195 |
| level10 | 42 | 174,803 | 52 / 48 / 48 | 159 |

Both shards PASS. Level 9's 10 s shot shows the harbour town, the docks and kite raiders against a peach sky; the
island ground under them is still one flat green. Level 10's shot reads in the dark (red-rimmed bats, lantern
headframe), but the cave floor is a flat dark plane under the track. For the other levels, see the 30 Nov
figures in git history (`git log -p docs/agents/STATE.md`).

## Known bugs and problems (ranked)

1. **PR CI cancelled from outside the repo** (#1829, `needs-alex`): from 11 Dec every PR's `verify` was cancelled
   ("canceled by @alexbelyeu", likely a tool on his token). On 16 Dec #1858's PR run went green (06:36Z), and
   fresh runs for the eight approved or blocked PRs were queued at 06:58Z. If those are cancelled too, it is still on.
2. **`main` green again** since #1858 (16 Dec 06:45Z, `21c206dd`), which merged #1827 and #1852 together with #1822's
   budget. #1822, #1827 and #1852 are closed as superseded. Production deployed `21c206dd` (deploy check green). The
   first nightly on it (16 Dec, run 49851196558) was still red: `weather level4` is a smoke bug (whole-second ride
   clock, fixed by #1914), and on 17 Dec the Maintainer could not reproduce `hidden-pause`, level1's results or Copy
   link locally on `main`. Still open: `mobile-level1` (portrait settings card past 390x844) and "results screen not
   shown" on levels 3, 6 and 7. The 17 Dec nightly is the first on `5f90601d`; what stays red there gets its own issue.
3. **Budgets** this run settles: world-jungle 27 → 29 for the Bloom (#1828) and world-themePark 19 → 21 for the
   Blimp folding into its chunk (#1836), both applied by their PRs. Shared JS stays 530. The world cues (#1764)
   fit once the Mine Wyrm takes the Blimp out of shared JS.
4. **Level 3's Kraken fought unseen** (#1747) until the Maelstrom (#1563) lands.
5. **Level 10's strobing Echo rings** (#1756) wait on the Mine Wyrm.
6. **Telemetry dead**: no real-player frame data for M4's phone criterion.

## Tech debt / architecture notes

- Mechanics still edit `LevelRegistry` (#1726, blocked); score limits from per-mechanic sources are in PR #1816.
- `budgets.json`'s `_comment` fields are long histories; they should say what each field means.
- Two issues carry the `studio-status` label (#57 live, #78 stale since 23 Oct).
- One React component + `useFrame` per enemy for most types (#294, parked).

## Half-done / placeholders

- Level 10's boss is the Blimp until #1718. The Singing Geode (#1413) and the Coil (#1414) wait on it.
- Level 9's boss is the Storm Roc until #1795 (the Kite Fortress); #1796 (kite raiders from the fortress) follows.
- Level 3's Maelstrom roar (#1594) is stacked on #1563's branch.
- The sound revamp's last pieces are the ambience beds (#1818) and world cues (#1765). Alex still has to pick
  themes for levels 8–10 on #1436.
