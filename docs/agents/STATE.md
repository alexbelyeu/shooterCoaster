# State of the game

_Rewritten by the Director on 2026-11-30 (seventh Director run, `main` @ 06dcf2e). The
Director rewrites this weekly; the Maintainer edits it when fixing things._

## Summary

Week 6 (23–29 Nov) merged ~185 commits and finished most of what M4 can do before its last two worlds.
**Every ride 1–8 is a ride-kit storyboard**: the Theme Park (#883), the Desert with a dark ride into the
Pyramid and a jump gap between mesas (#892), the Ocean's glass tunnel (#893), Antarctica's ice cave and
glacier helix (#896), the Inferno's lava tube, drop inside the cone and a backwards fight (#898), Neon
Metropolis (#966) and the Jungle's first (#1013). **Level 7, Neon Metropolis, is content-complete**: the
night city (#881), traffic and animated signs (#964), billboard bots (#982), the elevated highway (#986),
the Helicopter (#967) and Alex's pick Neon Noir (#1151). **Level 8, Jungle Ruins, is a playable slice**
(#959) with toucans and a placeholder Blimp. Alex said on 25 Nov that every level felt too easy (#1058,
#1059): the pacing run now measures challenge (score share, bunching, boss time) and every level was
retuned so enemies spread, escape when unshot and bosses fight back; levels 1, 2, 4, 5 and 6 meet the
limits, 3 and 7 are still excused. The pacing gate sees only what the rider can shoot (#925) and levels
1–5 meet its 3 s / 10% / boss 60% targets (#937). Also shipped: medals (#904), Boss Rush (#1012), the
PWA with offline play (#1003), remappable keys and pad (#1002), phone haptics (#996), Night Rides for
levels 2–6 (#931, #997), the Daily ghost (#1043), worlds in their own chunks (#889) and **startup JS from
436 to ~360 KB gz** (#884, #979, #1028, #1115). Production deploys once a day now (#1015, #1047); the
nightly was red 26–28 Nov and green on 29 Nov.

Alex's verdicts that held M3 came in: the Neo re-run (#561, 25 Nov) shows **no frame over 50 ms in play or
the countdown**, and his 28 Nov gym note (the Tree to the end wall, #1119) is done. M3 is closed. M4
("ten worlds, every ride a thrill", due 8 Jan) needs level 8 finished and levels 9 and 10 built:
**Sky Harbour** (#1170) and the **Haunted Mine** (#1171), filed today.

## What exists

### Levels (`src/levels/LevelRegistry.ts`, `shippedLevels.ts`)

Every level: 60 s, waves on `levels/pacing.ts`, boss at ~40 s whose defeat ends the run (#961, #983),
a 10 s intro tour before Ready, a ride-kit v2 spline, three medals.

| Level | Biome | Finale | Pacing (budget) / challenge | Director's read |
|---|---|---|---|---|
| 1 Theme Park | themePark | Golden Blimp (to brief, #872) | 3 s / 10% / 60%; meets | The first 10 s show a wide flat green plain in the foreground and the balloons in one clump ahead: the first impression is emptier than the title world (#1192) |
| 2 Desert | desert | Giant Scorpion (to brief) | targets; meets | Dark ride into the Pyramid, jump gap, the twists back (#1092) |
| 3 Ocean | ocean | Kraken | targets; **challenge excused** (#1186) | Glass tunnel, whale, sea arch corkscrew |
| 4 Antarctica | arctic | Yeti, now arriving on the ride with skuas (#1146) | targets (exactly 10%); meets | Ice cave, aurora crest, glacier helix |
| 5 Inferno | volcanic | Magma Titan | targets; meets | Lava tube, drop inside the cone, the fight ridden backwards |
| 6 Climbing Gym | gym (interior) | Medusa, IK arms pinned to the wall (#1128) | 3 s / **15%** / 70%; meets | Alex's notes all done; GPU passes this week (#1155, #1164); share to 10% (#1187) |
| 7 Neon Metropolis | city (night) | Helicopter | **4.5 s / 45%** / 60%; **challenge excused** | Content-complete; the emptiest run in the game (#1185) |
| 8 Jungle Ruins | jungle | Temple Guardian (#1180) | **5 s / 50%**, no boss floor | Slice: toucans only, ride without its set-pieces (#1179–#1183) |
| 9 Sky Harbour | sky | placeholder Golden Blimp | **5 s / 30%** / 80%; **challenge excused** (#1176) | Slice: kite raiders over floating islands, ride without its storyboard (#1173–#1177) |
| 10 Haunted Mine | mine (interior) | placeholder Golden Blimp | not set: **challenge** over (base 81%), waits on the Director (#1269) | Slice (#1184, PR #1268): bats in a lantern-lit cave hall, crystal cavern, underground lake, first ride; Mine Wyrm and the rest of the cast to come (#1171) |

Modes: campaign, Night Ride (levels 1–6 at 3★), Daily Run (levels 1–3, World board and ghost), Boss Rush
(eight bosses, 3★ everywhere). Level select is a 5 × 2 wall of boards already full at ten (#1191).

### Systems

- **Track**: every level on v2 splines through `createTrackCurve`; the ride kit (`src/track/elements/`,
  `rideV2.ts`, `mechanics.ts`: launch, drop track, jump gap, backwards, junctions, dark sections, tunnels),
  `rideComfort.ts` gate, track data out of the startup JS (#979).
- **Gates**: the PR smoke as shards plus a `pacing (<level>)` job per level a PR can change (#761, #1023,
  #1090); `pacing` plays the run as a player and measures shootable-in-sight time, boss framing and
  challenge (#925, #1058); `npm run review` sheets; deterministic across runners of one Chromium (#1107,
  `--match-ci`).
- **Enemies / bosses**: 20 enemy types, all in `docs/art/ENEMIES.md`'s style; drones and billboard bots in
  one instanced draw (#1112); eight bosses (Blimp, Scorpion, Kraken, Yeti, Titan, Medusa, Helicopter,
  Temple Guardian; level 9 reuses the Blimp as a placeholder). The Blender spike (#1041) recorded "don't adopt".
- **Audio**: picked themes for title and levels 1–7 (level 8 plays level 3's), boss sections and stings,
  win / lose results cuts, ride sounds, per-biome acoustics.
- **App**: PWA install and offline (#1003, `src/sw/`), remappable input (#1002), haptics (#996), lazy
  menus and screens, a failed chunk reloads (#908).
- **Backend / telemetry**: leaderboard (campaign, Daily, Daily ghost column #1043). **Telemetry still
  dead**: `/api/telemetry` doesn't answer until Alex runs `supabase/migrations/0002_telemetry.sql` and
  `0003` (`docs/TELEMETRY.md`); M4's phone criterion needs it.
- **Deploys**: `deploy.yml` once a day after 05:00 UTC, started by the control center, or at once while
  the deploy check is red (#1015, #1047); the nightly tests the deployed commit (#1118).

## Numbers

`npm run verify` on `main` @ 06dcf2e, 2026-11-30 (this sandbox, SwiftShader; frame ms relative only):
**2703 unit tests in 233 files, lint, build, bundle and Lighthouse green** (SEO / A11y / BP 100,
Performance 43 mobile / 59 desktop, report only). The full smoke ran the title, UI, Daily, Boss Rush and
level 1's steps green but was stopped at ~25 min (it would not finish in the session); the ride step then
ran on levels 2–8, all PASS. The deep steps are covered by production's nightly, green on 29 Nov.

| Scene (ride at 10 s) | Draw calls | Triangles | Scene objs / tris | Enemies on screen / readable / largest px | avg frame ms |
|---|---|---|---|---|---|
| level2 | 123 | 173,586 | 131 / 175,899 | 24 / 12 / 25 | 187 |
| level3 | 82 | 164,885 | 64 / 144,948 | 30 / 29 / 30 | 205 |
| level4 | 205 | 199,717 | 180 / 199,334 | 30 / 29 / 43 | 219 |
| level5 | 145 | 115,691 | 110 / 116,798 | 32 / 29 / 44 | 214 |
| level6 | 40 | 193,237 | 74 / 183,228 | 2 / 2 / 20 | 210 |
| level7 | 35 | 191,801 | 21 / 192,240 | 30 / 30 / 27 (far: none visible in the shot) | 212 |
| level8 | 60 | 180,821 | 62 / 187,826 | 12 / 12 / 28 | 184 |

Level 1's line wasn't printed before the stop (its shots were). Level 4 is the heaviest at 205 draws.
Bundle: **total 665 KB gz (budget 668), largest chunk 168 (260), startup 360 (budget 380 → 365 today)**;
`LevelScene` 104 KB gz, world chunks 5–13 KB gz outdoors, the gym 30.

## Known bugs and visual problems (ranked)

1. **Levels 7 and 8 under the bar**: 45% / 50% of their runs with nothing to shoot (#1185, #1183); level 7's
   10 s shot has no enemy in view; level 8 reads as bare green hills, not a jungle (#1193), has no boss of
   its own (#1180) and one enemy type (#1179).
2. **Level 1's first 10 seconds** look emptier than the title (#1192).
3. **Bundle**: total JS 665 of 668 KB gz with two worlds to come (700 is the ceiling): #1188 moves each
   world's cast out of `LevelScene`, #1189 takes 12 KB back.
4. **The on-ride photo** failed CI's frame gate twice (#710, #887); re-scoped to render after the run (#701).
5. **Telemetry dead** (above): no real-player frame data for the phone criterion.
6. Level 4 sits exactly on its 10% share: any change adding an empty half second fails it (#1146).
7. Production nightly red since 3 Dec (#1203): level4's boss step runs 21 s of its 20 s window since #1294
   moved the Yeti's first roar (#1692; a roar timing that passes it fails level4's pacing share, item 6), and
   the nightly `main` part hit its 60 min cap on 5 Dec with `pacing-late` 70 s under it (#1693). The deploy
   check is green; the 6 Dec nightly was cancelled mid-run.

## Tech debt / architecture notes

- `LevelScene` (104 KB gz) carries every world's enemies and bosses on every run (#1188).
- One React component + `useFrame` per enemy for most types; `EnemySpawner.tsx` mixes timing, placement
  and rendering (#294, parked).
- `budgets.json`'s `_comment` fields have grown to paragraphs per level (the pacing one is ~5 KB of
  history): the history belongs in DECISIONS and PRs; the comments should say what each field means.
- Two issues still carry the `studio-status` label (#57 live, #78 stale since 23 Oct).

## Half-done / placeholders

- Level 8: placeholder boss, one enemy, ride without its waterfall / temple / ravine, level 3's score.
- Levels 9 and 10: designed only.
- Listen issues for Alex this week: level 8's themes (#1182), level 9's (#1177), level 10's (#1178) as
  the Sound designer opens them.
- The ride kit's on-ride photo (#701) and its layout follow-up (#973).
